"use client";

import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { Bell, Calendar, Check, RotateCcw, Users, X } from "lucide-react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import {
  formatDateRange,
  formatRelativeActivity,
  getErrorMessage,
  isReturnableLoanStatus,
  type IncomingRequestItem,
} from "@/lib/constants";
import { StatusBadge } from "./StatusBadge";

interface IncomingRequestsTabProps {
  onNotify: (kind: "success" | "error", message: string) => void;
}

export function IncomingRequestsTab({ onNotify }: IncomingRequestsTabProps) {
  const requests = useQuery(api.loans.getIncomingRequests, {});
  const updateRequestStatus = useMutation(api.loans.updateRequestStatus);
  const markAsReturned = useMutation(api.loans.markAsReturned);

  const [busyLoanId, setBusyLoanId] = useState<Id<"loans"> | null>(null);

  async function handleDecision(
    loan: IncomingRequestItem,
    status: "approved" | "declined"
  ) {
    setBusyLoanId(loan._id);
    try {
      await updateRequestStatus({ loanId: loan._id, status });
      onNotify(
        "success",
        status === "approved"
          ? `Approved ${loan.borrowerName}’s request for “${loan.toolName}”.`
          : `Declined ${loan.borrowerName}’s request for “${loan.toolName}”.`
      );
    } catch (err) {
      onNotify(
        "error",
        getErrorMessage(err, `Could not update request for “${loan.toolName}”.`)
      );
    } finally {
      setBusyLoanId(null);
    }
  }

  async function handleMarkReturned(loan: IncomingRequestItem) {
    setBusyLoanId(loan._id);
    try {
      await markAsReturned({ loanId: loan._id });
      onNotify(
        "success",
        `Marked “${loan.toolName}” as returned. It is available again.`
      );
    } catch (err) {
      onNotify(
        "error",
        getErrorMessage(err, `Could not mark “${loan.toolName}” as returned.`)
      );
    } finally {
      setBusyLoanId(null);
    }
  }

  return (
    <section className="space-y-6" aria-labelledby="incoming-requests-heading">
      <div>
        <h2
          id="incoming-requests-heading"
          className="text-xl font-semibold tracking-tight text-ink"
        >
          Incoming requests
        </h2>
        <p className="mt-1 text-sm text-ink-muted">
          Review requests from neighbors for your listed tools and mark active
          loans as returned once items are back on your shelf.
        </p>
      </div>

      {requests === undefined ? (
        <div className="space-y-3" aria-label="Loading incoming requests">
          {Array.from({ length: 3 }).map((_, index) => (
            <div
              key={index}
              className="rounded-xl border border-line bg-surface p-5"
            >
              <div className="h-5 w-1/3 rounded bg-surface-muted" />
              <div className="mt-3 h-4 w-1/2 rounded bg-surface-muted" />
            </div>
          ))}
        </div>
      ) : requests.length === 0 ? (
        <div className="rounded-xl border border-line bg-surface px-6 py-14 text-center">
          <Users
            className="mx-auto h-9 w-9 text-ink-subtle"
            aria-hidden="true"
          />
          <h3 className="mt-4 text-base font-semibold text-ink">
            No incoming requests
          </h3>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-ink-muted">
            Borrow requests from neighbors for your listed tools will show up
            here for approval.
          </p>
        </div>
      ) : (
        <ul className="space-y-3">
          {requests.map((request) => {
            const isBusy = busyLoanId === request._id;
            const activity = formatRelativeActivity(
              request.recentAutomationActivity,
              request.lastNotificationSentAt
            );

            return (
              <li
                key={request._id}
                className="rounded-xl border border-line bg-surface p-5"
              >
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <h3 className="text-base font-semibold text-ink">
                        {request.toolName}
                      </h3>
                      <StatusBadge status={request.status} />
                    </div>
                    <p className="text-sm text-ink-muted">
                      Requested by{" "}
                      <span className="font-medium text-ink">
                        {request.borrowerName}
                      </span>
                      {request.borrowerEmail && (
                        <>
                          {" "}
                          <span className="text-ink-subtle">
                            ({request.borrowerEmail})
                          </span>
                        </>
                      )}
                    </p>
                    <p className="tabular-nums flex items-center gap-1.5 text-sm text-ink-muted">
                      <Calendar
                        className="h-4 w-4 shrink-0 text-ink-subtle"
                        aria-hidden="true"
                      />
                      <span>
                        {formatDateRange(request.startDate, request.endDate)}
                      </span>
                    </p>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    {request.status === "pending" && (
                      <>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleDecision(request, "approved")}
                          className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-pine px-3.5 py-2 text-sm font-medium text-white transition-colors duration-150 hover:bg-pine-hover disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          <Check className="h-4 w-4" aria-hidden="true" />
                          <span>{isBusy ? "Updating…" : "Approve"}</span>
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleDecision(request, "declined")}
                          className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-line-strong bg-surface px-3.5 py-2 text-sm font-medium text-brick-ink transition-colors duration-150 hover:bg-brick-soft disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          <X className="h-4 w-4" aria-hidden="true" />
                          <span>Decline</span>
                        </button>
                      </>
                    )}

                    {isReturnableLoanStatus(request.status) && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleMarkReturned(request)}
                        className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-line-strong bg-surface px-3.5 py-2 text-sm font-medium text-ink transition-colors duration-150 hover:bg-surface-muted disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        <RotateCcw className="h-4 w-4" aria-hidden="true" />
                        <span>{isBusy ? "Saving…" : "Mark as returned"}</span>
                      </button>
                    )}
                  </div>
                </div>

                {activity.summary && (
                  <div className="mt-4 flex flex-wrap items-center gap-2 rounded-lg bg-surface-muted px-3.5 py-2.5 text-xs text-ink-muted">
                    <Bell
                      className="h-3.5 w-3.5 shrink-0 text-ink-subtle"
                      aria-hidden="true"
                    />
                    <span className="font-medium text-ink">
                      {activity.summary}
                    </span>
                    {activity.relativeTime && (
                      <span className="text-ink-subtle">
                        ({activity.relativeTime})
                      </span>
                    )}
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
