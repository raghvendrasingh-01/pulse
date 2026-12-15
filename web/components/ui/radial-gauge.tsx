"use client";

import { useId } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";

export function RadialGauge({
  value,
  size = 160,
  stroke = 12,
  label,
  sublabel,
  tone,
  className,
}: {
  value: number;
  size?: number;
  stroke?: number;
  label?: string;
  sublabel?: string;
  tone?: "auto" | "brand" | "critical" | "high" | "low";
  className?: string;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const reduceMotion = useReducedMotion();
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const safeValue = Number.isFinite(value) ? value : 0;
  const pct = Math.max(0, Math.min(100, safeValue));
  const offset = c - (pct / 100) * c;

  const resolved =
    tone && tone !== "auto"
      ? tone
      : pct >= 70
        ? "critical"
        : pct >= 40
          ? "high"
          : "low";

  const grad = {
    brand: ["var(--color-brand)", "var(--color-brand-3)"],
    critical: ["#B42318", "#E0623C"],
    high: ["#A15800", "#D99A1B"],
    low: ["#146C4A", "#4F9D7C"],
  }[resolved];

  const gid = `gauge-${resolved}-${uid}`;
  const displayLabel = label ?? `${Math.round(pct)}%`;

  return (
    <div
      role="img"
      aria-label={`${displayLabel}${sublabel ? ` — ${sublabel}` : ""}`}
      className={cn("relative grid place-items-center", className)}
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
        <defs>
          <linearGradient id={gid} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={grad[0]} />
            <stop offset="100%" stopColor={grad[1]} />
          </linearGradient>
        </defs>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="var(--color-surface-2)"
          strokeWidth={stroke}
        />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={`url(#${gid})`}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          initial={reduceMotion ? { strokeDashoffset: offset } : { strokeDashoffset: c }}
          whileInView={{ strokeDashoffset: offset }}
          viewport={{ once: true }}
          transition={{ duration: reduceMotion ? 0 : 1.0, ease: [0.22, 1, 0.36, 1] }}
        />
      </svg>
      <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
        <div>
          <div className="font-display text-[30px] leading-none tracking-tight text-fg sm:text-[34px]">
            {displayLabel}
          </div>
          {sublabel && (
            <div className="mt-1 font-mono text-[9px] uppercase tracking-[0.14em] text-subtle">
              {sublabel}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
