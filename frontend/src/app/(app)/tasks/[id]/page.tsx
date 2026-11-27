"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Clock, Play, Square, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, StatusBadge } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { ACTIVE_TIMER_QUERY_KEY } from "@/hooks/use-active-timer";
import { useCurrentUser } from "@/hooks/use-auth";
import { ApiError, apiFetch } from "@/lib/api-client";
import { formatHumanDuration, formatTimestampInTz } from "@/lib/utils";
import type {
  TaskOut,
  TaskStatus,
  TimeLogListResponse,
  TimeLogOut,
} from "@/types/api";

export default function TaskDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { data: user } = useCurrentUser();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const taskQuery = useQuery({
    queryKey: ["tasks", params.id],
    queryFn: () => apiFetch<TaskOut>(`/tasks/${params.id}`),
  });

  const logsQuery = useQuery({
    queryKey: ["time-logs", "task", params.id],
    queryFn: () =>
      apiFetch<TimeLogListResponse>(`/time-logs?task_id=${params.id}&limit=50`),
  });

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ["tasks"] });
    queryClient.invalidateQueries({ queryKey: ACTIVE_TIMER_QUERY_KEY });
    queryClient.invalidateQueries({ queryKey: ["time-logs"] });
    queryClient.invalidateQueries({ queryKey: ["summaries"] });
  };

  const statusMutation = useMutation({
    mutationFn: (status: TaskStatus) =>
      apiFetch<TaskOut>(`/tasks/${params.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      }),
    onSuccess: invalidateAll,
  });

  const startMutation = useMutation({
    mutationFn: () =>
      apiFetch<TimeLogOut>(`/tasks/${params.id}/timer/start`, {
        method: "POST",
      }),
    onSuccess: () => {
      setErrorMsg(null);
      invalidateAll();
    },
    onError: (err) =>
      setErrorMsg(err instanceof ApiError ? err.detail : "Cannot start timer."),
  });

  const stopMutation = useMutation({
    mutationFn: () =>
      apiFetch<TimeLogOut>(`/tasks/${params.id}/timer/stop`, {
        method: "POST",
      }),
    onSuccess: () => {
      setErrorMsg(null);
      invalidateAll();
    },
    onError: (err) =>
      setErrorMsg(err instanceof ApiError ? err.detail : "Cannot stop timer."),
  });

  const deleteMutation = useMutation({
    mutationFn: () =>
      apiFetch<void>(`/tasks/${params.id}`, { method: "DELETE" }),
    onSuccess: () => {
      invalidateAll();
      router.replace("/tasks");
    },
  });

  if (taskQuery.isLoading) {
    return <Card className="h-48 animate-pulse bg-slate-900/50" />;
  }

  if (taskQuery.isError || !taskQuery.data) {
    return (
      <Card className="space-y-3">
        <p className="text-sm text-rose-300">Task not found.</p>
        <Link
          href="/tasks"
          className="inline-flex items-center gap-1.5 text-sm text-indigo-400 hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to tasks
        </Link>
      </Card>
    );
  }

  const task = taskQuery.data;
  const tz = user?.timezone ?? "UTC";

  return (
    <div className="space-y-6">
      <Link
        href="/tasks"
        className="inline-flex items-center gap-1.5 text-sm text-slate-400 hover:text-white"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to tasks
      </Link>

      {errorMsg && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
        >
          {errorMsg}
        </div>
      )}

      <Card className="space-y-4">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-semibold text-white">
                {task.title}
              </h1>
              <StatusBadge status={task.status} />
            </div>
            {task.description && (
              <p className="text-sm text-slate-300 whitespace-pre-wrap">
                {task.description}
              </p>
            )}
            {task.raw_input && (
              <p className="text-xs text-slate-500">
                Original input: <span className="italic">{task.raw_input}</span>
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Update task status"
              value={task.status}
              onChange={(e) =>
                statusMutation.mutate(e.target.value as TaskStatus)
              }
              className="h-9 rounded-xl border border-slate-700 bg-slate-900 px-3 text-xs text-slate-100"
            >
              <option value="pending">Pending</option>
              <option value="in_progress">In Progress</option>
              <option value="completed">Completed</option>
            </select>

            {task.has_active_timer ? (
              <Button
                size="sm"
                variant="destructive"
                onClick={() => stopMutation.mutate()}
                disabled={stopMutation.isPending}
              >
                <Square className="h-3.5 w-3.5 fill-current" />
                Stop Timer
              </Button>
            ) : (
              <Button
                size="sm"
                variant="success"
                onClick={() => startMutation.mutate()}
                disabled={startMutation.isPending}
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                Start Timer
              </Button>
            )}

            <Button
              size="sm"
              variant="outline"
              onClick={() => setConfirmDelete(true)}
            >
              <Trash2 className="h-3.5 w-3.5 text-rose-400" />
              Delete
            </Button>
          </div>
        </div>

        <div className="flex items-center gap-2 border-t border-slate-800/80 pt-4 text-sm text-slate-300">
          <Clock className="h-4 w-4 text-indigo-400" />
          Total tracked:{" "}
          <span className="font-mono font-semibold text-white">
            {formatHumanDuration(task.total_tracked_seconds)}
          </span>
        </div>
      </Card>

      <Card>
        <h2 className="text-base font-semibold text-white">Session History</h2>
        {logsQuery.data && logsQuery.data.items.length === 0 ? (
          <p className="mt-3 text-sm text-slate-400">
            No time sessions recorded for this task yet.
          </p>
        ) : (
          <ul className="mt-4 space-y-2.5">
            {logsQuery.data?.items.map((log) => (
              <li
                key={log.id}
                className="flex items-center justify-between rounded-xl border border-slate-800/80 bg-slate-900/50 px-3.5 py-2.5 text-sm"
              >
                <span className="text-slate-300">
                  {formatTimestampInTz(log.started_at, tz)} →{" "}
                  {log.ended_at
                    ? formatTimestampInTz(log.ended_at, tz)
                    : "Running"}
                </span>
                <span className="font-mono text-xs text-emerald-300">
                  {log.duration_seconds !== null
                    ? formatHumanDuration(log.duration_seconds)
                    : "Active"}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <ConfirmDialog
        open={confirmDelete}
        title="Delete task?"
        description="This will archive the task and stop any active timer while preserving historical time logs."
        confirmLabel="Delete task"
        isPending={deleteMutation.isPending}
        onConfirm={() => deleteMutation.mutate()}
        onCancel={() => setConfirmDelete(false)}
      />
    </div>
  );
}
