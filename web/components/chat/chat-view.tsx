"use client";

import * as React from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Send, Sparkles, Loader2 } from "lucide-react";
import { useStore } from "@/components/providers/demo-store";
import { useAuthSession, useAuthToken } from "@/components/providers/auth-provider";
import { chatPlan } from "@/lib/ai/adapter";
import { MessageContent } from "@/components/ui/message-content";
import { cn } from "@/lib/utils";
import type { ChatMessage, Mutation, Task } from "@/lib/types";

let msgSeq = 0;
function nextMsgId(prefix: string): string {
  msgSeq += 1;
  return `${prefix}-${Date.now()}-${msgSeq}`;
}

function toTask(partial: Partial<Task> & { title: string; deadline: string }): Task {
  return {
    id: nextMsgId("t"),
    title: partial.title,
    description: partial.description,
    category: partial.category ?? "other",
    difficulty: partial.difficulty ?? "medium",
    estimateMin: partial.estimateMin ?? 60,
    deadline: partial.deadline,
    status: partial.status ?? "todo",
    progress: partial.progress ?? 0,
    subtasks: partial.subtasks ?? [],
    createdAt: new Date().toISOString(),
    importance: partial.importance,
    preferredWindow: partial.preferredWindow,
  };
}

const STARTERS = [
  "What's due today?",
  "Plan my entire week — 2 deliverables, an interview, and a sprint.",
  "What should I work on right now?",
  "Summarize my priorities",
];

export function ChatView() {
  const {
    chat,
    pushChat,
    tasksDerived,
    events,
    now,
    addTask,
    updateTask,
    deleteTask,
    goals,
    habits,
    history: productivityHistory,
  } = useStore();
  const { user } = useAuthSession();
  const getToken = useAuthToken();

  const [input, setInput] = React.useState("");
  const [thinking, setThinking] = React.useState(false);
  const [chips, setChips] = React.useState<string[]>(STARTERS);
  const [error, setError] = React.useState<string | null>(null);
  const scrollRef = React.useRef<HTMLDivElement>(null);
  const textareaRef = React.useRef<HTMLTextAreaElement>(null);
  const reduceMotion = useReducedMotion();

  React.useEffect(() => {
    scrollRef.current?.scrollTo({
      top: scrollRef.current.scrollHeight,
      behavior: reduceMotion ? "auto" : "smooth",
    });
  }, [chat, thinking, reduceMotion]);

  React.useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 128)}px`;
  }, [input]);

  function applyMutations(mutations?: Mutation[]) {
    if (!mutations?.length) return;
    for (const m of mutations) {
      if (m.type === "create") {
        if (m.task?.title && m.task?.deadline) addTask(toTask(m.task));
      } else if (m.type === "update") {
        if (m.id) updateTask(m.id, m.updates ?? {});
      } else if (m.type === "delete") {
        if (m.id) deleteTask(m.id);
      }
    }
  }

  async function send(text: string) {
    const content = text.trim();
    if (!content || thinking) return;
    setInput("");
    const userMsg: ChatMessage = {
      id: nextMsgId("u"),
      role: "user",
      content,
      at: new Date().toISOString(),
    };
    pushChat(userMsg);
    setError(null);
    setThinking(true);
    try {
      const conversation = chat.slice(-12).map(({ role, content: prior }) => ({
        role,
        content: prior,
      }));
      const res = await chatPlan(
        {
          message: content,
          tasks: tasksDerived,
          events,
          now,
          history: conversation,
          goals,
          habits,
          productivity: productivityHistory,
        },
        getToken
      );
      applyMutations(res.mutations);
      pushChat({
        id: nextMsgId("a"),
        role: "assistant",
        content: res.reply,
        at: new Date().toISOString(),
      });
      setChips(res.chips?.length ? res.chips : STARTERS);
    } catch {
      setError("Pulse couldn't reach the planner. Your message is saved — try sending it again.");
    } finally {
      setThinking(false);
    }
  }

  return (
    <div className="mx-auto flex h-[calc(100vh-8.5rem)] max-w-3xl flex-col">
      <div ref={scrollRef} className="flex-1 space-y-5 overflow-y-auto pb-4 pr-1">
        {chat.map((m) => (
          <Bubble key={m.id} msg={m} initials={user.initials} />
        ))}
        {thinking && (
          <div className="flex items-center gap-2 text-sm text-subtle" role="status" aria-live="polite">
            <span className="grid h-8 w-8 place-items-center rounded-xl bg-brand">
              <Sparkles className="h-4 w-4 text-white" />
            </span>
            <span className="glass inline-flex items-center gap-1.5 rounded-2xl px-3 py-2">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-brand" /> Pulse is thinking…
            </span>
          </div>
        )}
      </div>

      <div className="shrink-0 pt-2">
        <div className="mb-2 flex flex-wrap gap-2">
          {chips.slice(0, 4).map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => void send(c)}
              disabled={thinking}
              className="rounded-full border border-border bg-surface px-3 py-1.5 text-xs text-muted transition hover:border-brand/40 hover:text-fg disabled:opacity-50"
            >
              {c}
            </button>
          ))}
        </div>
        {error && (
          <p
            role="alert"
            className="mb-2 rounded-xl border border-critical/30 bg-critical/8 px-3 py-2 text-xs text-critical"
          >
            {error}
          </p>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void send(input);
          }}
          className="glass-strong flex items-end gap-2 rounded-2xl p-2"
        >
          <textarea
            ref={textareaRef}
            value={input}
            aria-label="Message Pulse"
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing) return;
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void send(input);
              }
            }}
            rows={1}
            placeholder="Ask Pulse anything — tasks, deadlines, calendar, or a general question…"
            className="max-h-32 flex-1 resize-none bg-transparent px-2 py-2 text-sm text-fg placeholder:text-subtle focus:outline-none"
          />
          <button
            type="submit"
            disabled={!input.trim() || thinking}
            aria-label="Send message"
            className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand text-white transition hover:bg-brand/90 disabled:opacity-40"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
        <p className="mt-2 text-center text-[11px] text-subtle">
          Pulse reads your live tasks & calendar. Ask anything — Enter to send · Shift+Enter for a new line.
        </p>
      </div>
    </div>
  );
}

function Bubble({ msg, initials }: { msg: ChatMessage; initials: string }) {
  const isUser = msg.role === "user";
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className={cn("flex gap-3", isUser && "flex-row-reverse")}
    >
      {isUser ? (
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-border-strong bg-surface-2 text-xs font-semibold text-fg">
          {initials}
        </span>
      ) : (
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-brand">
          <Sparkles className="h-4 w-4 text-white" />
        </span>
      )}
      <div
        className={cn(
          "min-w-0 max-w-[85%] rounded-2xl px-4 py-2.5",
          isUser ? "border border-brand/30 bg-brand/15 text-fg" : "glass"
        )}
      >
        {isUser ? (
          <p className="whitespace-pre-wrap break-words text-sm text-fg">{msg.content}</p>
        ) : (
          <MessageContent text={msg.content} />
        )}
      </div>
    </motion.div>
  );
}
