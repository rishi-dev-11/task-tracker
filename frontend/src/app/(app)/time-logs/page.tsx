"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AnimatePresence, motion } from "motion/react";
import FadeContent from "@/components/react-bits/FadeContent";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useCurrentUser } from "@/hooks/use-auth";
import { apiFetch } from "@/lib/api-client";
import { formatHumanDuration, formatTimestampInTz } from "@/lib/utils";
import type { TimeLogListResponse } from "@/types/api";

const PAGE_SIZE = 20;

export default function TimeLogsPage() {
  const { data: user } = useCurrentUser();
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [offset, setOffset] = useState(0);

  const logsQuery = useQuery({
    queryKey: ["time-logs", "history", fromDate, toDate, offset],
    queryFn: () => {
      const params = new URLSearchParams();
      params.set("limit", String(PAGE_SIZE));
      params.set("offset", String(offset));
      if (fromDate) params.set("from_date", fromDate);
      if (toDate) params.set("to_date", toDate);
      return apiFetch<TimeLogListResponse>(`/time-logs?${params.toString()}`);
    },
  });

  const tz = user?.timezone ?? "UTC";
  const data = logsQuery.data;

  const totalPageSeconds = useMemo(
    () =>
      (data?.items ?? []).reduce(
        (acc, log) => acc + (log.duration_seconds ?? 0),
        0
      ),
    [data?.items]
  );

  return (
    <FadeContent trigger="mount" duration={300} className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-[-0.02em] text-white">
          Time-Log History
        </h1>
        <p className="text-sm text-slate-400">
          All timestamps formatted in{" "}
          <span className="font-mono text-xs text-slate-200">{tz}</span>.
        </p>
      </div>

      <Card className="p-0 overflow-hidden">
        {/* Filter Header */}
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/[0.08] bg-[#0D0F13]/60 px-5 py-4">
          <div className="flex flex-wrap items-end gap-4">
            <div>
              <label
                htmlFor="from-date"
                className="mb-1 block text-xs font-medium text-slate-400"
              >
                From date
              </label>
              <Input
                id="from-date"
                type="date"
                className="font-mono text-xs"
                value={fromDate}
                onChange={(e) => {
                  setFromDate(e.target.value);
                  setOffset(0);
                }}
              />
            </div>
            <div>
              <label
                htmlFor="to-date"
                className="mb-1 block text-xs font-medium text-slate-400"
              >
                To date
              </label>
              <Input
                id="to-date"
                type="date"
                className="font-mono text-xs"
                value={toDate}
                onChange={(e) => {
                  setToDate(e.target.value);
                  setOffset(0);
                }}
              />
            </div>
            {(fromDate || toDate) && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setFromDate("");
                  setToDate("");
                  setOffset(0);
                }}
              >
                Clear filters
              </Button>
            )}
          </div>

          {data && (
            <div className="text-right">
              <span className="block text-[11px] uppercase tracking-wider text-slate-500">
                Page Duration Total
              </span>
              <span className="font-mono text-sm font-semibold tabular-nums text-indigo-300">
                {formatHumanDuration(totalPageSeconds)}
              </span>
            </div>
          )}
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
