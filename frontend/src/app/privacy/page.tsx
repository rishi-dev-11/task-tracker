import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { SoftwareApplicationJsonLd } from "@/components/software-json-ld";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description:
    "How ChronoTask protects user account isolation, HttpOnly session cookies, timezone preferences, and permanent task deletion.",
  alternates: {
    canonical: "/privacy",
  },
};

export default function PrivacyPage() {
  return (
    <main className="min-h-screen bg-[#090A0D] px-4 py-12 text-slate-200">
      <SoftwareApplicationJsonLd path="/privacy" />
      <div className="mx-auto max-w-2xl space-y-6">
        <Link
          href="/login"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-400 hover:text-indigo-300 hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to Sign in
        </Link>

        <article className="rounded-2xl border border-white/[0.08] bg-[#111318] p-8 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.05)] space-y-6">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#6366F1]/15 text-[#818CF8]">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h1 className="text-2xl font-semibold tracking-[-0.02em] text-white">
                Privacy Policy
              </h1>
              <p className="text-xs text-slate-400">
                ChronoTask Data Handling & Security Practices
              </p>
            </div>
          </div>

          <section className="space-y-2">
            <h2 className="text-sm font-semibold text-white">
              1. Account Isolation & Authentication
            </h2>
            <p className="text-sm leading-relaxed text-slate-400">
              Every task, time-log session, and daily summary is strictly scoped
              to your authenticated user ID on the server. Passwords are hashed
              with Argon2id, and sessions use signed{" "}
              <code className="font-mono text-xs text-slate-200">HttpOnly</code>{" "}
              cookies paired with double-submit CSRF tokens. Changing or
              resetting your password increments your account{" "}
              <code className="font-mono text-xs text-slate-200">
                token_version
              </code>{" "}
              to revoke prior sessions immediately.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-sm font-semibold text-white">
              2. Timezone & Productivity Data
            </h2>
            <p className="text-sm leading-relaxed text-slate-400">
              ChronoTask stores your configured IANA timezone (such as{" "}
              <code className="font-mono text-xs text-slate-200">
                Asia/Kolkata
              </code>{" "}
              or{" "}
              <code className="font-mono text-xs text-slate-200">
                America/New_York
              </code>
              ) solely to compute local calendar day boundaries, midnight
              session splits, and formatted timestamps.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-sm font-semibold text-white">
              3. Permanent Deletion Policy
            </h2>
            <p className="text-sm leading-relaxed text-slate-400">
              Deleting a task permanently removes the task and all of its
              associated time-log records from PostgreSQL via{" "}
              <code className="font-mono text-xs text-slate-200">
                ON DELETE CASCADE
              </code>
              . Deleted tasks are not retained in reports or history.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-sm font-semibold text-white">
              4. Optional AI Task Structuring
            </h2>
            <p className="text-sm leading-relaxed text-slate-400">
              When you trigger AI Enhance on a task note, only that note text is
              processed to draft a title and description. When no external AI
              provider key is configured, ChronoTask uses its local
              deterministic NLP engine without external network calls.
            </p>
          </section>
        </article>
      </div>
    </main>
  );
}
