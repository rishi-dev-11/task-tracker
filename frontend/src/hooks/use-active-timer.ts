"use client";

import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api-client";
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

  const stopMutation = useMutation({
    mutationFn: () =>
      apiFetch<TimeLogOut>("/time-logs/active/stop", { method: "POST" }),
    onSuccess: () => {
      queryClient.setQueryData(ACTIVE_TIMER_QUERY_KEY, null);
      queryClient.invalidateQueries({ queryKey: ["time-logs"] });
      queryClient.invalidateQueries({ queryKey: ["tasks"] });
      queryClient.invalidateQueries({ queryKey: ["summaries"] });
    },
  });

  const elapsedSeconds = query.data
    ? computeElapsedSeconds(query.data.started_at, serverOffsetMs, nowMs)
    : 0;

  return {
    activeTimer: query.data ?? null,
    isLoading: query.isLoading,
    elapsedSeconds,
    stopActiveTimer: stopMutation.mutateAsync,
    isStopping: stopMutation.isPending,
  };
}
