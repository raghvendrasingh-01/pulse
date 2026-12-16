"use client";

import * as React from "react";
import SplitFlapText from "@/components/reactbits/SplitFlapText";
import { cn } from "@/lib/utils";

/**
 * Live HH:MM mechanical departure-board readout.
 * Placeholder until mount so SSR stays deterministic.
 */
export function SplitFlapClock({
  className,
  fontSize = 30,
  seconds = true,
}: {
  className?: string;
  fontSize?: number;
  seconds?: boolean;
}) {
  const [now, setNow] = React.useState<Date | null>(null);

  React.useEffect(() => {
    const update = () => setNow(new Date());
    const raf = window.requestAnimationFrame(update);
    const id = window.setInterval(update, 1000);
    return () => {
      window.cancelAnimationFrame(raf);
      window.clearInterval(id);
    };
  }, []);

  const hhmm = now
    ? `${String(now.getHours()).padStart(2, "0")}${String(now.getMinutes()).padStart(2, "0")}`
    : "0000";
  const ss = now ? String(now.getSeconds()).padStart(2, "0") : "00";
  const dateLabel = now
    ? now
        .toLocaleDateString("en-GB", { weekday: "short", day: "2-digit", month: "short" })
        .toUpperCase()
    : "—";

  return (
    <div className={cn("flex items-end gap-3", className)}>
      <SplitFlapText
        text={`${hhmm.slice(0, 2)}:${hhmm.slice(2)}`}
        charset="numeric"
        padTo={5}
        loop={false}
        intro={false}
        flipDuration={0.11}
        stagger={0.035}
        flipsPerChar={3}
        fontSize={fontSize}
        gap={3}
        tileRadius={2}
        tileColor="#16191c"
        textColor="#f3eee3"
        glare={0.12}
        depth={0.45}
        order="left"
        className="text-paper"
        aria-label={`Local time ${hhmm.slice(0, 2)}:${hhmm.slice(2)}`}
      />
      {seconds && (
        <span className="mb-1 font-mono text-[10px] tabular-nums tracking-[0.12em] text-brand-bright">
          :{ss}
        </span>
      )}
      <span className="mb-1 hidden font-mono text-[8px] uppercase tracking-[0.16em] text-paper/35 sm:inline">
        {dateLabel}
      </span>
    </div>
  );
}
