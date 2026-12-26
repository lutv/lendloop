import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  // Users synced from Clerk or managed internally
  users: defineTable({
    clerkId: v.string(),
    email: v.string(),
    name: v.string(),
    role: v.union(v.literal("user"), v.literal("admin")),
    isTrustedLender: v.boolean(),
  })
    .index("by_clerkId", ["clerkId"])
    .index("by_role", ["role"]),

  // Tools listed for lending
  tools: defineTable({
    name: v.string(),
    category: v.union(
      v.literal("power tools"),
      v.literal("garden"),
      v.literal("kitchen"),
      v.literal("camping"),
      v.literal("hand tools"),
      v.literal("other")
    ),
    condition: v.union(
      v.literal("brand new"),
      v.literal("like new"),
      v.literal("good"),
      v.literal("fair")
    ),
    description: v.string(),
    ownerId: v.id("users"),
    ownerClerkId: v.string(),
    status: v.union(v.literal("available"), v.literal("borrowed"), v.literal("maintenance")),
    createdAt: v.number(),
  })
    .index("by_category", ["category"])
    .index("by_status", ["status"])
    .index("by_ownerId", ["ownerId"])
    .index("by_ownerClerkId", ["ownerClerkId"]),

  // Borrow requests & loans
  loans: defineTable({
    toolId: v.id("tools"),
    borrowerId: v.id("users"),
    borrowerClerkId: v.string(),
    lenderId: v.id("users"),
    lenderClerkId: v.string(),
    startDate: v.string(), // ISO string YYYY-MM-DD
    endDate: v.string(),   // ISO string YYYY-MM-DD
    status: v.union(
      v.literal("pending"),
      v.literal("approved"),
      v.literal("declined"),
      v.literal("active"),
      v.literal("returned"),
      v.literal("overdue")
    ),
    recentAutomationActivity: v.optional(v.string()), // e.g. "Overdue reminder sent 2 hours ago"
    lastNotificationSentAt: v.optional(v.number()),
    reminderCount: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_toolId", ["toolId"])
    .index("by_borrowerId", ["borrowerId"])
    .index("by_borrowerClerkId", ["borrowerClerkId"])
    .index("by_lenderId", ["lenderId"])
    .index("by_lenderClerkId", ["lenderClerkId"])
    .index("by_status", ["status"])
    .index("by_endDate", ["endDate"]),

  // Idempotency log for n8n webhook writes
  automationLogs: defineTable({
    idempotencyKey: v.string(),
    workflowName: v.string(),
    action: v.string(),
    payloadHash: v.string(),
    executedAt: v.number(),
  }).index("by_key", ["idempotencyKey"]),
});
