import { internalAction, internalMutation, internalQuery } from "./_generated/server";
import { v } from "convex/values";
import {
  ACTIVE_LOAN_STATUSES,
  getUtcTodayIso,
  isActiveLoanStatus,
  isOverdueLoan,
} from "./lib/domain";
import { sha256Hex, signHmacSha256Hex } from "./lib/hmac";

function getSharedSecret(): string {
  const secret = process.env.N8N_SHARED_SECRET?.trim();
  if (!secret) {
    throw new Error("Server misconfigured: N8N_SHARED_SECRET is not set");
  }
  return secret;
}

export type WebhookDispatchResult = {
  dispatched: boolean;
  status?: number;
  reason?: string;
};

export type OverdueLoanSummary = {
  loanId: string;
  toolName: string;
  dueDate: string;
  borrowerName: string;
  borrowerEmail: string;
  lenderName: string;
  reminderCount: number;
};

export type ReminderRecordResult =
  | { success: true; duplicate: true }
  | { success: true; duplicate: false; newReminderCount: number };

// 1. Dispatch Webhook to n8n with Web Crypto HMAC-SHA256 signature
export const dispatchWebhook = internalAction({
  args: {
    event: v.string(),
    loanId: v.id("loans"),
    status: v.string(),
    toolName: v.string(),
    lenderClerkId: v.string(),
    borrowerClerkId: v.string(),
    startDate: v.string(),
    endDate: v.string(),
  },
  handler: async (_ctx, args): Promise<WebhookDispatchResult> => {
    const webhookUrl = process.env.N8N_NOTIFICATION_WEBHOOK_URL?.trim();
    if (!webhookUrl) {
      console.warn(
        `[n8n Webhook Skipped] N8N_NOTIFICATION_WEBHOOK_URL is not configured (event=${args.event}, loanId=${args.loanId})`
      );
      return { dispatched: false, reason: "missing_webhook_url" };
    }

    const secret = getSharedSecret();

    // Data minimization: send strictly required operational fields
    const payload = {
      event: args.event,
      loanId: args.loanId,
      status: args.status,
      toolName: args.toolName,
      lenderClerkId: args.lenderClerkId,
      borrowerClerkId: args.borrowerClerkId,
      startDate: args.startDate,
      endDate: args.endDate,
      timestamp: Date.now(),
    };

    const payloadString = JSON.stringify(payload);
    const signature = await signHmacSha256Hex(secret, payloadString);

    const response = await fetch(webhookUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-LendLoop-Signature": signature,
      },
      body: payloadString,
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => "");
      const snippet = errorText.slice(0, 300);
      console.error(
        `[n8n Webhook Error] ${args.event} failed with HTTP ${response.status}: ${snippet}`
      );
      throw new Error(
        `n8n webhook dispatch failed for ${args.event}: HTTP ${response.status}${snippet ? ` - ${snippet}` : ""}`
      );
    }

    console.log(`[n8n Webhook] Dispatched ${args.event}: HTTP ${response.status}`);
    return { dispatched: true, status: response.status };
  },
});

// 2. Internal Query: Fetch Overdue Loans across approved, active, and overdue statuses
export const getOverdueLoans = internalQuery({
  args: {},
  handler: async (ctx): Promise<OverdueLoanSummary[]> => {
    const todayIso = getUtcTodayIso();
    const groups = await Promise.all(
      ACTIVE_LOAN_STATUSES.map((status) =>
        ctx.db
          .query("loans")
          .withIndex("by_status", (q) => q.eq("status", status))
          .collect()
      )
    );

    const overdueLoans = groups
      .flat()
      .filter((loan) => isOverdueLoan(loan, todayIso));

    return Promise.all(
      overdueLoans.map(async (loan) => {
        const tool = await ctx.db.get(loan.toolId);
        const borrower = await ctx.db.get(loan.borrowerId);
        const lender = await ctx.db.get(loan.lenderId);

        return {
          loanId: loan._id,
          toolName: tool?.name || "Tool",
          dueDate: loan.endDate,
          borrowerName: borrower?.name || "Borrower",
          borrowerEmail: borrower?.email || "",
          lenderName: lender?.name || "Lender",
          reminderCount: loan.reminderCount ?? 0,
        };
      })
    );
  },
});

// 3. Internal Mutation: Write-back reminder status with Idempotency Key
export const recordReminderSent = internalMutation({
  args: {
    loanId: v.id("loans"),
    idempotencyKey: v.string(),
    summaryMessage: v.string(),
  },
  handler: async (ctx, args): Promise<ReminderRecordResult> => {
    const idempotencyKey = args.idempotencyKey.trim();
    if (!idempotencyKey) {
      throw new Error("idempotencyKey must be a non-empty string");
    }

    const existingLog = await ctx.db
      .query("automationLogs")
      .withIndex("by_key", (q) => q.eq("idempotencyKey", idempotencyKey))
      .first();

    if (existingLog) {
      console.log(`[Idempotency Hit] Skipping duplicate reminder for key: ${idempotencyKey}`);
      return { success: true, duplicate: true };
    }

    const loan = await ctx.db.get(args.loanId);
    if (!loan) {
      throw new Error("Loan not found");
    }

    if (!isActiveLoanStatus(loan.status)) {
      throw new Error(
        `Cannot record overdue reminder for loan in status "${loan.status}"`
      );
    }

    const now = Date.now();
    const payloadHash = await sha256Hex(args.summaryMessage);

    await ctx.db.insert("automationLogs", {
      idempotencyKey,
      workflowName: "Overdue Reminders",
      action: "recordReminderSent",
      payloadHash,
      executedAt: now,
    });

    const newReminderCount = (loan.reminderCount ?? 0) + 1;
    await ctx.db.patch(args.loanId, {
      status: "overdue",
      reminderCount: newReminderCount,
      lastNotificationSentAt: now,
      recentAutomationActivity: args.summaryMessage,
      updatedAt: now,
    });

    return { success: true, duplicate: false, newReminderCount };
  },
});
