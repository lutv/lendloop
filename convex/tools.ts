import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import {
  canDeleteTool,
  canUpdateTool,
  isActiveLoanStatus,
  isAdmin,
} from "./lib/domain";
import { upsertAuthenticatedUser } from "./users";

const toolCategoryValidator = v.union(
  v.literal("power tools"),
  v.literal("garden"),
  v.literal("kitchen"),
  v.literal("camping"),
  v.literal("hand tools"),
  v.literal("other")
);

const toolConditionValidator = v.union(
  v.literal("brand new"),
  v.literal("like new"),
  v.literal("good"),
  v.literal("fair")
);

// 1. PUBLIC: Read-only list of available tools (strictly _id, name, category — zero owner/PII/status leaked)
export const listPublicTools = query({
  args: {},
  handler: async (ctx) => {
    const tools = await ctx.db
      .query("tools")
      .withIndex("by_status", (q) => q.eq("status", "available"))
      .collect();

    return tools.map((tool) => ({
      _id: tool._id,
      name: tool.name,
      category: tool.category,
    }));
  },
});

// 2. AUTHENTICATED: Get all tools with non-PII owner summary
export const listAllTools = query({
  args: {
    category: v.optional(v.union(v.literal("all"), toolCategoryValidator)),
  },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) {
      throw new Error("Unauthorized: Sign in required to browse full inventory");
    }

    const category = args.category;
    const tools =
      category && category !== "all"
        ? await ctx.db
            .query("tools")
            .withIndex("by_category", (q) => q.eq("category", category))
            .collect()
        : await ctx.db.query("tools").collect();

    return Promise.all(
      tools.map(async (tool) => {
        const owner = await ctx.db.get(tool.ownerId);
        return {
          ...tool,
          ownerName: owner?.name || "Neighbor",
          isTrustedLender: owner?.isTrustedLender ?? false,
        };
      })
    );
  },
});

// 3. AUTHENTICATED: My listed tools
export const getMyListings = query({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) {
      throw new Error("Unauthorized");
    }

    return await ctx.db
      .query("tools")
      .withIndex("by_ownerClerkId", (q) => q.eq("ownerClerkId", identity.subject))
      .collect();
  },
});

// 4. MUTATION: Create Tool (Only signed-in users)
export const createTool = mutation({
  args: {
    name: v.string(),
    category: toolCategoryValidator,
    condition: toolConditionValidator,
    description: v.string(),
  },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) {
      throw new Error("Unauthorized: Must be signed in to list a tool");
    }

    const name = args.name.trim();
    const description = args.description.trim();
    if (!name) {
      throw new Error("Tool name is required");
    }
    if (!description) {
      throw new Error("Tool description is required");
    }

    const user = await upsertAuthenticatedUser(ctx, identity);

    return await ctx.db.insert("tools", {
      name,
      category: args.category,
      condition: args.condition,
      description,
      ownerId: user._id,
      ownerClerkId: identity.subject,
      status: "available",
      createdAt: Date.now(),
    });
  },
});

// 5. MUTATION: Update Tool (Owner-only; blocks manual status override during active loans)
export const updateTool = mutation({
  args: {
    toolId: v.id("tools"),
    name: v.optional(v.string()),
    category: v.optional(toolCategoryValidator),
    condition: v.optional(toolConditionValidator),
    description: v.optional(v.string()),
    status: v.optional(v.union(v.literal("available"), v.literal("maintenance"))),
  },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) {
      throw new Error("Unauthorized");
    }

    const tool = await ctx.db.get(args.toolId);
    if (!tool) {
      throw new Error("Tool not found");
    }

    if (!canUpdateTool({ actorClerkId: identity.subject, ownerClerkId: tool.ownerClerkId })) {
      throw new Error("Forbidden: Only the tool owner can update this listing");
    }

    const patch: {
      name?: string;
      category?: typeof args.category;
      condition?: typeof args.condition;
      description?: string;
      status?: "available" | "maintenance";
    } = {};

    if (args.name !== undefined) {
      const name = args.name.trim();
      if (!name) {
        throw new Error("Tool name cannot be empty");
      }
      patch.name = name;
    }

    if (args.description !== undefined) {
      const description = args.description.trim();
      if (!description) {
        throw new Error("Tool description cannot be empty");
      }
      patch.description = description;
    }

    if (args.category !== undefined) {
      patch.category = args.category;
    }

    if (args.condition !== undefined) {
      patch.condition = args.condition;
    }

    if (args.status !== undefined) {
      const toolLoans = await ctx.db
        .query("loans")
        .withIndex("by_toolId", (q) => q.eq("toolId", args.toolId))
        .collect();
      if (toolLoans.some((loan) => isActiveLoanStatus(loan.status))) {
        throw new Error("Cannot change tool status while an approved, active, or overdue loan exists");
      }
      patch.status = args.status;
    }

    await ctx.db.patch(args.toolId, patch);
    return { success: true };
  },
});

// 6. MUTATION: Delete / Remove Tool (RBAC: Owner or Admin; blocked if active loan exists)
export const deleteTool = mutation({
  args: {
    toolId: v.id("tools"),
  },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) {
      throw new Error("Unauthorized");
    }

    const tool = await ctx.db.get(args.toolId);
    if (!tool) {
      throw new Error("Tool not found");
    }

    const user = await ctx.db
      .query("users")
      .withIndex("by_clerkId", (q) => q.eq("clerkId", identity.subject))
      .first();

    if (
      !canDeleteTool({
        actorClerkId: identity.subject,
        actorRole: user?.role,
        ownerClerkId: tool.ownerClerkId,
      })
    ) {
      throw new Error("Forbidden: You lack permissions to remove this listing");
    }

    const toolLoans = await ctx.db
      .query("loans")
      .withIndex("by_toolId", (q) => q.eq("toolId", args.toolId))
      .collect();

    if (toolLoans.some((loan) => isActiveLoanStatus(loan.status))) {
      throw new Error("Cannot delete tool while it has an approved, active, or overdue loan");
    }

    await ctx.db.delete(args.toolId);
    return {
      success: true,
      removedBy: isAdmin({ actorRole: user?.role }) ? "admin" : "owner",
    };
  },
});
