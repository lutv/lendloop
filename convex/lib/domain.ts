export const TOOL_CATEGORIES = [
  "power tools",
  "garden",
  "kitchen",
  "camping",
  "hand tools",
  "other",
] as const;
export type ToolCategory = (typeof TOOL_CATEGORIES)[number];

export const TOOL_CONDITIONS = [
  "brand new",
  "like new",
  "good",
  "fair",
] as const;
export type ToolCondition = (typeof TOOL_CONDITIONS)[number];

export const TOOL_STATUSES = ["available", "borrowed", "maintenance"] as const;
export type ToolStatus = (typeof TOOL_STATUSES)[number];

export const LOAN_STATUSES = [
  "pending",
  "approved",
  "declined",
  "active",
  "returned",
  "overdue",
] as const;
export type LoanStatus = (typeof LOAN_STATUSES)[number];

export const ACTIVE_LOAN_STATUSES = ["approved", "active", "overdue"] as const;
export type ActiveLoanStatus = (typeof ACTIVE_LOAN_STATUSES)[number];

export type UserRole = "user" | "admin";

export function isActiveLoanStatus(status: LoanStatus): status is ActiveLoanStatus {
  return status === "approved" || status === "active" || status === "overdue";
}

// RBAC helpers

export function isAdmin({ actorRole }: { actorRole: UserRole | null | undefined }): boolean {
  return actorRole === "admin";
}

export function canDeleteTool({
  actorClerkId,
  actorRole,
  ownerClerkId,
}: {
  actorClerkId: string;
  actorRole: UserRole | null | undefined;
  ownerClerkId: string;
}): boolean {
  return (actorClerkId.length > 0 && actorClerkId === ownerClerkId) || isAdmin({ actorRole });
}

export function canUpdateTool({
  actorClerkId,
  ownerClerkId,
}: {
  actorClerkId: string;
  ownerClerkId: string;
}): boolean {
  return actorClerkId.length > 0 && actorClerkId === ownerClerkId;
}

export function canDecideLoan({
  actorClerkId,
  lenderClerkId,
}: {
  actorClerkId: string;
  lenderClerkId: string;
}): boolean {
  return actorClerkId.length > 0 && actorClerkId === lenderClerkId;
}

export function canMarkLoanReturned({
  actorClerkId,
  actorRole,
  lenderClerkId,
}: {
  actorClerkId: string;
  actorRole: UserRole | null | undefined;
  lenderClerkId: string;
}): boolean {
  return (actorClerkId.length > 0 && actorClerkId === lenderClerkId) || isAdmin({ actorRole });
}

/**
 * Resolve a user's synced role solely from trusted server-side inputs:
 * - A verified JWT claim equal to "admin", OR
 * - Explicit membership of `clerkId` in the comma-separated `adminAllowlistEnv`.
 * Client-supplied roles are never accepted.
 */
export function resolveSyncedRole({
  clerkId,
  claimRole,
  adminAllowlistEnv,
}: {
  clerkId: string;
  claimRole?: unknown;
  adminAllowlistEnv?: string;
}): UserRole {
  if (claimRole === "admin") {
    return "admin";
  }
  if (clerkId.length > 0 && adminAllowlistEnv) {
    const allowlist = adminAllowlistEnv
      .split(",")
      .map((entry) => entry.trim())
      .filter((entry) => entry.length > 0);
    if (allowlist.includes(clerkId)) {
      return "admin";
    }
  }
  return "user";
}

// Date & overlap helpers

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function getUtcTodayIso(nowMs: number = Date.now()): string {
  return new Date(nowMs).toISOString().slice(0, 10);
}

export function isValidIsoDate(dateStr: string): boolean {
  const match = ISO_DATE_RE.exec(dateStr);
  if (!match) {
    return false;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

export function validateBorrowDates(
  startDate: string,
  endDate: string,
  todayIso: string
): { ok: true } | { ok: false; error: string } {
  if (!isValidIsoDate(todayIso)) {
    return { ok: false, error: "Invalid reference date" };
  }
  if (!isValidIsoDate(startDate)) {
    return { ok: false, error: "Start date must be a valid YYYY-MM-DD calendar date" };
  }
  if (!isValidIsoDate(endDate)) {
    return { ok: false, error: "End date must be a valid YYYY-MM-DD calendar date" };
  }
  if (startDate < todayIso) {
    return { ok: false, error: "Start date cannot be in the past" };
  }
  if (startDate > endDate) {
    return { ok: false, error: "End date must be on or after the start date" };
  }
  return { ok: true };
}

export function doDateRangesOverlap(
  aStart: string,
  aEnd: string,
  bStart: string,
  bEnd: string
): boolean {
  return aStart <= bEnd && bStart <= aEnd;
}

export function hasOverlappingLoan(
  existingLoans: ReadonlyArray<{
    _id?: string;
    status: LoanStatus;
    startDate: string;
    endDate: string;
  }>,
  startDate: string,
  endDate: string,
  excludeLoanId?: string
): boolean {
  return existingLoans.some((loan) => {
    if (excludeLoanId !== undefined && loan._id === excludeLoanId) {
      return false;
    }
    if (!isActiveLoanStatus(loan.status)) {
      return false;
    }
    return doDateRangesOverlap(loan.startDate, loan.endDate, startDate, endDate);
  });
}

// State machine guards

export function canTransitionLoanDecision(
  currentStatus: LoanStatus,
  nextStatus: "approved" | "declined"
): boolean {
  return currentStatus === "pending" && (nextStatus === "approved" || nextStatus === "declined");
}

export function canMarkReturned(currentStatus: LoanStatus): boolean {
  return isActiveLoanStatus(currentStatus);
}

export function isOverdueLoan(
  loan: { status: LoanStatus; endDate: string },
  todayIso: string
): boolean {
  return isActiveLoanStatus(loan.status) && isValidIsoDate(loan.endDate) && loan.endDate < todayIso;
}

// Idempotency helpers

export function buildOverdueIdempotencyKey(loanId: string, dateIso: string): string {
  return `overdue-${loanId}-${dateIso}`;
}

export function isDuplicateIdempotencyKey(
  existingKeys: ReadonlySet<string>,
  key: string
): boolean {
  return existingKeys.has(key);
}
