"use client";

import { MotionConfig } from "framer-motion";

/** Respect the user's OS-level reduced-motion preference for all Framer animations. */
export function MotionProvider({ children }: { children: React.ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}
