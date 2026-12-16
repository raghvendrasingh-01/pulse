"use client";

import * as React from "react";
import Link from "next/link";
import { CalendarCheck, Bell, Clock, BrainCircuit, User, Check, Zap } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { Button, buttonVariants } from "@/components/ui/button";
import { Select } from "@/components/ui/input";
import { useAuthSession } from "@/components/providers/auth-provider";
import { useStore } from "@/components/providers/demo-store";
import { pushPermissionState, requestPushPermission } from "@/lib/firebase";
import { cn } from "@/lib/utils";

const subscribePermission = () => () => {};
const getPermissionSnapshot = () => pushPermissionState();
const getPermissionServerSnapshot = () => "default" as const;

export function SettingsView() {
  const { user, isSignedIn } = useAuthSession();
  const permission = React.useSyncExternalStore(
    subscribePermission,
    getPermissionSnapshot,
    getPermissionServerSnapshot
  );
  const [notifGrantedLocally, setNotifGrantedLocally] = React.useState(false);
  const notifs = permission === "granted" || notifGrantedLocally;
  const [pushError, setPushError] = React.useState<string | null>(null);

  const { settings, updateSettings, syncCalendar, syncGoogleTasks } = useStore();
  const [isSyncing, setIsSyncing] = React.useState(false);
  const [isTasksSyncing, setIsTasksSyncing] = React.useState(false);
  const [integrationError, setIntegrationError] = React.useState<string | null>(null);

  const calConnected = settings.calConnected;
  const tasksConnected = settings.tasksConnected;
  const endHourOptions = Array.from({ length: 8 }, (_, i) => i + 17).filter(
    (h) => h > settings.dayStartHour
  );

  async function handleEnableNotifs() {
    if (notifs) return;
    setPushError(null);
    try {
      const status = await requestPushPermission();
      if (status === "granted") {
        setNotifGrantedLocally(true);
      } else if (status === "denied") {
        setPushError("Notifications are blocked in your browser settings.");
      } else {
        setPushError("Push notifications aren't supported in this browser.");
      }
    } catch {
      setPushError("Couldn't request notification permission. Try again.");
    }
  }

  async function handleCalendarSync() {
    setIntegrationError(null);
    if (calConnected) {
      updateSettings({ calConnected: false });
      return;
    }
    setIsSyncing(true);
    try {
      // Demo workspace: simulate the handshake locally instead of calling an
      // API that requires a real Google grant.
      if (!isSignedIn) {
        await new Promise((resolve) => window.setTimeout(resolve, 450));
        updateSettings({ calConnected: true });
        return;
      }
      const ok = await syncCalendar();
      if (ok) {
        updateSettings({ calConnected: true });
      } else {
        setIntegrationError("Couldn't sync Google Calendar. Check your connection and try again.");
      }
    } finally {
      setIsSyncing(false);
    }
  }

  async function handleTasksSync() {
    setIntegrationError(null);
    if (tasksConnected) {
      updateSettings({ tasksConnected: false });
      return;
    }
    setIsTasksSyncing(true);
    try {
      if (!isSignedIn) {
        await new Promise((resolve) => window.setTimeout(resolve, 450));
        updateSettings({ tasksConnected: true });
        return;
      }
      const ok = await syncGoogleTasks();
      if (ok) {
        updateSettings({ tasksConnected: true });
      } else {
        setIntegrationError("Couldn't sync Google Tasks. Check your connection and try again.");
      }
    } finally {
      setIsTasksSyncing(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div>
        <p className="font-mono text-[9px] font-semibold uppercase tracking-[0.18em] text-brand">Calibration</p>
        <h2 className="mt-1.5 font-display text-[clamp(1.9rem,2.6vw,2.5rem)] leading-none tracking-[-0.03em] text-fg">
          Tune the instrument.
        </h2>
        <p className="mt-2 text-xs text-subtle">Shape how Pulse plans, nudges, and protects your time.</p>
      </div>

      <Section icon={User} title="Profile">
        <div className="flex items-center gap-4">
          <div className="grid h-14 w-14 place-items-center rounded-2xl border border-brand/30 bg-brand text-lg font-semibold text-ink">
            {user.initials}
          </div>
          <div className="flex-1">
            <p className="font-medium text-fg">{user.name}</p>
            <p className="text-xs text-subtle">
              {isSignedIn ? user.email : "Demo Workspace • Local persistence"}
            </p>
          </div>
          {!isSignedIn && (
            <Link href="/login" className={buttonVariants({ size: "sm", variant: "primary" })}>
              Sign In to Sync
            </Link>
          )}
        </div>
      </Section>

      <Section icon={CalendarCheck} title="Integrations">
        <Row
          title="Google Calendar"
          desc={
            calConnected
              ? isSignedIn
                ? "Connected — Pulse schedules around your events."
                : "Demo sync — no external data leaves this browser."
              : "Sync meetings, classes and events."
          }
        >
          <Button
            size="sm"
            variant={calConnected ? "secondary" : "primary"}
            disabled={isSyncing}
            onClick={() => void handleCalendarSync()}
          >
            {isSyncing ? (
              "Syncing..."
            ) : calConnected ? (
              <>
                <Check className="h-4 w-4" /> Connected
              </>
            ) : (
              "Connect"
            )}
          </Button>
        </Row>
        <Row
          title="Google Tasks"
          desc={
            tasksConnected
              ? isSignedIn
                ? "Connected — Synced with your Google Tasks."
                : "Demo sync — no external data leaves this browser."
              : "Import your Google Tasks."
          }
        >
          <Button
            size="sm"
            variant={tasksConnected ? "secondary" : "primary"}
            disabled={isTasksSyncing}
            onClick={() => void handleTasksSync()}
          >
            {isTasksSyncing ? (
              "Syncing..."
            ) : tasksConnected ? (
              <>
                <Check className="h-4 w-4" /> Connected
              </>
            ) : (
              "Connect"
            )}
          </Button>
        </Row>
        <Row title="Push notifications" desc="Get Pulse nudges on your devices.">
          {notifs ? (
            <span className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-border-strong bg-surface px-3 text-xs font-medium text-fg">
              <Check className="h-4 w-4 text-success" /> Enabled
            </span>
          ) : (
            <Button size="sm" variant="primary" onClick={() => void handleEnableNotifs()}>
              Enable
            </Button>
          )}
        </Row>
        {integrationError && (
          <p role="alert" className="text-xs text-critical">
            {integrationError}
          </p>
        )}
        {pushError && (
          <p role="alert" className="text-xs text-critical">
            {pushError}
          </p>
        )}
      </Section>

      <Section icon={Clock} title="Working hours">
        <div className="grid grid-cols-2 gap-3">
          <label className="text-sm text-muted">
            <span className="mb-1.5 block text-xs">Day starts</span>
            <Select
              value={settings.dayStartHour.toString()}
              onChange={(e) => {
                const dayStartHour = Number(e.target.value);
                updateSettings({
                  dayStartHour,
                  ...(settings.dayEndHour <= dayStartHour
                    ? { dayEndHour: Math.max(17, dayStartHour + 1) }
                    : {}),
                });
              }}
            >
              {Array.from({ length: 12 }, (_, i) => i + 5).map((h) => (
                <option key={h} value={h}>
                  {h}:00
                </option>
              ))}
            </Select>
          </label>
          <label className="text-sm text-muted">
            <span className="mb-1.5 block text-xs">Day ends</span>
            <Select
              value={
                settings.dayEndHour > settings.dayStartHour
                  ? settings.dayEndHour.toString()
                  : String(endHourOptions[0] ?? 17)
              }
              onChange={(e) => {
                const dayEndHour = Number(e.target.value);
                if (dayEndHour > settings.dayStartHour) updateSettings({ dayEndHour });
              }}
            >
              {endHourOptions.map((h) => (
                <option key={h} value={h}>
                  {h}:00
                </option>
              ))}
            </Select>
          </label>
        </div>
        <p className="mt-2 text-[11px] text-subtle">Pulse only schedules focus blocks inside these hours.</p>
      </Section>

      <Section icon={Bell} title="Notifications">
        <ToggleRow
          label="Smart reminders"
          desc="Context-aware nudges, not just “due tomorrow”."
          checked={settings.smartReminders}
          onChange={() => updateSettings({ smartReminders: !settings.smartReminders })}
        />
        <ToggleRow
          label="Daily briefing"
          desc="A morning summary of your day."
          checked={settings.dailyBriefing}
          onChange={() => updateSettings({ dailyBriefing: !settings.dailyBriefing })}
        />
        <ToggleRow
          label="Weekly review"
          desc="Sunday recap + next week's plan."
          checked={settings.weeklyReview}
          onChange={() => updateSettings({ weeklyReview: !settings.weeklyReview })}
        />
        <ToggleRow
          label="Deadline risk alerts"
          desc="Warn me when a deadline hits high risk."
          checked={settings.deadlineAlerts}
          onChange={() => updateSettings({ deadlineAlerts: !settings.deadlineAlerts })}
        />
      </Section>

      <Section icon={BrainCircuit} title="AI planning">
        <label className="mb-3 block">
          <span className="mb-1.5 flex items-center gap-1.5 text-xs text-muted">
            <Zap className="h-3.5 w-3.5" /> Planning style
          </span>
          <Select
            value={settings.planningStyle}
            onChange={(e) => {
              const style = e.target.value as "relaxed" | "balanced" | "aggressive";
              updateSettings({
                planningStyle: style,
                maxFocusMin: style === "relaxed" ? 60 : style === "aggressive" ? 120 : 90,
                breakMin: style === "relaxed" ? 20 : style === "aggressive" ? 10 : 15,
              });
            }}
          >
            <option value="relaxed">Relaxed — more buffers & breaks</option>
            <option value="balanced">Balanced — the default</option>
            <option value="aggressive">Aggressive — pack the day, hit deadlines</option>
          </Select>
        </label>
        <ToggleRow
          label="Energy-aware scheduling"
          desc="Put hard tasks in your peak-focus windows."
          checked={settings.energyAware}
          onChange={() => updateSettings({ energyAware: !settings.energyAware })}
        />
        <ToggleRow
          label="Auto-reschedule"
          desc="Let Pulse move slipped tasks automatically."
          checked={settings.autoReschedule}
          onChange={() => updateSettings({ autoReschedule: !settings.autoReschedule })}
        />
      </Section>
    </div>
  );
}

function Section({
  icon: Icon,
  title,
  children,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="glass card-sheen rounded-2xl p-5 sm:p-6">
      <div className="mb-4 flex items-center gap-2.5 border-b border-paper/10 pb-3">
        <span className="grid h-7 w-7 place-items-center border border-paper/10 bg-paper/[0.03]">
          <Icon className="h-3.5 w-3.5 text-brand" />
        </span>
        <h3 className="font-display text-[18px] leading-none tracking-tight text-fg">{title}</h3>
        <span className="ml-auto font-mono text-[8px] uppercase tracking-[0.14em] text-subtle">Config</span>
      </div>
      <div className="space-y-3">{children}</div>
    </section>
  );
}

function Row({ title, desc, children }: { title: string; desc: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-border bg-bg/60 px-4 py-3">
      <div className="flex-1">
        <p className="text-sm font-medium text-fg">{title}</p>
        <p className="text-xs text-subtle">{desc}</p>
      </div>
      {children}
    </div>
  );
}

function ToggleRow({
  label,
  desc,
  checked,
  onChange,
}: {
  label: string;
  desc: string;
  checked: boolean;
  onChange: () => void;
}) {
  return (
    <div
      className={cn(
        "flex items-center gap-3 rounded-xl border px-4 py-3 transition-colors",
        checked ? "border-border-strong bg-bg/80" : "border-border bg-bg/50"
      )}
    >
      <div className="flex-1">
        <p className="text-sm font-medium text-fg">{label}</p>
        <p className="text-xs text-subtle">{desc}</p>
      </div>
      <Switch checked={checked} onChange={onChange} aria-label={label} />
    </div>
  );
}
