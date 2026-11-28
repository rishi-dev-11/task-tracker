"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { Clock, LogOut, Menu, Square, X } from "lucide-react";
import { LiveElapsedClock } from "@/components/live-elapsed-clock";
import {
  BrandClockIcon,
  DashboardGridIcon,
  SettingsGearIcon,
  TasksCheckIcon,
  TimeLogsClockIcon,
} from "@/components/sidebar-icons";
import { Button } from "@/components/ui/button";
import { useCurrentUser, useLogout } from "@/hooks/use-auth";
import { useActiveTimer } from "@/hooks/use-active-timer";
import { cn } from "@/lib/utils";

const NAV_ITEMS = [
  { href: "/dashboard", label: "Dashboard", icon: DashboardGridIcon },
  { href: "/tasks", label: "Tasks", icon: TasksCheckIcon },
  { href: "/time-logs", label: "Time Logs", icon: TimeLogsClockIcon },
  { href: "/settings", label: "Settings", icon: SettingsGearIcon },
] as const;

export function AppShellSkeleton() {
  return (
    <div className="min-h-screen bg-[#090A0D]">
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block lg:w-[240px] border-r border-white/[0.08] bg-[#0D0F13]/95 p-4">
        <div className="space-y-6">
          <div className="flex items-center gap-2.5 px-2 py-1 text-sm font-semibold tracking-[-0.02em] text-white">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#6366F1] text-white">
              <Clock className="h-4 w-4" />
            </span>
            <span>ChronoTask</span>
          </div>
          <div className="space-y-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className="h-9 rounded-lg bg-white/[0.04] animate-pulse"
              />
            ))}
          </div>
        </div>
      </aside>
      <div className="lg:pl-[240px] flex min-h-screen flex-col">
        <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-8">
          <div className="space-y-4">
            <div className="h-8 w-48 rounded-lg bg-[#111318] animate-pulse" />
            <div className="h-32 rounded-xl border border-white/[0.08] bg-[#111318] animate-pulse" />
          </div>
        </main>
      </div>
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [hoveredNav, setHoveredNav] = useState<string | null>(null);
  const [logoHovered, setLogoHovered] = useState(false);
  const { data: user, isLoading, isError } = useCurrentUser();
  const logout = useLogout();
  const { activeTimer, serverOffsetMs, stopActiveTimer, isStopping } =
    useActiveTimer(Boolean(user));

  useEffect(() => {
    if (!isLoading && (isError || !user)) {
      router.replace("/login");
    }
  }, [isLoading, isError, user, router]);

  if (isLoading || !user) {
    return <AppShellSkeleton />;
  }

  const sidebarContent = (
    <div className="flex h-full min-h-0 flex-col gap-3 p-3.5">
      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto pr-0.5">
        <Link
          href="/dashboard"
          onClick={() => setDrawerOpen(false)}
          onMouseEnter={() => setLogoHovered(true)}
          onMouseLeave={() => setLogoHovered(false)}
          className="flex items-center gap-2.5 rounded-lg px-2 py-1 text-sm font-semibold tracking-[-0.02em] text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
        >
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#6366F1] text-white shadow-[inset_0_1px_0_0_rgba(255,255,255,0.2)]">
            <BrandClockIcon hovered={logoHovered} className="h-4 w-4" />
          </span>
          <span className="whitespace-nowrap">ChronoTask</span>
        </Link>

        <nav aria-label="Main navigation" className="space-y-1">
          {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
            const active =
              pathname === href || pathname.startsWith(`${href}/`);
            const isHovered = hoveredNav === href;
            return (
              <Link
                key={href}
                href={href}
                onClick={() => setDrawerOpen(false)}
                onMouseEnter={() => setHoveredNav(href)}
                onMouseLeave={() => setHoveredNav(null)}
                className={cn(
                  "relative flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40",
                  active
                    ? "text-white"
                    : "text-slate-400 hover:text-slate-200 hover:bg-white/[0.03]"
                )}
              >
                {active && (
                  <motion.span
                    layoutId="sidebar-active-pill"
                    transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                    className="absolute inset-0 rounded-lg bg-white/[0.07] border border-white/[0.08]"
                  />
                )}
                <Icon
                  hovered={isHovered}
                  className={cn(
                    "relative z-10 h-4 w-4 shrink-0",
                    active && "text-indigo-400"
                  )}
                />
                <span className="relative z-10 whitespace-nowrap">{label}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      {/* Bottom User Profile Card */}
      <div className="mt-auto shrink-0 rounded-xl border border-white/[0.08] bg-[#111318] p-3 space-y-2 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.04)]">
        <div className="min-w-0 space-y-1">
          <p
            className="truncate text-xs font-medium text-slate-200"
            title={user.email}
          >
            {user.email}
          </p>
          <span className="inline-flex max-w-full truncate items-center rounded-md border border-white/10 bg-white/[0.04] px-2 py-0.5 font-mono text-[11px] text-slate-400">
            {user.timezone}
          </span>
        </div>
        <Button
          variant="outline"
          size="sm"
          className="w-full justify-start whitespace-nowrap focus-visible:ring-2 focus-visible:ring-indigo-500/40"
          onClick={() => logout.mutate()}
          disabled={logout.isPending}
          aria-label="Log out"
        >
          <LogOut className="h-3.5 w-3.5 shrink-0" />
          Logout
        </Button>
      </div>
    </div>
  );

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-[#090A0D]">
        {/* 240px Fixed Left Sidebar (Desktop) */}
        <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:flex lg:h-dvh lg:w-[240px] lg:flex-col border-r border-white/[0.08] bg-[#0D0F13]/95 backdrop-blur-md">
          {sidebarContent}
        </aside>

        {/* Mobile Top Header + Drawer */}
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-white/[0.08] bg-[#0D0F13]/90 px-4 py-3 backdrop-blur-md lg:hidden">
          <Link
            href="/dashboard"
            className="flex items-center gap-2 text-sm font-semibold tracking-[-0.02em] text-white"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#6366F1] text-white">
              <Clock className="h-4 w-4" />
            </span>
            <span>ChronoTask</span>
          </Link>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Open navigation menu"
            onClick={() => setDrawerOpen(true)}
          >
            <Menu className="h-5 w-5" />
          </Button>
        </header>

        <AnimatePresence>
          {drawerOpen && (
            <div className="fixed inset-0 z-50 flex lg:hidden">
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.15 }}
                className="fixed inset-0 bg-black/70 backdrop-blur-sm"
                onClick={() => setDrawerOpen(false)}
              />
              <motion.div
                initial={{ x: -240 }}
                animate={{ x: 0 }}
                exit={{ x: -240 }}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                className="relative z-10 w-[240px] border-r border-white/[0.08] bg-[#0D0F13]"
              >
                <button
                  type="button"
                  aria-label="Close navigation menu"
                  onClick={() => setDrawerOpen(false)}
                  className="absolute right-3 top-3.5 rounded-lg p-1 text-slate-400 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
                {sidebarContent}
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* Main Workspace Container */}
        <div className="lg:pl-[240px] flex min-h-screen flex-col">
          {/* Persistent Active Timer Bar */}
          <AnimatePresence>
            {activeTimer && (
              <motion.div
                key="active-timer-bar"
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                role="status"
                aria-live="polite"
                className="sticky top-0 z-20 border-b border-emerald-500/25 bg-[#111318]/95 backdrop-blur-md"
              >
                <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-6 py-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-400 animate-beacon" />
                    <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-emerald-400 whitespace-nowrap shrink-0">
                      Live
                    </span>
                    <Link
                      href={`/tasks/${activeTimer.task_id}`}
                      className="truncate text-sm font-medium text-slate-100 hover:text-white hover:underline"
                    >
                      {activeTimer.task_title}
                    </Link>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <LiveElapsedClock
                      startedAt={activeTimer.started_at}
                      serverOffsetMs={serverOffsetMs}
                      data-testid="active-timer-clock"
                      className="font-mono text-sm font-semibold tabular-nums text-emerald-300 whitespace-nowrap"
                    />
                    <Button
                      size="sm"
                      variant="destructive"
                      className="whitespace-nowrap shrink-0 focus-visible:ring-2 focus-visible:ring-indigo-500/40"
                      onClick={() => stopActiveTimer()}
                      disabled={isStopping}
                      aria-label="Stop active timer"
                    >
                      <Square className="h-3 w-3 fill-current" />
                      Stop
                    </Button>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-8">
            {children}
          </main>
        </div>
      </div>
    </MotionConfig>
  );
}
