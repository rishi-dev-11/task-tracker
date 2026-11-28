import type { Metadata } from "next";
import { JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import { Toaster } from "sonner";
import { Providers } from "@/components/providers";
import "./globals.css";

const sansUi = Plus_Jakarta_Sans({
  variable: "--font-sans-ui",
  subsets: ["latin"],
});

const monoUi = JetBrains_Mono({
  variable: "--font-mono-ui",
  subsets: ["latin"],
});

const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(appUrl),
  title: {
    default: "ChronoTask — Operational Task & Time Workspace",
    template: "%s · ChronoTask",
  },
  description:
    "Focused task management, server-reconciled time tracking, and timezone-aware daily productivity summaries.",
  alternates: {
    canonical: "/",
  },
  openGraph: {
    type: "website",
    siteName: "ChronoTask",
    title: "ChronoTask — Operational Task & Time Workspace",
    description:
      "Focused task management, server-reconciled time tracking, and timezone-aware daily productivity summaries.",
  },
  twitter: {
    card: "summary_large_image",
    title: "ChronoTask — Operational Task & Time Workspace",
    description:
      "Focused task management, server-reconciled time tracking, and timezone-aware daily productivity summaries.",
  },
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      className={`${sansUi.variable} ${monoUi.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <Providers>{children}</Providers>
        <Toaster richColors theme="dark" position="bottom-right" />
      </body>
    </html>
  );
}
