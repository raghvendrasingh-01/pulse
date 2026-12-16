"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

function formatter(opts: Intl.DateTimeFormatOptions) {
  return new Intl.DateTimeFormat("en-GB", opts);
}

/**
 * Hydration-safe live clock. Renders a stable placeholder on the server,
 * then ticks on the client. Seconds are optional so labels stay calm.
 */
export function LiveClock({
  className,
  showSeconds = false,
  showDate = false,
  timeZone,
  label,
}: {
  className?: string;
  showSeconds?: boolean;
  showDate?: boolean;
  timeZone?: string;
  label?: string;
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

  const time = now
    ? formatter({
        hour: "2-digit",
        minute: "2-digit",
        second: showSeconds ? "2-digit" : undefined,
        hour12: false,
        timeZone,
      }).format(now)
    : showSeconds
      ? "--:--:--"
      : "--:--";

  const date = now
    ? formatter({
        weekday: "short",
        day: "2-digit",
        month: "short",
        timeZone,
      })
        .format(now)
        .toUpperCase()
    : "—";

  return (
    <span className={cn("inline-flex items-baseline gap-2 font-mono tabular-nums", className)}>
      {label && (
        <span className="text-[9px] uppercase tracking-[0.18em] opacity-50">{label}</span>
      )}
      <time suppressHydrationWarning>{time}</time>
      {showDate && (
        <span className="text-[9px] uppercase tracking-[0.16em] opacity-40">{date}</span>
      )}
    </span>
  );
}
