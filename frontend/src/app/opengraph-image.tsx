import { ImageResponse } from "next/og";

export const alt = "ChronoTask — Operational Task & Time Workspace";
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          backgroundColor: "#090A0D",
          backgroundImage:
            "radial-gradient(ellipse 80% 50% at 50% -10%, rgba(99, 102, 241, 0.22), transparent 70%)",
          padding: "72px",
          color: "#F4F5F7",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "18px" }}>
          <div
            style={{
              width: "52px",
              height: "52px",
              borderRadius: "14px",
              backgroundColor: "#6366F1",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: "26px",
              fontWeight: 700,
              color: "#FFFFFF",
            }}
          >
            ⏱
          </div>
          <span
            style={{
              fontSize: "28px",
              fontWeight: 700,
              letterSpacing: "-0.02em",
            }}
          >
            ChronoTask
          </span>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
          <div
            style={{
              fontSize: "58px",
              fontWeight: 700,
              lineHeight: 1.1,
              letterSpacing: "-0.03em",
              maxWidth: "920px",
            }}
          >
            Operational Task & Time Workspace
          </div>
          <div
            style={{
              fontSize: "26px",
              color: "#94A3B8",
              maxWidth: "820px",
              lineHeight: 1.4,
            }}
          >
            Server-reconciled time tracking, AI task structuring, and
            timezone-aware daily productivity summaries.
          </div>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "24px",
            fontSize: "18px",
            color: "#818CF8",
          }}
        >
          <span>HttpOnly + CSRF Secured</span>
          <span>·</span>
          <span>PostgreSQL 17</span>
          <span>·</span>
          <span>Zero-Drift Timers</span>
        </div>
      </div>
    ),
    {
      ...size,
    }
  );
}
