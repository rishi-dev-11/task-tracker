"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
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

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-white">
          Time-Log History
        </h1>
        <p className="text-sm text-slate-400">
          All timestamps formatted in{" "}
          <span className="font-medium text-slate-200">{tz}</span>.
        </p>
      </div>

      <Card className="flex flex-wrap items-end gap-4">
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
      </Card>

      <Card className="overflow-x-auto p-0">
        {logsQuery.isLoading ? (
          <div className="p-6 text-sm text-slate-400">Loading time logs...</div>
        ) : logsQuery.isError ? (
          <div className="p-6 text-sm text-rose-300">
            Unable to load time logs.
          </div>
        ) : data && data.items.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-400">
            No time-log sessions found.
          </div>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-800 text-xs uppercase text-slate-400">
              <tr>
                <th className="px-5 py-3.5">Task</th>
                <th className="px-5 py-3.5">Started</th>
                <th className="px-5 py-3.5">Ended</th>
                <th className="px-5 py-3.5 text-right">Duration</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {data?.items.map((log) => (
                <tr key={log.id} className="hover:bg-slate-900/40">
                  <td className="px-5 py-3.5 font-medium text-slate-100">
                    {log.task_title}
                    {log.task_deleted && (
                      <span className="ml-2 rounded-full border border-slate-700 px-2 py-0.5 text-[11px] text-slate-400">
                        Archived
                      </span>
                    )}
                  </td>
                  <td className="px-5 py-3.5 text-slate-300">
                    {formatTimestampInTz(log.started_at, tz)}
                  </td>
                  <td className="px-5 py-3.5 text-slate-300">
                    {log.ended_at
                      ? formatTimestampInTz(log.ended_at, tz)
                      : "Running"}
                  </td>
                  <td className="px-5 py-3.5 text-right font-mono text-emerald-300">
                    {log.duration_seconds !== null
                      ? formatHumanDuration(log.duration_seconds)
                      : "Active"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      {data && data.total > PAGE_SIZE && (
        <div className="flex items-center justify-between text-sm text-slate-400">
          <span>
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
    </div>
  );
}
