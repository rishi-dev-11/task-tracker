"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useQueryClient } from "@tanstack/react-query";
import { Clock } from "lucide-react";
import { toast } from "sonner";
import SpotlightCard from "@/components/react-bits/SpotlightCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ApiError, apiFetch } from "@/lib/api-client";
import { AUTH_ME_QUERY_KEY } from "@/hooks/use-auth";
import type { UserOut } from "@/types/api";

const registerSchema = z.object({
  email: z.string().email("Enter a valid email address."),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters.")
    .max(128, "Password is too long."),
  timezone: z.string().min(1, "Timezone is required."),
});

type RegisterFormValues = z.infer<typeof registerSchema>;

function detectBrowserTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

export default function RegisterPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      email: "",
      password: "",
      timezone: detectBrowserTimezone(),
    },
  });

  const onSubmit = async (values: RegisterFormValues) => {
    setServerError(null);
    try {
      const user = await apiFetch<UserOut>("/auth/register", {
        method: "POST",
        body: JSON.stringify(values),
      });
      queryClient.setQueryData(AUTH_ME_QUERY_KEY, user);
      toast.success("Account created");
      router.replace("/dashboard");
    } catch (err) {
      const msg =
        err instanceof ApiError ? err.detail : "Unable to register right now.";
      setServerError(msg);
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
        <div className="flex items-center gap-3 mb-6">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#6366F1] text-white">
            <Clock className="h-4 w-4" />
          </span>
          <div>
            <h1 className="text-xl font-semibold tracking-[-0.02em] text-white">
              Create account
            </h1>
            <p className="text-xs text-slate-400">
              Start tracking tasks and daily productivity
            </p>
          </div>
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
              htmlFor="register-email"
              className="mb-1.5 block text-xs font-medium text-slate-300"
            >
              Email
            </label>
            <Input
              id="register-email"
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
              htmlFor="register-password"
              className="mb-1.5 block text-xs font-medium text-slate-300"
            >
              Password
            </label>
            <Input
              id="register-password"
              type="password"
              autoComplete="new-password"
              placeholder="At least 8 characters"
              {...register("password")}
            />
            {errors.password && (
              <p className="mt-1 text-xs text-rose-400">
                {errors.password.message}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="register-timezone"
              className="mb-1.5 block text-xs font-medium text-slate-300"
            >
              Timezone (auto-detected)
            </label>
            <Input
              id="register-timezone"
              type="text"
              className="font-mono text-xs"
              {...register("timezone")}
            />
            {errors.timezone && (
              <p className="mt-1 text-xs text-rose-400">
                {errors.timezone.message}
              </p>
            )}
          </div>

          <Button type="submit" className="w-full" disabled={isSubmitting}>
            {isSubmitting ? "Creating account..." : "Create account"}
          </Button>
        </form>

        <p className="mt-6 text-center text-sm text-slate-400">
          Already have an account?{" "}
          <Link
            href="/login"
            className="font-medium text-indigo-400 hover:text-indigo-300 hover:underline"
          >
            Sign in
          </Link>
        </p>
        <p className="mt-2 text-center text-xs text-slate-500">
          <Link href="/privacy" className="hover:text-slate-300 hover:underline">
            Privacy Policy
          </Link>
        </p>
      </SpotlightCard>
    </div>
  );
}
