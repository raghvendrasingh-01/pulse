"use client";

import { useId } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { CheckCircle2, Target, Timer, AlarmClockOff, Sparkles, TrendingUp } from "lucide-react";
import { useStore } from "@/components/providers/demo-store";
import { summarizeAnalytics } from "@/lib/metrics";
import { CATEGORY_META } from "@/lib/ui-maps";
import { cn } from "@/lib/utils";

const PIE_COLORS = [
  "var(--color-brand)",
  "var(--color-brand-2)",
  "var(--color-low)",
  "var(--color-high)",
  "var(--color-critical)",
  "var(--color-medium)",
  "var(--color-success)",
  "var(--color-subtle)",
];

function DarkTooltip({
  active,
  payload,
  label,
  unit = "",
}: {
  active?: boolean;
  payload?: Array<{ value?: number | string; name?: string; color?: string }>;
  label?: string;
  unit?: string;
}) {
  if (!active || !payload?.length) return null;
  const item = payload[0];
  return (
    <div className="rounded-xl border border-border-strong bg-surface px-3 py-2 shadow-xl">
      {label && <p className="font-mono text-[10px] tabular-nums text-subtle">{label}</p>}
      <p className="mt-0.5 font-mono text-xs font-semibold tabular-nums text-fg">
        {item.name ? `${item.name}: ` : ""}
        {item.value}
        {unit}
      </p>
    </div>
  );
}

export function AnalyticsView() {
  const { history, tasks, activity } = useStore();
  const trendGradientId = `analytics-trend-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const s = summarizeAnalytics(history, tasks, activity);

  const trend = history.map((d) => ({ date: d.date.slice(5), score: d.score }));
  const focus = history.slice(-14).map((d) => ({ date: d.date.slice(5), focus: d.focusHours }));

  const byCat = Object.entries(
    tasks.reduce<Record<string, number>>((acc, t) => {
      acc[t.category] = (acc[t.category] ?? 0) + 1;
      return acc;
    }, {})
  ).map(([name, value]) => ({ name, value }));

  const recommendations = [
    {
      icon: TrendingUp,
      text: `Your score is ${s.weekDelta >= 0 ? "up +" : ""}${s.weekDelta} this week. Mornings are your most productive block — protect 9–11 AM.`,
    },
    {
      icon: Timer,
      text: `You average ${s.avgFocusHours}h of focus a day. Adding one more 90-min deep block would lift your weekly output ~15%.`,
    },
    {
      icon: AlarmClockOff,
      text:
        s.missedDeadlines > 0
          ? `${s.missedDeadlines} missed recently — enable earlier risk alerts so Pulse warns you 2 days out.`
          : "Zero missed deadlines lately. Keep letting Pulse front-load risky work.",
    },
  ];

  const stats = [
    { icon: CheckCircle2, label: "Tasks completed", value: s.totalCompleted, tone: "text-success" },
    { icon: Target, label: "Success rate", value: `${s.successRate}%`, tone: "text-brand" },
    { icon: Timer, label: "Avg focus / day", value: `${s.avgFocusHours}h`, tone: "text-brand-2" },
    { icon: AlarmClockOff, label: "Missed deadlines", value: s.missedDeadlines, tone: "text-critical" },
  ];

  return (
    <div className="space-y-4">
      <div>
        <p className="font-mono text-[9px] font-semibold uppercase tracking-[0.18em] text-brand">Telemetry</p>
        <h2 className="mt-1.5 font-display text-[clamp(1.9rem,2.6vw,2.5rem)] leading-none tracking-[-0.03em] text-fg">
          The weekly autopsy.
        </h2>
        <p className="mt-2 text-xs text-subtle">How you actually spend your time — and how to execute better.</p>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((st) => (
          <div key={st.label} className="glass card-sheen flex items-center gap-3 rounded-2xl px-4 py-3.5">
            <div className="grid h-10 w-10 place-items-center rounded-xl border border-border bg-surface">
              <st.icon className={cn("h-5 w-5", st.tone)} />
            </div>
            <div>
              <div className="font-mono text-xl font-semibold tabular-nums text-fg">{st.value}</div>
              <div className="text-[11px] text-subtle">{st.label}</div>
            </div>
          </div>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="glass card-sheen rounded-2xl p-5 lg:col-span-2">
          <p className="mb-3 font-display text-lg leading-none tracking-tight text-fg">Productivity trend · 21 days</p>
          <div
            className="h-56"
            role="img"
            aria-label={trend.length > 0 ? "Productivity score trend over the last 21 days" : "No productivity history yet"}
          >
            {trend.length === 0 ? (
              <ChartEmpty>No productivity history yet — complete a few tasks to see your trend.</ChartEmpty>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={trend} margin={{ top: 4, right: 18, bottom: 0, left: -20 }}>
                  <defs>
                    <linearGradient id={trendGradientId} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--color-brand)" stopOpacity={0.35} />
                      <stop offset="100%" stopColor="var(--color-brand)" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="var(--color-border)" strokeDasharray="3 3" vertical={false} />
                  <XAxis
                    dataKey="date"
                    tick={{ fontSize: 10, fill: "var(--color-subtle)" }}
                    axisLine={false}
                    tickLine={false}
                    interval={3}
                  />
                  <YAxis
                    domain={[0, 100]}
                    tick={{ fontSize: 10, fill: "var(--color-subtle)" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip content={<DarkTooltip unit=" pts" />} />
                  <Area type="monotone" dataKey="score" stroke="var(--color-brand)" strokeWidth={2} fill={`url(#${trendGradientId})`} />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="glass card-sheen rounded-2xl p-5">
          <p className="mb-3 font-display text-lg leading-none tracking-tight text-fg">Work by category</p>
          <div
            className="h-44"
            role="img"
            aria-label={byCat.length > 0 ? "Distribution of tasks by category" : "No tasks by category yet"}
          >
            {byCat.length === 0 ? (
              <ChartEmpty>No tasks yet — add one to see your category split.</ChartEmpty>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={byCat}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={44}
                    outerRadius={68}
                    paddingAngle={3}
                    stroke="none"
                  >
                    {byCat.map((_, i) => (
                      <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip content={<DarkTooltip unit=" tasks" />} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
          {byCat.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1">
              {byCat.map((c, i) => (
                <span key={c.name} className="inline-flex items-center gap-1.5 text-[11px] text-muted">
                  <span className="h-2 w-2 rounded-full" style={{ background: PIE_COLORS[i % PIE_COLORS.length] }} />
                  {CATEGORY_META[c.name as keyof typeof CATEGORY_META]?.label ?? c.name}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="glass card-sheen rounded-2xl p-5 lg:col-span-2">
          <p className="mb-3 font-display text-lg leading-none tracking-tight text-fg">Focus hours · last 14 days</p>
          <div
            className="h-48"
            role="img"
            aria-label={focus.length > 0 ? "Focus hours over the last 14 days" : "No focus history yet"}
          >
            {focus.length === 0 ? (
              <ChartEmpty>No focus blocks logged yet — auto-plan a day to get started.</ChartEmpty>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={focus} margin={{ top: 4, right: 18, bottom: 0, left: -20 }}>
                  <CartesianGrid stroke="var(--color-border)" strokeDasharray="3 3" vertical={false} />
                  <XAxis
                    dataKey="date"
                    tick={{ fontSize: 10, fill: "var(--color-subtle)" }}
                    axisLine={false}
                    tickLine={false}
                    interval={1}
                  />
                  <YAxis tick={{ fontSize: 10, fill: "var(--color-subtle)" }} axisLine={false} tickLine={false} />
                  <Tooltip content={<DarkTooltip unit="h" />} cursor={{ fill: "var(--color-surface-2)" }} />
                  <Bar dataKey="focus" fill="var(--color-low)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="glass card-sheen rounded-2xl p-5">
          <div className="mb-3 flex items-center gap-1.5 text-xs font-medium text-brand-2">
            <Sparkles className="h-3.5 w-3.5" /> AI recommendations
          </div>
          <div className="space-y-2.5">
            {recommendations.map((r, i) => (
              <div key={i} className="flex items-start gap-2.5 rounded-xl border border-border bg-bg/60 p-3">
                <r.icon className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
                <p className="text-xs leading-relaxed text-muted">{r.text}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function ChartEmpty({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid h-full place-items-center rounded-xl border border-dashed border-border px-4 text-center text-xs text-subtle">
      {children}
    </div>
  );
}
