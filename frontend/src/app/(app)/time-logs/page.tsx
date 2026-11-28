"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AnimatePresence, motion } from "motion/react";
import { Search } from "lucide-react";
import FadeContent from "@/components/react-bits/FadeContent";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useCurrentUser } from "@/hooks/use-auth";
import { apiFetch } from "@/lib/api-client";
import {
  cn,
  formatHumanDuration,
  formatTimestampInTz,
  getTodayInTz,
} from "@/lib/utils";
import type { TaskListResponse, TimeLogListResponse } from "@/types/api";

const PAGE_SIZE = 20;

type DatePreset = "all" | "today" | "7d" | "month";
type LogSortOption = "newest" | "oldest" | "longest";

const SORT_MAP: Record<
  LogSortOption,
  { label: string; sortBy: "started_at" | "duration"; order: "asc" | "desc" }
> = {
  newest: { label: "Newest First", sortBy: "started_at", order: "desc" },
  oldest: { label: "Oldest First", sortBy: "started_at", order: "asc" },
  longest: { label: "Longest Duration", sortBy: "duration", order: "desc" },
};

function shiftIsoDate(isoDate: string, deltaDays: number): string {
  const base = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(base.getTime())) return isoDate;
  base.setUTCDate(base.getUTCDate() + deltaDays);
  return base.toISOString().slice(0, 10);
}

export default function TimeLogsPage() {
  const { data: user } = useCurrentUser();
  const tz = user?.timezone ?? "UTC";
  const todayIso = getTodayInTz(tz);

  const [preset, setPreset] = useState<DatePreset>("all");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [selectedTaskId, setSelectedTaskId] = useState("");
  const [search, setSearch] = useState("");
  const [sortOption, setSortOption] = useState<LogSortOption>("newest");
  const [offset, setOffset] = useState(0);

  const tasksQuery = useQuery({
    queryKey: ["tasks", "filter-options"],
    queryFn: () => apiFetch<TaskListResponse>("/tasks?limit=100"),
    enabled: Boolean(user),
  });

  const activeSort = SORT_MAP[sortOption];

  const logsQuery = useQuery({
    queryKey: [
      "time-logs",
      "history",
      fromDate,
      toDate,
      selectedTaskId,
      search,
      sortOption,
      offset,
    ],
    queryFn: () => {
      const params = new URLSearchParams();
      params.set("limit", String(PAGE_SIZE));
      params.set("offset", String(offset));
      params.set("sort_by", activeSort.sortBy);
      params.set("order", activeSort.order);
      if (selectedTaskId) params.set("task_id", selectedTaskId);
      if (fromDate) params.set("from_date", fromDate);
      if (toDate) params.set("to_date", toDate);
      if (search.trim()) params.set("search", search.trim());
      return apiFetch<TimeLogListResponse>(`/time-logs?${params.toString()}`);
    },
  });

  const applyPreset = (next: DatePreset) => {
    setPreset(next);
    setOffset(0);
    if (next === "all") {
      setFromDate("");
      setToDate("");
    } else if (next === "today") {
      setFromDate(todayIso);
      setToDate(todayIso);
    } else if (next === "7d") {
      setFromDate(shiftIsoDate(todayIso, -6));
      setToDate(todayIso);
    } else if (next === "month") {
      setFromDate(`${todayIso.slice(0, 7)}-01`);
      setToDate(todayIso);
    }
  };

  const clearAllFilters = () => {
    setPreset("all");
    setFromDate("");
    setToDate("");
    setSelectedTaskId("");
    setSearch("");
    setSortOption("newest");
    setOffset(0);
  };

  const hasActiveFilters = Boolean(
    fromDate || toDate || selectedTaskId || search.trim() || sortOption !== "newest"
  );

  const data = logsQuery.data;

  return (
    <FadeContent trigger="mount" duration={300} className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-[-0.02em] text-white">
            Time-Log History
          </h1>
          <p className="text-sm text-slate-400">
            All timestamps formatted in{" "}
            <span className="font-mono text-xs text-slate-200">{tz}</span>.
          </p>
        </div>

        {data && (
          <div className="flex items-center gap-4 rounded-xl border border-white/[0.08] bg-[#111318] px-4 py-2.5">
            <div>
              <span className="block text-[10px] uppercase tracking-wider text-slate-500">
                Matching Sessions
              </span>
              <span className="font-mono text-sm font-semibold tabular-nums text-white">
                {data.total} {data.total === 1 ? "session" : "sessions"}
              </span>
            </div>
            <div className="h-7 w-px bg-white/[0.08]" />
            <div>
              <span className="block text-[10px] uppercase tracking-wider text-slate-500">
                Total Tracked
              </span>
              <span className="font-mono text-sm font-semibold tabular-nums text-indigo-300">
                {formatHumanDuration(data.total_duration_seconds)}
              </span>
            </div>
          </div>
        )}
      </div>

      <Card className="p-0 overflow-hidden">
        {/* Filter Header */}
        <div className="space-y-3 border-b border-white/[0.08] bg-[#0D0F13]/60 px-5 py-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* Quick Date Presets */}
            <div
              className="inline-flex flex-wrap gap-1 rounded-lg border border-white/[0.08] bg-[#111318] p-1"
              role="group"
              aria-label="Quick date presets"
            >
              {(
                [
                  { id: "today", label: "Today" },
                  { id: "7d", label: "Last 7 Days" },
                  { id: "month", label: "This Month" },
                  { id: "all", label: "All Time" },
                ] as { id: DatePreset; label: string }[]
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => applyPreset(item.id)}
                  className={cn(
                    "rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer",
                    preset === item.id
                      ? "bg-[#6366F1] text-white"
                      : "text-slate-400 hover:text-slate-200"
                  )}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {hasActiveFilters && (
              <Button variant="ghost" size="sm" onClick={clearAllFilters}>
                Clear filters
              </Button>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {/* Search by task title */}
            <div className="relative lg:col-span-2">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
              <Input
                aria-label="Search time logs by task title"
                placeholder="Search by task title..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setOffset(0);
                }}
                className="pl-9"
              />
            </div>

            {/* Task filter dropdown */}
            <select
              aria-label="Filter by task"
              value={selectedTaskId}
              onChange={(e) => {
                setSelectedTaskId(e.target.value);
                setOffset(0);
              }}
              className="h-9 rounded-lg border border-white/10 bg-[#0D0F13] px-3 text-xs font-medium text-slate-200 focus:border-indigo-500/60 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 cursor-pointer"
            >
              <option value="">All Tasks</option>
              {(tasksQuery.data?.items ?? []).map((task) => (
                <option key={task.id} value={task.id}>
                  {task.title}
                </option>
              ))}
            </select>

            {/* Sort selector */}
            <select
              aria-label="Sort time logs"
              value={sortOption}
              onChange={(e) => {
                setSortOption(e.target.value as LogSortOption);
                setOffset(0);
              }}
              className="h-9 rounded-lg border border-white/10 bg-[#0D0F13] px-3 text-xs font-medium text-slate-200 focus:border-indigo-500/60 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 cursor-pointer"
            >
              {(Object.keys(SORT_MAP) as LogSortOption[]).map((key) => (
                <option key={key} value={key}>
                  {SORT_MAP[key].label}
                </option>
              ))}
            </select>

            {/* Custom Date Range */}
            <div className="flex items-center gap-2">
              <Input
                id="from-date"
                aria-label="From date"
                type="date"
                className="font-mono text-xs"
                value={fromDate}
                onChange={(e) => {
                  setPreset("all");
                  setFromDate(e.target.value);
                  setOffset(0);
                }}
              />
              <Input
                id="to-date"
                aria-label="To date"
                type="date"
                className="font-mono text-xs"
                value={toDate}
                onChange={(e) => {
                  setPreset("all");
                  setToDate(e.target.value);
                  setOffset(0);
                }}
              />
            </div>
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          {logsQuery.isLoading ? (
            <div className="p-6 text-sm text-slate-400">
              Loading time logs...
            </div>
          ) : logsQuery.isError ? (
            <div className="p-6 text-sm text-rose-400">
              Unable to load time logs.
            </div>
          ) : data && data.items.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-400">
              No time-log sessions found.
            </div>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="border-b border-white/[0.08] bg-[#0D0F13]/40 text-xs uppercase text-slate-400">
                <tr>
                  <th className="px-5 py-3">Task</th>
                  <th className="px-5 py-3">Started</th>
                  <th className="px-5 py-3">Ended</th>
                  <th className="px-5 py-3 text-right">Duration</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                <AnimatePresence initial={false}>
                  {data?.items.map((log) => (
                    <motion.tr
                      key={log.id}
                      layout
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.15 }}
                      className="odd:bg-transparent even:bg-white/[0.015] hover:bg-white/[0.04] transition-colors"
                    >
                      <td className="px-5 py-3.5 font-medium text-slate-100">
                        {log.task_title}
                        {log.task_deleted && (
                          <span className="ml-2 rounded-md border border-white/10 px-1.5 py-0.5 text-[11px] text-slate-400">
                            Archived
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-3.5 font-mono text-xs tabular-nums text-slate-400">
                        {formatTimestampInTz(log.started_at, tz)}
                      </td>
                      <td className="px-5 py-3.5 font-mono text-xs tabular-nums text-slate-400">
                        {log.ended_at
                          ? formatTimestampInTz(log.ended_at, tz)
                          : "Running"}
                      </td>
                      <td className="px-5 py-3.5 text-right font-mono text-xs font-medium tabular-nums text-emerald-400">
                        {log.duration_seconds !== null
                          ? formatHumanDuration(log.duration_seconds)
                          : "Active"}
                      </td>
                    </motion.tr>
                  ))}
                </AnimatePresence>
              </tbody>
            </table>
          )}
        </div>
      </Card>

      {data && data.total > PAGE_SIZE && (
        <div className="flex items-center justify-between text-sm text-slate-400">
          <span className="font-mono text-xs tabular-nums">
            Showing {offset + 1}–{Math.min(offset + PAGE_SIZE, data.total)} of{" "}
            {data.total}
          </span>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={offset === 0}
              onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))}
            >
              Previous
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={offset + PAGE_SIZE >= data.total}
              onClick={() => setOffset(offset + PAGE_SIZE)}
            >
              Next
            </Button>
          </div>
        </div>
      )}
    </FadeContent>
  );
}
