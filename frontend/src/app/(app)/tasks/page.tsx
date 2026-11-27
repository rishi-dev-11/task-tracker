"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Clock,
  Pencil,
  Play,
  Plus,
  Search,
  Sparkles,
  Square,
  Trash2,
} from "lucide-react";
import { TaskFormModal } from "@/components/task-form-modal";
import { Button } from "@/components/ui/button";
import { Card, StatusBadge } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { ACTIVE_TIMER_QUERY_KEY } from "@/hooks/use-active-timer";
import { ApiError, apiFetch } from "@/lib/api-client";
import { cn, formatHumanDuration } from "@/lib/utils";
import type {
  TaskEnhanceResponse,
  TaskListResponse,
  TaskOut,
  TaskStatus,
  TimeLogOut,
} from "@/types/api";

const STATUS_TABS: { label: string; value: TaskStatus | "all" }[] = [
  { label: "All", value: "all" },
  { label: "Pending", value: "pending" },
  { label: "In Progress", value: "in_progress" },
  { label: "Completed", value: "completed" },
];

export default function TasksPage() {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<TaskStatus | "all">("all");
  const [search, setSearch] = useState("");
  const [quickInput, setQuickInput] = useState("");
  const [enhancePreview, setEnhancePreview] =
    useState<TaskEnhanceResponse | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<TaskOut | null>(null);
  const [deletingTask, setDeletingTask] = useState<TaskOut | null>(null);

  const tasksQuery = useQuery({
    queryKey: ["tasks", statusFilter, search],
    queryFn: () => {
      const params = new URLSearchParams();
      if (statusFilter !== "all") params.set("status", statusFilter);
      if (search.trim()) params.set("search", search.trim());
      params.set("limit", "50");
      return apiFetch<TaskListResponse>(`/tasks?${params.toString()}`);
    },
  });

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ["tasks"] });
    queryClient.invalidateQueries({ queryKey: ACTIVE_TIMER_QUERY_KEY });
    queryClient.invalidateQueries({ queryKey: ["time-logs"] });
    queryClient.invalidateQueries({ queryKey: ["summaries"] });
  };

  const quickCreateMutation = useMutation({
    mutationFn: (payload: {
      raw_input: string;
      title?: string;
      description?: string | null;
    }) =>
      apiFetch<TaskOut>("/tasks", {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      setQuickInput("");
      setEnhancePreview(null);
      setActionError(null);
      invalidateAll();
    },
    onError: (err) => {
      setActionError(
        err instanceof ApiError ? err.detail : "Could not create task."
      );
    },
  });

  const enhanceMutation = useMutation({
    mutationFn: (rawInput: string) =>
      apiFetch<TaskEnhanceResponse>("/tasks/enhance", {
        method: "POST",
        body: JSON.stringify({ raw_input: rawInput }),
      }),
    onSuccess: (data) => {
      setEnhancePreview(data);
      setActionError(null);
    },
    onError: () => {
      setActionError("Enhancement failed; you can still create the task directly.");
    },
  });

  const startTimerMutation = useMutation({
    mutationFn: (taskId: string) =>
      apiFetch<TimeLogOut>(`/tasks/${taskId}/timer/start`, { method: "POST" }),
    onSuccess: () => {
      setActionError(null);
      invalidateAll();
    },
    onError: (err) => {
      setActionError(
        err instanceof ApiError ? err.detail : "Unable to start timer."
      );
    },
  });

  const stopTimerMutation = useMutation({
    mutationFn: (taskId: string) =>
      apiFetch<TimeLogOut>(`/tasks/${taskId}/timer/stop`, { method: "POST" }),
    onSuccess: () => {
      setActionError(null);
      invalidateAll();
    },
    onError: (err) => {
      setActionError(
        err instanceof ApiError ? err.detail : "Unable to stop timer."
      );
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (taskId: string) =>
      apiFetch<void>(`/tasks/${taskId}`, { method: "DELETE" }),
    onSuccess: () => {
      setDeletingTask(null);
      setActionError(null);
      invalidateAll();
    },
    onError: (err) => {
      setActionError(
        err instanceof ApiError ? err.detail : "Unable to delete task."
      );
    },
  });

  const handleQuickSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickInput.trim()) return;
    if (enhancePreview && enhancePreview.raw_input === quickInput) {
      quickCreateMutation.mutate({
        raw_input: enhancePreview.raw_input,
        title: enhancePreview.title,
        description: enhancePreview.description,
      });
    } else {
      quickCreateMutation.mutate({ raw_input: quickInput.trim() });
    }
  };

  return (
    <div className="space-y-6 perspective-1000">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white">
            Tasks
          </h1>
          <p className="text-sm text-slate-400">
            Capture tasks naturally, track focused sessions, and keep momentum.
          </p>
        </div>
        <Button
          onClick={() => {
            setEditingTask(null);
            setModalOpen(true);
          }}
        >
          <Plus className="h-4 w-4" />
          New Task
        </Button>
      </div>

      {/* Natural-language Quick Add */}
      <Card>
        <form onSubmit={handleQuickSubmit} className="space-y-3">
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input
              aria-label="Quick add task"
              placeholder="Quick add: e.g. Write integration tests for daily summary..."
              value={quickInput}
              onChange={(e) => {
                setQuickInput(e.target.value);
                if (enhancePreview && enhancePreview.raw_input !== e.target.value) {
                  setEnhancePreview(null);
                }
              }}
            />
            <div className="flex gap-2 shrink-0">
              <Button
                type="button"
                variant="secondary"
                onClick={() => enhanceMutation.mutate(quickInput)}
                disabled={enhanceMutation.isPending || !quickInput.trim()}
              >
                <Sparkles className="h-4 w-4 text-indigo-400" />
                {enhanceMutation.isPending ? "Enhancing..." : "AI Enhance"}
              </Button>
              <Button
                type="submit"
                disabled={quickCreateMutation.isPending || !quickInput.trim()}
              >
                {quickCreateMutation.isPending ? "Adding..." : "Add Task"}
              </Button>
            </div>
          </div>

          {enhancePreview && (
            <div className="rounded-xl border border-indigo-500/30 bg-indigo-500/10 p-3 text-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium text-indigo-200">
                  Preview: {enhancePreview.title}
                </span>
                <span className="text-xs text-indigo-300">
                  {enhancePreview.ai_enhanced
                    ? "AI enhanced"
                    : "Heuristic normalized"}
                </span>
              </div>
              {enhancePreview.description && (
                <p className="mt-1 text-xs text-slate-300">
                  {enhancePreview.description}
                </p>
              )}
            </div>
          )}
        </form>
      </Card>

      {actionError && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
        >
          {actionError}
        </div>
      )}

      {/* Filter Tabs & Search */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Task status filter">
          {STATUS_TABS.map((tab) => (
            <button
              key={tab.value}
              role="tab"
              aria-selected={statusFilter === tab.value}
              onClick={() => setStatusFilter(tab.value)}
              className={cn(
                "rounded-xl px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                statusFilter === tab.value
                  ? "bg-indigo-500 text-white shadow-md shadow-indigo-500/25"
                  : "bg-slate-900/70 text-slate-400 hover:text-slate-200 border border-slate-800"
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
          <Input
            aria-label="Search tasks"
            placeholder="Search tasks..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
      </div>

      {/* Task List */}
      {tasksQuery.isLoading && (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Card key={i} className="h-24 animate-pulse bg-slate-900/50" />
          ))}
        </div>
      )}

      {tasksQuery.isError && (
        <Card className="border-rose-500/40 bg-rose-500/10 text-sm text-rose-200">
          Failed to load tasks. Please refresh.
        </Card>
      )}

      {tasksQuery.data && tasksQuery.data.items.length === 0 && (
        <Card className="text-center py-10">
          <p className="text-sm text-slate-300">No tasks match your view.</p>
          <p className="mt-1 text-xs text-slate-500">
            Create a task above to start tracking your time.
          </p>
        </Card>
      )}

      {tasksQuery.data && tasksQuery.data.items.length > 0 && (
        <div className="space-y-3">
          {tasksQuery.data.items.map((task) => (
            <Card
              key={task.id}
              interactive
              className={cn(
                "flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between",
                task.has_active_timer && "border-emerald-500/45"
              )}
            >
              <div className="min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2.5">
                  <Link
                    href={`/tasks/${task.id}`}
                    className="text-base font-medium text-white hover:text-indigo-300 truncate"
                  >
                    {task.title}
                  </Link>
                  <StatusBadge status={task.status} />
                  <span className="inline-flex items-center gap-1 rounded-full border border-slate-700/80 bg-slate-900/70 px-2.5 py-0.5 font-mono text-xs text-slate-300">
                    <Clock className="h-3 w-3 text-slate-400" />
                    {formatHumanDuration(task.total_tracked_seconds)}
                  </span>
                </div>
                {task.description && (
                  <p className="text-sm text-slate-400 line-clamp-2">
                    {task.description}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {task.has_active_timer ? (
                  <Button
                    size="sm"
                    variant="destructive"
                    onClick={() => stopTimerMutation.mutate(task.id)}
                    disabled={stopTimerMutation.isPending}
                  >
                    <Square className="h-3.5 w-3.5 fill-current" />
                    Stop
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    variant="success"
                    onClick={() => startTimerMutation.mutate(task.id)}
                    disabled={startTimerMutation.isPending}
                  >
                    <Play className="h-3.5 w-3.5 fill-current" />
                    Start
                  </Button>
                )}

                <Button
                  size="icon"
                  variant="ghost"
                  aria-label={`Edit ${task.title}`}
                  onClick={() => {
                    setEditingTask(task);
                    setModalOpen(true);
                  }}
                >
                  <Pencil className="h-4 w-4" />
                </Button>

                <Button
                  size="icon"
                  variant="ghost"
                  aria-label={`Delete ${task.title}`}
                  onClick={() => setDeletingTask(task)}
                >
                  <Trash2 className="h-4 w-4 text-rose-400" />
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      <TaskFormModal
        open={modalOpen}
        task={editingTask}
        onClose={() => setModalOpen(false)}
        onSaved={invalidateAll}
      />

      <ConfirmDialog
        open={Boolean(deletingTask)}
        title="Delete task?"
        description={
          deletingTask?.has_active_timer
            ? `"${deletingTask.title}" has an active timer. Deleting it will stop the timer and archive the task while preserving historical time logs.`
            : `Archive "${deletingTask?.title ?? ""}"? Historical time logs will remain preserved in your reports.`
        }
        confirmLabel="Delete task"
        isPending={deleteMutation.isPending}
        onConfirm={() => {
          if (deletingTask) deleteMutation.mutate(deletingTask.id);
        }}
        onCancel={() => setDeletingTask(null)}
      />
    </div>
  );
}
