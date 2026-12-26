"use client";

import { useEffect, useId, useState, type FormEvent } from "react";
import { useMutation } from "convex/react";
import { AlertCircle, X } from "lucide-react";
import { api } from "../../convex/_generated/api";
import type { Doc } from "../../convex/_generated/dataModel";
import {
  CATEGORY_LABELS,
  CONDITION_LABELS,
  TOOL_CATEGORIES,
  TOOL_CONDITIONS,
  getErrorMessage,
  type ToolCategory,
  type ToolCondition,
} from "@/lib/constants";

interface ToolFormModalProps {
  mode: "create" | "edit";
  initialTool?: Doc<"tools"> | null;
  onClose: () => void;
  onSuccess: (message: string) => void;
}

type EditableStatus = "available" | "maintenance";

export function ToolFormModal({
  mode,
  initialTool,
  onClose,
  onSuccess,
}: ToolFormModalProps) {
  const createTool = useMutation(api.tools.createTool);
  const updateTool = useMutation(api.tools.updateTool);
  const titleId = useId();

  const [name, setName] = useState(initialTool?.name ?? "");
  const [category, setCategory] = useState<ToolCategory>(
    initialTool?.category ?? "power tools"
  );
  const [condition, setCondition] = useState<ToolCondition>(
    initialTool?.condition ?? "good"
  );
  const [description, setDescription] = useState(
    initialTool?.description ?? ""
  );
  const [status, setStatus] = useState<EditableStatus>(
    initialTool?.status === "maintenance" ? "maintenance" : "available"
  );
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const isBorrowed = mode === "edit" && initialTool?.status === "borrowed";

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !isSubmitting) {
        onClose();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isSubmitting, onClose]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const trimmedName = name.trim();
    const trimmedDescription = description.trim();

    if (trimmedName.length < 2) {
      setError("Enter a tool name with at least 2 characters.");
      return;
    }

    if (trimmedDescription.length < 5) {
      setError("Add a short description (at least 5 characters) for neighbors.");
      return;
    }

    setIsSubmitting(true);
    try {
      if (mode === "edit" && initialTool) {
        const statusChanged = !isBorrowed && status !== initialTool.status;
        await updateTool({
          toolId: initialTool._id,
          name: trimmedName,
          category,
          condition,
          description: trimmedDescription,
          status: statusChanged ? status : undefined,
        });
        onSuccess(`Updated “${trimmedName}”.`);
      } else {
        await createTool({
          name: trimmedName,
          category,
          condition,
          description: trimmedDescription,
        });
        onSuccess(`Listed “${trimmedName}” on the neighborhood shelf.`);
      }
      onClose();
    } catch (err) {
      setError(getErrorMessage(err, "Could not save this tool listing."));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/45 p-4"
      role="presentation"
      onClick={() => {
        if (!isSubmitting) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="w-full max-w-lg rounded-xl border border-line bg-surface p-6 shadow-lg"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id={titleId}
              className="text-lg font-semibold tracking-tight text-ink"
            >
              {mode === "edit" ? "Edit tool listing" : "List a tool"}
            </h2>
            <p className="mt-1 text-sm text-ink-muted">
              {mode === "edit"
                ? "Update details neighbors see before sending a borrow request."
                : "Share what you have available and include any pickup notes."}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Close modal"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-ink-muted transition-colors duration-150 hover:bg-surface-muted hover:text-ink disabled:opacity-50"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-lg bg-brick-soft px-3.5 py-3 text-sm text-brick-ink"
            >
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0"
                aria-hidden="true"
              />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label
              htmlFor={`${titleId}-name`}
              className="mb-1.5 block text-sm font-medium text-ink"
            >
              Tool name
            </label>
            <input
              id={`${titleId}-name`}
              type="text"
              required
              autoFocus
              maxLength={120}
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Cordless hammer drill"
              className="min-h-11 w-full rounded-lg border border-line-strong bg-surface px-3.5 py-2 text-sm text-ink placeholder:text-ink-subtle"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor={`${titleId}-category`}
                className="mb-1.5 block text-sm font-medium text-ink"
              >
                Category
              </label>
              <select
                id={`${titleId}-category`}
                value={category}
                onChange={(event) =>
                  setCategory(event.target.value as ToolCategory)
                }
                className="min-h-11 w-full rounded-lg border border-line-strong bg-surface px-3 py-2 text-sm text-ink"
              >
                {TOOL_CATEGORIES.map((option) => (
                  <option key={option} value={option}>
                    {CATEGORY_LABELS[option]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor={`${titleId}-condition`}
                className="mb-1.5 block text-sm font-medium text-ink"
              >
                Condition
              </label>
              <select
                id={`${titleId}-condition`}
                value={condition}
                onChange={(event) =>
                  setCondition(event.target.value as ToolCondition)
                }
                className="min-h-11 w-full rounded-lg border border-line-strong bg-surface px-3 py-2 text-sm text-ink"
              >
                {TOOL_CONDITIONS.map((option) => (
                  <option key={option} value={option}>
                    {CONDITION_LABELS[option]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor={`${titleId}-description`}
              className="mb-1.5 block text-sm font-medium text-ink"
            >
              Description and pickup notes
            </label>
            <textarea
              id={`${titleId}-description`}
              required
              rows={3}
              maxLength={600}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="Included bits, batteries, cleaning expectations, or preferred pickup times."
              className="w-full rounded-lg border border-line-strong bg-surface px-3.5 py-2.5 text-sm leading-relaxed text-ink placeholder:text-ink-subtle"
            />
          </div>

          {mode === "edit" && (
            <div className="rounded-lg bg-surface-muted p-4">
              {isBorrowed ? (
                <p className="text-sm text-ink-muted">
                  This tool is currently borrowed. Availability resets to
                  available once the loan is marked returned.
                </p>
              ) : (
                <fieldset>
                  <legend className="text-sm font-medium text-ink">
                    Availability
                  </legend>
                  <div className="mt-2.5 flex flex-wrap gap-3">
                    {(["available", "maintenance"] as const).map((option) => {
                      const selected = status === option;
                      return (
                        <label
                          key={option}
                          className={`inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-lg border px-3.5 py-2 text-sm font-medium transition-colors duration-150 ${
                            selected
                              ? "border-pine bg-pine-soft text-pine"
                              : "border-line bg-surface text-ink-muted hover:text-ink"
                          }`}
                        >
                          <input
                            type="radio"
                            name={`${titleId}-status`}
                            value={option}
                            checked={selected}
                            onChange={() => setStatus(option)}
                            className="accent-pine"
                          />
                          <span>
                            {option === "available"
                              ? "Available"
                              : "Maintenance"}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </fieldset>
              )}
            </div>
          )}

          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="inline-flex min-h-11 items-center justify-center rounded-lg border border-line-strong bg-surface px-4 py-2 text-sm font-medium text-ink transition-colors duration-150 hover:bg-surface-muted disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex min-h-11 min-w-[140px] items-center justify-center rounded-lg bg-pine px-4 py-2 text-sm font-medium text-white transition-colors duration-150 hover:bg-pine-hover disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSubmitting
                ? mode === "edit"
                  ? "Saving…"
                  : "Listing…"
                : mode === "edit"
                  ? "Save changes"
                  : "Publish listing"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
