"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import SplitText from "@/components/SplitText";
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
        <SplitText
          text="Time-Log History"
          tag="h1"
          className="text-2xl font-semibold tracking-tight text-[var(--foreground)]"
          splitType="words"
          delay={30}
          duration={0.45}
          textAlign="left"
          trigger="mount"
        />
        <p className="text-sm text-[var(--muted-foreground)]">
          All timestamps formatted in{" "}
          <span className="font-mono text-xs font-medium text-[var(--foreground)]">
            {tz}
          </span>
          .
        </p>
      </div>

      <Card className="flex flex-wrap items-end gap-4">
        <div>
          <label
            htmlFor="from-date"
            className="mb-1 block text-xs font-medium text-[var(--muted-foreground)]"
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
            className="mb-1 block text-xs font-medium text-[var(--muted-foreground)]"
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
      </Card>

      <Card className="overflow-x-auto p-0">
        {logsQuery.isLoading ? (
          <div className="p-6 text-sm text-[var(--muted-foreground)]">
            Loading time logs...
          </div>
        ) : logsQuery.isError ? (
          <div className="p-6 text-sm text-rose-500">
            Unable to load time logs.
          </div>
        ) : data && data.items.length === 0 ? (
          <div className="p-8 text-center text-sm text-[var(--muted-foreground)]">
            No time-log sessions found.
          </div>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[var(--border)] bg-[var(--muted)]/50 text-xs uppercase text-[var(--muted-foreground)]">
              <tr>
                <th className="px-5 py-3">Task</th>
                <th className="px-5 py-3">Started</th>
                <th className="px-5 py-3">Ended</th>
                <th className="px-5 py-3 text-right">Duration</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {data?.items.map((log) => (
                <tr key={log.id} className="hover:bg-[var(--muted)]/40 transition-colors">
                  <td className="px-5 py-3 font-medium text-[var(--foreground)]">
                    {log.task_title}
                    {log.task_deleted && (
                      <span className="ml-2 rounded-md border border-[var(--border)] px-1.5 py-0.5 text-[11px] text-[var(--muted-foreground)]">
                        Archived
                      </span>
                    )}
                  </td>
                  <td className="px-5 py-3 font-mono text-xs tabular-nums text-[var(--muted-foreground)]">
                    {formatTimestampInTz(log.started_at, tz)}
                  </td>
                  <td className="px-5 py-3 font-mono text-xs tabular-nums text-[var(--muted-foreground)]">
                    {log.ended_at
                      ? formatTimestampInTz(log.ended_at, tz)
                      : "Running"}
                  </td>
                  <td className="px-5 py-3 text-right font-mono text-xs font-medium tabular-nums text-emerald-600 dark:text-emerald-400">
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
        <div className="flex items-center justify-between text-sm text-[var(--muted-foreground)]">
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
    </div>
  );
}
