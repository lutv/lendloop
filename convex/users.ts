import type { UserIdentity } from "convex/server";
import { mutation, query, type MutationCtx } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import { resolveSyncedRole, type UserRole } from "./lib/domain";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Safely extract an optional role claim from a verified Convex UserIdentity
 * without using `any`. Reads `publicMetadata.role` first, then top-level `role`.
 */
export function extractClaimRole(identity: UserIdentity): unknown {
  const claims: Record<string, unknown> = identity;
  const publicMetadata = claims.publicMetadata;
  if (isRecord(publicMetadata) && typeof publicMetadata.role === "string") {
    return publicMetadata.role;
  }
  if (typeof claims.role === "string") {
    return claims.role;
  }
  return undefined;
}

/**
 * Upsert the authenticated user from verified Clerk JWT identity claims.
 * Never accepts a client-supplied role; only promotes to "admin" when the
 * verified JWT claim or `ADMIN_CLERK_IDS` allowlist grants it.
 */
export async function upsertAuthenticatedUser(
  ctx: MutationCtx,
  identity: UserIdentity
): Promise<Doc<"users">> {
  const email = identity.email ?? "";
  const trimmedName = identity.name?.trim() ?? "";
  const emailLocalPart = email ? email.split("@")[0] ?? "" : "";
  const name = trimmedName || emailLocalPart || "Neighbor";

  const trustedRole = resolveSyncedRole({
    clerkId: identity.subject,
    claimRole: extractClaimRole(identity),
    adminAllowlistEnv: process.env.ADMIN_CLERK_IDS,
  });

  const existing = await ctx.db
    .query("users")
    .withIndex("by_clerkId", (q) => q.eq("clerkId", identity.subject))
    .first();

  if (!existing) {
    const userId = await ctx.db.insert("users", {
      clerkId: identity.subject,
      email,
      name,
      role: trustedRole,
      isTrustedLender: false,
    });
    const created = await ctx.db.get(userId);
    if (!created) {
      throw new Error("Failed to create user record");
    }
    return created;
  }

  const nextRole: UserRole =
    existing.role === "admin" || trustedRole === "admin" ? "admin" : "user";

  if (existing.email !== email || existing.name !== name || existing.role !== nextRole) {
    await ctx.db.patch(existing._id, {
      email,
      name,
      role: nextRole,
    });
    const updated = await ctx.db.get(existing._id);
    if (!updated) {
      throw new Error("Failed to load updated user record");
    }
    return updated;
  }

  return existing;
}

export const syncCurrentUser = mutation({
  args: {},
  handler: async (ctx): Promise<Doc<"users">> => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) {
      throw new Error("Unauthorized");
    }
    return await upsertAuthenticatedUser(ctx, identity);
  },
});

export const getCurrentUser = query({
  args: {},
  handler: async (ctx): Promise<Doc<"users"> | null> => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) {
      return null;
    }
    return await ctx.db
      .query("users")
      .withIndex("by_clerkId", (q) => q.eq("clerkId", identity.subject))
      .first();
  },
});
