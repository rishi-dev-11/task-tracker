"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useQueries, useQuery } from "@tanstack/react-query";
import { motion } from "motion/react";
import { Calendar, CheckCircle2, Clock, Layers, ListTodo } from "lucide-react";
import CountUp from "@/components/react-bits/CountUp";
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
  visible: { opacity: 1, y: 0, transition: { duration: 0.25 } },
};

export default function DashboardPage() {
  const { data: user } = useCurrentUser();
  const { activeTimer, elapsedSeconds } = useActiveTimer(Boolean(user));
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
    refetchInterval: activeTimer ? 10_000 : false,
  });

  const last7Dates = useMemo(() => getPast7Dates(defaultDate), [defaultDate]);
  const weeklyQueries = useQueries({
    queries: last7Dates.map((d) => ({
      queryKey: ["summaries", "daily", d],
      queryFn: () =>
        apiFetch<DailySummaryOut>(`/summaries/daily?date=${encodeURIComponent(d)}`),
      enabled: Boolean(user),
      refetchInterval: activeTimer && d === defaultDate ? 10_000 : false,
    })),
  });

  const summary = summaryQuery.data;

  // Live active-timer sync: reflect live elapsed seconds for today without stale lag
  const liveTodayActiveSeconds = useMemo(() => {
    if (!activeTimer || !summary || selectedDate !== defaultDate) return 0;
    const activeEntry = summary.recent_activity.find(
      (a) => a.id === activeTimer.id && a.ended_at === null
    );
    const serverRecorded = activeEntry?.tracked_seconds_today ?? 0;
    return Math.max(0, elapsedSeconds - serverRecorded);
  }, [activeTimer, summary, selectedDate, defaultDate, elapsedSeconds]);

  const effectiveTotalToday =
    (summary?.total_tracked_seconds ?? 0) + liveTodayActiveSeconds;

  const { chartData, sevenDayTotalSeconds } = useMemo(() => {
    const rawList = last7Dates.map((d, idx) => {
      const res = weeklyQueries[idx]?.data;
      let secs = res?.total_tracked_seconds ?? 0;
      if (d === defaultDate && activeTimer && res) {
        const activeEntry = res.recent_activity.find(
          (a) => a.id === activeTimer.id && a.ended_at === null
        );
        const serverRec = activeEntry?.tracked_seconds_today ?? 0;
        secs += Math.max(0, elapsedSeconds - serverRec);
      }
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
  }, [last7Dates, weeklyQueries, defaultDate, activeTimer, elapsedSeconds]);

  const inspectedPoint = useMemo(() => {
    const target = hoveredDate ?? selectedDate;
    return (
      chartData.find((p) => p.fullDate === target) ??
      chartData[chartData.length - 1]
    );
  }, [chartData, hoveredDate, selectedDate]);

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
          <Calendar className="h-4 w-4 text-slate-400" />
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
          {/* 4 KPI Cards with Staggered Entrance + SpotlightCard + CountUp */}
          <motion.div
            variants={kpiContainerVariants}
            initial="hidden"
            animate="visible"
            className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
          >
            <motion.div variants={kpiItemVariants}>
              <SpotlightCard
                theme="dark"
                spotlightColor="rgba(99, 102, 241, 0.12)"
                className="rounded-xl border border-white/[0.08] bg-[#111318] p-5 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.05)]"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
                    Total Tracked
                  </span>
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-500/15 text-indigo-400">
                    <Clock className="h-4 w-4" />
                  </span>
                </div>
                <p className="mt-3 font-mono text-2xl font-bold tabular-nums text-white">
                  {formatHumanDuration(effectiveTotalToday)}
                </p>
                {user && (
                  <div className="mt-2.5 space-y-1">
                    <div className="flex items-center justify-between font-mono text-[11px] text-slate-400">
                      <span>
                        Goal {Math.round((user.daily_focus_target_minutes / 60) * 10) / 10}h
                      </span>
                      <span>
                        {Math.min(
                          100,
                          Math.round(
                            (effectiveTotalToday /
                              (user.daily_focus_target_minutes * 60)) *
                              100
                          )
                        )}
                        %
                      </span>
                    </div>
                    <div className="h-1 w-full overflow-hidden rounded-full bg-white/[0.06]">
                      <div
                        className="h-full rounded-full bg-[#6366F1] transition-all duration-300"
                        style={{
                          width: `${Math.min(
                            100,
                            Math.round(
                              (effectiveTotalToday /
                                (user.daily_focus_target_minutes * 60)) *
                                100
                            )
                          )}%`,
                        }}
                      />
                    </div>
                  </div>
                )}
              </SpotlightCard>
            </motion.div>

            <motion.div variants={kpiItemVariants}>
              <SpotlightCard
                theme="dark"
                spotlightColor="rgba(99, 102, 241, 0.12)"
                className="rounded-xl border border-white/[0.08] bg-[#111318] p-5 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.05)]"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
                    Tasks Worked
                  </span>
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400">
                    <Layers className="h-4 w-4" />
                  </span>
                </div>
                <p className="mt-3 font-mono text-2xl font-bold tabular-nums text-white">
                  <CountUp to={summary.distinct_tasks_worked_count} trigger="load" duration={0.7} />
                </p>
              </SpotlightCard>
            </motion.div>

            <motion.div variants={kpiItemVariants}>
              <SpotlightCard
                theme="dark"
                spotlightColor="rgba(99, 102, 241, 0.12)"
                className="rounded-xl border border-white/[0.08] bg-[#111318] p-5 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.05)]"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
                    Active / Pending
                  </span>
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-500/15 text-sky-400">
                    <ListTodo className="h-4 w-4" />
                  </span>
                </div>
                <p className="mt-3 font-mono text-2xl font-bold tabular-nums text-white">
                  <CountUp to={summary.task_counts.in_progress} trigger="load" duration={0.7} />{" "}
                  <span className="text-sm font-normal text-slate-400">
                    / <CountUp to={summary.task_counts.pending} trigger="load" duration={0.7} />
                  </span>
                </p>
              </SpotlightCard>
            </motion.div>

            <motion.div variants={kpiItemVariants}>
              <SpotlightCard
                theme="dark"
                spotlightColor="rgba(99, 102, 241, 0.12)"
                className="rounded-xl border border-white/[0.08] bg-[#111318] p-5 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.05)]"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
                    Completed Tasks
                  </span>
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400">
                    <CheckCircle2 className="h-4 w-4" />
                  </span>
                </div>
                <p className="mt-3 font-mono text-2xl font-bold tabular-nums text-white">
                  <CountUp to={summary.task_counts.completed} trigger="load" duration={0.7} />
                </p>
              </SpotlightCard>
            </motion.div>
          </motion.div>

          {/* 7-Day Productivity Pill-Track Visualization */}
          <Card className="p-0 overflow-hidden">
            <div className="flex flex-col gap-2 border-b border-white/[0.08] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-sm font-semibold tracking-[-0.01em] text-white">
                  7-Day Productivity
                </h2>
                <p className="text-xs text-slate-400">
                  Clamped daily totals · click any bar to inspect that day
                </p>
              </div>
              <div className="text-left sm:text-right">
                <span className="block text-[10px] uppercase tracking-wider text-slate-500">
                  7-day total
                </span>
                <span className="font-mono text-sm font-semibold tabular-nums text-indigo-300">
                  {formatHumanDuration(sevenDayTotalSeconds)}
                </span>
              </div>
            </div>

            <div className="space-y-4 px-5 py-5">
              {/* Selected / Hovered Day Readout Bar */}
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

              {/* 7 Vertical Pill-Track Slots */}
              <div className="grid grid-cols-7 gap-2.5 sm:gap-3">
                {chartData.map((point) => {
                  const isSelected = point.fullDate === selectedDate;
                  const isToday = point.fullDate === defaultDate;
                  const isHighlighted = isSelected || isToday;

                  return (
                    <button
                      key={point.fullDate}
                      type="button"
                      onClick={() => setSelectedDate(point.fullDate)}
                      onMouseEnter={() => setHoveredDate(point.fullDate)}
                      onMouseLeave={() => setHoveredDate(null)}
                      aria-label={`Inspect ${point.fullDate}: ${formatHumanDuration(point.rawSeconds)}`}
                      aria-pressed={isSelected}
                      className="group flex flex-col items-center gap-2 cursor-pointer focus:outline-none"
                    >
                      <div
                        className={cn(
                          "relative flex h-36 w-full items-end justify-center overflow-hidden rounded-xl bg-[#161922] p-1.5 transition-colors",
                          isSelected
                            ? "ring-1 ring-indigo-500/60"
                            : "group-hover:bg-[#1B1F2B]"
                        )}
                      >
                        {point.rawSeconds > 0 && (
                          <motion.div
                            initial={{ height: "0%" }}
                            animate={{ height: `${point.heightPct}%` }}
                            transition={{
                              type: "spring",
                              stiffness: 280,
                              damping: 26,
                            }}
                            style={{ minHeight: "12px" }}
                            className={cn(
                              "w-full rounded-lg transition-colors",
                              isHighlighted
                                ? "bg-[#6366F1] shadow-[0_0_20px_rgba(99,102,241,0.35)]"
                                : "bg-[#373B66] group-hover:bg-[#4F5491]"
                            )}
                          />
                        )}
                      </div>
                      <div className="text-center leading-tight">
                        <span
                          className={cn(
                            "block text-[11px] font-medium",
                            isSelected
                              ? "text-indigo-300"
                              : "text-slate-400 group-hover:text-slate-200"
                          )}
                        >
                          {point.dayName}
                        </span>
                        <span
                          className={cn(
                            "block font-mono text-[10px]",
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

          <div className="grid gap-6 lg:grid-cols-2">
            {/* Per-task Breakdown */}
            <Card className="p-0 overflow-hidden">
              <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-3.5">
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
                    {summary.per_task_breakdown.map((item) => {
                      const itemSeconds =
                        item.tracked_seconds_today +
                        (activeTimer?.task_id === item.task_id
                          ? liveTodayActiveSeconds
                          : 0);
                      const pct =
                        effectiveTotalToday > 0
                          ? Math.round((itemSeconds / effectiveTotalToday) * 100)
                          : 0;
                      return (
                        <li
                          key={item.task_id}
                          className="rounded-lg border border-white/[0.06] bg-[#0D0F13] p-3.5 space-y-2"
                        >
                          <div className="flex items-center justify-between gap-3">
                            <div className="min-w-0 flex items-center gap-2">
                              {item.task_deleted ? (
                                <span className="truncate text-sm font-medium text-slate-400 line-through">
                                  {item.title}
                                </span>
                              ) : (
                                <Link
                                  href={`/tasks/${item.task_id}`}
                                  className="truncate text-sm font-medium text-slate-100 hover:text-indigo-400"
                                >
                                  {item.title}
                                </Link>
                              )}
                              <StatusBadge status={item.status} />
                            </div>
                            <span className="shrink-0 font-mono text-xs font-semibold tabular-nums text-indigo-300">
                              {formatHumanDuration(itemSeconds)}
                            </span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
                            <motion.div
                              initial={{ width: 0 }}
                              animate={{ width: `${Math.max(3, pct)}%` }}
                              transition={{ duration: 0.45, ease: "easeOut" }}
                              className="h-full rounded-full bg-[#6366F1]"
                            />
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </Card>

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
                    {summary.recent_activity.map((entry) => (
                      <li
                        key={entry.id}
                        className="flex items-center justify-between gap-3 rounded-lg border border-white/[0.06] bg-[#0D0F13] px-3.5 py-2.5"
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
                        <span className="shrink-0 font-mono text-xs font-medium tabular-nums text-emerald-400">
                          {formatHumanDuration(
                            entry.tracked_seconds_today +
                              (entry.ended_at === null &&
                              activeTimer?.id === entry.id
                                ? liveTodayActiveSeconds
                                : 0)
                          )}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </Card>
          </div>
        </>
      )}
    </FadeContent>
  );
}
