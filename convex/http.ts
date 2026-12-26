import { httpRouter } from "convex/server";
import { httpAction } from "./_generated/server";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { timingSafeEqualStrings, verifyHmacSha256Hex } from "./lib/hmac";

const http = httpRouter();

function jsonResponse(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function getConfiguredSecret(): string | null {
  const secret = process.env.N8N_SHARED_SECRET?.trim();
  return secret && secret.length > 0 ? secret : null;
}

function extractBearerToken(authHeader: string | null): string | null {
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return null;
  }
  const token = authHeader.slice("Bearer ".length).trim();
  return token.length > 0 ? token : null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

// 1. GET /api/overdue-loans (For n8n daily cron job)
http.route({
  path: "/api/overdue-loans",
  method: "GET",
  handler: httpAction(async (ctx, request) => {
    const secret = getConfiguredSecret();
    if (!secret) {
      return jsonResponse(
        { error: "Server misconfigured: N8N_SHARED_SECRET is not set" },
        500
      );
    }

    const token = extractBearerToken(request.headers.get("Authorization"));
    if (!token || !timingSafeEqualStrings(token, secret)) {
      return jsonResponse({ error: "Unauthorized: Invalid or missing token" }, 401);
    }

    const overdue = await ctx.runQuery(internal.automation.getOverdueLoans, {});
    return jsonResponse({ success: true, count: overdue.length, data: overdue }, 200);
  }),
});

// 2. POST /api/n8n/reminder-callback (For n8n writeback with idempotency & signature verification)
http.route({
  path: "/api/n8n/reminder-callback",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const secret = getConfiguredSecret();
    if (!secret) {
      return jsonResponse(
        { error: "Server misconfigured: N8N_SHARED_SECRET is not set" },
        500
      );
    }

    const signature = request.headers.get("X-N8N-Signature");
    const rawBody = await request.text();

    const isValidSignature = await verifyHmacSha256Hex(secret, rawBody, signature);
    if (!isValidSignature) {
      return jsonResponse(
        { error: "Unauthorized: HMAC signature verification failed" },
        401
      );
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(rawBody);
    } catch {
      return jsonResponse({ error: "Invalid JSON payload" }, 400);
    }

    if (!isRecord(parsed)) {
      return jsonResponse({ error: "Payload must be a JSON object" }, 400);
    }

    const { loanId, idempotencyKey, summaryMessage } = parsed;
    if (typeof loanId !== "string" || loanId.trim().length === 0) {
      return jsonResponse({ error: "Missing or invalid loanId" }, 400);
    }
    if (typeof idempotencyKey !== "string" || idempotencyKey.trim().length === 0) {
      return jsonResponse({ error: "Missing or invalid idempotencyKey" }, 400);
    }
    if (summaryMessage !== undefined && typeof summaryMessage !== "string") {
      return jsonResponse({ error: "summaryMessage must be a string" }, 400);
    }

    try {
      const result = await ctx.runMutation(internal.automation.recordReminderSent, {
        loanId: loanId.trim() as Id<"loans">,
        idempotencyKey: idempotencyKey.trim(),
        summaryMessage:
          typeof summaryMessage === "string" && summaryMessage.trim().length > 0
            ? summaryMessage.trim()
            : "Overdue reminder sent via n8n",
      });
      return jsonResponse(result, 200);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to record reminder";
      return jsonResponse({ error: message }, 400);
    }
  }),
});

export default http;
