"use client";

import { useEffect, useId, useState, type FormEvent } from "react";
import { useMutation } from "convex/react";
import { AlertCircle, Calendar, X } from "lucide-react";
import { api } from "../../convex/_generated/api";
import {
  CATEGORY_LABELS,
  CONDITION_LABELS,
  formatTodayIso,
  getErrorMessage,
  type ToolWithOwner,
} from "@/lib/constants";
import { TrustedLenderBadge } from "./StatusBadge";

interface BorrowRequestModalProps {
  tool: ToolWithOwner;
  onClose: () => void;
  onSuccess: (message: string) => void;
}

export function BorrowRequestModal({
  tool,
  onClose,
  onSuccess,
}: BorrowRequestModalProps) {
  const createBorrowRequest = useMutation(api.loans.createBorrowRequest);
  const titleId = useId();
  const today = formatTodayIso();

  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(today);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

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

    if (!startDate || !endDate) {
      setError("Choose both a start date and a return date.");
      return;
    }

    if (startDate < today) {
      setError("Start date cannot be earlier than today.");
      return;
    }

    if (endDate < startDate) {
      setError("Return date must be on or after the start date.");
      return;
    }

    setIsSubmitting(true);
    try {
      await createBorrowRequest({
        toolId: tool._id,
        startDate,
        endDate,
      });
      onSuccess(`Borrow request sent for “${tool.name}”.`);
      onClose();
    } catch (err) {
      setError(getErrorMessage(err, "Could not send this borrow request."));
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
        className="w-full max-w-md rounded-xl border border-line bg-surface p-6 shadow-lg"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id={titleId}
              className="text-lg font-semibold tracking-tight text-ink"
            >
              Request to borrow
            </h2>
            <p className="mt-1 text-sm text-ink-muted">{tool.name}</p>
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

        <div className="mt-4 rounded-lg bg-surface-muted p-4 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-medium text-ink">
              Lent by {tool.ownerName}
            </span>
            {tool.isTrustedLender && <TrustedLenderBadge />}
          </div>
          <p className="mt-1.5 text-ink-muted">
            {CATEGORY_LABELS[tool.category] ?? tool.category},{" "}
            {(CONDITION_LABELS[tool.condition] ?? tool.condition).toLowerCase()}{" "}
            condition
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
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

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor={`${titleId}-start`}
                className="mb-1.5 flex items-center gap-1.5 text-sm font-medium text-ink"
              >
                <Calendar className="h-4 w-4 text-ink-muted" aria-hidden="true" />
                <span>Start date</span>
              </label>
              <input
                id={`${titleId}-start`}
                type="date"
                required
                min={today}
                value={startDate}
                onChange={(event) => {
                  const nextStart = event.target.value;
                  setStartDate(nextStart);
                  if (endDate && endDate < nextStart) {
                    setEndDate(nextStart);
                  }
                }}
                className="tabular-nums min-h-11 w-full rounded-lg border border-line-strong bg-surface px-3 py-2 text-sm text-ink"
              />
            </div>

            <div>
              <label
                htmlFor={`${titleId}-end`}
                className="mb-1.5 flex items-center gap-1.5 text-sm font-medium text-ink"
              >
                <Calendar className="h-4 w-4 text-ink-muted" aria-hidden="true" />
                <span>Return date</span>
              </label>
              <input
                id={`${titleId}-end`}
                type="date"
                required
                min={startDate || today}
                value={endDate}
                onChange={(event) => setEndDate(event.target.value)}
                className="tabular-nums min-h-11 w-full rounded-lg border border-line-strong bg-surface px-3 py-2 text-sm text-ink"
              />
            </div>
          </div>

          <p className="text-xs leading-relaxed text-ink-muted">
            The tool stays available on the board until the lender approves your
            request.
          </p>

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
              className="inline-flex min-h-11 min-w-[148px] items-center justify-center rounded-lg bg-pine px-4 py-2 text-sm font-medium text-white transition-colors duration-150 hover:bg-pine-hover disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSubmitting ? "Sending request…" : "Send request"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
