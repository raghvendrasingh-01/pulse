"use client";

import * as React from "react";
import {
  Flame,
  Check,
  Code2,
  BookOpen,
  Dumbbell,
  Brain,
  Languages,
  Moon,
  Plus,
  type LucideIcon,
} from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useStore } from "@/components/providers/demo-store";
import { computeStreak, weeklyCount, habitStrip } from "@/lib/metrics";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input, Select, Field } from "@/components/ui/input";
import { cn, dateKey } from "@/lib/utils";
import type { Habit, HabitCadence } from "@/lib/types";

const HABIT_ICONS: Record<string, LucideIcon> = {
  Code2,
  BookOpen,
  Dumbbell,
  Brain,
  Languages,
  Moon,
  Flame,
};
const HABIT_ICON_NAMES = Object.keys(HABIT_ICONS);

const COLOR: Record<string, { text: string; bg: string; bar: string }> = {
  brand: { text: "text-brand", bg: "bg-brand/12", bar: "var(--color-brand)" },
  critical: { text: "text-critical", bg: "bg-critical/12", bar: "var(--color-critical)" },
  high: { text: "text-high", bg: "bg-high/12", bar: "var(--color-high)" },
  medium: { text: "text-medium", bg: "bg-medium/12", bar: "var(--color-medium)" },
  low: { text: "text-low", bg: "bg-low/12", bar: "var(--color-low)" },
};

export function HabitsView() {
  const { habits, toggleHabit, addHabit, now } = useStore();
  const [createOpen, setCreateOpen] = React.useState(false);
  const [name, setName] = React.useState("");
  const [cadence, setCadence] = React.useState<HabitCadence>("daily");
  const [icon, setIcon] = React.useState("Code2");
  const [targetInput, setTargetInput] = React.useState("5");

  const today = dateKey(now);

  const bestStreak = Math.max(0, ...habits.map((h) => computeStreak(h, now)));
  const weekPct = Math.round(
    (habits.reduce((s, h) => s + Math.min(weeklyCount(h, now), h.targetPerWeek), 0) /
      Math.max(1, habits.reduce((s, h) => s + h.targetPerWeek, 0))) *
      100
  );

  const chart = habitStrip(habits[0] ?? ({ completed: [] } as unknown as Habit), 14, now).map((d) => {
    const count = habits.filter((h) => h.completed.includes(d.date)).length;
    return { date: d.date.slice(5), count };
  });

  function handleCreateHabit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    const parsedTarget = Math.min(7, Math.max(1, parseInt(targetInput, 10) || 5));
    addHabit({
      id: `h-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: name.trim(),
      icon,
      cadence,
      color: "brand",
      targetPerWeek: parsedTarget,
      completed: [],
    });
    setName("");
    setIcon("Code2");
    setTargetInput("5");
    setCreateOpen(false);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="font-mono text-[9px] font-semibold uppercase tracking-[0.18em] text-brand">Momentum</p>
          <h2 className="mt-1.5 font-display text-[clamp(1.9rem,2.6vw,2.5rem)] leading-none tracking-[-0.03em] text-fg">
            Keep the streak.
          </h2>
          <p className="mt-2 text-xs text-subtle">Small daily wins compound. Hold the signal.</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex gap-3">
            <Stat label="Active habits" value={habits.length} />
            <Stat label="Best streak" value={`${bestStreak}d`} accent="text-high" />
            <Stat label="This week" value={`${weekPct}%`} accent="text-brand-2" />
          </div>
          <Button size="sm" onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" /> New habit
          </Button>
        </div>
      </div>

      <div className="glass card-sheen rounded-2xl p-5">
        <p className="mb-3 font-display text-sm font-semibold text-fg">Completions · last 14 days</p>
        <div className="h-32">
          {habits.length === 0 ? (
            <div className="grid h-full place-items-center rounded-xl border border-dashed border-border text-xs text-subtle">
              No completions yet — create a habit to start your streak.
            </div>
          ) : (
            <div role="img" aria-label="Habit completions over the last 14 days" className="h-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chart} margin={{ top: 4, right: 0, bottom: 0, left: 0 }}>
                  <CartesianGrid stroke="var(--color-border)" strokeDasharray="3 3" vertical={false} />
                  <YAxis
                    width={18}
                    allowDecimals={false}
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 9, fill: "var(--color-subtle)" }}
                  />
                  <XAxis
                    dataKey="date"
                    tick={{ fontSize: 10, fill: "var(--color-subtle)" }}
                    axisLine={false}
                    tickLine={false}
                    interval={1}
                  />
                  <Tooltip
                    cursor={{ fill: "var(--color-surface-2)" }}
                    contentStyle={{
                      background: "var(--color-surface)",
                      border: "1px solid var(--color-border-strong)",
                      borderRadius: 12,
                      fontSize: 12,
                      color: "var(--color-fg)",
                      fontVariantNumeric: "tabular-nums",
                    }}
                    labelStyle={{ color: "var(--color-muted)" }}
                  />
                  <Bar dataKey="count" fill="var(--color-brand)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {habits.map((h) => {
          const Icon = HABIT_ICONS[h.icon] ?? Flame;
          const color = COLOR[h.color] ?? COLOR.brand;
          const streak = computeStreak(h, now);
          const week = weeklyCount(h, now);
          const strip = habitStrip(h, 14, now);
          const doneToday = h.completed.includes(today);
          return (
            <div key={h.id} className="glass card-sheen rounded-2xl p-5">
              <div className="flex items-center gap-3">
                <span className={cn("grid h-11 w-11 place-items-center rounded-2xl", color.bg)}>
                  <Icon className={cn("h-5 w-5", color.text)} />
                </span>
                <div className="flex-1">
                  <p className="font-display text-sm font-semibold text-fg">{h.name}</p>
                  <p className="text-[11px] capitalize text-subtle">
                    {h.cadence} · <span className="font-mono tabular-nums">{h.targetPerWeek}×/week</span>
                  </p>
                </div>
                <div className="flex items-center gap-1 rounded-full bg-high/12 px-2.5 py-1 font-mono text-xs font-semibold tabular-nums text-high">
                  <Flame className="h-3.5 w-3.5" /> {streak}
                </div>
              </div>

              <div
                className="mt-4 flex items-center gap-[3px]"
                role="img"
                aria-label={`${h.name}: ${strip.filter((d) => d.done).length} of the last 14 days completed`}
              >
                {strip.map((d) => (
                  <span
                    key={d.date}
                    title={d.date}
                    aria-hidden="true"
                    className={cn("h-6 flex-1 rounded-[4px]", !d.done && "bg-surface-2")}
                    style={d.done ? { background: color.bar } : undefined}
                  />
                ))}
              </div>

              <div className="mt-4 flex items-center justify-between">
                <span className="font-mono text-[11px] tabular-nums text-subtle">
                  {week}/{h.targetPerWeek} this week
                </span>
                <button
                  type="button"
                  onClick={() => toggleHabit(h.id, today)}
                  aria-pressed={doneToday}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition",
                    doneToday
                      ? "bg-success/15 text-success"
                      : "border border-border text-muted hover:border-brand/40 hover:text-fg"
                  )}
                >
                  <Check className="h-3.5 w-3.5" />
                  {doneToday ? "Done today" : "Mark done"}
                </button>
              </div>
            </div>
          );
        })}

        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="grid min-h-[8rem] place-items-center rounded-2xl border border-dashed border-border text-sm text-subtle transition hover:border-brand/40 hover:text-fg"
        >
          <span className="flex items-center gap-2">
            <Plus className="h-4 w-4" /> New habit
          </span>
        </button>
      </div>

      <Dialog open={createOpen} onClose={() => setCreateOpen(false)}>
        <h3 className="font-display text-lg font-semibold text-fg">Create Habit</h3>
        <p className="mt-1 text-xs text-subtle">Track a daily or weekly executive ritual.</p>
        <form onSubmit={handleCreateHabit} className="mt-4 space-y-3">
          <Field label="Habit name">
            <Input
              autoFocus
              placeholder="e.g. Deep work sprint, Morning walk"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Cadence">
              <Select value={cadence} onChange={(e) => setCadence(e.target.value as HabitCadence)}>
                <option value="daily">Daily</option>
                <option value="weekdays">Weekdays</option>
                <option value="weekly">Weekly</option>
              </Select>
            </Field>
            <Field label="Target per week">
              <Input
                type="number"
                min={1}
                max={7}
                inputMode="numeric"
                value={targetInput}
                onChange={(e) => setTargetInput(e.target.value.replace(/[^0-9]/g, "").slice(0, 2))}
                onBlur={() => {
                  const n = parseInt(targetInput, 10);
                  setTargetInput(String(Math.min(7, Math.max(1, Number.isNaN(n) ? 5 : n))));
                }}
              />
            </Field>
          </div>
          <Field label="Icon">
            <Select value={icon} onChange={(e) => setIcon(e.target.value)}>
              {HABIT_ICON_NAMES.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </Select>
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Add Habit</Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}

function Stat({ label, value, accent }: { label: string; value: string | number; accent?: string }) {
  return (
    <div className="glass rounded-2xl px-4 py-2.5 text-center">
      <div className={cn("font-mono text-lg font-semibold tabular-nums", accent ?? "text-fg")}>{value}</div>
      <div className="text-[10px] uppercase tracking-wide text-subtle">{label}</div>
    </div>
  );
}
