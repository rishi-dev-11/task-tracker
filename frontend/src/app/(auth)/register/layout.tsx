import type { Metadata } from "next";
import { SoftwareApplicationJsonLd } from "@/components/software-json-ld";

export const metadata: Metadata = {
  title: "Create account",
  description:
    "Create a ChronoTask account with automatic timezone detection and start tracking focused work.",
  alternates: {
    canonical: "/register",
  },
};

export default function RegisterLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <SoftwareApplicationJsonLd path="/register" />
      {children}
    </>
  );
}
