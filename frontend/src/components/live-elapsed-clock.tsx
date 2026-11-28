"use client";

import { useEffect, useState } from "react";
import { computeElapsedSeconds } from "@/hooks/use-active-timer";
import { formatDuration, formatHumanDuration } from "@/lib/utils";

interface LiveElapsedClockProps {
  startedAt: string | null | undefined;
  serverOffsetMs: number;
  baseSeconds?: number;
  format?: "hms" | "human";
  className?: string;
  "data-testid"?: string;
}

export function LiveElapsedClock({
  startedAt,
  serverOffsetMs,
  baseSeconds = 0,
  format = "hms",
  className,
  "data-testid": testId,
}: LiveElapsedClockProps) {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    if (!startedAt) return;
    const interval = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(interval);
  }, [startedAt]);

  const liveSeconds = startedAt
    ? computeElapsedSeconds(startedAt, serverOffsetMs, nowMs)
    : 0;
  const total = baseSeconds + liveSeconds;

  return (
    <span data-testid={testId} className={className}>
      {format === "human" ? formatHumanDuration(total) : formatDuration(total)}
    </span>
  );
}
