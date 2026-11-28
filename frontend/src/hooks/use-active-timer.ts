"use client";

import { useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ApiError, apiFetch } from "@/lib/api-client";
import { formatHumanDuration } from "@/lib/utils";
import type { ActiveTimerOut, TimeLogOut } from "@/types/api";

export const ACTIVE_TIMER_QUERY_KEY = ["time-logs", "active"] as const;

export function computeElapsedSeconds(
  startedAtIso: string,
  serverOffsetMs: number,
  nowMs: number = Date.now()
): number {
  const startedMs = Date.parse(startedAtIso);
  if (Number.isNaN(startedMs)) return 0;
  return Math.max(0, Math.floor((nowMs + serverOffsetMs - startedMs) / 1000));
}

export function useActiveTimer(enabled = true) {
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: ACTIVE_TIMER_QUERY_KEY,
    queryFn: () => apiFetch<ActiveTimerOut | null>("/time-logs/active"),
    enabled,
    refetchOnWindowFocus: true,
    refetchOnMount: "always",
  });

  const serverNow = query.data?.server_now;
  const serverOffsetMs = useMemo(() => {
    if (!serverNow || !query.dataUpdatedAt) return 0;
    const serverMs = Date.parse(serverNow);
    return Number.isNaN(serverMs) ? 0 : serverMs - query.dataUpdatedAt;
  }, [serverNow, query.dataUpdatedAt]);

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ["tasks"] });
    queryClient.invalidateQueries({ queryKey: ACTIVE_TIMER_QUERY_KEY });
    queryClient.invalidateQueries({ queryKey: ["time-logs"] });
    queryClient.invalidateQueries({ queryKey: ["summaries"] });
  };

  const stopMutation = useMutation({
    mutationFn: () =>
      apiFetch<TimeLogOut>("/time-logs/active/stop", { method: "POST" }),
    onSuccess: (log) => {
      queryClient.setQueryData(ACTIVE_TIMER_QUERY_KEY, null);
      invalidateAll();
      toast.success(
        `Session logged (${formatHumanDuration(log.duration_seconds ?? 0)})`,
        {
          action: {
            label: "Mark Completed",
            onClick: async () => {
              try {
                await apiFetch(`/tasks/${log.task_id}`, {
                  method: "PATCH",
                  body: JSON.stringify({ status: "completed" }),
                });
                invalidateAll();
                toast.success("Task marked as completed");
              } catch (err) {
                toast.error(
                  err instanceof ApiError
                    ? err.detail
                    : "Could not mark task completed"
                );
              }
            },
          },
        }
      );
    },
    onError: (err) => {
      toast.error(
        err instanceof ApiError ? err.detail : "Unable to stop timer."
      );
    },
  });

  return {
    activeTimer: query.data ?? null,
    isLoading: query.isLoading,
    serverOffsetMs,
    stopActiveTimer: stopMutation.mutateAsync,
    isStopping: stopMutation.isPending,
  };
}
