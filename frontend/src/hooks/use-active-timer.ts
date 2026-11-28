"use client";

import { useEffect, useState } from "react";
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
  const [nowMs, setNowMs] = useState<number>(0);
  const [serverOffsetMs, setServerOffsetMs] = useState<number>(0);

  const query = useQuery({
    queryKey: ACTIVE_TIMER_QUERY_KEY,
    queryFn: async () => {
      const data = await apiFetch<ActiveTimerOut | null>("/time-logs/active");
      if (data) {
        const offset = Date.parse(data.server_now) - Date.now();
        setServerOffsetMs(Number.isNaN(offset) ? 0 : offset);
        setNowMs(Date.now());
      } else {
        setServerOffsetMs(0);
      }
      return data;
    },
    enabled,
    refetchOnWindowFocus: true,
    refetchOnMount: "always",
  });

  useEffect(() => {
    if (!query.data) return;
    const interval = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(interval);
  }, [query.data]);

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ["tasks"] });
    queryClient.invalidateQueries({ queryKey: ["active-timer"] });
    queryClient.invalidateQueries({ queryKey: ["time-logs"] });
    queryClient.invalidateQueries({ queryKey: ["daily-summary"] });
    queryClient.invalidateQueries({ queryKey: ["weekly-summary"] });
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

  const elapsedSeconds = query.data
    ? computeElapsedSeconds(query.data.started_at, serverOffsetMs, nowMs)
    : 0;

  return {
    activeTimer: query.data ?? null,
    isLoading: query.isLoading,
    elapsedSeconds,
    serverOffsetMs,
    stopActiveTimer: stopMutation.mutateAsync,
    isStopping: stopMutation.isPending,
  };
}
