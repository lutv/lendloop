"use client";

import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { Bell, RotateCcw, Shield, ShieldCheck, Trash2 } from "lucide-react";
import { api } from "../../convex/_generated/api";
import type { Doc, Id } from "../../convex/_generated/dataModel";
import {
  CATEGORY_LABELS,
  formatDateRange,
  formatRelativeActivity,
  getErrorMessage,
  isReturnableLoanStatus,
  type AdminLoanItem,
  type ToolWithOwner,
} from "@/lib/constants";
import { StatusBadge, TrustedLenderBadge } from "./StatusBadge";

interface AdminPanelTabProps {
  onNotify: (kind: "success" | "error", message: string) => void;
}

export function AdminPanelTab({ onNotify }: AdminPanelTabProps) {
  const allLoans = useQuery(api.admin.getAllLoans, {});
  const allTools = useQuery(api.tools.listAllTools, {});
  const users = useQuery(api.admin.listUsers, {});

  const markAsReturned = useMutation(api.loans.markAsReturned);
  const deleteTool = useMutation(api.tools.deleteTool);
  const toggleTrustedLender = useMutation(api.admin.toggleTrustedLender);

  const [busyLoanId, setBusyLoanId] = useState<Id<"loans"> | null>(null);
  const [busyUserId, setBusyUserId] = useState<Id<"users"> | null>(null);
  const [confirmDeleteToolId, setConfirmDeleteToolId] =
    useState<Id<"tools"> | null>(null);
  const [deletingToolId, setDeletingToolId] = useState<Id<"tools"> | null>(
    null
  );

  const activeOrOverdueCount =
    allLoans?.filter((loan) => isReturnableLoanStatus(loan.status)).length ?? 0;
  const overdueCount =
    allLoans?.filter((loan) => loan.status === "overdue").length ?? 0;

  async function handleReturn(loan: AdminLoanItem) {
    setBusyLoanId(loan._id);
    try {
      await markAsReturned({ loanId: loan._id });
      onNotify("success", `Marked “${loan.toolName}” as returned.`);
    } catch (err) {
      onNotify(
        "error",
        getErrorMessage(err, `Could not mark “${loan.toolName}” as returned.`)
      );
    } finally {
      setBusyLoanId(null);
    }
  }

  async function handleDeleteTool(tool: ToolWithOwner) {
    setDeletingToolId(tool._id);
    try {
      await deleteTool({ toolId: tool._id });
      setConfirmDeleteToolId(null);
      onNotify("success", `Deleted “${tool.name}”.`);
    } catch (err) {
      onNotify(
        "error",
        getErrorMessage(err, `Could not delete “${tool.name}”.`)
      );
      setConfirmDeleteToolId(null);
    } finally {
      setDeletingToolId(null);
    }
  }

  async function handleToggleTrusted(user: Doc<"users">) {
    setBusyUserId(user._id);
    const nextValue = !user.isTrustedLender;
    try {
      await toggleTrustedLender({
        userId: user._id,
        isTrusted: nextValue,
      });
      onNotify(
        "success",
        nextValue
          ? `Granted Trusted Lender badge to ${user.name}.`
          : `Removed Trusted Lender badge from ${user.name}.`
      );
    } catch (err) {
      onNotify(
        "error",
        getErrorMessage(
          err,
          `Could not update Trusted Lender status for ${user.name}.`
        )
      );
    } finally {
      setBusyUserId(null);
    }
  }

  return (
    <div className="space-y-10">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-ink">
            Admin panel
          </h2>
          <p className="mt-1 text-sm text-ink-muted">
            Neighborhood-wide oversight for active loans, listings, and Trusted
            Lender badges.
          </p>
        </div>
        <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-stone-soft px-3 py-1 text-xs font-medium text-stone-ink">
          <Shield className="h-3.5 w-3.5" aria-hidden="true" />
          Verified admin access
        </span>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-line bg-surface p-4">
          <p className="text-xs text-ink-muted">Total loans</p>
          <p className="tabular-nums mt-1 text-2xl font-semibold text-ink">
            {allLoans === undefined ? "—" : allLoans.length}
          </p>
        </div>
        <div className="rounded-xl border border-line bg-surface p-4">
          <p className="text-xs text-ink-muted">Out right now</p>
          <p className="tabular-nums mt-1 text-2xl font-semibold text-ink">
            {allLoans === undefined ? "—" : activeOrOverdueCount}
          </p>
        </div>
        <div className="rounded-xl border border-line bg-surface p-4">
          <p className="text-xs text-ink-muted">Overdue</p>
          <p
            className={`tabular-nums mt-1 text-2xl font-semibold ${
              overdueCount > 0 ? "text-brick-ink" : "text-ink"
            }`}
          >
            {allLoans === undefined ? "—" : overdueCount}
          </p>
        </div>
        <div className="rounded-xl border border-line bg-surface p-4">
          <p className="text-xs text-ink-muted">Members</p>
          <p className="tabular-nums mt-1 text-2xl font-semibold text-ink">
            {users === undefined ? "—" : users.length}
          </p>
        </div>
      </div>

      <section className="space-y-4" aria-labelledby="admin-loans-heading">
        <h3
          id="admin-loans-heading"
          className="text-lg font-semibold tracking-tight text-ink"
        >
          All neighborhood loans
        </h3>

        {allLoans === undefined ? (
          <div className="h-32 rounded-xl border border-line bg-surface" />
        ) : allLoans.length === 0 ? (
          <div className="rounded-xl border border-line bg-surface px-6 py-10 text-sm text-ink-muted">
            No loans recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-line bg-surface">
            <table className="w-full min-w-[760px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-line bg-surface-muted/60 text-xs font-semibold text-ink-muted">
                  <th className="px-4 py-3">Tool</th>
                  <th className="px-4 py-3">Borrower</th>
                  <th className="px-4 py-3">Lender</th>
                  <th className="px-4 py-3">Dates</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Automation activity</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {allLoans.map((loan) => {
                  const activity = formatRelativeActivity(
                    loan.recentAutomationActivity,
                    loan.lastNotificationSentAt
                  );
                  const isBusy = busyLoanId === loan._id;
                  return (
                    <tr key={loan._id} className="align-top">
                      <td className="px-4 py-3.5 font-medium text-ink">
                        {loan.toolName}
                      </td>
                      <td className="px-4 py-3.5 text-ink-muted">
                        {loan.borrowerName}
                      </td>
                      <td className="px-4 py-3.5 text-ink-muted">
                        {loan.lenderName}
                      </td>
                      <td className="tabular-nums whitespace-nowrap px-4 py-3.5 text-ink-muted">
                        {formatDateRange(loan.startDate, loan.endDate)}
                      </td>
                      <td className="px-4 py-3.5">
                        <StatusBadge status={loan.status} />
                      </td>
                      <td className="max-w-[240px] px-4 py-3.5 text-xs text-ink-muted">
                        {activity.summary ? (
                          <span className="inline-flex items-start gap-1.5">
                            <Bell
                              className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-subtle"
                              aria-hidden="true"
                            />
                            <span>
                              {activity.summary}
                              {activity.relativeTime
                                ? ` (${activity.relativeTime})`
                                : ""}
                            </span>
                          </span>
                        ) : (
                          <span className="text-ink-subtle">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        {isReturnableLoanStatus(loan.status) ? (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleReturn(loan)}
                            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-line-strong bg-surface px-3 py-1.5 text-xs font-medium whitespace-nowrap text-ink transition-colors duration-150 hover:bg-surface-muted disabled:opacity-60"
                          >
                            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{isBusy ? "Saving…" : "Mark returned"}</span>
                          </button>
                        ) : (
                          <span className="text-xs text-ink-subtle">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="space-y-4" aria-labelledby="admin-tools-heading">
        <h3
          id="admin-tools-heading"
          className="text-lg font-semibold tracking-tight text-ink"
        >
          All listed tools
        </h3>

        {allTools === undefined ? (
          <div className="h-28 rounded-xl border border-line bg-surface" />
        ) : allTools.length === 0 ? (
          <div className="rounded-xl border border-line bg-surface px-6 py-10 text-sm text-ink-muted">
            No tools listed yet.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-line bg-surface">
            <table className="w-full min-w-[640px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-line bg-surface-muted/60 text-xs font-semibold text-ink-muted">
                  <th className="px-4 py-3">Tool</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Owner</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {allTools.map((tool) => {
                  const isConfirming = confirmDeleteToolId === tool._id;
                  const isDeleting = deletingToolId === tool._id;
                  return (
                    <tr key={tool._id}>
                      <td className="px-4 py-3.5 font-medium text-ink">
                        {tool.name}
                      </td>
                      <td className="px-4 py-3.5 text-ink-muted">
                        {CATEGORY_LABELS[tool.category] ?? tool.category}
                      </td>
                      <td className="px-4 py-3.5 text-ink-muted">
                        {tool.ownerName}
                      </td>
                      <td className="px-4 py-3.5">
                        <StatusBadge status={tool.status} />
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        {isConfirming ? (
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              disabled={isDeleting}
                              onClick={() => setConfirmDeleteToolId(null)}
                              className="inline-flex min-h-9 items-center rounded-lg border border-line-strong bg-surface px-2.5 py-1.5 text-xs font-medium text-ink hover:bg-surface-muted"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              disabled={isDeleting}
                              onClick={() => void handleDeleteTool(tool)}
                              className="inline-flex min-h-9 items-center rounded-lg bg-brick px-2.5 py-1.5 text-xs font-medium text-white hover:bg-brick-hover disabled:opacity-60"
                            >
                              {isDeleting ? "Deleting…" : "Confirm"}
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteToolId(tool._id)}
                            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-brick-ink transition-colors duration-150 hover:bg-brick-soft"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Delete</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="space-y-4" aria-labelledby="admin-users-heading">
        <h3
          id="admin-users-heading"
          className="text-lg font-semibold tracking-tight text-ink"
        >
          Neighborhood users
        </h3>

        {users === undefined ? (
          <div className="h-28 rounded-xl border border-line bg-surface" />
        ) : users.length === 0 ? (
          <div className="rounded-xl border border-line bg-surface px-6 py-10 text-sm text-ink-muted">
            No synced users yet.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-line bg-surface">
            <table className="w-full min-w-[640px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-line bg-surface-muted/60 text-xs font-semibold text-ink-muted">
                  <th className="px-4 py-3">Name</th>
                  <th className="px-4 py-3">Email</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Trust badge</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {users.map((user) => {
                  const isBusy = busyUserId === user._id;
                  return (
                    <tr key={user._id}>
                      <td className="px-4 py-3.5 font-medium text-ink">
                        {user.name}
                      </td>
                      <td className="px-4 py-3.5 text-ink-muted">
                        {user.email}
                      </td>
                      <td className="px-4 py-3.5">
                        <span className="inline-flex items-center rounded-full bg-surface-muted px-2.5 py-1 text-xs font-medium capitalize text-ink-muted">
                          {user.role}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        {user.isTrustedLender ? (
                          <TrustedLenderBadge />
                        ) : (
                          <span className="text-xs text-ink-subtle">
                            Standard
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleToggleTrusted(user)}
                          className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-60 ${
                            user.isTrustedLender
                              ? "border border-line-strong bg-surface text-ink hover:bg-surface-muted"
                              : "bg-ochre-bg text-ochre-ink hover:brightness-95"
                          }`}
                        >
                          <ShieldCheck
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                          <span>
                            {isBusy
                              ? "Updating…"
                              : user.isTrustedLender
                                ? "Revoke trusted"
                                : "Grant trusted"}
                          </span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
