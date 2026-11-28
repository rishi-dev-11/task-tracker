"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import SplitText from "@/components/SplitText";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { AUTH_ME_QUERY_KEY, useCurrentUser } from "@/hooks/use-auth";
import { ApiError, apiFetch } from "@/lib/api-client";
import type { UserOut } from "@/types/api";

const COMMON_TIMEZONES = [
  "UTC",
  "America/New_York",
  "America/Chicago",
  "America/Los_Angeles",
  "Europe/London",
  "Europe/Berlin",
  "Asia/Kolkata",
  "Asia/Tokyo",
  "Australia/Sydney",
];

export default function SettingsPage() {
  const queryClient = useQueryClient();
  const { data: user } = useCurrentUser();
  const [draftTimezone, setDraftTimezone] = useState<string | null>(null);
  const timezone = draftTimezone ?? user?.timezone ?? "UTC";
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const updateMutation = useMutation({
    mutationFn: (tz: string) =>
      apiFetch<UserOut>("/users/me", {
        method: "PATCH",
        body: JSON.stringify({ timezone: tz }),
      }),
    onSuccess: (updated) => {
      queryClient.setQueryData(AUTH_ME_QUERY_KEY, updated);
      queryClient.invalidateQueries({ queryKey: ["summaries"] });
      queryClient.invalidateQueries({ queryKey: ["time-logs"] });
      setFeedback({ type: "success", text: "Timezone updated." });
    },
    onError: (err) => {
      setFeedback({
        type: "error",
        text:
          err instanceof ApiError
            ? err.detail
            : "Could not update timezone.",
      });
    },
  });

  return (
    <div className="max-w-xl space-y-6">
      <div>
        <SplitText
          text="Settings"
          tag="h1"
          className="text-2xl font-semibold tracking-tight text-[var(--foreground)]"
          splitType="words"
          delay={30}
          duration={0.45}
          textAlign="left"
          trigger="mount"
        />
        <p className="text-sm text-[var(--muted-foreground)]">
          Configure your account and daily summary calendar timezone.
        </p>
      </div>

      <Card className="space-y-4">
        <div>
          <span className="text-xs font-medium uppercase tracking-wider text-[var(--muted-foreground)]">
            Account Email
          </span>
          <p className="mt-1 font-mono text-sm font-medium text-[var(--foreground)]">
            {user?.email}
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            setFeedback(null);
            updateMutation.mutate(timezone);
          }}
          className="space-y-3 border-t border-[var(--border)] pt-4"
        >
          <label
            htmlFor="settings-timezone"
            className="block text-sm font-medium text-[var(--foreground)]"
          >
            IANA Timezone
          </label>
          <Input
            id="settings-timezone"
            list="iana-timezone-list"
            className="font-mono text-xs"
            value={timezone}
            onChange={(e) => setDraftTimezone(e.target.value)}
          />
          <datalist id="iana-timezone-list">
            {COMMON_TIMEZONES.map((tz) => (
              <option key={tz} value={tz} />
            ))}
          </datalist>

          {feedback && (
            <p
              role="status"
              className={
                feedback.type === "success"
                  ? "text-xs text-emerald-600 dark:text-emerald-400"
                  : "text-xs text-rose-500"
              }
            >
              {feedback.text}
            </p>
          )}

          <Button type="submit" disabled={updateMutation.isPending}>
            {updateMutation.isPending ? "Saving..." : "Save timezone"}
          </Button>
        </form>
      </Card>
    </div>
  );
}
