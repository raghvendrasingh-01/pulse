import type {
  Task,
  CalendarEvent,
  Habit,
  Goal,
  ProductivityDay,
  ActivityItem,
  ChatMessage,
} from "@/lib/types";
import { dateKey } from "@/lib/utils";

function iso(now: Date, dayOffset: number, hour: number, min = 0): string {
  const d = new Date(now);
  d.setDate(d.getDate() + dayOffset);
  d.setHours(hour, min, 0, 0);
  return d.toISOString();
}

function isoIn(now: Date, hours: number): string {
  return new Date(now.getTime() + hours * 3_600_000).toISOString();
}

function ymd(now: Date, dayOffset: number): string {
  const d = new Date(now);
  d.setDate(d.getDate() + dayOffset);
  return dateKey(d);
}

export interface Seed {
  tasks: Task[];
  events: CalendarEvent[];
  habits: Habit[];
  goals: Goal[];
  history: ProductivityDay[];
  activity: ActivityItem[];
  chat: ChatMessage[];
}

export function buildSeed(now: Date = new Date()): Seed {
  const tasks: Task[] = [
    {
      id: "t1",
      title: "Q4 Platform Architecture RFC & Security Sign-off",
      description: "Finalize multi-region failover diagrams, threat model, and latency SLA projections for engineering leadership review.",
      category: "project",
      difficulty: "hard",
      estimateMin: 420,
      deadline: isoIn(now, 5),
      status: "in_progress",
      progress: 0.25,
      importance: 5,
      preferredWindow: "morning",
      createdAt: iso(now, -2, 10),
      subtasks: [
        { id: "t1s1", title: "Multi-region sequence diagram", done: true, estimateMin: 90 },
        { id: "t1s2", title: "Failure-mode & blast-radius matrix", done: false, estimateMin: 120 },
        { id: "t1s3", title: "P99 latency cost projection", done: false, estimateMin: 120 },
        { id: "t1s4", title: "Executive summary & sign-off deck", done: false, estimateMin: 90 },
      ],
    },
    {
      id: "t2",
      title: "Staff Systems Design — Distributed Cache Review",
      description: "Benchmark consistent hashing ring rebalancing and prepare capacity planning benchmarks.",
      category: "interview",
      difficulty: "hard",
      estimateMin: 240,
      deadline: iso(now, 2, 18, 0),
      status: "in_progress",
      progress: 0.35,
      importance: 5,
      preferredWindow: "evening",
      createdAt: iso(now, -4, 20),
      subtasks: [
        { id: "t2s1", title: "Consistent hashing ring topology", done: true, estimateMin: 60 },
        { id: "t2s2", title: "Write-through vs write-back trade-offs", done: false, estimateMin: 90 },
        { id: "t2s3", title: "Run load simulation & capture metrics", done: false, estimateMin: 90 },
      ],
    },
    {
      id: "t3",
      title: "Approve cloud infrastructure budget variance",
      description: "Review GPU cluster & database tier spend delta before finance close.",
      category: "finance",
      difficulty: "easy",
      estimateMin: 20,
      deadline: isoIn(now, 4),
      status: "todo",
      progress: 0,
      importance: 4,
      createdAt: iso(now, -1, 9),
      subtasks: [],
    },
    {
      id: "t4",
      title: "Ship Pulse v2.4 Flagship Release",
      description: "Complete Telemetry audit, Clerk session hardening, and zero-downtime API cutover.",
      category: "work",
      difficulty: "hard",
      estimateMin: 360,
      deadline: isoIn(now, 8),
      status: "in_progress",
      progress: 0.4,
      importance: 5,
      preferredWindow: "afternoon",
      createdAt: iso(now, -3, 14),
      subtasks: [
        { id: "t4s1", title: "API latency & health telemetry", done: true, estimateMin: 90 },
        { id: "t4s2", title: "JWT verification & session polish", done: false, estimateMin: 120 },
        { id: "t4s3", title: "End-to-end smoke verification", done: false, estimateMin: 90 },
        { id: "t4s4", title: "Production cutover checklist", done: false, estimateMin: 60 },
      ],
    },
    {
      id: "t5",
      title: "Quarterly OKR & Roadmap Calibration",
      description: "Synthesize product telemetry and align Q1 engineering headcount priorities.",
      category: "work",
      difficulty: "medium",
      estimateMin: 150,
      deadline: iso(now, 4, 17, 0),
      status: "todo",
      progress: 0,
      importance: 3,
      createdAt: iso(now, -1, 11),
      subtasks: [],
    },
    {
      id: "t6",
      title: "Circulate weekly executive briefing memo",
      category: "work",
      difficulty: "easy",
      estimateMin: 25,
      deadline: isoIn(now, 3),
      status: "todo",
      progress: 0,
      importance: 3,
      createdAt: iso(now, 0, 8),
      subtasks: [],
    },
    {
      id: "t7",
      title: "Review DDIA — Chapter 7 (Transactions & Isolation)",
      description: "Extract notes on serializable snapshot isolation for architecture guild.",
      category: "study",
      difficulty: "medium",
      estimateMin: 90,
      deadline: iso(now, 5, 22, 0),
      status: "in_progress",
      progress: 0.5,
      importance: 3,
      createdAt: iso(now, -6, 21),
      subtasks: [],
    },
  ];

  const events: CalendarEvent[] = [
    { id: "e1", title: "Executive Morning Sync", start: iso(now, 0, 9, 0), end: iso(now, 0, 9, 30), kind: "meeting" },
    { id: "e2", title: "Architecture Review Board", start: iso(now, 0, 10, 30), end: iso(now, 0, 12, 0), kind: "meeting", location: "Room 4B / Meet" },
    { id: "e3", title: "1:1 with VP Engineering", start: iso(now, 0, 14, 0), end: iso(now, 0, 14, 45), kind: "meeting" },
    { id: "e4", title: "Strength & Conditioning", start: iso(now, 0, 18, 0), end: iso(now, 0, 19, 0), kind: "personal" },
    { id: "e5", title: "Customer Advisory Demo", start: iso(now, 1, 11, 0), end: iso(now, 1, 12, 0), kind: "meeting" },
    { id: "e6", title: "Platform Reliability Sync", start: iso(now, 1, 14, 0), end: iso(now, 1, 15, 30), kind: "meeting", location: "HQ / Zoom" },
    { id: "e7", title: "Release Readiness Gate", start: iso(now, 2, 16, 30), end: iso(now, 2, 17, 15), kind: "event" },
  ];

  const habits: Habit[] = [
    { id: "h1", name: "Deep Focus Sprint", icon: "Code2", cadence: "daily", color: "brand", targetPerWeek: 7, completed: streak(now, [0, 1, 2, 3, 5, 6, 7, 8, 10, 11, 12]) },
    { id: "h2", name: "Technical Reading", icon: "BookOpen", cadence: "daily", color: "medium", targetPerWeek: 5, completed: streak(now, [1, 2, 4, 5, 7, 9, 11]) },
    { id: "h3", name: "Training Session", icon: "Dumbbell", cadence: "weekdays", color: "high", targetPerWeek: 5, completed: streak(now, [0, 2, 3, 5, 7, 8, 10]) },
    { id: "h4", name: "Morning Reset", icon: "Brain", cadence: "daily", color: "low", targetPerWeek: 7, completed: streak(now, [0, 1, 2, 3, 4, 6, 8, 9]) },
    { id: "h5", name: "Language Practice", icon: "Languages", cadence: "daily", color: "critical", targetPerWeek: 6, completed: streak(now, [1, 3, 4, 6, 8, 10]) },
    { id: "h6", name: "Sleep 7.5h+", icon: "Moon", cadence: "daily", color: "brand", targetPerWeek: 7, completed: streak(now, [0, 1, 3, 4, 5, 7, 9, 10, 12]) },
  ];

  const goals: Goal[] = [
    {
      id: "g1",
      title: "Zero-Downtime Multi-Region Launch",
      description: "Complete architectural cutover and hit 99.99% availability SLA across US & EU.",
      targetDate: iso(now, 45, 18),
      progress: 0.4,
      category: "project",
      milestones: [
        { id: "g1m1", title: "Approve multi-region RFC", done: true, etaWeeks: 2 },
        { id: "g1m2", title: "Deploy active-active read replicas", done: true, etaWeeks: 2 },
        { id: "g1m3", title: "Chaos failover game-day", done: false, etaWeeks: 3 },
        { id: "g1m4", title: "Global traffic cutover", done: false, etaWeeks: 2 },
        { id: "g1m5", title: "Post-launch SLA sign-off", done: false, etaWeeks: 1 },
      ],
    },
    {
      id: "g2",
      title: "Scale Pulse to 1,000 Weekly Active Teams",
      description: "Ship flagship AI Chief of Staff workspace and establish enterprise onboarding.",
      targetDate: iso(now, 60, 18),
      progress: 0.33,
      category: "work",
      milestones: [
        { id: "g2m1", title: "Ship v2.4 executive command center", done: true, etaWeeks: 1 },
        { id: "g2m2", title: "Launch interactive demo & Clerk sync", done: false, etaWeeks: 2 },
        { id: "g2m3", title: "Enterprise calendar & telemetry rollout", done: false, etaWeeks: 3 },
      ],
    },
  ];

  const history: ProductivityDay[] = Array.from({ length: 21 }, (_, i) => {
    const dayOffset = i - 20;
    const base = 62 + i * 1.1;
    const noise = ((i * 37) % 15) - 7;
    const score = Math.max(42, Math.min(97, Math.round(base + noise)));
    return {
      date: ymd(now, dayOffset),
      completed: Math.max(1, Math.round(score / 18 + ((i * 13) % 3))),
      focusHours: Math.round((score / 21) * 10) / 10,
      score,
    };
  });

  const activity: ActivityItem[] = [
    { id: "a1", kind: "completed", text: "Completed \"Multi-region sequence diagram\"", at: iso(now, 0, 8, 40) },
    { id: "a2", kind: "streak", text: "12-day Deep Focus Sprint streak", at: iso(now, 0, 8, 5) },
    { id: "a3", kind: "rescheduled", text: "Pulse front-loaded Q4 Architecture RFC to protect deadline", at: iso(now, -1, 22, 10) },
    { id: "a4", kind: "created", text: "Added \"Quarterly OKR & Roadmap Calibration\"", at: iso(now, -1, 11, 0) },
    { id: "a5", kind: "completed", text: "Completed \"API latency & health telemetry\"", at: iso(now, -1, 16, 30) },
    { id: "a6", kind: "rescheduled", text: "Protected 2h morning focus window before Architecture Review", at: iso(now, -2, 18, 0) },
  ];

  const chat: ChatMessage[] = [
    {
      id: "c0",
      role: "assistant",
      content:
        "Morning briefing ready. **Q4 Platform Architecture RFC & Security Sign-off** is flagged critical — due in 5h with ~5.2h of work left. Click **Auto-Plan My Day** or tell me what changed.",
      at: iso(now, 0, 8, 0),
    },
  ];

  return { tasks, events, habits, goals, history, activity, chat };
}

function streak(now: Date, daysAgo: number[]): string[] {
  return daysAgo.map((d) => ymd(now, -d));
}
