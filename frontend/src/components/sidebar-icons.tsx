"use client";

import { motion } from "motion/react";

interface AnimatedIconProps {
  hovered: boolean;
  className?: string;
}

export function BrandClockIcon({ hovered, className }: AnimatedIconProps) {
  return (
    <motion.svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      animate={hovered ? { scale: 1.06 } : { scale: 1 }}
      transition={{ type: "spring", stiffness: 400, damping: 24 }}
    >
      <circle cx="12" cy="12" r="9" />
      <motion.line
        x1="12"
        y1="12"
        x2="12"
        y2="7"
        animate={{ rotate: hovered ? 360 : 0 }}
        transition={{ duration: 0.65, ease: "easeInOut" }}
        style={{ originX: "12px", originY: "12px" }}
      />
      <motion.line
        x1="12"
        y1="12"
        x2="15.5"
        y2="13.5"
        animate={{ rotate: hovered ? 30 : 0 }}
        transition={{ type: "spring", stiffness: 300, damping: 20 }}
        style={{ originX: "12px", originY: "12px" }}
      />
    </motion.svg>
  );
}

export function DashboardGridIcon({ hovered, className }: AnimatedIconProps) {
  return (
    <motion.svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <motion.rect
        x="3"
        y="3"
        width="7"
        height="7"
        rx="1.5"
        animate={hovered ? { scale: 0.9 } : { scale: 1 }}
        transition={{ type: "spring", stiffness: 380, damping: 22 }}
        style={{ originX: "6.5px", originY: "6.5px" }}
      />
      <motion.rect
        x="14"
        y="3"
        width="7"
        height="7"
        rx="1.5"
        animate={hovered ? { scale: 1.08 } : { scale: 1 }}
        transition={{ type: "spring", stiffness: 380, damping: 22, delay: 0.04 }}
        style={{ originX: "17.5px", originY: "6.5px" }}
      />
      <motion.rect
        x="14"
        y="14"
        width="7"
        height="7"
        rx="1.5"
        animate={hovered ? { scale: 0.9 } : { scale: 1 }}
        transition={{ type: "spring", stiffness: 380, damping: 22, delay: 0.08 }}
        style={{ originX: "17.5px", originY: "17.5px" }}
      />
      <motion.rect
        x="3"
        y="14"
        width="7"
        height="7"
        rx="1.5"
        animate={hovered ? { scale: 1.08 } : { scale: 1 }}
        transition={{ type: "spring", stiffness: 380, damping: 22, delay: 0.12 }}
        style={{ originX: "6.5px", originY: "17.5px" }}
      />
    </motion.svg>
  );
}

export function TasksCheckIcon({ hovered, className }: AnimatedIconProps) {
  return (
    <motion.svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      animate={hovered ? { scale: 1.05 } : { scale: 1 }}
      transition={{ type: "spring", stiffness: 360, damping: 22 }}
    >
      <rect x="3.5" y="3.5" width="17" height="17" rx="3" />
      <motion.path
        d="M8.5 12.5l2.3 2.3 4.7-5.1"
        initial={false}
        animate={
          hovered
            ? { pathLength: [0.2, 1], opacity: [0.6, 1] }
            : { pathLength: 1, opacity: 1 }
        }
        transition={{ duration: 0.35, ease: "easeOut" }}
      />
    </motion.svg>
  );
}

export function TimeLogsClockIcon({ hovered, className }: AnimatedIconProps) {
  return (
    <motion.svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <circle cx="12" cy="12" r="9" />
      <motion.path
        d="M12 7v5l3 2"
        animate={hovered ? { rotate: 360 } : { rotate: 0 }}
        transition={{ duration: 0.7, ease: "easeInOut" }}
        style={{ originX: "12px", originY: "12px" }}
      />
    </motion.svg>
  );
}

export function SettingsGearIcon({ hovered, className }: AnimatedIconProps) {
  return (
    <motion.svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      animate={hovered ? { rotate: 60 } : { rotate: 0 }}
      transition={{ type: "spring", stiffness: 260, damping: 20 }}
    >
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" />
    </motion.svg>
  );
}
