"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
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
        <h1 className="text-2xl font-semibold tracking-tight text-white">
          Settings
        </h1>
        <p className="text-sm text-slate-400">
          Configure your account and daily summary calendar timezone.
        </p>
      </div>

      <Card className="space-y-4">
        <div>
          <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
            Account Email
          </span>
          <p className="mt-1 text-sm font-medium text-white">{user?.email}</p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            setFeedback(null);
            updateMutation.mutate(timezone);
          }}
          className="space-y-3 border-t border-slate-800/80 pt-4"
        >
          <label
            htmlFor="settings-timezone"
            className="block text-sm font-medium text-slate-200"
          >
            IANA Timezone
          </label>
          <Input
            id="settings-timezone"
            list="iana-timezone-list"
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
                  ? "text-xs text-emerald-300"
                  : "text-xs text-rose-300"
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
