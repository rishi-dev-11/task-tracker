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
        <div className="card-3d rounded-2xl px-6 py-4 text-sm text-slate-300">
          Loading workspace...
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col">
      {/* Top Navigation */}
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-slate-950/75 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
          <div className="flex items-center gap-6">
            <Link
              href="/dashboard"
              className="flex items-center gap-2.5 text-base font-semibold tracking-tight text-white"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 shadow-lg shadow-indigo-500/30">
                <Clock className="h-4 w-4 text-white" />
              </span>
              <span>ChronoTask</span>
            </Link>

            <nav aria-label="Main navigation" className="hidden md:flex items-center gap-1">
              {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
                const active =
                  pathname === href || pathname.startsWith(`${href}/`);
                return (
                  <Link
                    key={href}
                    href={href}
                    className={cn(
                      "flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium transition-colors",
                      active
                        ? "bg-indigo-500/15 text-indigo-300 border border-indigo-500/30"
                        : "text-slate-400 hover:bg-slate-800/60 hover:text-slate-100"
                    )}
                  >
                    <Icon className="h-4 w-4" />
                    {label}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden sm:inline-block text-xs text-slate-400">
              {user.email} · {user.timezone}
            </span>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => logout.mutate()}
              disabled={logout.isPending}
              aria-label="Log out"
            >
              <LogOut className="h-4 w-4" />
              <span className="hidden sm:inline">Logout</span>
            </Button>
          </div>
        </div>

        {/* Mobile Navigation */}
        <nav
          aria-label="Mobile navigation"
          className="flex md:hidden border-t border-slate-800/70 px-2 py-1.5 justify-around"
        >
          {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
            const active = pathname === href || pathname.startsWith(`${href}/`);
            return (
              <Link
                key={href}
                href={href}
                className={cn(
                  "flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium",
                  active
                    ? "bg-indigo-500/15 text-indigo-300"
                    : "text-slate-400 hover:text-slate-100"
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </Link>
            );
          })}
        </nav>

        {/* Persistent Active Timer Bar */}
        {activeTimer && (
          <div
            role="status"
            aria-live="polite"
            className="border-t border-emerald-500/30 bg-gradient-to-r from-emerald-950/80 via-slate-900/90 to-indigo-950/80"
          >
            <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-2 sm:px-6">
              <div className="flex items-center gap-3 min-w-0">
                <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-emerald-400 animate-pulse-glow" />
                <span className="text-xs font-medium uppercase tracking-wider text-emerald-300">
                  Tracking
                </span>
                <Link
                  href={`/tasks/${activeTimer.task_id}`}
                  className="truncate text-sm font-medium text-white hover:underline"
                >
                  {activeTimer.task_title}
                </Link>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <span
                  data-testid="active-timer-clock"
                  className="font-mono text-base font-semibold tabular-nums text-emerald-300"
                >
                  {formatDuration(elapsedSeconds)}
                </span>
                <Button
                  size="sm"
                  variant="destructive"
                  onClick={() => stopActiveTimer()}
                  disabled={isStopping}
                >
                  <Square className="h-3.5 w-3.5 fill-current" />
                  Stop
                </Button>
              </div>
            </div>
          </div>
        )}
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6">
        {children}
      </main>
    </div>
  );
}
