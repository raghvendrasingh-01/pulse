"use client";

import { useId } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";

/**
 * Chronograph-style risk gauge: 60 minute-track ticks, a lume arc, and a
 * tabular readout at the centre. Reads like an instrument, not a chart.
 */
export function RadialGauge({
  value,
  size = 160,
  stroke = 10,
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
  const r = (size - stroke) / 2 - 8;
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
    critical: ["#FF6B57", "#FF9E7F"],
    high: ["#F0B65A", "#FFD08A"],
    low: ["#C6F26B", "#6FE3B0"],
  }[resolved];

  const gid = `gauge-${resolved}-${uid}`;
  const displayLabel = label ?? `${Math.round(pct)}%`;
  const ticks = 60;
  const center = size / 2;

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

        {/* minute track */}
        <g>
          {Array.from({ length: ticks }, (_, i) => {
            const major = i % 5 === 0;
            const angle = (i / ticks) * 360;
            return (
              <line
                key={i}
                x1={center}
                y1={center - (size / 2 - 2)}
                x2={center}
                y2={center - (size / 2 - (major ? 8 : 4))}
                transform={`rotate(${angle} ${center} ${center})`}
                stroke="currentColor"
                strokeWidth={major ? 1.2 : 0.7}
                opacity={major ? 0.5 : 0.22}
              />
            );
          })}
        </g>

        {/* dial track */}
        <circle
          cx={center}
          cy={center}
          r={r}
          fill="none"
          stroke="var(--color-surface-2)"
          strokeWidth={stroke}
        />
        <circle
          cx={center}
          cy={center}
          r={r}
          fill="none"
          stroke="currentColor"
          strokeWidth={stroke}
          opacity={0.06}
          strokeDasharray="1 4"
        />

        <motion.circle
          cx={center}
          cy={center}
          r={r}
          fill="none"
          stroke={`url(#${gid})`}
          strokeWidth={stroke}
          strokeLinecap="butt"
          strokeDasharray={c}
          initial={{ strokeDashoffset: c }}
          whileInView={{ strokeDashoffset: offset }}
          viewport={{ once: true }}
          transition={{ duration: reduceMotion ? 0 : 1.1, ease: [0.22, 1, 0.36, 1] }}
        />
      </svg>

      <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
        <div>
          <div className="font-mono text-[clamp(20px,3vw,30px)] font-semibold leading-none tracking-[-0.04em] text-fg tabular-nums">
            {displayLabel}
          </div>
          {sublabel && (
            <div className="mt-1.5 font-mono text-[8px] uppercase tracking-[0.2em] text-subtle">
              {sublabel}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
