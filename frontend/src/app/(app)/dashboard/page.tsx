"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Calendar, CheckCircle2, Clock, Layers, ListTodo } from "lucide-react";
import SplitText from "@/components/SplitText";
import { Card, StatusBadge } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useCurrentUser } from "@/hooks/use-auth";
import { apiFetch } from "@/lib/api-client";
import {
  formatHumanDuration,
  formatTimestampInTz,
  getTodayInTz,
} from "@/lib/utils";
import type { DailySummaryOut } from "@/types/api";

const SEGMENT_COLORS = [
  "bg-indigo-500",
  "bg-emerald-500",
  "bg-amber-500",
  "bg-sky-500",
  "bg-violet-500",
] as const;

export default function DashboardPage() {
  const { data: user } = useCurrentUser();
  const defaultDate = getTodayInTz(user?.timezone ?? "UTC");
  const [selectedDate, setSelectedDate] = useState<string>(defaultDate);

  const summaryQuery = useQuery({
    queryKey: ["summaries", "daily", selectedDate],
    queryFn: () =>
      apiFetch<DailySummaryOut>(
        `/summaries/daily?date=${encodeURIComponent(selectedDate)}`
      ),
    enabled: Boolean(user),
  });

  const summary = summaryQuery.data;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <SplitText
            text="Daily Summary"
            tag="h1"
            className="text-2xl font-semibold tracking-tight text-[var(--foreground)]"
            splitType="words"
            delay={35}
            duration={0.45}
            textAlign="left"
            trigger="mount"
          />
          <p className="text-sm text-[var(--muted-foreground)]">
            Timezone:{" "}
            <span className="font-mono text-xs font-medium text-[var(--foreground)]">
              {summary?.timezone ?? user?.timezone ?? "UTC"}
            </span>
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Calendar className="h-4 w-4 text-[var(--muted-foreground)]" />
          <label htmlFor="summary-date" className="sr-only">
            Select summary date
          </label>
          <Input
            id="summary-date"
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="w-auto font-mono text-xs"
          />
        </div>
      </div>

      {summaryQuery.isLoading && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, idx) => (
            <Card key={idx} className="h-28 animate-pulse bg-[var(--muted)]" />
          ))}
        </div>
      )}

      {summaryQuery.isError && (
        <Card className="border-rose-500/40 bg-rose-500/10 text-sm text-rose-600 dark:text-rose-300">
          Failed to load daily summary. Please try again.
        </Card>
      )}

      {summary && (
        <>
          {/* KPI Cards */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card interactive className="animate-stagger-in" style={{ animationDelay: "0ms" }}>
              <div className="flex items-center justify-between text-[var(--muted-foreground)]">
                <span className="text-xs font-medium uppercase tracking-wider">
                  Total Tracked
                </span>
                <Clock className="h-4 w-4 text-[var(--primary)]" />
              </div>
              <p className="mt-3 font-mono text-2xl font-bold tabular-nums text-[var(--foreground)]">
                {formatHumanDuration(summary.total_tracked_seconds)}
              </p>
            </Card>

            <Card interactive className="animate-stagger-in" style={{ animationDelay: "50ms" }}>
              <div className="flex items-center justify-between text-[var(--muted-foreground)]">
                <span className="text-xs font-medium uppercase tracking-wider">
                  Tasks Worked
                </span>
                <Layers className="h-4 w-4 text-emerald-500" />
              </div>
              <p className="mt-3 font-mono text-2xl font-bold tabular-nums text-[var(--foreground)]">
                {summary.distinct_tasks_worked_count}
              </p>
            </Card>

            <Card interactive className="animate-stagger-in" style={{ animationDelay: "100ms" }}>
              <div className="flex items-center justify-between text-[var(--muted-foreground)]">
                <span className="text-xs font-medium uppercase tracking-wider">
                  Active / Pending
                </span>
                <ListTodo className="h-4 w-4 text-amber-500" />
              </div>
              <p className="mt-3 font-mono text-2xl font-bold tabular-nums text-[var(--foreground)]">
                {summary.task_counts.in_progress}{" "}
                <span className="text-sm font-normal text-[var(--muted-foreground)]">
                  / {summary.task_counts.pending}
                </span>
              </p>
            </Card>

            <Card interactive className="animate-stagger-in" style={{ animationDelay: "150ms" }}>
              <div className="flex items-center justify-between text-[var(--muted-foreground)]">
                <span className="text-xs font-medium uppercase tracking-wider">
                  Completed Tasks
                </span>
                <CheckCircle2 className="h-4 w-4 text-emerald-500" />
              </div>
              <p className="mt-3 font-mono text-2xl font-bold tabular-nums text-[var(--foreground)]">
                {summary.task_counts.completed}
              </p>
            </Card>
          </div>

          {/* Time Distribution Bar (100% real data from per_task_breakdown) */}
          {summary.total_tracked_seconds > 0 &&
            summary.per_task_breakdown.length > 0 && (
              <Card className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
                    Time Distribution ({summary.date})
                  </h2>
                  <span className="font-mono text-xs tabular-nums text-[var(--muted-foreground)]">
                    {formatHumanDuration(summary.total_tracked_seconds)} total
                  </span>
                </div>
                <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-[var(--muted)]">
                  {summary.per_task_breakdown.map((item, idx) => {
                    const pct = Math.max(
                      2,
                      Math.round(
                        (item.tracked_seconds_today /
                          summary.total_tracked_seconds) *
                          100
                      )
                    );
                    return (
                      <div
                        key={item.task_id}
                        title={`${item.title}: ${formatHumanDuration(item.tracked_seconds_today)} (${pct}%)`}
                        style={{ width: `${pct}%` }}
                        className={`${SEGMENT_COLORS[idx % SEGMENT_COLORS.length]} transition-all duration-300`}
                      />
                    );
                  })}
                </div>
                <div className="flex flex-wrap gap-x-4 gap-y-1.5 pt-1">
                  {summary.per_task_breakdown.map((item, idx) => (
                    <div
                      key={item.task_id}
                      className="flex items-center gap-1.5 text-xs text-[var(--muted-foreground)]"
                    >
                      <span
                        className={`h-2 w-2 rounded-full ${SEGMENT_COLORS[idx % SEGMENT_COLORS.length]}`}
                      />
                      <span className="truncate max-w-[180px] text-[var(--foreground)]">
                        {item.title}
                      </span>
                      <span className="font-mono tabular-nums">
                        {Math.round(
                          (item.tracked_seconds_today /
                            summary.total_tracked_seconds) *
                            100
                        )}
                        %
                      </span>
                    </div>
                  ))}
                </div>
              </Card>
            )}

          <div className="grid gap-6 lg:grid-cols-2">
            {/* Per-task Breakdown */}
            <Card>
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
                Per-Task Breakdown
              </h2>
              {summary.per_task_breakdown.length === 0 ? (
                <p className="mt-4 text-sm text-[var(--muted-foreground)]">
                  No time tracked on {summary.date}. Start a timer on any task to
                  see your breakdown here.
                </p>
              ) : (
                <ul className="mt-4 space-y-2.5">
                  {summary.per_task_breakdown.map((item) => (
                    <li
                      key={item.task_id}
                      className="flex items-center justify-between gap-3 rounded-lg border border-[var(--border)] bg-[var(--muted)]/50 px-3.5 py-2.5"
                    >
                      <div className="min-w-0">
                        {item.task_deleted ? (
                          <span className="truncate text-sm font-medium text-[var(--muted-foreground)] line-through">
                            {item.title}
                          </span>
                        ) : (
                          <Link
                            href={`/tasks/${item.task_id}`}
                            className="truncate text-sm font-medium text-[var(--foreground)] hover:text-[var(--primary)]"
                          >
                            {item.title}
                          </Link>
                        )}
                        <div className="mt-1 flex items-center gap-2">
                          <StatusBadge status={item.status} />
                          {item.task_deleted && (
                            <span className="text-xs text-[var(--muted-foreground)]">
                              Archived
                            </span>
                          )}
                        </div>
                      </div>
                      <span className="shrink-0 font-mono text-sm font-semibold tabular-nums text-[var(--primary)]">
                        {formatHumanDuration(item.tracked_seconds_today)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            {/* Recent Activity */}
            <Card>
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
                Recent Activity
              </h2>
              {summary.recent_activity.length === 0 ? (
                <p className="mt-4 text-sm text-[var(--muted-foreground)]">
                  No sessions recorded for {summary.date}.
                </p>
              ) : (
                <ul className="mt-4 space-y-2.5">
                  {summary.recent_activity.map((entry) => (
                    <li
                      key={entry.id}
                      className="flex items-center justify-between gap-3 rounded-lg border border-[var(--border)] bg-[var(--muted)]/50 px-3.5 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-[var(--foreground)]">
                          {entry.task_title}
                        </p>
                        <p className="font-mono text-xs tabular-nums text-[var(--muted-foreground)]">
                          {formatTimestampInTz(
                            entry.started_at,
                            summary.timezone
                          )}{" "}
                          →{" "}
                          {entry.ended_at
                            ? formatTimestampInTz(
                                entry.ended_at,
                                summary.timezone
                              )
                            : "Running"}
                        </p>
                      </div>
                      <span className="shrink-0 font-mono text-xs font-medium tabular-nums text-emerald-600 dark:text-emerald-400">
                        {formatHumanDuration(entry.tracked_seconds_today)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
