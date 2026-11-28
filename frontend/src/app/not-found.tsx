import Link from "next/link";
import { Clock } from "lucide-react";

export default function NotFound() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#090A0D] px-4 py-16">
      <div className="w-full max-w-md rounded-2xl border border-white/[0.08] bg-[#111318] p-8 text-center shadow-[inset_0_1px_0_0_rgba(255,255,255,0.05)]">
        <div className="mx-auto mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-[#6366F1]/15 text-[#818CF8]">
          <Clock className="h-5 w-5" aria-hidden="true" />
        </div>
        <p className="font-mono text-xs uppercase tracking-widest text-indigo-400">
          404
        </p>
        <h1 className="mt-2 text-2xl font-semibold tracking-[-0.02em] text-white">
          Page not found
        </h1>
        <p className="mt-2 text-sm text-slate-400">
          The page you requested does not exist or has moved.
        </p>
        <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
          <Link
            href="/dashboard"
            className="inline-flex h-9 items-center justify-center rounded-lg bg-[#6366F1] px-4 text-sm font-medium text-white transition-colors hover:bg-[#5558E6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
          >
            Go to Dashboard
          </Link>
          <Link
            href="/login"
            className="inline-flex h-9 items-center justify-center rounded-lg border border-white/10 bg-white/[0.03] px-4 text-sm font-medium text-slate-200 transition-colors hover:bg-white/[0.07] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
          >
            Sign in
          </Link>
        </div>
      </div>
    </main>
  );
}
