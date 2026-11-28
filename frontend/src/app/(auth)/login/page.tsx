"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "motion/react";
import { Clock, KeyRound, Sparkles, X } from "lucide-react";
import { toast } from "sonner";
import SpotlightCard from "@/components/react-bits/SpotlightCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ApiError, apiFetch } from "@/lib/api-client";
import { AUTH_ME_QUERY_KEY } from "@/hooks/use-auth";
import type { UserOut } from "@/types/api";

const loginSchema = z.object({
  email: z.string().email("Enter a valid email address."),
  password: z.string().min(1, "Password is required."),
});

const resetEmailSchema = z.object({
  email: z.string().email("Enter a valid email address."),
});

const resetConfirmSchema = z.object({
  token: z.string().min(4, "Enter the reset code."),
  new_password: z
    .string()
    .min(8, "Password must be at least 8 characters.")
    .max(128, "Password must be at most 128 characters."),
});

type LoginFormValues = z.infer<typeof loginSchema>;
type ResetEmailValues = z.infer<typeof resetEmailSchema>;
type ResetConfirmValues = z.infer<typeof resetConfirmSchema>;

interface ForgotPasswordResponse {
  message: string;
  dev_reset_code: string | null;
}

export default function LoginPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [serverError, setServerError] = useState<string | null>(null);

  const [resetOpen, setResetOpen] = useState(false);
  const [resetStep, setResetStep] = useState<1 | 2>(1);
  const [resetEmail, setResetEmail] = useState("");
  const [devResetCode, setDevResetCode] = useState<string | null>(null);
  const [resetError, setResetError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setValue,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
  });

  const resetEmailForm = useForm<ResetEmailValues>({
    resolver: zodResolver(resetEmailSchema),
  });

  const resetConfirmForm = useForm<ResetConfirmValues>({
    resolver: zodResolver(resetConfirmSchema),
  });

  const onSubmit = async (values: LoginFormValues) => {
    setServerError(null);
    try {
      const user = await apiFetch<UserOut>("/auth/login", {
        method: "POST",
        body: JSON.stringify(values),
      });
      queryClient.setQueryData(AUTH_ME_QUERY_KEY, user);
      toast.success(`Welcome back, ${user.email}`);
      router.replace("/dashboard");
    } catch (err) {
      const msg =
        err instanceof ApiError ? err.detail : "Unable to sign in right now.";
      setServerError(msg);
      toast.error(msg);
    }
  };

  const fillDemoAccount = () => {
    setValue("email", "demo@example.com", { shouldValidate: true });
    setValue("password", "DemoPass123!", { shouldValidate: true });
  };

  const openResetModal = () => {
    const currentEmail = getValues("email")?.trim() || "";
    resetEmailForm.reset({ email: currentEmail });
    resetConfirmForm.reset({ token: "", new_password: "" });
    setResetEmail(currentEmail);
    setDevResetCode(null);
    setResetError(null);
    setResetStep(1);
    setResetOpen(true);
  };

  const handleRequestReset = async (values: ResetEmailValues) => {
    setResetError(null);
    try {
      const res = await apiFetch<ForgotPasswordResponse>("/auth/forgot-password", {
        method: "POST",
        body: JSON.stringify({ email: values.email }),
      });
      setResetEmail(values.email);
      setDevResetCode(res.dev_reset_code);
      if (res.dev_reset_code) {
        resetConfirmForm.setValue("token", res.dev_reset_code);
      }
      setResetStep(2);
      toast.success("If an account exists, a reset code has been issued.");
    } catch (err) {
      const msg =
        err instanceof ApiError ? err.detail : "Unable to request password reset.";
      setResetError(msg);
      toast.error(msg);
    }
  };

  const handleConfirmReset = async (values: ResetConfirmValues) => {
    setResetError(null);
    try {
      await apiFetch<void>("/auth/reset-password", {
        method: "POST",
        body: JSON.stringify({
          email: resetEmail,
          token: values.token.trim(),
          new_password: values.new_password,
        }),
      });
      setValue("email", resetEmail, { shouldValidate: true });
      setValue("password", "", { shouldValidate: false });
      setResetOpen(false);
      toast.success("Password updated. You can now sign in.");
    } catch (err) {
      const msg =
        err instanceof ApiError ? err.detail : "Invalid or expired reset code.";
      setResetError(msg);
      toast.error(msg);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#090A0D] px-4 py-12">
      <SpotlightCard
        theme="dark"
        spotlightColor="rgba(99, 102, 241, 0.14)"
        className="w-full max-w-md rounded-2xl border border-white/10 bg-[#111318] p-8 shadow-2xl"
      >
        <div className="flex items-center justify-between gap-3 mb-6">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#6366F1] text-white">
              <Clock className="h-4 w-4" />
            </span>
            <div>
              <h1 className="text-xl font-semibold tracking-[-0.02em] text-white">
                Welcome back
              </h1>
              <p className="text-xs text-slate-400">
                Sign in to ChronoTask to resume tracking
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={fillDemoAccount}
            className="text-xs text-indigo-300 hover:text-indigo-200"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Fill Demo Account
          </Button>
        </div>

        {serverError && (
          <div
            role="alert"
            className="mb-4 rounded-lg border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-sm text-rose-300"
          >
            {serverError}
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <div>
            <label
              htmlFor="login-email"
              className="mb-1.5 block text-xs font-medium text-slate-300"
            >
              Email
            </label>
            <Input
              id="login-email"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              {...register("email")}
            />
            {errors.email && (
              <p className="mt-1 text-xs text-rose-400">{errors.email.message}</p>
            )}
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label
                htmlFor="login-password"
                className="block text-xs font-medium text-slate-300"
              >
                Password
              </label>
              <button
                type="button"
                onClick={openResetModal}
                className="text-xs font-medium text-indigo-400 hover:text-indigo-300 hover:underline cursor-pointer"
              >
                Forgot password?
              </button>
            </div>
            <Input
              id="login-password"
              type="password"
              autoComplete="current-password"
              placeholder="••••••••"
              {...register("password")}
            />
            {errors.password && (
              <p className="mt-1 text-xs text-rose-400">
                {errors.password.message}
              </p>
            )}
          </div>

          <Button type="submit" className="w-full" disabled={isSubmitting}>
            {isSubmitting ? "Signing in..." : "Sign in"}
          </Button>
        </form>

        <p className="mt-6 text-center text-sm text-slate-400">
          Don&apos;t have an account?{" "}
          <Link
            href="/register"
            className="font-medium text-indigo-400 hover:text-indigo-300 hover:underline"
          >
            Create one
          </Link>
        </p>
        <p className="mt-2 text-center text-xs text-slate-500">
          <Link href="/privacy" className="hover:text-slate-300 hover:underline">
            Privacy Policy
          </Link>
        </p>
      </SpotlightCard>

      <AnimatePresence>
        {resetOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 px-4 backdrop-blur-sm"
            role="dialog"
            aria-modal="true"
            aria-labelledby="reset-modal-title"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ duration: 0.18 }}
              className="w-full max-w-md rounded-2xl border border-white/10 bg-[#111318] p-6 shadow-2xl"
            >
              <div className="mb-4 flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-500/15 text-indigo-400">
                    <KeyRound className="h-4 w-4" />
                  </span>
                  <div>
                    <h2
                      id="reset-modal-title"
                      className="text-base font-semibold text-white"
                    >
                      {resetStep === 1 ? "Reset your password" : "Enter reset code"}
                    </h2>
                    <p className="text-xs text-slate-400">
                      {resetStep === 1
                        ? "We'll issue a 6-digit single-use reset code."
                        : `Code issued for ${resetEmail}`}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  aria-label="Close password reset modal"
                  onClick={() => setResetOpen(false)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-white/[0.06] hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {resetError && (
                <div
                  role="alert"
                  className="mb-4 rounded-lg border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-300"
                >
                  {resetError}
                </div>
              )}

              {resetStep === 1 ? (
                <form
                  onSubmit={resetEmailForm.handleSubmit(handleRequestReset)}
                  className="space-y-4"
                  noValidate
                >
                  <div>
                    <label
                      htmlFor="reset-email"
                      className="mb-1.5 block text-xs font-medium text-slate-300"
                    >
                      Account email
                    </label>
                    <Input
                      id="reset-email"
                      type="email"
                      placeholder="you@example.com"
                      {...resetEmailForm.register("email")}
                    />
                    {resetEmailForm.formState.errors.email && (
                      <p className="mt-1 text-xs text-rose-400">
                        {resetEmailForm.formState.errors.email.message}
                      </p>
                    )}
                  </div>
                  <div className="flex justify-end gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setResetOpen(false)}
                    >
                      Cancel
                    </Button>
                    <Button
                      type="submit"
                      disabled={resetEmailForm.formState.isSubmitting}
                    >
                      {resetEmailForm.formState.isSubmitting
                        ? "Sending..."
                        : "Send Reset Code"}
                    </Button>
                  </div>
                </form>
              ) : (
                <form
                  onSubmit={resetConfirmForm.handleSubmit(handleConfirmReset)}
                  className="space-y-4"
                  noValidate
                >
                  {devResetCode && (
                    <div className="rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-3 py-2 text-xs text-indigo-200">
                      Development reset code:{" "}
                      <span className="font-mono font-semibold text-white">
                        {devResetCode}
                      </span>
                    </div>
                  )}
                  <div>
                    <label
                      htmlFor="reset-token"
                      className="mb-1.5 block text-xs font-medium text-slate-300"
                    >
                      6-digit code
                    </label>
                    <Input
                      id="reset-token"
                      placeholder="123456"
                      className="font-mono tracking-widest"
                      {...resetConfirmForm.register("token")}
                    />
                    {resetConfirmForm.formState.errors.token && (
                      <p className="mt-1 text-xs text-rose-400">
                        {resetConfirmForm.formState.errors.token.message}
                      </p>
                    )}
                  </div>
                  <div>
                    <label
                      htmlFor="reset-new-password"
                      className="mb-1.5 block text-xs font-medium text-slate-300"
                    >
                      New password
                    </label>
                    <Input
                      id="reset-new-password"
                      type="password"
                      placeholder="At least 8 characters"
                      {...resetConfirmForm.register("new_password")}
                    />
                    {resetConfirmForm.formState.errors.new_password && (
                      <p className="mt-1 text-xs text-rose-400">
                        {resetConfirmForm.formState.errors.new_password.message}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setResetStep(1)}
                      className="text-xs text-slate-400 hover:text-slate-200 cursor-pointer"
                    >
                      Change email
                    </button>
                    <div className="flex gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => setResetOpen(false)}
                      >
                        Cancel
                      </Button>
                      <Button
                        type="submit"
                        disabled={resetConfirmForm.formState.isSubmitting}
                      >
                        {resetConfirmForm.formState.isSubmitting
                          ? "Updating..."
                          : "Reset Password"}
                      </Button>
                    </div>
                  </div>
                </form>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
