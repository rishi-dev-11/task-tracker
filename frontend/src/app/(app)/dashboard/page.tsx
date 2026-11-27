"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Calendar, CheckCircle2, Clock, Layers, ListTodo } from "lucide-react";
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
    <div className="space-y-6 perspective-1000">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white">
            Daily Summary
          </h1>
          <p className="text-sm text-slate-400">
            Timezone:{" "}
            <span className="font-medium text-slate-200">
              {summary?.timezone ?? user?.timezone ?? "UTC"}
            </span>
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Calendar className="h-4 w-4 text-slate-400" />
          <label htmlFor="summary-date" className="sr-only">
            Select summary date
          </label>
          <Input
            id="summary-date"
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="w-auto"
          />
        </div>
      </div>

      {summaryQuery.isLoading && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, idx) => (
            <Card key={idx} className="h-28 animate-pulse bg-slate-900/50" />
          ))}
        </div>
      )}

      {summaryQuery.isError && (
        <Card className="border-rose-500/40 bg-rose-500/10 text-sm text-rose-200">
          Failed to load daily summary. Please try again.
        </Card>
      )}

      {summary && (
        <>
          {/* KPI Cards */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card interactive>
              <div className="flex items-center justify-between text-slate-400">
                <span className="text-xs font-medium uppercase tracking-wider">
                  Total Tracked
                </span>
                <Clock className="h-4 w-4 text-indigo-400" />
              </div>
              <p className="mt-3 text-3xl font-bold tabular-nums text-white">
                {formatHumanDuration(summary.total_tracked_seconds)}
              </p>
            </Card>

            <Card interactive>
              <div className="flex items-center justify-between text-slate-400">
                <span className="text-xs font-medium uppercase tracking-wider">
                  Tasks Worked
                </span>
                <Layers className="h-4 w-4 text-emerald-400" />
              </div>
              <p className="mt-3 text-3xl font-bold tabular-nums text-white">
                {summary.distinct_tasks_worked_count}
              </p>
            </Card>

            <Card interactive>
              <div className="flex items-center justify-between text-slate-400">
                <span className="text-xs font-medium uppercase tracking-wider">
                  Active / Pending
                </span>
                <ListTodo className="h-4 w-4 text-amber-400" />
              </div>
              <p className="mt-3 text-3xl font-bold tabular-nums text-white">
                {summary.task_counts.in_progress}{" "}
                <span className="text-base font-normal text-slate-400">
                  / {summary.task_counts.pending}
                </span>
              </p>
            </Card>

            <Card interactive>
              <div className="flex items-center justify-between text-slate-400">
                <span className="text-xs font-medium uppercase tracking-wider">
                  Completed Tasks
                </span>
                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
              </div>
              <p className="mt-3 text-3xl font-bold tabular-nums text-white">
                {summary.task_counts.completed}
              </p>
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            {/* Per-task Breakdown */}
            <Card>
              <h2 className="text-base font-semibold text-white">
                Per-Task Breakdown
              </h2>
              {summary.per_task_breakdown.length === 0 ? (
                <p className="mt-4 text-sm text-slate-400">
                  No time tracked on {summary.date}. Start a timer on any task to
                  see your breakdown here.
                </p>
              ) : (
                <ul className="mt-4 space-y-3">
                  {summary.per_task_breakdown.map((item) => (
                    <li
                      key={item.task_id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-slate-800/80 bg-slate-900/50 px-3.5 py-2.5"
                    >
                      <div className="min-w-0">
                        {item.task_deleted ? (
                          <span className="truncate text-sm font-medium text-slate-400 line-through">
                            {item.title}
                          </span>
                        ) : (
                          <Link
                            href={`/tasks/${item.task_id}`}
                            className="truncate text-sm font-medium text-slate-100 hover:text-indigo-300"
                          >
                            {item.title}
                          </Link>
                        )}
                        <div className="mt-1 flex items-center gap-2">
                          <StatusBadge status={item.status} />
                          {item.task_deleted && (
                            <span className="text-xs text-slate-500">
                              Archived
                            </span>
                          )}
                        </div>
                      </div>
                      <span className="shrink-0 font-mono text-sm font-semibold text-indigo-300">
                        {formatHumanDuration(item.tracked_seconds_today)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            {/* Recent Activity */}
            <Card>
              <h2 className="text-base font-semibold text-white">
                Recent Activity
              </h2>
              {summary.recent_activity.length === 0 ? (
                <p className="mt-4 text-sm text-slate-400">
                  No sessions recorded for {summary.date}.
                </p>
              ) : (
                <ul className="mt-4 space-y-3">
                  {summary.recent_activity.map((entry) => (
                    <li
                      key={entry.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-slate-800/80 bg-slate-900/50 px-3.5 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-slate-100">
                          {entry.task_title}
                        </p>
                        <p className="text-xs text-slate-400">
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
                      <span className="shrink-0 font-mono text-xs font-medium text-emerald-300">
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
