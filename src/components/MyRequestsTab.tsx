"use client";

import { useQuery } from "convex/react";
import { Bell, Calendar, Inbox } from "lucide-react";
import { api } from "../../convex/_generated/api";
import {
  CATEGORY_LABELS,
  formatDateRange,
  formatRelativeActivity,
} from "@/lib/constants";
import { StatusBadge } from "./StatusBadge";

export function MyRequestsTab() {
  const requests = useQuery(api.loans.getMyRequests, {});

  return (
    <section className="space-y-6" aria-labelledby="my-requests-heading">
      <div>
        <h2
          id="my-requests-heading"
          className="text-xl font-semibold tracking-tight text-ink"
        >
          My requests
        </h2>
        <p className="mt-1 text-sm text-ink-muted">
          Track tools you have asked to borrow and any automated reminder
          activity.
        </p>
      </div>

      {requests === undefined ? (
        <div className="space-y-3" aria-label="Loading your borrow requests">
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
          <Inbox
            className="mx-auto h-9 w-9 text-ink-subtle"
            aria-hidden="true"
          />
          <h3 className="mt-4 text-base font-semibold text-ink">
            No borrow requests yet
          </h3>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-ink-muted">
            When you ask to borrow a neighbor’s tool, its approval status and
            due dates will appear here.
          </p>
        </div>
      ) : (
        <ul className="space-y-3">
          {requests.map((request) => {
            const activity = formatRelativeActivity(
              request.recentAutomationActivity,
              request.lastNotificationSentAt
            );

            return (
              <li
                key={request._id}
                className="rounded-xl border border-line bg-surface p-5"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 space-y-1.5">
                    <h3 className="text-base font-semibold text-ink">
                      {request.toolName}
                    </h3>
                    <p className="text-sm text-ink-muted">
                      {CATEGORY_LABELS[request.category] ?? request.category},
                      lent by{" "}
                      <span className="font-medium text-ink">
                        {request.lenderName}
                      </span>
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

                  <StatusBadge status={request.status} />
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
