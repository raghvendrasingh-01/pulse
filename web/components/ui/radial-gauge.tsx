"use client";

import { motion } from "framer-motion";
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
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(100, value));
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
    brand: ["var(--color-brand)", "var(--color-brand-2)"],
    critical: ["var(--color-critical)", "#FB7185"],
    high: ["var(--color-high)", "#FBBF24"],
    low: ["var(--color-low)", "#34D399"],
  }[resolved];

  const gid = `gauge-${resolved}`;

  return (
    <div className={cn("relative grid place-items-center", className)} style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <defs>
          <linearGradient id={gid} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={grad[0]} />
            <stop offset="100%" stopColor={grad[1]} />
          </linearGradient>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--color-surface-2)" strokeWidth={stroke} />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={`url(#${gid})`}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          initial={{ strokeDashoffset: c }}
          whileInView={{ strokeDashoffset: offset }}
          viewport={{ once: true }}
          transition={{ duration: 1.0, ease: [0.22, 1, 0.36, 1] }}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">
        <div>
          <div className="font-mono text-2xl font-bold tabular-nums text-fg sm:text-3xl">
            {label ?? `${Math.round(pct)}%`}
          </div>
          {sublabel && <div className="mt-0.5 text-[10px] uppercase tracking-wider text-subtle">{sublabel}</div>}
        </div>
      </div>
    </div>
  );
}
