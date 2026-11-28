"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Download, KeyRound, ShieldCheck, Timer } from "lucide-react";
import { toast } from "sonner";
import FadeContent from "@/components/react-bits/FadeContent";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { AUTH_ME_QUERY_KEY, useCurrentUser } from "@/hooks/use-auth";
import { ApiError, apiFetch } from "@/lib/api-client";
import type { UserOut } from "@/types/api";

const TIMEZONE_GROUPS = [
  { label: "Global", zones: ["UTC"] },
  {
    label: "Americas",
    zones: [
      "America/New_York",
      "America/Chicago",
      "America/Denver",
      "America/Los_Angeles",
      "America/Toronto",
      "America/Sao_Paulo",
    ],
  },
  {
    label: "Europe",
    zones: [
      "Europe/London",
      "Europe/Berlin",
      "Europe/Paris",
      "Europe/Amsterdam",
      "Europe/Zurich",
    ],
  },
  {
    label: "Asia & Pacific",
    zones: [
      "Asia/Kolkata",
      "Asia/Dubai",
      "Asia/Singapore",
      "Asia/Tokyo",
      "Australia/Sydney",
    ],
  },
];

const FOCUS_HOUR_OPTIONS = [1, 2, 3, 4, 5, 6, 7, 8, 10, 12];

export default function SettingsPage() {
  const queryClient = useQueryClient();
  const { data: user } = useCurrentUser();

  const [draftTimezone, setDraftTimezone] = useState<string | null>(null);
  const [draftFocusMinutes, setDraftFocusMinutes] = useState<number | null>(null);
  const [draftAutoComplete, setDraftAutoComplete] = useState<boolean | null>(null);
  const [draftIdleReminder, setDraftIdleReminder] = useState<boolean | null>(null);

  const timezone = draftTimezone ?? user?.timezone ?? "UTC";
  const focusMinutes = draftFocusMinutes ?? user?.daily_focus_target_minutes ?? 240;
  const autoCompleteOnStop =
    draftAutoComplete ?? user?.auto_complete_on_stop ?? false;
  const idleReminderEnabled =
    draftIdleReminder ?? user?.idle_reminder_enabled ?? false;

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const updatePrefsMutation = useMutation({
    mutationFn: (payload: {
      timezone?: string;
      daily_focus_target_minutes?: number;
      auto_complete_on_stop?: boolean;
      idle_reminder_enabled?: boolean;
    }) =>
      apiFetch<UserOut>("/users/me", {
        method: "PATCH",
        body: JSON.stringify(payload),
      }),
    onSuccess: (updated) => {
      queryClient.setQueryData(AUTH_ME_QUERY_KEY, updated);
      queryClient.invalidateQueries({ queryKey: ["summaries"] });
      queryClient.invalidateQueries({ queryKey: ["daily-summary"] });
      queryClient.invalidateQueries({ queryKey: ["weekly-summary"] });
      queryClient.invalidateQueries({ queryKey: ["time-logs"] });
      toast.success("Preferences saved");
    },
    onError: (err) => {
      toast.error(
        err instanceof ApiError ? err.detail : "Could not save preferences."
      );
    },
  });

  const changePasswordMutation = useMutation({
    mutationFn: () =>
      apiFetch<void>("/auth/change-password", {
        method: "POST",
        body: JSON.stringify({
          current_password: currentPassword,
          new_password: newPassword,
        }),
      }),
    onSuccess: () => {
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      toast.success("Password updated successfully");
    },
    onError: (err) => {
      toast.error(
        err instanceof ApiError ? err.detail : "Could not update password."
      );
    },
  });

  const handleExportCsv = async () => {
    try {
      const response = await fetch("/api/v1/time-logs/export", {
        credentials: "include",
      });
      if (!response.ok) {
        throw new Error("Export failed");
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "time-logs.csv";
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      toast.success("Time logs exported");
    } catch {
      toast.error("Unable to export time logs right now.");
    }
  };

  const allKnownZones = TIMEZONE_GROUPS.flatMap((g) => g.zones);
  const hasCustomZone = !allKnownZones.includes(timezone);

  return (
    <FadeContent trigger="mount" duration={300} className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-[-0.02em] text-white">
          Settings
        </h1>
        <p className="text-sm text-slate-400">
          Manage your calendar timezone, focus targets, timer behavior, and account security.
        </p>
      </div>

      {/* Calendar & Focus Target */}
      <Card className="p-0 overflow-hidden">
        <div className="border-b border-white/[0.08] px-5 py-3.5">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Calendar & Daily Focus Target
          </h2>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            updatePrefsMutation.mutate({
              timezone,
              daily_focus_target_minutes: focusMinutes,
            });
          }}
          className="p-5 space-y-4"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="settings-timezone"
                className="mb-1.5 block text-xs font-medium text-slate-300"
              >
                IANA Timezone
              </label>
              <select
                id="settings-timezone"
                value={timezone}
                onChange={(e) => setDraftTimezone(e.target.value)}
                className="flex h-9 w-full rounded-lg border border-white/10 bg-[#0D0F13] px-3 py-1.5 font-mono text-xs text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/30"
              >
                {hasCustomZone && (
                  <option value={timezone}>{timezone} (Current)</option>
                )}
                {TIMEZONE_GROUPS.map((group) => (
                  <optgroup key={group.label} label={group.label}>
                    {group.zones.map((tz) => (
                      <option key={tz} value={tz}>
                        {tz}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="settings-focus-target"
                className="mb-1.5 block text-xs font-medium text-slate-300"
              >
                Daily Focus Target
              </label>
              <select
                id="settings-focus-target"
                value={focusMinutes}
                onChange={(e) => setDraftFocusMinutes(Number(e.target.value))}
                className="flex h-9 w-full rounded-lg border border-white/10 bg-[#0D0F13] px-3 py-1.5 font-mono text-xs text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/30"
              >
                {FOCUS_HOUR_OPTIONS.map((hrs) => (
                  <option key={hrs} value={hrs * 60}>
                    {hrs} {hrs === 1 ? "hour" : "hours"} / day
                  </option>
                ))}
              </select>
            </div>
          </div>

          <Button type="submit" disabled={updatePrefsMutation.isPending}>
            {updatePrefsMutation.isPending ? "Saving..." : "Save calendar & goal"}
          </Button>
        </form>
      </Card>

      {/* Timer Behavior Preferences */}
      <Card className="p-0 overflow-hidden">
        <div className="flex items-center gap-2 border-b border-white/[0.08] px-5 py-3.5">
          <Timer className="h-4 w-4 text-indigo-400" />
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Timer Behavior
          </h2>
        </div>
        <div className="divide-y divide-white/[0.06] px-5">
          <label className="flex items-center justify-between gap-4 py-4 cursor-pointer">
            <div>
              <p className="text-sm font-medium text-slate-100">
                Auto-complete task when timer stops
              </p>
              <p className="text-xs text-slate-400">
                Automatically transition active tasks to Completed when stopping a session.
              </p>
            </div>
            <input
              type="checkbox"
              aria-label="Auto-complete task when timer stops"
              checked={autoCompleteOnStop}
              onChange={(e) => {
                const next = e.target.checked;
                setDraftAutoComplete(next);
                updatePrefsMutation.mutate({ auto_complete_on_stop: next });
              }}
              className="h-4 w-4 accent-[#6366F1] rounded cursor-pointer"
            />
          </label>

          <label className="flex items-center justify-between gap-4 py-4 cursor-pointer">
            <div>
              <p className="text-sm font-medium text-slate-100">
                Idle reminder notification
              </p>
              <p className="text-xs text-slate-400">
                Receive a gentle reminder when a timer runs continuously for extended periods.
              </p>
            </div>
            <input
              type="checkbox"
              aria-label="Idle reminder notification"
              checked={idleReminderEnabled}
              onChange={(e) => {
                const next = e.target.checked;
                setDraftIdleReminder(next);
                updatePrefsMutation.mutate({ idle_reminder_enabled: next });
              }}
              className="h-4 w-4 accent-[#6366F1] rounded cursor-pointer"
            />
          </label>
        </div>
      </Card>

      {/* Security: Change Password */}
      <Card className="p-0 overflow-hidden">
        <div className="flex items-center gap-2 border-b border-white/[0.08] px-5 py-3.5">
          <ShieldCheck className="h-4 w-4 text-emerald-400" />
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Security
          </h2>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (newPassword.length < 8) {
              toast.error("New password must be at least 8 characters.");
              return;
            }
            if (newPassword !== confirmPassword) {
              toast.error("New passwords do not match.");
              return;
            }
            changePasswordMutation.mutate();
          }}
          className="p-5 space-y-4"
        >
          <div className="text-xs text-slate-400">
            Signed in as{" "}
            <span className="font-mono text-slate-200">{user?.email}</span>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label
                htmlFor="current-pw"
                className="mb-1 block text-xs font-medium text-slate-300"
              >
                Current password
              </label>
              <Input
                id="current-pw"
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                required
              />
            </div>
            <div>
              <label
                htmlFor="new-pw"
                className="mb-1 block text-xs font-medium text-slate-300"
              >
                New password
              </label>
              <Input
                id="new-pw"
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
              />
            </div>
            <div>
              <label
                htmlFor="confirm-pw"
                className="mb-1 block text-xs font-medium text-slate-300"
              >
                Confirm new password
              </label>
              <Input
                id="confirm-pw"
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
              />
            </div>
          </div>
          <Button
            type="submit"
            variant="secondary"
            disabled={changePasswordMutation.isPending}
          >
            <KeyRound className="h-3.5 w-3.5" />
            {changePasswordMutation.isPending ? "Updating..." : "Change Password"}
          </Button>
        </form>
      </Card>

      {/* Data Portability */}
      <Card className="p-0 overflow-hidden">
        <div className="border-b border-white/[0.08] px-5 py-3.5">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Data Portability
          </h2>
        </div>
        <div className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-medium text-slate-100">
              Export Time Logs (CSV)
            </p>
            <p className="text-xs text-slate-400">
              Download all recorded work sessions formatted in your configured timezone.
            </p>
          </div>
          <Button variant="outline" onClick={handleExportCsv}>
            <Download className="h-4 w-4" />
            Export Time Logs (CSV)
          </Button>
        </div>
      </Card>
    </FadeContent>
  );
}
