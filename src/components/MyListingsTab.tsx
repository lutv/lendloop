"use client";

import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { AlertCircle, Pencil, Plus, Trash2, Wrench } from "lucide-react";
import { api } from "../../convex/_generated/api";
import type { Doc, Id } from "../../convex/_generated/dataModel";
import {
  CATEGORY_LABELS,
  CONDITION_LABELS,
  getErrorMessage,
} from "@/lib/constants";
import { StatusBadge } from "./StatusBadge";

interface MyListingsTabProps {
  onCreateTool: () => void;
  onEditTool: (tool: Doc<"tools">) => void;
  onNotify: (kind: "success" | "error", message: string) => void;
}

export function MyListingsTab({
  onCreateTool,
  onEditTool,
  onNotify,
}: MyListingsTabProps) {
  const listings = useQuery(api.tools.getMyListings, {});
  const deleteTool = useMutation(api.tools.deleteTool);

  const [confirmDeleteId, setConfirmDeleteId] = useState<Id<"tools"> | null>(
    null
  );
  const [deletingId, setDeletingId] = useState<Id<"tools"> | null>(null);
  const [rowError, setRowError] = useState<{
    toolId: Id<"tools">;
    message: string;
  } | null>(null);

  async function handleDelete(tool: Doc<"tools">) {
    setRowError(null);
    setDeletingId(tool._id);
    try {
      await deleteTool({ toolId: tool._id });
      setConfirmDeleteId(null);
      onNotify("success", `Deleted “${tool.name}”.`);
    } catch (err) {
      const message = getErrorMessage(
        err,
        `Could not delete “${tool.name}”.`
      );
      setRowError({ toolId: tool._id, message });
      setConfirmDeleteId(null);
      onNotify("error", message);
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <section className="space-y-6" aria-labelledby="my-listings-heading">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2
            id="my-listings-heading"
            className="text-xl font-semibold tracking-tight text-ink"
          >
            My listings
          </h2>
          <p className="mt-1 text-sm text-ink-muted">
            Add tools you are willing to share, mark items under maintenance, or
            remove listings with no active loans.
          </p>
        </div>

        <button
          type="button"
          onClick={onCreateTool}
          className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-pine px-4 py-2 text-sm font-medium text-white transition-colors duration-150 hover:bg-pine-hover"
        >
          <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Add a tool</span>
        </button>
      </div>

      {listings === undefined ? (
        <div className="space-y-3" aria-label="Loading your listings">
          {Array.from({ length: 3 }).map((_, index) => (
            <div
              key={index}
              className="rounded-xl border border-line bg-surface p-5"
            >
              <div className="h-5 w-1/3 rounded bg-surface-muted" />
              <div className="mt-3 h-4 w-2/3 rounded bg-surface-muted" />
            </div>
          ))}
        </div>
      ) : listings.length === 0 ? (
        <div className="rounded-xl border border-line bg-surface px-6 py-14 text-center">
          <Wrench
            className="mx-auto h-9 w-9 text-ink-subtle"
            aria-hidden="true"
          />
          <h3 className="mt-4 text-base font-semibold text-ink">
            You haven’t listed any tools yet
          </h3>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-ink-muted">
            Share a spare tool or piece of camping gear so neighbors can request
            it when they need it.
          </p>
          <button
            type="button"
            onClick={onCreateTool}
            className="mt-5 inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-pine px-4 py-2 text-sm font-medium text-white transition-colors duration-150 hover:bg-pine-hover"
          >
            <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>List your first tool</span>
          </button>
        </div>
      ) : (
        <ul className="space-y-3">
          {listings.map((tool) => {
            const isConfirming = confirmDeleteId === tool._id;
            const isDeleting = deletingId === tool._id;
            const inlineError =
              rowError?.toolId === tool._id ? rowError.message : null;

            return (
              <li
                key={tool._id}
                className="rounded-xl border border-line bg-surface p-5"
              >
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div className="min-w-0 space-y-2">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <h3 className="text-base font-semibold text-ink">
                        {tool.name}
                      </h3>
                      <StatusBadge status={tool.status} />
                    </div>
                    <p className="text-xs text-ink-muted">
                      {CATEGORY_LABELS[tool.category] ?? tool.category},{" "}
                      {(
                        CONDITION_LABELS[tool.condition] ?? tool.condition
                      ).toLowerCase()}{" "}
                      condition
                    </p>
                    <p className="pretty-text max-w-[65ch] text-sm leading-relaxed text-ink-muted">
                      {tool.description}
                    </p>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setRowError(null);
                        onEditTool(tool);
                      }}
                      className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-line-strong bg-surface px-3.5 py-2 text-sm font-medium text-ink transition-colors duration-150 hover:bg-surface-muted"
                    >
                      <Pencil className="h-4 w-4" aria-hidden="true" />
                      <span>Edit</span>
                    </button>

                    {isConfirming ? (
                      <>
                        <button
                          type="button"
                          disabled={isDeleting}
                          onClick={() => setConfirmDeleteId(null)}
                          className="inline-flex min-h-10 items-center rounded-lg border border-line-strong bg-surface px-3.5 py-2 text-sm font-medium text-ink hover:bg-surface-muted disabled:opacity-50"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={isDeleting}
                          onClick={() => void handleDelete(tool)}
                          className="inline-flex min-h-10 items-center rounded-lg bg-brick px-3.5 py-2 text-sm font-medium text-white hover:bg-brick-hover disabled:opacity-60"
                        >
                          {isDeleting ? "Deleting…" : "Confirm delete"}
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setRowError(null);
                          setConfirmDeleteId(tool._id);
                        }}
                        className="inline-flex min-h-10 items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-medium text-brick-ink transition-colors duration-150 hover:bg-brick-soft"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                        <span>Delete</span>
                      </button>
                    )}
                  </div>
                </div>

                {inlineError && (
                  <div
                    role="alert"
                    className="mt-4 flex items-start gap-2 rounded-lg bg-brick-soft px-3.5 py-2.5 text-sm text-brick-ink"
                  >
                    <AlertCircle
                      className="mt-0.5 h-4 w-4 shrink-0"
                      aria-hidden="true"
                    />
                    <span>{inlineError}</span>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
