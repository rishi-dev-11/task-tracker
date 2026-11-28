import type { Metadata } from "next";
import { SoftwareApplicationJsonLd } from "@/components/software-json-ld";

export const metadata: Metadata = {
  title: "Sign in",
  description:
    "Sign in to ChronoTask to manage tasks, run server-reconciled timers, and inspect daily productivity.",
  alternates: {
    canonical: "/login",
  },
};

export default function LoginLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <SoftwareApplicationJsonLd path="/login" />
      {children}
    </>
  );
}
