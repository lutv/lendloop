import { ShieldCheck } from "lucide-react";
import {
  LOAN_STATUS_LABELS,
  TOOL_STATUS_LABELS,
  type LoanStatus,
  type ToolStatus,
} from "@/lib/constants";

type StatusValue = ToolStatus | LoanStatus;

const STATUS_STYLES: Record<StatusValue, { badge: string; dot: string }> = {
  available: {
    badge: "bg-pine-soft text-pine",
    dot: "bg-pine",
  },
  returned: {
    badge: "bg-stone-soft text-stone-ink",
    dot: "bg-stone-ink",
  },
  maintenance: {
    badge: "bg-stone-soft text-stone-ink",
    dot: "bg-ink-subtle",
  },
  borrowed: {
    badge: "bg-slate-soft text-slate-ink",
    dot: "bg-slate-ink",
  },
  active: {
    badge: "bg-slate-soft text-slate-ink",
    dot: "bg-slate-ink",
  },
  approved: {
    badge: "bg-pine-soft text-pine",
    dot: "bg-pine",
  },
  pending: {
    badge: "bg-ochre-bg text-ochre-ink",
    dot: "bg-ochre-ink",
  },
  overdue: {
    badge: "bg-brick-soft text-brick-ink",
    dot: "bg-brick",
  },
  declined: {
    badge: "bg-brick-soft text-brick-ink",
    dot: "bg-brick",
  },
};

function isToolStatus(status: StatusValue): status is ToolStatus {
  return (
    status === "available" || status === "borrowed" || status === "maintenance"
  );
}

export function StatusBadge({ status }: { status: StatusValue }) {
  const styles = STATUS_STYLES[status];
  const label = isToolStatus(status)
    ? TOOL_STATUS_LABELS[status]
    : LOAN_STATUS_LABELS[status];

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium whitespace-nowrap ${styles.badge}`}
    >
      <span
        className={`h-1.5 w-1.5 shrink-0 rounded-full ${styles.dot}`}
        aria-hidden="true"
      />
      {label}
    </span>
  );
}

export function TrustedLenderBadge() {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-ochre-bg px-2.5 py-1 text-xs font-medium whitespace-nowrap text-ochre-ink">
      <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      Trusted Lender
    </span>
  );
}
