"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useQueries, useQuery } from "@tanstack/react-query";
import { motion } from "motion/react";
import { Calendar, CheckCircle2, Clock, Layers, ListTodo } from "lucide-react";
import { LiveElapsedClock } from "@/components/live-elapsed-clock";
import FadeContent from "@/components/react-bits/FadeContent";
import SpotlightCard from "@/components/react-bits/SpotlightCard";
import { Card, StatusBadge } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useActiveTimer } from "@/hooks/use-active-timer";
import { useCurrentUser } from "@/hooks/use-auth";
import { apiFetch } from "@/lib/api-client";
import {
  cn,
  formatDuration,
  formatHumanDuration,
  formatTimestampInTz,
  getTodayInTz,
} from "@/lib/utils";
import type { DailySummaryOut } from "@/types/api";

const WEEKDAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
const EASE_OUT_SETTLE: [number, number, number, number] = [0.16, 1, 0.3, 1];

function getPast7Dates(endDateIso: string): string[] {
  const base = new Date(`${endDateIso}T00:00:00Z`);
  if (Number.isNaN(base.getTime())) return [endDateIso];
  const dates: string[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(base);
    d.setUTCDate(base.getUTCDate() - i);
    dates.push(d.toISOString().slice(0, 10));
  }
  return dates;
}

interface ChartPoint {
  dayName: string;
  dayNum: string;
  fullDate: string;
  rawSeconds: number;
  tasksWorked: number;
  heightPct: number;
}

const kpiContainerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.05 },
  },
};

const kpiItemVariants = {
  hidden: { opacity: 0, y: 8 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.2, ease: EASE_OUT_SETTLE },
  },
};

export default function DashboardPage() {
  const { data: user } = useCurrentUser();
  const { activeTimer, serverOffsetMs } = useActiveTimer(Boolean(user));
  const defaultDate = getTodayInTz(user?.timezone ?? "UTC");
  const [selectedDate, setSelectedDate] = useState<string>(defaultDate);
  const [hoveredDate, setHoveredDate] = useState<string | null>(null);

  const summaryQuery = useQuery({
    queryKey: ["summaries", "daily", selectedDate],
    queryFn: () =>
      apiFetch<DailySummaryOut>(
        `/summaries/daily?date=${encodeURIComponent(selectedDate)}`
      ),
    enabled: Boolean(user),
    refetchInterval: activeTimer ? 15_000 : false,
  });

  const last7Dates = useMemo(() => getPast7Dates(defaultDate), [defaultDate]);
  const weeklyQueries = useQueries({
    queries: last7Dates.map((d) => ({
      queryKey: ["summaries", "daily", d],
      queryFn: () =>
        apiFetch<DailySummaryOut>(
          `/summaries/daily?date=${encodeURIComponent(d)}`
        ),
      enabled: Boolean(user),
    })),
  });

  const summary = summaryQuery.data;
  const isTodaySelected = selectedDate === defaultDate;

  const activeServerRecordedToday = useMemo(() => {
    if (!activeTimer || !summary || !isTodaySelected) return 0;
    const activeEntry = summary.recent_activity.find(
      (a) => a.id === activeTimer.id && a.ended_at === null
    );
    return activeEntry?.tracked_seconds_today ?? 0;
  }, [activeTimer, summary, isTodaySelected]);

  const baseTotalWithoutActive = Math.max(
    0,
    (summary?.total_tracked_seconds ?? 0) - activeServerRecordedToday
  );

  const { chartData, sevenDayTotalSeconds } = useMemo(() => {
    const rawList = last7Dates.map((d, idx) => {
      const res = weeklyQueries[idx]?.data;
      const secs = res?.total_tracked_seconds ?? 0;
      const parsed = new Date(`${d}T00:00:00Z`);
      const dayName = Number.isNaN(parsed.getTime())
        ? d.slice(5)
        : WEEKDAY_NAMES[parsed.getUTCDay()];
      return {
        dayName,
        dayNum: d.slice(8, 10),
        fullDate: d,
        rawSeconds: secs,
        tasksWorked: res?.distinct_tasks_worked_count ?? 0,
      };
    });

    const maxSeconds = Math.max(0, ...rawList.map((r) => r.rawSeconds));
    const total7 = rawList.reduce((acc, r) => acc + r.rawSeconds, 0);

    const points: ChartPoint[] = rawList.map((r) => ({
      ...r,
      heightPct:
        maxSeconds > 0 && r.rawSeconds > 0
          ? Math.max(8, Math.round((r.rawSeconds / maxSeconds) * 100))
          : 0,
    }));

    return { chartData: points, sevenDayTotalSeconds: total7 };
  }, [last7Dates, weeklyQueries]);

  const inspectedPoint = useMemo(() => {
    const target = hoveredDate ?? selectedDate;
    return (
      chartData.find((p) => p.fullDate === target) ??
      chartData[chartData.length - 1]
    );
  }, [chartData, hoveredDate, selectedDate]);

  const totalTrackedToday = summary?.total_tracked_seconds ?? 0;
  const focusGoalPct = user
    ? Math.min(
        100,
        Math.round(
          (totalTrackedToday / (user.daily_focus_target_minutes * 60)) * 100
        )
      )
    : 0;

  return (
    <FadeContent trigger="mount" duration={300} className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-[-0.02em] text-white">
            Daily Summary
          </h1>
          <p className="text-sm text-slate-400">
            Timezone:{" "}
            <span className="font-mono text-xs text-slate-200">
              {summary?.timezone ?? user?.timezone ?? "UTC"}
            </span>
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Calendar className="h-4 w-4 text-slate-400 shrink-0" />
          <label htmlFor="summary-date" className="sr-only">
            Select summary date
          </label>
          <Input
            id="summary-date"
            aria-label="Select summary date"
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
            <Card key={idx} className="h-28 animate-pulse bg-[#111318]" />
          ))}
        </div>
      )}

      {summaryQuery.isError && (
        <Card className="border-rose-500/35 bg-rose-500/10 text-sm text-rose-300">
          Failed to load daily summary. Please try again.
        </Card>
      )}

      {summary && (
        <>
          {/* 4 KPI Cards with SpotlightCard + Smooth Numeric Transitions */}
          <motion.div
            variants={kpiContainerVariants}
            initial="hidden"
            animate="visible"
            className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
          >
            <motion.div variants={kpiItemVariants}>
              <SpotlightCard className="rounded-xl border border-white/[0.08] bg-[#111318] p-5 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.05)]">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium uppercase tracking-wider text-slate-400 whitespace-nowrap">
                    Total Tracked
                  </span>
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-500/15 text-indigo-400">
                    <Clock className="h-4 w-4" />
                  </span>
                </div>
                <motion.p
                  key={`${selectedDate}-${totalTrackedToday}`}
                  initial={{ opacity: 0.4, y: 3 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.18, ease: EASE_OUT_SETTLE }}
                  className="mt-3 font-mono text-2xl font-bold tabular-nums text-white"
                >
                  {activeTimer && isTodaySelected ? (
                    <LiveElapsedClock
                      startedAt={activeTimer.started_at}
                      serverOffsetMs={serverOffsetMs}
                      baseSeconds={baseTotalWithoutActive}
                      format="human"
                    />
                  ) : (
                    formatHumanDuration(totalTrackedToday)
                  )}
                </motion.p>
                {user && (
                  <div className="mt-2.5 space-y-1">
                    <div className="flex items-center justify-between font-mono text-[11px] text-slate-400">
                      <span>
                        Goal{" "}
                        {Math.round(
                          (user.daily_focus_target_minutes / 60) * 10
                        ) / 10}
                        h
                      </span>
                      <span>{focusGoalPct}%</span>
                    </div>
                    <div className="h-1 w-full overflow-hidden rounded-full bg-white/[0.06]">
                      <div
                        className="h-full rounded-full bg-[#6366F1] transition-all duration-300"
                        style={{ width: `${focusGoalPct}%` }}
                      />
                    </div>
                  </div>
                )}
              </SpotlightCard>
            </motion.div>

            <motion.div variants={kpiItemVariants}>
              <SpotlightCard className="rounded-xl border border-white/[0.08] bg-[#111318] p-5 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.05)]">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium uppercase tracking-wider text-slate-400 whitespace-nowrap">
                    Tasks Worked
                  </span>
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400">
                    <Layers className="h-4 w-4" />
                  </span>
                </div>
                <motion.p
                  key={`${selectedDate}-${summary.distinct_tasks_worked_count}`}
                  initial={{ opacity: 0.4, y: 3 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.18, ease: EASE_OUT_SETTLE }}
                  className="mt-3 font-mono text-2xl font-bold tabular-nums text-white"
                >
                  {summary.distinct_tasks_worked_count}
                </motion.p>
              </SpotlightCard>
            </motion.div>

            <motion.div variants={kpiItemVariants}>
              <SpotlightCard className="rounded-xl border border-white/[0.08] bg-[#111318] p-5 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.05)]">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium uppercase tracking-wider text-slate-400 whitespace-nowrap">
                    Active / Pending
                  </span>
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sky-500/15 text-sky-400">
                    <ListTodo className="h-4 w-4" />
                  </span>
                </div>
                <motion.p
                  key={`${selectedDate}-${summary.task_counts.in_progress}-${summary.task_counts.pending}`}
                  initial={{ opacity: 0.4, y: 3 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.18, ease: EASE_OUT_SETTLE }}
                  className="mt-3 font-mono text-2xl font-bold tabular-nums text-white"
                >
                  {summary.task_counts.in_progress}{" "}
                  <span className="text-sm font-normal text-slate-400">
                    / {summary.task_counts.pending}
                  </span>
                </motion.p>
              </SpotlightCard>
            </motion.div>

            <motion.div variants={kpiItemVariants}>
              <SpotlightCard className="rounded-xl border border-white/[0.08] bg-[#111318] p-5 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.05)]">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium uppercase tracking-wider text-slate-400 whitespace-nowrap">
                    Completed Tasks
                  </span>
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400">
                    <CheckCircle2 className="h-4 w-4" />
                  </span>
                </div>
                <motion.p
                  key={`${selectedDate}-${summary.task_counts.completed}`}
                  initial={{ opacity: 0.4, y: 3 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.18, ease: EASE_OUT_SETTLE }}
                  className="mt-3 font-mono text-2xl font-bold tabular-nums text-white"
                >
                  {summary.task_counts.completed}
                </motion.p>
              </SpotlightCard>
            </motion.div>
          </motion.div>

          {/* 7-Day Productivity Chart (lg:col-span-5) + Per-Task Breakdown (lg:col-span-7) */}
          <div className="grid gap-6 lg:grid-cols-12">
            {/* 7-Day Productivity Bar Chart */}
            <Card className="p-0 overflow-hidden lg:col-span-5">
              <div className="flex items-center justify-between gap-3 border-b border-white/[0.08] px-5 py-4">
                <div>
                  <h2 className="text-sm font-semibold tracking-[-0.01em] text-white">
                    7-Day Productivity
                  </h2>
                  <p className="text-xs text-slate-400">
                    Click any bar to inspect that day
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <span className="block text-[10px] uppercase tracking-wider text-slate-500">
                    7-day rolling
                  </span>
                  <span className="font-mono text-sm font-semibold tabular-nums text-indigo-300">
                    {formatHumanDuration(sevenDayTotalSeconds)}
                  </span>
                </div>
              </div>

              <div className="space-y-4 px-5 py-5">
                {/* Interactive Focused-Day Summary Strip */}
                {inspectedPoint && (
                  <div className="flex items-center justify-between rounded-lg border border-white/[0.06] bg-[#0D0F13] px-3.5 py-2 text-xs">
                    <span className="font-mono text-slate-300">
                      {inspectedPoint.fullDate} · {inspectedPoint.tasksWorked}{" "}
                      {inspectedPoint.tasksWorked === 1 ? "task" : "tasks"}
                    </span>
                    <span className="font-mono font-semibold tabular-nums text-indigo-300">
                      {formatDuration(inspectedPoint.rawSeconds)}
                    </span>
                  </div>
                )}

                {/* 7 Vertical Column Buttons */}
                <div className="grid grid-cols-7 gap-2 h-44">
                  {chartData.map((point) => {
                    const isSelected = point.fullDate === selectedDate;
                    return (
                      <button
                        key={point.fullDate}
                        type="button"
                        onClick={() => setSelectedDate(point.fullDate)}
                        onMouseEnter={() => setHoveredDate(point.fullDate)}
                        onMouseLeave={() => setHoveredDate(null)}
                        onFocus={() => setHoveredDate(point.fullDate)}
                        onBlur={() => setHoveredDate(null)}
                        aria-label={`Select ${point.fullDate}: ${formatHumanDuration(point.rawSeconds)}`}
                        aria-pressed={isSelected}
                        className="group flex h-full flex-col items-center gap-2 rounded-lg p-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
                      >
                        <div className="relative flex w-7 mx-auto flex-1 min-h-0 items-end justify-center overflow-hidden rounded-full bg-[#161922] p-0.5">
                          {point.rawSeconds > 0 && (
                            <motion.div
                              initial={{ scaleY: 0 }}
                              animate={{ scaleY: 1 }}
                              transition={{
                                duration: 0.28,
                                ease: EASE_OUT_SETTLE,
                              }}
                              style={{
                                originY: 1,
                                height: `${point.heightPct}%`,
                                minHeight: "10px",
                              }}
                              className={cn(
                                "w-full rounded-full transition-colors duration-150",
                                isSelected
                                  ? "bg-[#6366F1] shadow-[0_0_20px_rgba(99,102,241,0.3)]"
                                  : "bg-[#6366F1]/40 group-hover:bg-[#818CF8]/80 group-focus-visible:bg-[#818CF8]/80"
                              )}
                            />
                          )}
                        </div>
                        <div className="shrink-0 text-center leading-tight">
                          <span
                            className={cn(
                              "block text-[11px] font-medium transition-colors duration-150",
                              isSelected
                                ? "text-indigo-300"
                                : "text-slate-400 group-hover:text-slate-200"
                            )}
                          >
                            {point.dayName}
                          </span>
                          <span
                            className={cn(
                              "block font-mono text-[10px] transition-colors duration-150",
                              isSelected ? "text-white" : "text-slate-500"
                            )}
                          >
                            {point.dayNum}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </Card>

            {/* Per-task Breakdown (lg:col-span-7) */}
            <Card className="p-0 overflow-hidden lg:col-span-7">
              <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-4">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Per-Task Breakdown
                </h2>
                <span className="font-mono text-xs tabular-nums text-slate-500">
                  {summary.per_task_breakdown.length} tasks
                </span>
              </div>
              <div className="p-5">
                {summary.per_task_breakdown.length === 0 ? (
                  <p className="text-sm text-slate-400">
                    No time tracked on {summary.date}. Start a timer on any task
                    to see your breakdown here.
                  </p>
                ) : (
                  <ul className="space-y-3">
                    {summary.per_task_breakdown.map((item, idx) => {
                      const pct =
                        totalTrackedToday > 0
                          ? Math.round(
                              (item.tracked_seconds_today / totalTrackedToday) *
                                100
                            )
                          : 0;
                      const isActiveTask =
                        activeTimer?.task_id === item.task_id &&
                        isTodaySelected;
                      return (
                        <motion.li
                          key={`${selectedDate}-${item.task_id}`}
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{
                            duration: 0.2,
                            delay: idx * 0.04,
                            ease: EASE_OUT_SETTLE,
                          }}
                          className={cn(
                            "rounded-lg border border-white/[0.06] bg-[#0D0F13] p-3.5 space-y-2 transition-colors duration-150 hover:bg-white/[0.02]",
                            isActiveTask &&
                              "bg-indigo-500/[0.05] border-indigo-500/30"
                          )}
                        >
                          <div className="flex items-center justify-between gap-3">
                            <div className="min-w-0 flex items-center gap-2">
                              <Link
                                href={`/tasks/${item.task_id}`}
                                className="truncate text-sm font-medium text-slate-100 hover:text-indigo-400"
                              >
                                {item.title}
                              </Link>
                              <StatusBadge status={item.status} />
                            </div>
                            <span className="shrink-0 font-mono text-xs font-semibold tabular-nums text-indigo-300">
                              {formatHumanDuration(item.tracked_seconds_today)}
                            </span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
                            <motion.div
                              initial={{ scaleX: 0 }}
                              animate={{ scaleX: 1 }}
                              transition={{
                                duration: 0.35,
                                ease: EASE_OUT_SETTLE,
                              }}
                              style={{
                                originX: 0,
                                width: `${Math.max(3, pct)}%`,
                              }}
                              className="h-full rounded-full bg-[#6366F1]"
                            />
                          </div>
                        </motion.li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </Card>
          </div>

          {/* Recent Activity */}
          <Card className="p-0 overflow-hidden">
            <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-3.5">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Recent Activity
              </h2>
              <span className="font-mono text-xs tabular-nums text-slate-500">
                {summary.recent_activity.length} sessions
              </span>
            </div>
            <div className="p-5">
              {summary.recent_activity.length === 0 ? (
                <p className="text-sm text-slate-400">
                  No sessions recorded for {summary.date}.
                </p>
              ) : (
                <ul className="space-y-2.5">
                  {summary.recent_activity.map((entry) => {
                    const isEntryActive =
                      entry.ended_at === null && activeTimer?.id === entry.id;
                    return (
                      <li
                        key={entry.id}
                        className={cn(
                          "flex items-center justify-between gap-3 rounded-lg border border-white/[0.06] bg-[#0D0F13] px-3.5 py-2.5 transition-colors duration-150 hover:bg-white/[0.02]",
                          isEntryActive &&
                            "bg-indigo-500/[0.05] border-indigo-500/30"
                        )}
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-slate-100">
                            {entry.task_title}
                          </p>
                          <p className="font-mono text-xs tabular-nums text-slate-400">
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
                        <span className="shrink-0 font-mono text-xs font-medium tabular-nums text-emerald-400 whitespace-nowrap">
                          {isEntryActive && activeTimer ? (
                            <LiveElapsedClock
                              startedAt={activeTimer.started_at}
                              serverOffsetMs={serverOffsetMs}
                              format="human"
                            />
                          ) : (
                            formatHumanDuration(entry.tracked_seconds_today)
                          )}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </Card>
        </>
      )}
    </FadeContent>
  );
}
