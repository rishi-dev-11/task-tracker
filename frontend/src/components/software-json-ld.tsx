export function SoftwareApplicationJsonLd({ path }: { path: string }) {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: "ChronoTask",
    applicationCategory: "ProductivityApplication",
    operatingSystem: "Web",
    url: `${baseUrl}${path}`,
    description:
      "Focused task management, server-reconciled time tracking, and timezone-aware daily productivity summaries.",
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
    />
  );
}
