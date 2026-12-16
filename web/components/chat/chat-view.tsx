"use client";

import * as React from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Send, Sparkles, Loader2 } from "lucide-react";
import { useStore } from "@/components/providers/demo-store";
import { useAuthSession, useAuthToken } from "@/components/providers/auth-provider";
import { chatPlan } from "@/lib/ai/adapter";
import { MessageContent } from "@/components/ui/message-content";
import { useJarvis } from "@/components/providers/use-jarvis";
import { cn } from "@/lib/utils";
import type { ChatMessage } from "@/lib/types";

let msgSeq = 0;
function nextMsgId(prefix: string): string {
  msgSeq += 1;
  return `${prefix}-${Date.now()}-${msgSeq}`;
}

const STARTERS = [
  "What's due today?",
  "Plan my day",
  "Add a task to prep my interview tomorrow at 5pm",
  "Summarize my priorities",
];

export function ChatView() {
  const {
    chat,
    pushChat,
    tasksDerived,
    events,
    now,
    goals,
    habits,
    history: productivityHistory,
    settings,
    pinnedBlocks,
  } = useStore();
  const { applyResponse } = useJarvis();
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
          settings,
          pinnedBlocks,
        },
        getToken
      );
      await applyResponse(res);
      pushChat({
        id: nextMsgId("a"),
        role: "assistant",
        content: res.reply,
        at: new Date().toISOString(),
      });
      setChips(res.chips?.length ? res.chips : STARTERS);
    } catch {
      setError("Pulse couldn't reach its workspace controller. Your message is saved — try sending it again.");
    } finally {
      setThinking(false);
    }
  }

  return (
    <div className="mx-auto flex h-[calc(100vh-8.5rem)] max-w-4xl flex-col">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3 border-b border-paper/10 pb-3">
        <div>
          <p className="font-mono text-[9px] font-semibold uppercase tracking-[0.18em] text-brand">
            Direct line
          </p>
          <h2 className="mt-1.5 font-display text-[clamp(1.9rem,2.6vw,2.5rem)] leading-none tracking-[-0.03em] text-fg">
            Ask for the next move.
          </h2>
        </div>
        <span className="inline-flex items-center gap-2 border border-paper/10 px-2.5 py-1.5 font-mono text-[8px] uppercase tracking-[0.16em] text-paper/60">
          <span className="h-1.5 w-1.5 rounded-full bg-brand-2 animate-blink" />
          Jarvis · channel 05
        </span>
      </div>

      <div className="relative flex-1 overflow-hidden border border-paper/10 bg-surface/50">
        <div ref={scrollRef} className="h-full space-y-5 overflow-y-auto p-4 sm:p-5">
          {chat.map((m) => (
            <Bubble key={m.id} msg={m} initials={user.initials} />
          ))}
          {thinking && (
            <div className="flex items-center gap-2 text-sm text-subtle" role="status" aria-live="polite">
              <span className="grid h-8 w-8 place-items-center rounded-md bg-brand">
                <Sparkles className="h-4 w-4 text-ink" />
              </span>
              <span className="glass inline-flex items-center gap-1.5 rounded-2xl px-3 py-2">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-brand" /> Pulse is thinking…
              </span>
            </div>
          )}
        </div>
      </div>

      <div className="shrink-0 pt-2">
        <div className="mb-2 flex flex-wrap gap-1.5">
          {chips.slice(0, 4).map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => void send(c)}
              disabled={thinking}
              className="border border-paper/12 bg-surface px-2.5 py-1.5 font-mono text-[9px] uppercase tracking-[0.04em] text-muted transition hover:border-brand/40 hover:text-fg disabled:opacity-50"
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
          className="glass-strong flex items-end gap-2 rounded-xl p-2 [box-shadow:inset_0_1px_0_rgb(255_255_255_/_0.05),0_18px_40px_-24px_#000]"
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
            placeholder="Ask anything, or tell Pulse what to do — tasks, events, goals, habits, schedule…"
            className="max-h-32 min-w-0 flex-1 resize-none rounded-sm bg-transparent px-2 py-2 text-sm text-fg placeholder:text-subtle focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/60 focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
          />
          <button
            type="submit"
            disabled={!input.trim() || thinking}
            aria-label="Send message"
            className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-brand text-ink transition hover:bg-brand-bright disabled:opacity-40"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
        <p className="mt-2 hidden text-center text-[11px] text-subtle sm:block">
          Pulse can read and control your whole workspace — Enter to send · Shift+Enter for a new line.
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
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-paper/15 bg-surface-2 text-[10px] font-semibold text-fg">
          {initials}
        </span>
      ) : (
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-md bg-brand">
          <Sparkles className="h-4 w-4 text-ink" />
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
