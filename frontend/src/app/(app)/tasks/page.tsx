"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "motion/react";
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
import { toast } from "sonner";
import FadeContent from "@/components/react-bits/FadeContent";
import ShinyText from "@/components/react-bits/ShinyText";
import { TaskFormModal } from "@/components/task-form-modal";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input, Textarea } from "@/components/ui/input";
import { ACTIVE_TIMER_QUERY_KEY } from "@/hooks/use-active-timer";
import { useCurrentUser } from "@/hooks/use-auth";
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

const STATUS_DOT: Record<TaskStatus, string> = {
  pending: "bg-amber-400",
  in_progress: "bg-sky-400",
  completed: "bg-emerald-400",
};

type TaskSortOption =
  | "newest"
  | "most_tracked"
  | "title_asc"
  | "status";

const SORT_OPTIONS: {
  value: TaskSortOption;
  label: string;
  sortBy: "created_at" | "total_tracked_seconds" | "title" | "status";
  order: "asc" | "desc";
}[] = [
  { value: "newest", label: "Sort: Newest", sortBy: "created_at", order: "desc" },
  {
    value: "most_tracked",
    label: "Sort: Most Tracked",
    sortBy: "total_tracked_seconds",
    order: "desc",
  },
  { value: "title_asc", label: "Sort: Title (A–Z)", sortBy: "title", order: "asc" },
  { value: "status", label: "Sort: Status", sortBy: "status", order: "asc" },
];

export default function TasksPage() {
  const queryClient = useQueryClient();
  const { data: user } = useCurrentUser();
  const [statusFilter, setStatusFilter] = useState<TaskStatus | "all">("all");
  const [sortOption, setSortOption] = useState<TaskSortOption>("newest");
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

  const activeSort =
    SORT_OPTIONS.find((opt) => opt.value === sortOption) ?? SORT_OPTIONS[0];

  const tasksQuery = useQuery({
    queryKey: ["tasks", statusFilter, search, sortOption],
    queryFn: () => {
      const params = new URLSearchParams();
      if (statusFilter !== "all") params.set("status", statusFilter);
      if (search.trim()) params.set("search", search.trim());
      params.set("sort_by", activeSort.sortBy);
      params.set("order", activeSort.order);
      params.set("limit", "50");
      return apiFetch<TaskListResponse>(`/tasks?${params.toString()}`);
    },
  });

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ["tasks"] });
    queryClient.invalidateQueries({ queryKey: ["active-timer"] });
    queryClient.invalidateQueries({ queryKey: ACTIVE_TIMER_QUERY_KEY });
    queryClient.invalidateQueries({ queryKey: ["time-logs"] });
    queryClient.invalidateQueries({ queryKey: ["daily-summary"] });
    queryClient.invalidateQueries({ queryKey: ["weekly-summary"] });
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
    onSuccess: (created) => {
      setQuickInput("");
      setEnhancePreview(null);
      setPreviewTitle("");
      setPreviewDescription("");
      setActionError(null);
      invalidateAll();
      toast.success(`Task created: "${created.title}"`);
    },
    onError: (err) => {
      const msg = err instanceof ApiError ? err.detail : "Could not create task.";
      setActionError(msg);
      toast.error(msg);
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
      toast.success("AI structured draft ready");
    },
    onError: () => {
      const msg = "Enhancement failed; you can still create the task directly.";
      setActionError(msg);
      toast.error(msg);
    },
  });

  const statusUpdateMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: TaskStatus }) =>
      apiFetch<TaskOut>(`/tasks/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      }),
    onSuccess: (updated) => {
      invalidateAll();
      toast.success(`Moved "${updated.title}" to ${updated.status.replace("_", " ")}`);
    },
    onError: (err) => {
      toast.error(err instanceof ApiError ? err.detail : "Status update failed");
    },
  });

  const startTimerMutation = useMutation({
    mutationFn: (task: TaskOut) =>
      apiFetch<TimeLogOut>(`/tasks/${task.id}/timer/start`, { method: "POST" }).then(
        (log) => ({ log, wasPending: task.status === "pending" })
      ),
    onSuccess: ({ wasPending }) => {
      setActionError(null);
      invalidateAll();
      toast.success(
        wasPending
          ? "Timer started — moved to In Progress"
          : "Timer started"
      );
    },
    onError: (err) => {
      const msg = err instanceof ApiError ? err.detail : "Unable to start timer.";
      setActionError(msg);
      toast.error(msg);
    },
  });

  const stopTimerMutation = useMutation({
    mutationFn: (taskId: string) =>
      apiFetch<TimeLogOut>(`/tasks/${taskId}/timer/stop`, {
        method: "POST",
        body: JSON.stringify({
          mark_completed: Boolean(user?.auto_complete_on_stop),
        }),
      }),
    onSuccess: (log) => {
      setActionError(null);
      invalidateAll();
      if (user?.auto_complete_on_stop) {
        toast.success(
          `Session logged (${formatHumanDuration(log.duration_seconds ?? 0)}) — task completed`
        );
      } else {
        toast.success(
          `Session logged (${formatHumanDuration(log.duration_seconds ?? 0)})`,
          {
            action: {
              label: "Mark Completed",
              onClick: () => {
                statusUpdateMutation.mutate({
                  id: log.task_id,
                  status: "completed",
                });
              },
            },
          }
        );
      }
    },
    onError: (err) => {
      const msg = err instanceof ApiError ? err.detail : "Unable to stop timer.";
      setActionError(msg);
      toast.error(msg);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (taskId: string) =>
      apiFetch<void>(`/tasks/${taskId}`, { method: "DELETE" }),
    onSuccess: () => {
      setDeletingTask(null);
      setActionError(null);
      invalidateAll();
      toast.success("Task deleted");
    },
    onError: (err) => {
      const msg = err instanceof ApiError ? err.detail : "Unable to delete task.";
      setActionError(msg);
      toast.error(msg);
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

  const tasks = tasksQuery.data?.items ?? [];

  return (
    <FadeContent trigger="mount" duration={300} className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-[-0.02em] text-white">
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

      {/* Unified Command-Style Quick Add Bar */}
      <div className="rounded-xl border border-white/10 bg-[#111318] p-2 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.05)]">
        <form onSubmit={handleQuickSubmit} className="space-y-2">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <Input
              aria-label="Quick add task"
              placeholder="e.g. Follow up with designer on wireframes"
              value={quickInput}
              onChange={(e) => {
                setQuickInput(e.target.value);
                if (actionError) setActionError(null);
                if (enhancePreview && enhancePreview.raw_input !== e.target.value) {
                  setEnhancePreview(null);
                }
              }}
              className="border-transparent bg-transparent focus-visible:ring-0 focus-visible:border-transparent"
            />
            <div className="flex gap-2 shrink-0">
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  if (quickInput.trim().length < 2) {
                    const msg = "Enter at least 2 characters to use AI Enhance.";
                    setActionError(msg);
                    toast.error(msg);
                    return;
                  }
                  enhanceMutation.mutate(quickInput.trim());
                }}
                disabled={enhanceMutation.isPending || !quickInput.trim()}
              >
                {enhanceMutation.isPending ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin text-indigo-400" />
                    Structuring...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4 text-indigo-400" />
                    <ShinyText
                      text="AI Enhance"
                      color="#cbd5e1"
                      shineColor="#ffffff"
                      speed={2.5}
                    />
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

          <AnimatePresence>
            {enhancePreview && (
              <motion.div
                key="ai-preview"
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.2 }}
                data-testid="ai-suggestion-preview"
                className="overflow-hidden rounded-lg border border-indigo-500/30 bg-[#0D0F13] p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-md border border-indigo-500/30 bg-indigo-500/15 px-2 py-0.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-indigo-300">
                    <Sparkles className="h-3 w-3" />
                    AI Structured
                  </span>
                </div>

                <div className="space-y-2.5">
                  <div>
                    <label
                      htmlFor="preview-title-input"
                      className="mb-1 block text-xs font-medium text-slate-400"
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
                      className="mb-1 block text-xs font-medium text-slate-400"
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
              </motion.div>
            )}
          </AnimatePresence>
        </form>
      </div>

      {actionError && (
        <div
          role="alert"
          className="rounded-lg border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-sm text-rose-300"
        >
          {actionError}
        </div>
      )}

      {/* Filter Tabs with Shared-Element Pill + Search */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div
          className="inline-flex flex-wrap gap-1 rounded-lg border border-white/[0.08] bg-[#111318] p-1"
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
                  "relative rounded-md px-3 py-1.5 text-xs font-medium transition-colors duration-150 cursor-pointer",
                  active ? "text-white" : "text-slate-400 hover:text-slate-200"
                )}
              >
                {active && (
                  <motion.span
                    layoutId="task-filter-pill"
                    transition={{ type: "spring", stiffness: 380, damping: 30 }}
                    className="absolute inset-0 rounded-md bg-[#6366F1]"
                  />
                )}
                <span className="relative z-10">{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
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
          <select
            aria-label="Sort tasks"
            value={sortOption}
            onChange={(e) => setSortOption(e.target.value as TaskSortOption)}
            className="h-9 rounded-lg border border-white/10 bg-[#0D0F13] px-3 text-xs font-medium text-slate-200 focus:border-indigo-500/60 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 cursor-pointer"
          >
            {SORT_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Task List (Single clean card per row with AnimatePresence) */}
      {tasksQuery.isLoading && (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Card key={i} className="h-24 animate-pulse bg-[#111318]" />
          ))}
        </div>
      )}

      {tasksQuery.isError && (
        <Card className="border-rose-500/35 bg-rose-500/10 text-sm text-rose-300">
          Failed to load tasks. Please refresh.
        </Card>
      )}

      {tasksQuery.data && tasks.length === 0 && (
        <Card className="text-center py-12">
          <p className="text-sm text-slate-200">No tasks match your view.</p>
          <p className="mt-1 text-xs text-slate-500">
            Create a task above to start tracking your time.
          </p>
        </Card>
      )}

      {tasksQuery.data && tasks.length > 0 && (
        <div className="space-y-2.5">
          <AnimatePresence initial={false}>
            {tasks.map((task) => (
              <motion.div
                key={task.id}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                className={cn(
                  "obsidian-card rounded-xl p-4 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between transition-colors duration-150 hover:bg-white/[0.02]",
                  task.has_active_timer &&
                    "bg-indigo-500/[0.05] border-indigo-500/35 hover:bg-indigo-500/[0.07]"
                )}
              >
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span
                      aria-hidden="true"
                      className={cn(
                        "h-2 w-2 rounded-full",
                        task.has_active_timer
                          ? "bg-emerald-400 animate-beacon"
                          : STATUS_DOT[task.status]
                      )}
                    />
                    <Link
                      href={`/tasks/${task.id}`}
                      className="text-sm font-semibold text-white hover:text-indigo-400 truncate"
                    >
                      {task.title}
                    </Link>
                    <span className="inline-flex items-center gap-1 rounded-md border border-white/[0.08] bg-[#0D0F13] px-2 py-0.5 font-mono text-xs tabular-nums text-slate-300">
                      <Clock className="h-3 w-3 text-slate-400" />
                      {formatHumanDuration(task.total_tracked_seconds)}
                    </span>
                  </div>
                  {task.description && (
                    <p className="text-xs text-slate-400 line-clamp-2 whitespace-pre-line pl-4">
                      {task.description}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <select
                    aria-label={`Status for ${task.title}`}
                    value={task.status}
                    onChange={(e) =>
                      statusUpdateMutation.mutate({
                        id: task.id,
                        status: e.target.value as TaskStatus,
                      })
                    }
                    className="h-8 rounded-lg border border-white/10 bg-[#0D0F13] px-2.5 text-xs text-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/30"
                  >
                    <option value="pending">Pending</option>
                    <option value="in_progress">In Progress</option>
                    <option value="completed">Completed</option>
                  </select>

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
                      onClick={() => startTimerMutation.mutate(task)}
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
                    <Trash2 className="h-4 w-4 text-rose-400" />
                  </Button>
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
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
            ? `"${deletingTask.title}" has an active timer. Deleting it will permanently remove the task and its recorded time logs.`
            : `Permanently delete "${deletingTask?.title ?? ""}" and all of its recorded time logs? This cannot be undone.`
        }
        confirmLabel="Delete task"
        isPending={deleteMutation.isPending}
        onConfirm={() => {
          if (deletingTask) deleteMutation.mutate(deletingTask.id);
        }}
        onCancel={() => setDeletingTask(null)}
      />
    </FadeContent>
  );
}
