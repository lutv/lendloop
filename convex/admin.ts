import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import { v } from "convex/values";
import { isAdmin } from "./lib/domain";

async function assertAdmin(ctx: QueryCtx | MutationCtx): Promise<Doc<"users">> {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) {
    throw new Error("Unauthorized");
  }

  const user = await ctx.db
    .query("users")
    .withIndex("by_clerkId", (q) => q.eq("clerkId", identity.subject))
    .first();

  if (!user || !isAdmin({ actorRole: user.role })) {
    throw new Error("Forbidden: Admin privileges required");
  }

  return user;
}

// 1. ADMIN QUERY: View all active and past loans
export const getAllLoans = query({
  args: {},
  handler: async (ctx) => {
    await assertAdmin(ctx);

    const loans = await ctx.db.query("loans").order("desc").collect();
    return Promise.all(
      loans.map(async (l) => {
        const tool = await ctx.db.get(l.toolId);
        const borrower = await ctx.db.get(l.borrowerId);
        const lender = await ctx.db.get(l.lenderId);
        return {
          ...l,
          toolName: tool?.name || "Tool",
          borrowerName: borrower?.name || "Borrower",
          lenderName: lender?.name || "Lender",
        };
      })
    );
  },
});

// 2. ADMIN MUTATION: Toggle Trusted Lender status
export const toggleTrustedLender = mutation({
  args: {
    userId: v.id("users"),
    isTrusted: v.boolean(),
  },
  handler: async (ctx, args) => {
    await assertAdmin(ctx);

    const targetUser = await ctx.db.get(args.userId);
    if (!targetUser) {
      throw new Error("User not found");
    }

    await ctx.db.patch(args.userId, {
      isTrustedLender: args.isTrusted,
    });
    return { success: true };
  },
});

// 3. ADMIN QUERY: List all users
export const listUsers = query({
  args: {},
  handler: async (ctx) => {
    await assertAdmin(ctx);
    return await ctx.db.query("users").collect();
  },
});
