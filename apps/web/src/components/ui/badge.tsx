import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

type BadgeTone = "violet" | "green" | "amber" | "rose" | "slate";

const toneClasses: Record<BadgeTone, string> = {
  violet: "bg-violet-100 text-violet-800",
  green: "bg-emerald-100 text-emerald-800",
  amber: "bg-amber-100 text-amber-800",
  rose: "bg-rose-100 text-rose-800",
  slate: "bg-slate-100 text-slate-700",
};

export function Badge({
  children,
  tone = "slate",
  className,
}: {
  children: ReactNode;
  tone?: BadgeTone;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium",
        toneClasses[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function statusTone(status: string): BadgeTone {
  switch (status) {
    case "ACTIVE":
    case "APPROVED":
    case "VOTING_OPEN":
    case "NOMINATIONS_OPEN":
    case "FINALIZED":
      return "green";
    case "PENDING":
    case "INVITED":
    case "NOMINATIONS_CLOSED":
      return "amber";
    case "REJECTED":
    case "SUSPENDED":
    case "VOTING_CLOSED":
    case "CANCELLED":
      return "rose";
    case "DRAFT":
    case "WITHDRAWN":
    case "LEFT":
    default:
      return "slate";
  }
}
