"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { PackageOpen, Search, Trash2 } from "lucide-react";
import { api } from "../../convex/_generated/api";
import type { Doc, Id } from "../../convex/_generated/dataModel";
import {
  CATEGORY_LABELS,
  CONDITION_LABELS,
  TOOL_CATEGORIES,
  getErrorMessage,
  type ToolCategory,
  type ToolWithOwner,
} from "@/lib/constants";
import { StatusBadge, TrustedLenderBadge } from "./StatusBadge";

interface BrowseToolsTabProps {
  currentUser: Doc<"users">;
  onRequestBorrow: (tool: ToolWithOwner) => void;
  onNotify: (kind: "success" | "error", message: string) => void;
}

export function BrowseToolsTab({
  currentUser,
  onRequestBorrow,
  onNotify,
}: BrowseToolsTabProps) {
  const [categoryFilter, setCategoryFilter] = useState<ToolCategory | "all">(
    "all"
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<Id<"tools"> | null>(
    null
  );
  const [deletingId, setDeletingId] = useState<Id<"tools"> | null>(null);

  const tools = useQuery(api.tools.listAllTools, {
    category: categoryFilter,
  });

  const deleteTool = useMutation(api.tools.deleteTool);
  const isAdmin = currentUser.role === "admin";

  const filteredTools = useMemo(() => {
    if (!tools) return undefined;
    const query = searchQuery.trim().toLowerCase();
    if (!query) return tools;
    return tools.filter((tool) => {
      return (
        tool.name.toLowerCase().includes(query) ||
        tool.description.toLowerCase().includes(query) ||
        tool.ownerName.toLowerCase().includes(query) ||
        tool.category.toLowerCase().includes(query)
      );
    });
  }, [tools, searchQuery]);

  async function handleAdminDelete(tool: ToolWithOwner) {
    setDeletingId(tool._id);
    try {
      await deleteTool({ toolId: tool._id });
      setConfirmDeleteId(null);
      onNotify("success", `Removed “${tool.name}” from the board.`);
    } catch (err) {
      onNotify(
        "error",
        getErrorMessage(err, `Could not remove “${tool.name}”.`)
      );
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <section className="space-y-6" aria-labelledby="browse-tools-heading">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h2
            id="browse-tools-heading"
            className="text-xl font-semibold tracking-tight text-ink"
          >
            Browse tools
          </h2>
          <p className="mt-1 text-sm text-ink-muted">
            Check condition notes, lender trust status, and current availability
            before requesting dates.
          </p>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-subtle"
              aria-hidden="true"
            />
            <label htmlFor="browse-search" className="sr-only">
              Search tools
            </label>
            <input
              id="browse-search"
              type="search"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Search name, notes, or lender"
              className="min-h-11 w-full rounded-lg border border-line-strong bg-surface py-2 pr-3.5 pl-9 text-sm text-ink placeholder:text-ink-subtle sm:w-64"
            />
          </div>

          <div>
            <label htmlFor="browse-category" className="sr-only">
              Filter by category
            </label>
            <select
              id="browse-category"
              value={categoryFilter}
              onChange={(event) =>
                setCategoryFilter(event.target.value as ToolCategory | "all")
              }
              className="min-h-11 w-full rounded-lg border border-line-strong bg-surface px-3 py-2 text-sm text-ink sm:w-44"
            >
              <option value="all">All categories</option>
              {TOOL_CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {CATEGORY_LABELS[category]}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      <div
        className="flex flex-wrap gap-2"
        role="group"
        aria-label="Quick category filter"
      >
        <button
          type="button"
          onClick={() => setCategoryFilter("all")}
          aria-pressed={categoryFilter === "all"}
          className={`min-h-9 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors duration-150 ${
            categoryFilter === "all"
              ? "bg-pine text-white"
              : "bg-surface-muted text-ink-muted hover:text-ink"
          }`}
        >
          All
        </button>
        {TOOL_CATEGORIES.map((category) => {
          const active = categoryFilter === category;
          return (
            <button
              key={category}
              type="button"
              onClick={() => setCategoryFilter(category)}
              aria-pressed={active}
              className={`min-h-9 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors duration-150 ${
                active
                  ? "bg-pine text-white"
                  : "bg-surface-muted text-ink-muted hover:text-ink"
              }`}
            >
              {CATEGORY_LABELS[category]}
            </button>
          );
        })}
      </div>

      {filteredTools === undefined ? (
        <div
          className="grid gap-4 md:grid-cols-2"
          aria-label="Loading neighborhood tools"
        >
          {Array.from({ length: 4 }).map((_, index) => (
            <div
              key={index}
              className="rounded-xl border border-line bg-surface p-5"
            >
              <div className="h-5 w-2/3 rounded bg-surface-muted" />
              <div className="mt-3 h-4 w-full rounded bg-surface-muted" />
              <div className="mt-2 h-4 w-4/5 rounded bg-surface-muted" />
              <div className="mt-5 h-10 w-36 rounded-lg bg-surface-muted" />
            </div>
          ))}
        </div>
      ) : filteredTools.length === 0 ? (
        <div className="rounded-xl border border-line bg-surface px-6 py-14 text-center">
          <PackageOpen
            className="mx-auto h-9 w-9 text-ink-subtle"
            aria-hidden="true"
          />
          <h3 className="mt-4 text-base font-semibold text-ink">
            {searchQuery.trim() || categoryFilter !== "all"
              ? "No matching tools"
              : "No tools listed in the neighborhood yet"}
          </h3>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-ink-muted">
            {searchQuery.trim() || categoryFilter !== "all"
              ? "Try clearing your search text or selecting another category."
              : "List something from your own shelf so neighbors can borrow it."}
          </p>
          {(searchQuery.trim() || categoryFilter !== "all") && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                setCategoryFilter("all");
              }}
              className="mt-5 inline-flex min-h-10 items-center rounded-lg border border-line-strong bg-surface px-4 py-2 text-sm font-medium text-ink transition-colors duration-150 hover:bg-surface-muted"
            >
              Clear filters
            </button>
          )}
        </div>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {filteredTools.map((tool) => {
            const isOwnTool = tool.ownerClerkId === currentUser.clerkId;
            const isAvailable = tool.status === "available";
            const canBorrow = !isOwnTool && isAvailable;
            const borrowLabel = isOwnTool
              ? "Your listing"
              : tool.status === "borrowed"
                ? "Currently borrowed"
                : tool.status === "maintenance"
                  ? "Maintenance"
                  : "Request borrow";

            const isConfirming = confirmDeleteId === tool._id;
            const isDeleting = deletingId === tool._id;

            return (
              <li
                key={tool._id}
                className="flex flex-col justify-between gap-5 rounded-xl border border-line bg-surface p-5"
              >
                <div className="space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-base font-semibold leading-snug text-ink">
                        {tool.name}
                      </h3>
                      <p className="mt-1 text-xs text-ink-muted">
                        {CATEGORY_LABELS[tool.category] ?? tool.category},{" "}
                        {(
                          CONDITION_LABELS[tool.condition] ?? tool.condition
                        ).toLowerCase()}{" "}
                        condition
                      </p>
                    </div>
                    <StatusBadge status={tool.status} />
                  </div>

                  <p className="pretty-text text-sm leading-relaxed text-ink-muted">
                    {tool.description}
                  </p>

                  <div className="flex flex-wrap items-center gap-2 text-sm text-ink">
                    <span className="text-ink-muted">
                      Listed by{" "}
                      <span className="font-medium text-ink">
                        {tool.ownerName}
                      </span>
                    </span>
                    {tool.isTrustedLender && <TrustedLenderBadge />}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    disabled={!canBorrow}
                    onClick={() => onRequestBorrow(tool)}
                    className={`inline-flex min-h-11 items-center justify-center rounded-lg px-4 py-2 text-sm font-medium transition-colors duration-150 ${
                      canBorrow
                        ? "bg-pine text-white hover:bg-pine-hover"
                        : "cursor-not-allowed bg-surface-muted text-ink-muted"
                    }`}
                  >
                    {borrowLabel}
                  </button>

                  {isAdmin && (
                    <div className="flex items-center gap-2">
                      {isConfirming ? (
                        <>
                          <button
                            type="button"
                            disabled={isDeleting}
                            onClick={() => setConfirmDeleteId(null)}
                            className="inline-flex min-h-10 items-center rounded-lg border border-line-strong bg-surface px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-muted disabled:opacity-50"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={isDeleting}
                            onClick={() => void handleAdminDelete(tool)}
                            className="inline-flex min-h-10 items-center rounded-lg bg-brick px-3 py-1.5 text-xs font-medium text-white hover:bg-brick-hover disabled:opacity-60"
                          >
                            {isDeleting ? "Removing…" : "Confirm remove"}
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(tool._id)}
                          className="inline-flex min-h-10 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-brick-ink transition-colors duration-150 hover:bg-brick-soft"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Remove</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
