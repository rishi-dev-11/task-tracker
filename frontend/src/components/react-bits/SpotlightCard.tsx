"use client";

import React from "react";
import { cn } from "@/lib/utils";

export type SpotlightCardProps = React.HTMLAttributes<HTMLDivElement> & {
  spotlightColor?: string;
  theme?: "dark" | "light";
};

export default function SpotlightCard({
  children,
  className = "",
  onMouseMove,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  spotlightColor,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  theme,
  ...rest
}: SpotlightCardProps) {
  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    const rect = el.getBoundingClientRect();
    el.style.setProperty("--spot-x", `${e.clientX - rect.left}px`);
    el.style.setProperty("--spot-y", `${e.clientY - rect.top}px`);
    onMouseMove?.(e);
  };

  return (
    <div
      onMouseMove={handleMouseMove}
      className={cn("spotlight-card", className)}
      {...rest}
    >
      <div className="relative z-10">{children}</div>
    </div>
  );
}
