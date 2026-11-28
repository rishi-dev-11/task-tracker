"use client";

import { useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  CheckSquare,
  Clock,
  LayoutDashboard,
  LogOut,
  Settings,
  Square,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useCurrentUser, useLogout } from "@/hooks/use-auth";
import { useActiveTimer } from "@/hooks/use-active-timer";
import { cn, formatDuration } from "@/lib/utils";

const NAV_ITEMS = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/tasks", label: "Tasks", icon: CheckSquare },
  { href: "/time-logs", label: "Time Logs", icon: Clock },
  { href: "/settings", label: "Settings", icon: Settings },
] as const;

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { data: user, isLoading, isError } = useCurrentUser();
  const logout = useLogout();
  const { activeTimer, elapsedSeconds, stopActiveTimer, isStopping } =
    useActiveTimer(Boolean(user));

  useEffect(() => {
    if (!isLoading && (isError || !user)) {
      router.replace("/login");
    }
  }, [isLoading, isError, user, router]);

  if (isLoading || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="surface-card rounded-xl px-5 py-3 text-sm text-[var(--muted-foreground)]">
          Loading workspace...
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col lg:flex-row">
      {/* Desktop Left Sidebar Rail */}
      <aside className="hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col lg:justify-between border-r border-[var(--border)] bg-[var(--card)]/95 backdrop-blur-md">
        <div className="p-4 space-y-6">
          <Link
            href="/dashboard"
            className="flex items-center gap-2.5 px-2 py-1 text-sm font-semibold tracking-tight text-[var(--foreground)]"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--primary)] text-[var(--primary-foreground)]">
              <Clock className="h-4 w-4" />
            </span>
            <span>ChronoTask</span>
          </Link>

          <nav aria-label="Main navigation" className="space-y-1">
            {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
              const active =
                pathname === href || pathname.startsWith(`${href}/`);
              return (
                <Link
                  key={href}
                  href={href}
                  className={cn(
                    "relative flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors duration-150",
                    active
                      ? "bg-[var(--muted)] text-[var(--foreground)]"
                      : "text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-[var(--muted)]/60"
                  )}
                >
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r-full bg-[var(--primary)]"
                    />
                  )}
                  <Icon className="h-4 w-4" />
                  {label}
                </Link>
              );
            })}
          </nav>

          {/* Desktop Sidebar Live Focus Widget */}
          {activeTimer && (
            <div
              role="status"
              aria-live="polite"
              className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3.5 space-y-2.5"
            >
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-emerald-500 animate-beacon" />
                <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                  Active Session
                </span>
              </div>
              <Link
                href={`/tasks/${activeTimer.task_id}`}
                className="block truncate text-sm font-medium text-[var(--foreground)] hover:underline"
              >
                {activeTimer.task_title}
              </Link>
              <div className="flex items-center justify-between pt-1">
                <span
                  data-testid="active-timer-clock"
                  className="font-mono text-lg font-bold tabular-nums text-emerald-700 dark:text-emerald-300"
                >
                  {formatDuration(elapsedSeconds)}
                </span>
                <Button
                  size="sm"
                  variant="destructive"
                  onClick={() => stopActiveTimer()}
                  disabled={isStopping}
                >
                  <Square className="h-3 w-3 fill-current" />
                  Stop
                </Button>
              </div>
            </div>
          )}
        </div>

        {/* Account Footer */}
        <div className="border-t border-[var(--border)] p-4 space-y-3">
          <div className="min-w-0">
            <p className="truncate text-xs font-medium text-[var(--foreground)]">
              {user.email}
            </p>
            <p className="truncate font-mono text-[11px] text-[var(--muted-foreground)]">
              {user.timezone}
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            className="w-full justify-start"
            onClick={() => logout.mutate()}
            disabled={logout.isPending}
            aria-label="Log out"
          >
            <LogOut className="h-3.5 w-3.5" />
            Logout
          </Button>
        </div>
      </aside>

      {/* Mobile / Tablet Top Header */}
      <header className="sticky top-0 z-30 lg:hidden border-b border-[var(--border)] bg-[var(--card)]/90 backdrop-blur-md">
        <div className="flex items-center justify-between px-4 py-2.5">
          <Link
            href="/dashboard"
            className="flex items-center gap-2 text-sm font-semibold text-[var(--foreground)]"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--primary)] text-[var(--primary-foreground)]">
              <Clock className="h-4 w-4" />
            </span>
            <span>ChronoTask</span>
          </Link>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => logout.mutate()}
            disabled={logout.isPending}
            aria-label="Log out mobile"
          >
            <LogOut className="h-4 w-4" />
          </Button>
        </div>

        <nav
          aria-label="Mobile navigation"
          className="flex border-t border-[var(--border)] px-2 py-1.5 justify-around"
        >
          {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
            const active = pathname === href || pathname.startsWith(`${href}/`);
            return (
              <Link
                key={href}
                href={href}
                className={cn(
                  "flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors",
                  active
                    ? "bg-[var(--muted)] text-[var(--foreground)]"
                    : "text-[var(--muted-foreground)]"
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </Link>
            );
          })}
        </nav>

        {activeTimer && (
          <div
            role="status"
            aria-live="polite"
            className="border-t border-emerald-500/30 bg-emerald-500/10 px-4 py-2 flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2 min-w-0">
              <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-500 animate-beacon" />
              <Link
                href={`/tasks/${activeTimer.task_id}`}
                className="truncate text-xs font-medium text-[var(--foreground)]"
              >
                {activeTimer.task_title}
              </Link>
            </div>
            <div className="flex items-center gap-2.5 shrink-0">
              <span className="font-mono text-xs font-semibold tabular-nums text-emerald-700 dark:text-emerald-300">
                {formatDuration(elapsedSeconds)}
              </span>
              <Button
                size="sm"
                variant="destructive"
                onClick={() => stopActiveTimer()}
                disabled={isStopping}
              >
                Stop
              </Button>
            </div>
          </div>
        )}
      </header>

      <main className="flex-1 min-w-0">
        <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-8 sm:py-8">
          {children}
        </div>
      </main>
    </div>
  );
}
