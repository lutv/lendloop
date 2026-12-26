import { format, formatDistanceToNow, isValid, parseISO } from "date-fns";
import type { Doc, Id } from "../../convex/_generated/dataModel";

export const TOOL_CATEGORIES = [
  "power tools",
  "garden",
  "kitchen",
  "camping",
  "hand tools",
  "other",
] as const;

export type ToolCategory = (typeof TOOL_CATEGORIES)[number];

export const CATEGORY_LABELS: Record<ToolCategory, string> = {
  "power tools": "Power tools",
  garden: "Garden",
  kitchen: "Kitchen",
  camping: "Camping",
  "hand tools": "Hand tools",
  other: "Other",
};

export const TOOL_CONDITIONS = [
  "brand new",
  "like new",
  "good",
  "fair",
] as const;

export type ToolCondition = (typeof TOOL_CONDITIONS)[number];

export const CONDITION_LABELS: Record<ToolCondition, string> = {
  "brand new": "Brand new",
  "like new": "Like new",
  good: "Good",
  fair: "Fair",
};

export type ToolStatus = Doc<"tools">["status"];
export type LoanStatus = Doc<"loans">["status"];
export type UserRole = Doc<"users">["role"];

export interface PublicTool {
  _id: Id<"tools">;
  name: string;
  category: ToolCategory;
}

export interface ToolWithOwner extends Doc<"tools"> {
  ownerName: string;
  isTrustedLender: boolean;
}

export interface MyRequestItem extends Doc<"loans"> {
  toolName: string;
  category: ToolCategory;
  lenderName: string;
}

export interface IncomingRequestItem extends Doc<"loans"> {
  toolName: string;
  borrowerName: string;
  borrowerEmail: string;
}

export interface AdminLoanItem extends Doc<"loans"> {
  toolName: string;
  borrowerName: string;
  lenderName: string;
}

export const TOOL_STATUS_LABELS: Record<ToolStatus, string> = {
  available: "Available",
  borrowed: "Borrowed",
  maintenance: "Maintenance",
};

export const LOAN_STATUS_LABELS: Record<LoanStatus, string> = {
  pending: "Pending",
  approved: "Approved",
  declined: "Declined",
  active: "Active",
  returned: "Returned",
  overdue: "Overdue",
};

export function isReturnableLoanStatus(status: LoanStatus): boolean {
  return status === "approved" || status === "active" || status === "overdue";
}

export function isValidHttpUrl(value: string | undefined): value is string {
  if (!value) return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export function formatTodayIso(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function formatDateLabel(isoDate: string): string {
  const parsed = parseISO(isoDate);
  if (!isValid(parsed)) {
    return isoDate;
  }
  return format(parsed, "MMM d, yyyy");
}

export function formatDateRange(startDate: string, endDate: string): string {
  return `${formatDateLabel(startDate)} – ${formatDateLabel(endDate)}`;
}

export function formatRelativeActivity(
  activity?: string,
  lastNotificationSentAt?: number
): { summary: string | null; relativeTime: string | null } {
  let relativeTime: string | null = null;
  if (typeof lastNotificationSentAt === "number" && Number.isFinite(lastNotificationSentAt)) {
    const date = new Date(lastNotificationSentAt);
    if (isValid(date)) {
      relativeTime = formatDistanceToNow(date, { addSuffix: true });
    }
  }

  const trimmed = activity?.trim() ?? "";
  if (!trimmed && !relativeTime) {
    return { summary: null, relativeTime: null };
  }

  return {
    summary: trimmed || "Notification sent",
    relativeTime,
  };
}

export function getErrorMessage(
  error: unknown,
  fallback = "Something went wrong. Please try again."
): string {
  const raw =
    error instanceof Error
      ? error.message
      : typeof error === "string"
        ? error
        : "";

  if (!raw) return fallback;

  // Convex wraps thrown handler errors with request metadata and stack hints.
  const uncaughtMatch = raw.match(/Uncaught Error:\s*([\s\S]*?)(?:\n\s*at\s|$)/);
  if (uncaughtMatch?.[1]) {
    const cleaned = uncaughtMatch[1].trim();
    if (cleaned) return cleaned;
  }

  const serverErrorMatch = raw.match(/Server Error\s+([\s\S]*?)(?:\n\s*at\s|$)/);
  if (serverErrorMatch?.[1]) {
    const cleaned = serverErrorMatch[1].trim();
    if (cleaned) return cleaned;
  }

  return raw.trim() || fallback;
}
