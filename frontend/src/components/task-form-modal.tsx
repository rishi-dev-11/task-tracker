"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { AnimatePresence, motion } from "motion/react";
import { Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { ApiError, apiFetch } from "@/lib/api-client";
import type { TaskEnhanceResponse, TaskOut, TaskStatus } from "@/types/api";

const taskFormSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Title is required.")
    .max(255, "Title must be 255 characters or fewer."),
  description: z.string().max(5000, "Description is too long.").optional(),
  status: z.enum(["pending", "in_progress", "completed"]),
});

type TaskFormValues = z.infer<typeof taskFormSchema>;

interface TaskFormModalProps {
  open: boolean;
  task?: TaskOut | null;
  onClose: () => void;
  onSaved: () => void;
}

function TaskFormModalBody({
  task,
  onClose,
  onSaved,
}: Omit<TaskFormModalProps, "open">) {
  const isEdit = Boolean(task);
  const [rawInput, setRawInput] = useState(task?.raw_input ?? "");
  const [enhancing, setEnhancing] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<TaskFormValues>({
    resolver: zodResolver(taskFormSchema),
    defaultValues: {
      title: task?.title ?? "",
      description: task?.description ?? "",
      status: task?.status ?? "pending",
    },
  });

  const handleEnhance = async () => {
    if (rawInput.trim().length < 2) return;
    setEnhancing(true);
    try {
      const suggestion = await apiFetch<TaskEnhanceResponse>("/tasks/enhance", {
        method: "POST",
        body: JSON.stringify({ raw_input: rawInput }),
      });
      setValue("title", suggestion.title, { shouldValidate: true });
      setValue("description", suggestion.description ?? "", {
        shouldValidate: true,
      });
      toast.success("Task structured");
    } catch {
      toast.error("Could not structure note right now.");
    } finally {
      setEnhancing(false);
    }
  };

  const onSubmit = async (values: TaskFormValues) => {
    setServerError(null);
    try {
      if (isEdit && task) {
        await apiFetch<TaskOut>(`/tasks/${task.id}`, {
          method: "PATCH",
          body: JSON.stringify({
            title: values.title,
            description: values.description?.trim() ? values.description : null,
            status: values.status as TaskStatus,
          }),
        });
      } else {
        await apiFetch<TaskOut>("/tasks", {
          method: "POST",
          body: JSON.stringify({
            title: values.title,
            description: values.description?.trim() ? values.description : null,
            raw_input: rawInput.trim() ? rawInput.trim() : null,
            status: values.status as TaskStatus,
          }),
        });
      }
      onSaved();
      toast.success(isEdit ? "Task updated" : "Task created");
      onClose();
    } catch (err) {
      const msg = err instanceof ApiError ? err.detail : "Failed to save task.";
      setServerError(msg);
      toast.error(msg);
    }
  };

  return (
    <motion.div
      key="task-modal-backdrop"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.15 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="task-modal-title"
    >
      <motion.div
        key="task-modal-panel"
        initial={{ opacity: 0, scale: 0.97, y: 6 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.97, y: 6 }}
        transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
        className="obsidian-card w-full max-w-lg rounded-2xl p-6 shadow-2xl"
      >
        <h2 id="task-modal-title" className="text-lg font-semibold tracking-[-0.02em] text-white">
          {isEdit ? "Edit Task" : "New Task"}
        </h2>

        {!isEdit && (
          <div className="mt-4 rounded-xl border border-white/[0.08] bg-[#0D0F13] p-3.5">
            <label
              htmlFor="modal-raw-input"
              className="mb-1.5 block text-xs font-medium text-slate-400"
            >
              Task note
            </label>
            <div className="flex gap-2">
              <Input
                id="modal-raw-input"
                placeholder="e.g. Follow up with designer on wireframes"
                value={rawInput}
                onChange={(e) => setRawInput(e.target.value)}
              />
              <Button
                type="button"
                variant="secondary"
                onClick={handleEnhance}
                disabled={enhancing || rawInput.trim().length < 2}
              >
                <Sparkles className="h-4 w-4 text-indigo-400" />
                {enhancing ? "Structuring..." : "Enhance"}
              </Button>
            </div>
          </div>
        )}

        {serverError && (
          <div
            role="alert"
            className="mt-4 rounded-lg border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-sm text-rose-300"
          >
            {serverError}
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="mt-4 space-y-4">
          <div>
            <label
              htmlFor="task-title-input"
              className="mb-1.5 block text-sm font-medium text-slate-200"
            >
              Title
            </label>
            <Input
              id="task-title-input"
              placeholder="Task title"
              {...register("title")}
            />
            {errors.title && (
              <p className="mt-1 text-xs text-rose-400">
                {errors.title.message}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="task-desc-input"
              className="mb-1.5 block text-sm font-medium text-slate-200"
            >
              Description
            </label>
            <Textarea
              id="task-desc-input"
              placeholder="Key deliverables, links, or checklist items..."
              {...register("description")}
            />
          </div>

          <div>
            <label
              htmlFor="task-status-select"
              className="mb-1.5 block text-sm font-medium text-slate-200"
            >
              Status
            </label>
            <select
              id="task-status-select"
              className="flex h-9 w-full rounded-lg border border-white/10 bg-[#0D0F13] px-3 py-1.5 text-sm text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/30"
              {...register("status")}
            >
              <option value="pending">Pending</option>
              <option value="in_progress">In Progress</option>
              <option value="completed">Completed</option>
            </select>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting
                ? "Saving..."
                : isEdit
                ? "Save changes"
                : "Create task"}
            </Button>
          </div>
        </form>
      </motion.div>
    </motion.div>
  );
}

export function TaskFormModal({
  open,
  task,
  onClose,
  onSaved,
}: TaskFormModalProps) {
  return (
    <AnimatePresence>
      {open && (
        <TaskFormModalBody
          key={task?.id ?? "new"}
          task={task}
          onClose={onClose}
          onSaved={onSaved}
        />
      )}
    </AnimatePresence>
  );
}
