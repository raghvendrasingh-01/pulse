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
import { useJarvis } from "@/components/providers/use-jarvis";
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
  const {
    addTask,
    autoPlanDay,
    tasksDerived,
    events,
    now,
    pushChat,
    chat: chatThread,
    goals,
    habits,
    history: productivityHistory,
    settings,
    pinnedBlocks,
  } = useStore();
  const { applyResponse } = useJarvis();
  const getToken = useAuthToken();

  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const [selectedIndex, setSelectedIndex] = React.useState(0);
  const [aiReply, setAiReply] = React.useState<string | null>(null);
  const [aiLoading, setAiLoading] = React.useState(false);
  const [feedback, setFeedback] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const dismissTimerRef = React.useRef<number | null>(null);
  const requestIdRef = React.useRef(0);
  const previouslyFocusedRef = React.useRef<HTMLElement | null>(null);

  const clearDismissTimer = React.useCallback(() => {
    if (dismissTimerRef.current !== null) {
      window.clearTimeout(dismissTimerRef.current);
      dismissTimerRef.current = null;
    }
  }, []);

  const closeBar = React.useCallback(() => {
    clearDismissTimer();
    requestIdRef.current += 1;
    setOpen(false);
    setQuery("");
    setSelectedIndex(0);
    setAiReply(null);
    setAiLoading(false);
    setFeedback(null);
    setError(null);
  }, [clearDismissTimer]);

  const scheduleClose = React.useCallback(
    (ms: number) => {
      clearDismissTimer();
      dismissTimerRef.current = window.setTimeout(closeBar, ms);
    },
    [clearDismissTimer, closeBar]
  );

  React.useEffect(() => () => clearDismissTimer(), [clearDismissTimer]);

  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (open) closeBar();
        else setOpen(true);
      } else if (e.key === "Escape" && open) {
        e.preventDefault();
        e.stopPropagation();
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
  }, [open, closeBar]);

  React.useEffect(() => {
    if (!open) return;
    previouslyFocusedRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const t = window.setTimeout(() => inputRef.current?.focus(), 20);
    return () => {
      window.clearTimeout(t);
      document.body.style.overflow = prevOverflow;
      const prev = previouslyFocusedRef.current;
      if (prev && prev.isConnected) prev.focus({ preventScroll: true });
    };
  }, [open]);

  const trimmed = query.trim();

  const navMatches = React.useMemo(() => {
    if (!trimmed) return NAV_ITEMS;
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
      setError(null);
      setFeedback(`Added "${clean}"`);
      setQuery("");
      scheduleClose(650);
    },
    [addTask, now, scheduleClose]
  );

  const handleAutoSchedule = React.useCallback(async () => {
    setError(null);
    try {
      await autoPlanDay();
      setFeedback("Day auto-scheduled around your calendar");
      scheduleClose(700);
    } catch {
      setError("Couldn't auto-schedule your day. Try again.");
    }
  }, [autoPlanDay, scheduleClose]);

  const handleAskAi = React.useCallback(
    async (question: string) => {
      if (!question.trim() || aiLoading) return;
      const requestId = requestIdRef.current;
      setError(null);
      setAiLoading(true);
      setAiReply(null);
      try {
        const res = await chatPlan(
          {
            message: question.trim(),
            tasks: tasksDerived,
            events,
            now,
            history: chatThread.slice(-12).map(({ role, content }) => ({ role, content })),
            goals,
            habits,
            productivity: productivityHistory,
            settings,
            pinnedBlocks,
          },
          getToken
        );
        if (requestId !== requestIdRef.current) return;
        await applyResponse(res);
        if (requestId !== requestIdRef.current) return;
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
        if ((res.mutations ?? []).some((m) => m.type === "navigate")) {
          scheduleClose(150);
        }
      } catch {
        if (requestId !== requestIdRef.current) return;
        setError("Pulse couldn't answer that right now. Try again.");
      } finally {
        if (requestId === requestIdRef.current) setAiLoading(false);
      }
    },
    [
      aiLoading,
      tasksDerived,
      events,
      now,
      getToken,
      pushChat,
      chatThread,
      goals,
      habits,
      productivityHistory,
      settings,
      pinnedBlocks,
      applyResponse,
      scheduleClose,
    ]
  );

  type CommandAction = {
    id: string;
    label: string;
    hint?: string;
    icon: React.ComponentType<{ className?: string }>;
    tone?: string;
  };

  const actions: CommandAction[] = [];

  // Navigation matches rank first: typing "tasks" must never create a task
  // called "tasks". Mutating commands come after.
  for (const nav of navMatches) {
    actions.push({
      id: `nav-${nav.href}`,
      label: `Go to ${nav.label}`,
      hint: nav.href,
      icon: nav.icon,
    });
  }

  if (trimmed.length >= 2) {
    actions.push({
      id: "quick-add",
      label: `Quick-add task: "${trimmed}"`,
      hint: "Due in 24h · 1h est",
      icon: Plus,
      tone: "text-brand-2",
    });
    actions.push({
      id: "ask-ai",
      label: `Ask Pulse AI: "${trimmed}"`,
      hint: "Instant briefing",
      icon: Sparkles,
      tone: "text-brand",
    });
  }

  actions.push({
    id: "auto-schedule",
    label: "Auto-Schedule Day",
    hint: "Optimize focus blocks",
    icon: CalendarCheck2,
    tone: "text-low",
  });

  function runAction(action: CommandAction) {
    if (action.id === "quick-add") {
      handleQuickAdd(trimmed);
    } else if (action.id === "ask-ai") {
      void handleAskAi(trimmed);
    } else if (action.id === "auto-schedule") {
      void handleAutoSchedule();
    } else if (action.id.startsWith("nav-")) {
      const href = action.id.slice(4);
      closeBar();
      router.push(href);
    }
  }

  const safeIndex = actions.length > 0 ? Math.min(selectedIndex, actions.length - 1) : 0;

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedIndex((i) => (actions.length ? (i + 1) % actions.length : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedIndex((i) => (actions.length ? (i - 1 + actions.length) % actions.length : 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const target = actions[safeIndex];
      if (target) runAction(target);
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
            aria-hidden="true"
            className="fixed inset-0 bg-black/70 backdrop-blur-sm"
          />

          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Command bar"
            initial={{ opacity: 0, y: -12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12, scale: 0.98 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            onKeyDown={(e) => {
              if (e.key !== "Tab") return;
              const items = Array.from(
                e.currentTarget.querySelectorAll<HTMLElement>(
                  'input, button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'
                )
              ).filter((el) => el.getClientRects().length > 0);
              if (items.length === 0) return;
              const first = items[0];
              const last = items[items.length - 1];
              if (e.shiftKey && document.activeElement === first) {
                e.preventDefault();
                last.focus();
              } else if (!e.shiftKey && document.activeElement === last) {
                e.preventDefault();
                first.focus();
              }
            }}
            className="relative z-10 w-full max-w-xl overflow-hidden rounded-2xl border border-border-strong bg-bg-elevated shadow-[0_30px_90px_-20px_#000]"
          >
            <div className="flex items-center gap-3 border-b border-border px-4 py-3">
              <Search className="h-4 w-4 shrink-0 text-brand" />
              <input
                ref={inputRef}
                value={query}
                role="combobox"
                aria-label="Search views or ask Pulse AI"
                aria-autocomplete="list"
                aria-expanded="true"
                aria-controls="command-bar-options"
                aria-activedescendant={actions.length ? `command-option-${safeIndex}` : undefined}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setSelectedIndex(0);
                  setAiReply(null);
                  setFeedback(null);
                  setError(null);
                }}
                onKeyDown={handleKeyDown}
                placeholder="Jump to a view, quick-add a task, or ask Pulse AI..."
                className="min-w-0 flex-1 rounded-sm bg-transparent text-sm text-fg placeholder:text-subtle focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/60 focus-visible:ring-offset-2 focus-visible:ring-offset-bg-elevated"
              />
              <button
                type="button"
                onClick={closeBar}
                className="grid h-7 w-7 place-items-center rounded-lg text-subtle hover:bg-surface hover:text-fg"
                aria-label="Close command bar"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {feedback && (
              <div
                role="status"
                aria-live="polite"
                className="flex items-center gap-2 border-b border-border bg-low/10 px-4 py-2 text-xs font-medium text-low"
              >
                <Check className="h-3.5 w-3.5" />
                {feedback}
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="border-b border-border bg-critical/10 px-4 py-2 text-xs font-medium text-critical"
              >
                {error}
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
                      type="button"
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
                    Thinking...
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

            <div id="command-bar-options" role="listbox" aria-label="Command results" className="max-h-80 overflow-y-auto p-2">
              {actions.map((action, idx) => {
                const active = idx === safeIndex;
                return (
                  <button
                    key={action.id}
                    id={`command-option-${idx}`}
                    type="button"
                    role="option"
                    aria-selected={active}
                    tabIndex={-1}
                    onMouseEnter={() => setSelectedIndex(idx)}
                    onClick={() => runAction(action)}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-left text-sm transition-colors",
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
                type="button"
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
