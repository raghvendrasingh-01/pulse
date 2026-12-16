import Link from "next/link";
import { ShieldCheck, Sparkles } from "lucide-react";
import { Logo } from "@/components/app/logo";
import { LiveClock } from "@/components/ui/live-clock";
import { AuthRadar } from "./auth-radar";

const STEPS = [
  { n: "01", t: "Plan", d: "Your day, built around real meetings and energy." },
  { n: "02", t: "Predict", d: "Every deadline scored for risk before it slips." },
  { n: "03", t: "Protect", d: "The schedule rebuilds the second life changes." },
];

export function AuthShowcase({
  kicker,
  title,
  accent,
  description,
  trust,
}: {
  kicker: string;
  title: string;
  accent: string;
  description: string;
  trust: string;
}) {
  return (
    <aside className="relative hidden overflow-hidden border-r border-paper/10 bg-ink text-paper lg:flex lg:flex-col">
      <div className="pointer-events-none absolute inset-0 bg-grid-ink opacity-40" aria-hidden="true" />
      <div
        className="pointer-events-none absolute left-1/2 top-1/2 h-[760px] w-[760px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-paper/[0.06]"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute left-1/2 top-1/2 h-[560px] w-[560px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-dashed border-paper/[0.08]"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute left-1/2 top-1/2 h-[360px] w-[360px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-brand/[0.12] bg-guilloche opacity-50"
        aria-hidden="true"
      />
      <div className="pointer-events-none absolute inset-0 opacity-55">
        <AuthRadar />
      </div>
      <div
        className="pointer-events-none absolute -bottom-32 -left-24 h-[420px] w-[420px] rounded-full bg-brand/[0.14] blur-[110px]"
        aria-hidden="true"
      />

      <div className="relative z-10 flex items-center justify-between gap-4 px-10 pt-10 xl:px-12 xl:pt-12">
        <Link href="/" aria-label="Pulse home" className="shrink-0">
          <Logo className="text-paper" />
        </Link>
        <span className="inline-flex items-center gap-2 border border-paper/12 px-2.5 py-1.5 font-mono text-[8px] uppercase tracking-[0.18em] text-paper/40">
          <span className="h-1 w-1 rounded-full bg-brand-2 animate-blink" />
          <LiveClock showSeconds />
        </span>
      </div>

      <div className="relative z-10 flex flex-1 flex-col justify-center px-10 py-12 xl:px-12">
        <span className="inline-flex w-fit items-center gap-2 border border-brand/40 bg-brand/[0.09] px-2.5 py-1 font-mono text-[9px] font-semibold uppercase tracking-[0.16em] text-brand-bright">
          <Sparkles className="h-3 w-3" /> {kicker}
        </span>
        <h1 className="mt-7 max-w-[560px] font-display text-[clamp(3.1rem,5.2vw,5.1rem)] leading-[0.87] tracking-[-0.04em] text-paper">
          {title}
          <span className="block italic text-brand-bright">{accent}</span>
        </h1>
        <p className="mt-6 max-w-md text-[15px] leading-relaxed text-paper/55">{description}</p>

        <div className="mt-10 grid max-w-lg grid-cols-3 gap-5 border-t border-paper/12 pt-5">
          {STEPS.map((s) => (
            <div key={s.n}>
              <span className="font-mono text-[8px] tracking-[0.16em] text-brand-bright/70">{s.n}</span>
              <p className="mt-2 font-display text-xl leading-none tracking-tight text-paper">{s.t}</p>
              <p className="mt-2 text-[10px] leading-relaxed text-paper/55">{s.d}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 border-t border-paper/10 px-10 py-5 xl:px-12">
        <span className="inline-flex items-center gap-2 text-xs text-paper/55">
          <ShieldCheck className="h-4 w-4 shrink-0 text-brand-2" /> {trust}
        </span>
        <span className="font-mono text-[8px] uppercase tracking-[0.14em] text-paper/45">
          © 2026 Pulse · Ref. 001
        </span>
      </div>
    </aside>
  );
}
