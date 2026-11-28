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
        "obsidian-card rounded-xl p-5",
        interactive && "obsidian-card-interactive",
        className
      )}
      {...props}
    />
  );
}

const STATUS_STYLES: Record<TaskStatus, { label: string; dot: string; classes: string }> = {
  pending: {
    label: "Pending",
    dot: "bg-amber-400",
    classes: "bg-amber-500/10 text-amber-300 border-amber-500/20",
  },
  in_progress: {
    label: "In Progress",
    dot: "bg-sky-400",
    classes: "bg-sky-500/10 text-sky-300 border-sky-500/20",
  },
  completed: {
    label: "Completed",
    dot: "bg-emerald-400",
    classes: "bg-emerald-500/10 text-emerald-300 border-emerald-500/20",
  },
};

export function StatusBadge({ status }: { status: TaskStatus }) {
  const cfg = STATUS_STYLES[status];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium",
        cfg.classes
      )}
    >
      <span className={cn("h-1.5 w-1.5 rounded-full", cfg.dot)} />
      {cfg.label}
    </span>
  );
}
