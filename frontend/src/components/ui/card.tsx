import * as React from "react";
import { cn } from "@/lib/utils";
import type { TaskStatus } from "@/types/api";

export function Card({
  className,
  interactive = false,
  ...props
}: React.HTMLAttributes<HTMLDivElement> & { interactive?: boolean }) {
  return (
    <div
      className={cn(
        "card-3d rounded-2xl p-5",
        interactive && "card-3d-interactive",
        className
      )}
      {...props}
    />
  );
}

const STATUS_STYLES: Record<TaskStatus, { label: string; classes: string }> = {
  pending: {
    label: "Pending",
    classes: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  },
  in_progress: {
    label: "In Progress",
    classes: "bg-indigo-500/15 text-indigo-300 border-indigo-500/30",
  },
  completed: {
    label: "Completed",
    classes: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  },
};

export function StatusBadge({ status }: { status: TaskStatus }) {
  const cfg = STATUS_STYLES[status];
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium",
        cfg.classes
      )}
    >
      {cfg.label}
    </span>
  );
}
