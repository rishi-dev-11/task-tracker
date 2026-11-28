"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Clock,
  Loader2,
  Pencil,
  Play,
  Plus,
  Search,
  Sparkles,
  Square,
  Trash2,
} from "lucide-react";
import SplitText from "@/components/SplitText";
import { TaskFormModal } from "@/components/task-form-modal";
import { Button } from "@/components/ui/button";
import { Card, StatusBadge } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input, Textarea } from "@/components/ui/input";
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

const STATUS_BORDER: Record<TaskStatus, string> = {
  pending: "border-l-amber-500",
  in_progress: "border-l-indigo-500",
  completed: "border-l-emerald-500",
};

const NEXT_STATUS: Record<TaskStatus, TaskStatus> = {
  pending: "in_progress",
  in_progress: "completed",
  completed: "pending",
};

export default function TasksPage() {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<TaskStatus | "all">("all");
  const [search, setSearch] = useState("");
  const [quickInput, setQuickInput] = useState("");
  const [enhancePreview, setEnhancePreview] =
    useState<TaskEnhanceResponse | null>(null);
  const [previewTitle, setPreviewTitle] = useState("");
  const [previewDescription, setPreviewDescription] = useState("");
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
      setPreviewTitle("");
      setPreviewDescription("");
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
      setPreviewTitle(data.title);
      setPreviewDescription(data.description ?? "");
      setActionError(null);
    },
    onError: () => {
      setActionError("Enhancement failed; you can still create the task directly.");
    },
  });

  const statusCycleMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: TaskStatus }) =>
      apiFetch<TaskOut>(`/tasks/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      }),
    onSuccess: invalidateAll,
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
        title: previewTitle.trim() || enhancePreview.title,
        description: previewDescription.trim() || null,
      });
    } else {
      quickCreateMutation.mutate({ raw_input: quickInput.trim() });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <SplitText
            text="Tasks"
            tag="h1"
            className="text-2xl font-semibold tracking-tight text-[var(--foreground)]"
            splitType="words"
            delay={30}
            duration={0.45}
            textAlign="left"
            trigger="mount"
          />
          <p className="text-sm text-[var(--muted-foreground)]">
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

      {/* Natural-language Command Bar */}
      <Card className="p-4">
        <form onSubmit={handleQuickSubmit} className="space-y-3">
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input
              aria-label="Quick add task"
              placeholder="Try: 'follow up with designer' or 'audit auth and verify csrf'"
              value={quickInput}
              onChange={(e) => {
                setQuickInput(e.target.value);
                if (actionError) setActionError(null);
                if (enhancePreview && enhancePreview.raw_input !== e.target.value) {
                  setEnhancePreview(null);
                }
              }}
            />
            <div className="flex gap-2 shrink-0">
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  if (quickInput.trim().length < 2) {
                    setActionError("Enter at least 2 characters to use AI Enhance.");
                    return;
                  }
                  enhanceMutation.mutate(quickInput.trim());
                }}
                disabled={enhanceMutation.isPending || !quickInput.trim()}
              >
                {enhanceMutation.isPending ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin text-[var(--primary)]" />
                    Structuring...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4 text-[var(--primary)]" />
                    AI Enhance
                  </>
                )}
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
            <div
              data-testid="ai-suggestion-preview"
              className="rounded-lg border border-indigo-500/35 bg-indigo-500/10 p-4 space-y-3 animate-stagger-in"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-md border border-indigo-500/30 bg-indigo-500/15 px-2 py-0.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--primary)]">
                  <Sparkles className="h-3 w-3" />
                  {enhancePreview.enhanced_by_ai
                    ? "AI Structured"
                    : "Smart Formatted"}
                </span>
                <span className="text-xs text-[var(--muted-foreground)] truncate max-w-md">
                  Original: <span className="italic">{enhancePreview.raw_input}</span>
                </span>
              </div>

              <div className="space-y-2">
                <div>
                  <label
                    htmlFor="preview-title-input"
                    className="mb-1 block text-xs font-medium text-[var(--muted-foreground)]"
                  >
                    Title
                  </label>
                  <Input
                    id="preview-title-input"
                    aria-label="Preview title"
                    value={previewTitle}
                    onChange={(e) => setPreviewTitle(e.target.value)}
                    className="font-medium"
                  />
                </div>
                <div>
                  <label
                    htmlFor="preview-description-input"
                    className="mb-1 block text-xs font-medium text-[var(--muted-foreground)]"
                  >
                    Description
                  </label>
                  <Textarea
                    id="preview-description-input"
                    aria-label="Preview description"
                    value={previewDescription}
                    onChange={(e) => setPreviewDescription(e.target.value)}
                    placeholder="Structured details..."
                    className="min-h-[68px] text-xs"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setEnhancePreview(null);
                    setPreviewTitle("");
                    setPreviewDescription("");
                  }}
                >
                  Discard
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={quickCreateMutation.isPending || !previewTitle.trim()}
                  onClick={() =>
                    quickCreateMutation.mutate({
                      raw_input: enhancePreview.raw_input,
                      title: previewTitle.trim(),
                      description: previewDescription.trim() || null,
                    })
                  }
                >
                  {quickCreateMutation.isPending ? "Saving..." : "Save Enhanced Task"}
                </Button>
              </div>
            </div>
          )}
        </form>
      </Card>

      {actionError && (
        <div
          role="alert"
          className="rounded-lg border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-sm text-rose-600 dark:text-rose-300"
        >
          {actionError}
        </div>
      )}

      {/* Filter Tabs & Search */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div
          className="inline-flex flex-wrap gap-1 rounded-lg border border-[var(--border)] bg-[var(--muted)] p-1"
          role="tablist"
          aria-label="Task status filter"
        >
          {STATUS_TABS.map((tab) => {
            const active = statusFilter === tab.value;
            return (
              <button
                key={tab.value}
                role="tab"
                aria-selected={active}
                onClick={() => setStatusFilter(tab.value)}
                className={cn(
                  "rounded-md px-3 py-1 text-xs font-medium transition-all duration-150 cursor-pointer",
                  active
                    ? "bg-[var(--card)] text-[var(--foreground)] border border-[var(--border)]"
                    : "text-[var(--muted-foreground)] hover:text-[var(--foreground)] border border-transparent"
                )}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--muted-foreground)]" />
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
            <Card key={i} className="h-24 animate-pulse bg-[var(--muted)]" />
          ))}
        </div>
      )}

      {tasksQuery.isError && (
        <Card className="border-rose-500/40 bg-rose-500/10 text-sm text-rose-600 dark:text-rose-300">
          Failed to load tasks. Please refresh.
        </Card>
      )}

      {tasksQuery.data && tasksQuery.data.items.length === 0 && (
        <Card className="text-center py-10">
          <p className="text-sm text-[var(--foreground)]">No tasks match your view.</p>
          <p className="mt-1 text-xs text-[var(--muted-foreground)]">
            Create a task above to start tracking your time.
          </p>
        </Card>
      )}

      {tasksQuery.data && tasksQuery.data.items.length > 0 && (
        <div className="space-y-2.5">
          {tasksQuery.data.items.map((task, idx) => (
            <Card
              key={task.id}
              interactive
              style={{ animationDelay: `${Math.min(idx * 35, 240)}ms` }}
              className={cn(
                "animate-stagger-in border-l-[3px] flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between",
                STATUS_BORDER[task.status],
                task.has_active_timer && "ring-1 ring-emerald-500/40"
              )}
            >
              <div className="min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2.5">
                  {task.has_active_timer && (
                    <span
                      aria-label="Timer running"
                      className="h-2 w-2 rounded-full bg-emerald-500 animate-beacon"
                    />
                  )}
                  <Link
                    href={`/tasks/${task.id}`}
                    className="text-sm font-semibold text-[var(--foreground)] hover:text-[var(--primary)] truncate"
                  >
                    {task.title}
                  </Link>
                  <button
                    type="button"
                    title="Click to cycle status"
                    onClick={() =>
                      statusCycleMutation.mutate({
                        id: task.id,
                        status: NEXT_STATUS[task.status],
                      })
                    }
                    className="cursor-pointer"
                  >
                    <StatusBadge status={task.status} />
                  </button>
                  <span className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--muted)] px-2 py-0.5 font-mono text-xs tabular-nums text-[var(--muted-foreground)]">
                    <Clock className="h-3 w-3" />
                    {formatHumanDuration(task.total_tracked_seconds)}
                  </span>
                </div>
                {task.description && (
                  <p className="text-sm text-[var(--muted-foreground)] line-clamp-2 whitespace-pre-line">
                    {task.description}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {task.has_active_timer ? (
                  <Button
                    size="sm"
                    variant="destructive"
                    onClick={() => stopTimerMutation.mutate(task.id)}
                    disabled={stopTimerMutation.isPending}
                  >
                    <Square className="h-3 w-3 fill-current" />
                    Stop
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    variant="success"
                    onClick={() => startTimerMutation.mutate(task.id)}
                    disabled={startTimerMutation.isPending}
                  >
                    <Play className="h-3 w-3 fill-current" />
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
                  <Trash2 className="h-4 w-4 text-rose-500" />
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
