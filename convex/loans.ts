import { mutation, query } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import {
  canDecideLoan,
  canMarkLoanReturned,
  canMarkReturned,
  canTransitionLoanDecision,
  getUtcTodayIso,
  hasOverlappingLoan,
  isActiveLoanStatus,
  validateBorrowDates,
} from "./lib/domain";
import { upsertAuthenticatedUser } from "./users";

// 1. MUTATION: Request to borrow a tool
export const createBorrowRequest = mutation({
  args: {
    toolId: v.id("tools"),
    startDate: v.string(),
    endDate: v.string(),
  },
  handler: async (ctx, args): Promise<Id<"loans">> => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) {
      throw new Error("Unauthorized");
    }

    const tool = await ctx.db.get(args.toolId);
    if (!tool) {
      throw new Error("Tool not found");
    }
    if (tool.status !== "available") {
      throw new Error("Tool is currently not available");
    }
    if (tool.ownerClerkId === identity.subject) {
      throw new Error("Cannot borrow your own tool");
    }

    const now = Date.now();
    const dateValidation = validateBorrowDates(
      args.startDate,
      args.endDate,
      getUtcTodayIso(now)
    );
    if (!dateValidation.ok) {
      throw new Error(dateValidation.error);
    }

    const existingLoans = await ctx.db
      .query("loans")
      .withIndex("by_toolId", (q) => q.eq("toolId", args.toolId))
      .collect();

    if (hasOverlappingLoan(existingLoans, args.startDate, args.endDate)) {
      throw new Error("Tool already has an overlapping approved or active loan for those dates");
    }

    const borrower = await upsertAuthenticatedUser(ctx, identity);

    const loanId = await ctx.db.insert("loans", {
      toolId: args.toolId,
      borrowerId: borrower._id,
      borrowerClerkId: identity.subject,
      lenderId: tool.ownerId,
      lenderClerkId: tool.ownerClerkId,
      startDate: args.startDate,
      endDate: args.endDate,
      status: "pending",
      recentAutomationActivity: "Request created • Pending owner approval",
      createdAt: now,
      updatedAt: now,
    });

    await ctx.scheduler.runAfter(0, internal.automation.dispatchWebhook, {
      event: "loan.created",
      loanId,
      status: "pending",
      toolName: tool.name,
      lenderClerkId: tool.ownerClerkId,
      borrowerClerkId: identity.subject,
      startDate: args.startDate,
      endDate: args.endDate,
    });

    return loanId;
  },
});

// 2. MUTATION: Approve / Decline Request (Tool owner only, pending -> approved | declined)
export const updateRequestStatus = mutation({
  args: {
    loanId: v.id("loans"),
    status: v.union(v.literal("approved"), v.literal("declined")),
  },
  handler: async (ctx, args): Promise<{ success: true }> => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) {
      throw new Error("Unauthorized");
    }

    const loan = await ctx.db.get(args.loanId);
    if (!loan) {
      throw new Error("Loan not found");
    }

    if (!canDecideLoan({ actorClerkId: identity.subject, lenderClerkId: loan.lenderClerkId })) {
      throw new Error("Forbidden: Only the tool owner can approve or decline this request");
    }

    if (!canTransitionLoanDecision(loan.status, args.status)) {
      throw new Error(`Invalid loan state transition from "${loan.status}" to "${args.status}"`);
    }

    const tool = await ctx.db.get(loan.toolId);

    if (args.status === "approved") {
      if (!tool) {
        throw new Error("Tool not found");
      }
      if (tool.status !== "available") {
        throw new Error("Tool is currently not available for approval");
      }

      const existingLoans = await ctx.db
        .query("loans")
        .withIndex("by_toolId", (q) => q.eq("toolId", loan.toolId))
        .collect();

      if (hasOverlappingLoan(existingLoans, loan.startDate, loan.endDate, loan._id)) {
        throw new Error("Cannot approve: overlapping approved or active loan exists");
      }

      await ctx.db.patch(loan.toolId, { status: "borrowed" });
    }

    const now = Date.now();
    await ctx.db.patch(args.loanId, {
      status: args.status,
      updatedAt: now,
      recentAutomationActivity: `Request ${args.status} by owner`,
    });

    await ctx.scheduler.runAfter(0, internal.automation.dispatchWebhook, {
      event: `loan.${args.status}`,
      loanId: args.loanId,
      status: args.status,
      toolName: tool?.name || "Tool",
      lenderClerkId: loan.lenderClerkId,
      borrowerClerkId: loan.borrowerClerkId,
      startDate: loan.startDate,
      endDate: loan.endDate,
    });

    return { success: true };
  },
});

// 3. MUTATION: Mark Loan as Returned (Lender or Admin, from approved | active | overdue)
export const markAsReturned = mutation({
  args: {
    loanId: v.id("loans"),
  },
  handler: async (ctx, args): Promise<{ success: true }> => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) {
      throw new Error("Unauthorized");
    }

    const loan = await ctx.db.get(args.loanId);
    if (!loan) {
      throw new Error("Loan not found");
    }

    const user = await ctx.db
      .query("users")
      .withIndex("by_clerkId", (q) => q.eq("clerkId", identity.subject))
      .first();

    if (
      !canMarkLoanReturned({
        actorClerkId: identity.subject,
        actorRole: user?.role,
        lenderClerkId: loan.lenderClerkId,
      })
    ) {
      throw new Error("Forbidden: Only the lender or admin can confirm tool return");
    }

    if (!canMarkReturned(loan.status)) {
      throw new Error(`Cannot mark loan as returned from status "${loan.status}"`);
    }

    const now = Date.now();
    await ctx.db.patch(args.loanId, {
      status: "returned",
      updatedAt: now,
      recentAutomationActivity: "Tool safely returned to lender",
    });

    const tool = await ctx.db.get(loan.toolId);
    if (tool) {
      const otherLoans = await ctx.db
        .query("loans")
        .withIndex("by_toolId", (q) => q.eq("toolId", loan.toolId))
        .collect();
      const hasOtherActiveLoan = otherLoans.some(
        (other) => other._id !== loan._id && isActiveLoanStatus(other.status)
      );
      if (!hasOtherActiveLoan) {
        await ctx.db.patch(loan.toolId, { status: "available" });
      }
    }

    await ctx.scheduler.runAfter(0, internal.automation.dispatchWebhook, {
      event: "loan.returned",
      loanId: args.loanId,
      status: "returned",
      toolName: tool?.name || "Tool",
      lenderClerkId: loan.lenderClerkId,
      borrowerClerkId: loan.borrowerClerkId,
      startDate: loan.startDate,
      endDate: loan.endDate,
    });

    return { success: true };
  },
});

// 4. QUERIES for User Dashboard (newest first)
export const getMyRequests = query({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) {
      return [];
    }

    const requests = await ctx.db
      .query("loans")
      .withIndex("by_borrowerClerkId", (q) => q.eq("borrowerClerkId", identity.subject))
      .collect();

    requests.sort((a, b) => b.createdAt - a.createdAt);

    return Promise.all(
      requests.map(async (r) => {
        const tool = await ctx.db.get(r.toolId);
        const lender = await ctx.db.get(r.lenderId);
        return {
          ...r,
          toolName: tool?.name || "Unknown Tool",
          category: tool?.category || "other",
          lenderName: lender?.name || "Neighbor",
        };
      })
    );
  },
});

export const getIncomingRequests = query({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) {
      return [];
    }

    const incoming = await ctx.db
      .query("loans")
      .withIndex("by_lenderClerkId", (q) => q.eq("lenderClerkId", identity.subject))
      .collect();

    incoming.sort((a, b) => b.createdAt - a.createdAt);

    return Promise.all(
      incoming.map(async (r) => {
        const tool = await ctx.db.get(r.toolId);
        const borrower = await ctx.db.get(r.borrowerId);
        return {
          ...r,
          toolName: tool?.name || "Unknown Tool",
          borrowerName: borrower?.name || "Neighbor",
          borrowerEmail: borrower?.email || "",
        };
      })
    );
  },
});
