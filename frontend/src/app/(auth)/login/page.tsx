"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useQueryClient } from "@tanstack/react-query";
import { Clock, Sparkles } from "lucide-react";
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

type LoginFormValues = z.infer<typeof loginSchema>;

export default function LoginPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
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
            <label
              htmlFor="login-password"
              className="mb-1.5 block text-xs font-medium text-slate-300"
            >
              Password
            </label>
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
      </SpotlightCard>
    </div>
  );
}
