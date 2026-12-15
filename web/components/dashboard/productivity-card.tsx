"use client";

import { useId } from "react";
import { Area, AreaChart, ResponsiveContainer, Tooltip, YAxis } from "recharts";
import { TrendingUp, TrendingDown } from "lucide-react";
import { useStore } from "@/components/providers/demo-store";
import { computeProductivityScore } from "@/lib/intelligence";
import { Widget } from "./widget";
import { cn } from "@/lib/utils";

export function ProductivityCard() {
  const { tasksDerived, history, now } = useStore();
  const { score, delta, label } = computeProductivityScore(tasksDerived, history, now);
  const up = delta >= 0;
  const data = history.slice(-14).map((d) => ({ date: d.date, score: d.score }));
  const gradientId = `prod-grad-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;

  return (
    <Widget title="Productivity score" icon={TrendingUp} href="/analytics">
      <div className="flex items-end justify-between">
        <div>
          <div className="flex items-baseline gap-2">
            <span className="font-mono text-4xl font-bold tabular-nums text-fg">{score}</span>
            <span
              className={cn(
                "inline-flex items-center gap-0.5 font-mono text-xs font-medium tabular-nums",
                up ? "text-success" : "text-critical"
              )}
            >
              {up ? <TrendingUp className="h-3.5 w-3.5" /> : <TrendingDown className="h-3.5 w-3.5" />}
              {up ? "+" : ""}
              {delta}
            </span>
          </div>
          <div className="mt-1 text-xs text-subtle">{label} · vs last week</div>
        </div>
      </div>

      <div
        className="mt-3 h-20"
        role="img"
        aria-label={data.length > 0 ? "Productivity score over the last 14 days" : "No productivity history yet"}
      >
        {data.length === 0 ? (
          <div className="grid h-full place-items-center rounded-xl border border-dashed border-border text-xs text-subtle">
            No history yet
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data} margin={{ top: 4, right: 0, bottom: 0, left: 0 }}>
              <defs>
                <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--color-brand)" stopOpacity={0.35} />
                  <stop offset="100%" stopColor="var(--color-brand)" stopOpacity={0} />
                </linearGradient>
              </defs>
              <YAxis hide domain={[0, 100]} />
              <Tooltip
                cursor={{ stroke: "var(--color-border-strong)" }}
                contentStyle={{
                  background: "var(--color-surface)",
                  border: "1px solid var(--color-border-strong)",
                  borderRadius: 12,
                  fontSize: 12,
                  color: "var(--color-fg)",
                  fontVariantNumeric: "tabular-nums",
                }}
                labelFormatter={() => ""}
                formatter={(v) => [`${v}`, "score"]}
              />
              <Area type="monotone" dataKey="score" stroke="var(--color-brand)" strokeWidth={2} fill={`url(#${gradientId})`} />
            </AreaChart>
          </ResponsiveContainer>
        )}
      </div>
    </Widget>
  );
}
