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
        "surface-card rounded-xl p-5",
        interactive && "surface-card-interactive",
        className
      )}
      {...props}
    />
  );
}

const STATUS_STYLES: Record<TaskStatus, { label: string; classes: string }> = {
  pending: {
    label: "Pending",
    classes: "bg-amber-500/10 text-amber-600 dark:text-amber-300 border-amber-500/25",
  },
  in_progress: {
    label: "In Progress",
    classes: "bg-indigo-500/10 text-indigo-600 dark:text-indigo-300 border-indigo-500/25",
  },
  completed: {
    label: "Completed",
    classes: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-300 border-emerald-500/25",
  },
};

export function StatusBadge({ status }: { status: TaskStatus }) {
  const cfg = STATUS_STYLES[status];
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium",
        cfg.classes
      )}
    >
      {cfg.label}
    </span>
  );
}
