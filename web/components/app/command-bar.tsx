"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  Search,
  Sparkles,
  Plus,
  CalendarCheck2,
  ArrowRight,
  MessageSquare,
  CornerDownLeft,
  Loader2,
  Check,
  X,
} from "lucide-react";
import { NAV_ITEMS } from "@/lib/nav";
import { useStore } from "@/components/providers/demo-store";
import { useAuthToken } from "@/components/providers/auth-provider";
import { chatPlan } from "@/lib/ai/adapter";
import { MessageContent } from "@/components/ui/message-content";
import { cn } from "@/lib/utils";
import type { Task } from "@/lib/types";

export function openCommandBar() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("pulse:open-command-bar"));
  }
}

export function CommandBar() {
  const router = useRouter();
  const { addTask, autoPlanDay, tasksDerived, events, now, pushChat } = useStore();
  const getToken = useAuthToken();

  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const [selectedIndex, setSelectedIndex] = React.useState(0);
  const [aiReply, setAiReply] = React.useState<string | null>(null);
  const [aiLoading, setAiLoading] = React.useState(false);
  const [feedback, setFeedback] = React.useState<string | null>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);

  const closeBar = React.useCallback(() => {
    setOpen(false);
    setQuery("");
    setSelectedIndex(0);
    setAiReply(null);
    setFeedback(null);
  }, []);

  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((prev) => {
          if (prev) {
            setQuery("");
            setSelectedIndex(0);
            setAiReply(null);
            setFeedback(null);
          }
          return !prev;
        });
      } else if (e.key === "Escape") {
        closeBar();
      }
    };
    const onOpenEvent = () => setOpen(true);

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("pulse:open-command-bar", onOpenEvent);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("pulse:open-command-bar", onOpenEvent);
    };
  }, [closeBar]);

  React.useEffect(() => {
    if (open) {
      const t = setTimeout(() => inputRef.current?.focus(), 20);
      return () => clearTimeout(t);
    }
  }, [open]);

  const trimmed = query.trim();

  const navMatches = React.useMemo(() => {
    const items = NAV_ITEMS.filter((item) => item.href !== "/settings");
    if (!trimmed) return items;
    const q = trimmed.toLowerCase();
    return NAV_ITEMS.filter((item) => item.label.toLowerCase().includes(q));
  }, [trimmed]);

  const handleQuickAdd = React.useCallback(
    (titleText: string) => {
      const clean = titleText.replace(/^add\s+/i, "").trim();
      if (!clean) return;
      const deadline = new Date(now.getTime() + 24 * 3_600_000).toISOString();
      const newTask: Task = {
        id: `t-cmd-${Date.now()}`,
        title: clean,
        category: "work",
        difficulty: "medium",
        estimateMin: 60,
        deadline,
        status: "todo",
        progress: 0,
        subtasks: [],
        createdAt: new Date().toISOString(),
      };
      addTask(newTask);
      setFeedback(`Added "${clean}"`);
      setQuery("");
      setTimeout(() => closeBar(), 650);
    },
    [addTask, now, closeBar]
  );

  const handleAutoSchedule = React.useCallback(async () => {
    await autoPlanDay();
    setFeedback("Day auto-scheduled around your calendar");
    setTimeout(() => closeBar(), 700);
  }, [autoPlanDay, closeBar]);

  const handleAskAi = React.useCallback(
    async (question: string) => {
      if (!question.trim() || aiLoading) return;
      setAiLoading(true);
      setAiReply(null);
      try {
        const res = await chatPlan(
          { message: question.trim(), tasks: tasksDerived, events, now },
          getToken
        );
        setAiReply(res.reply);
        pushChat({
          id: `u-cmd-${Date.now()}`,
          role: "user",
          content: question.trim(),
          at: new Date().toISOString(),
        });
        pushChat({
          id: `a-cmd-${Date.now() + 1}`,
          role: "assistant",
          content: res.reply,
          at: new Date().toISOString(),
        });
      } finally {
        setAiLoading(false);
      }
    },
    [aiLoading, tasksDerived, events, now, getToken, pushChat]
  );

  type CommandAction = {
    id: string;
    label: string;
    hint?: string;
    icon: React.ComponentType<{ className?: string }>;
    tone?: string;
    run: () => void | Promise<void>;
  };

  const actions = React.useMemo<CommandAction[]>(() => {
    const list: CommandAction[] = [];

    if (trimmed.length >= 2) {
      list.push({
        id: "quick-add",
        label: `Quick-add task: "${trimmed}"`,
        hint: "Due in 24h · 1h est",
        icon: Plus,
        tone: "text-brand-2",
        run: () => handleQuickAdd(trimmed),
      });
      list.push({
        id: "ask-ai",
        label: `Ask Pulse AI: "${trimmed}"`,
        hint: "Instant briefing",
        icon: Sparkles,
        tone: "text-brand",
        run: () => handleAskAi(trimmed),
      });
    }

    list.push({
      id: "auto-schedule",
      label: "Auto-Schedule Day",
      hint: "Optimize focus blocks",
      icon: CalendarCheck2,
      tone: "text-low",
      run: handleAutoSchedule,
    });

    for (const nav of navMatches) {
      list.push({
        id: `nav-${nav.href}`,
        label: `Go to ${nav.label}`,
        hint: nav.href,
        icon: nav.icon,
        run: () => {
          closeBar();
          router.push(nav.href);
        },
      });
    }

    return list;
  }, [trimmed, navMatches, handleQuickAdd, handleAskAi, handleAutoSchedule, router, closeBar]);

  const safeIndex = actions.length > 0 ? Math.min(selectedIndex, actions.length - 1) : 0;

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedIndex((i) => (actions.length ? (i + 1) % actions.length : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedIndex((i) => (actions.length ? (i - 1 + actions.length) % actions.length : 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const target = actions[safeIndex];
      if (target) void target.run();
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[120] flex items-start justify-center px-4 pt-[12vh]">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={closeBar}
            className="fixed inset-0 bg-black/75 backdrop-blur-sm"
          />

          <motion.div
            initial={{ opacity: 0, y: -12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12, scale: 0.98 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-10 w-full max-w-xl overflow-hidden rounded-2xl border border-border-strong bg-bg-elevated shadow-2xl"
          >
            <div className="flex items-center gap-3 border-b border-border px-4 py-3">
              <Search className="h-4 w-4 shrink-0 text-brand" />
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setSelectedIndex(0);
                }}
                onKeyDown={handleKeyDown}
                placeholder="Jump to a view, quick-add a task, or ask Pulse AI..."
                className="flex-1 bg-transparent text-sm text-fg placeholder:text-subtle focus:outline-none"
              />
              <button
                onClick={closeBar}
                className="grid h-7 w-7 place-items-center rounded-lg text-subtle hover:bg-surface hover:text-fg"
                aria-label="Close command bar"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {feedback && (
              <div className="flex items-center gap-2 border-b border-border bg-low/10 px-4 py-2 text-xs font-medium text-low">
                <Check className="h-3.5 w-3.5" />
                {feedback}
              </div>
            )}

            {(aiLoading || aiReply) && (
              <div className="border-b border-border bg-surface/60 px-4 py-3">
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-brand-2">
                    <Sparkles className="h-3.5 w-3.5" /> Pulse Chief of Staff
                  </span>
                  {aiReply && (
                    <button
                      onClick={() => {
                        closeBar();
                        router.push("/chat");
                      }}
                      className="inline-flex items-center gap-1 text-[11px] text-brand-2 hover:underline"
                    >
                      <MessageSquare className="h-3 w-3" /> Open in AI Chat
                    </button>
                  )}
                </div>
                {aiLoading ? (
                  <div className="flex items-center gap-2 py-2 text-xs text-muted">
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-brand" />
                    Analyzing tasks & calendar...
                  </div>
                ) : (
                  aiReply && (
                    <div className="max-h-48 overflow-y-auto text-xs">
                      <MessageContent text={aiReply} />
                    </div>
                  )
                )}
              </div>
            )}

            <div className="max-h-80 overflow-y-auto p-2">
              {actions.map((action, idx) => {
                const active = idx === safeIndex;
                return (
                  <button
                    key={action.id}
                    onMouseEnter={() => setSelectedIndex(idx)}
                    onClick={() => void action.run()}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition-colors",
                      active ? "bg-surface-2 text-fg" : "text-muted hover:bg-surface"
                    )}
                  >
                    <action.icon className={cn("h-4 w-4 shrink-0", action.tone ?? "text-subtle")} />
                    <span className="flex-1 truncate font-medium">{action.label}</span>
                    {action.hint && (
                      <span className="font-mono text-[11px] text-subtle">{action.hint}</span>
                    )}
                    {active && <CornerDownLeft className="h-3.5 w-3.5 text-brand" />}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between border-t border-border bg-bg px-4 py-2 text-[11px] text-subtle">
              <div className="flex items-center gap-3">
                <span>↑↓ Navigate</span>
                <span>↵ Execute</span>
                <span>Esc Close</span>
              </div>
              <button
                onClick={() => {
                  closeBar();
                  router.push("/planner");
                }}
                className="inline-flex items-center gap-1 text-muted hover:text-fg"
              >
                Smart Planner <ArrowRight className="h-3 w-3" />
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
