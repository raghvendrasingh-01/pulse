import Link from "next/link";
import { ShieldCheck, Sparkles } from "lucide-react";
import { Logo } from "@/components/app/logo";
import LightRays from "@/components/reactbits/LightRays";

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
    <aside className="relative hidden overflow-hidden border-r border-ink bg-ink text-bg lg:flex lg:flex-col">
      <div className="pointer-events-none absolute inset-0 bg-grid-ink opacity-60" aria-hidden="true" />
      <div className="pointer-events-none absolute inset-0 opacity-60" aria-hidden="true">
        <LightRays
          raysOrigin="top-right"
          raysColor="#FF7A4D"
          raysSpeed={0.45}
          lightSpread={0.62}
          rayLength={1.2}
          rayDensity={0.9}
          tilt={-8}
          glow={0.85}
          haze={0.3}
          intensity={0.85}
          pulsating={false}
          noiseAmount={0}
        />
      </div>
      <div
        className="pointer-events-none absolute -bottom-32 -left-24 h-[420px] w-[420px] rounded-full bg-brand/20 blur-[110px]"
        aria-hidden="true"
      />

      <div className="relative z-10 flex items-center justify-between gap-4 px-10 pt-10 xl:px-12 xl:pt-12">
        <Link href="/" aria-label="Pulse home" className="shrink-0">
          <Logo className="text-bg" />
        </Link>
        <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-bg/40">
          № 04 · The Daily Edition
        </span>
      </div>

      <div className="relative z-10 flex flex-1 flex-col justify-center px-10 py-12 xl:px-12">
        <span className="inline-flex w-fit items-center gap-2 rounded-md border border-brand-bright/35 bg-brand-bright/10 px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-brand-bright">
          <Sparkles className="h-3 w-3" /> {kicker}
        </span>
        <h1 className="mt-7 max-w-[560px] font-display text-[clamp(3.3rem,5.3vw,5.3rem)] leading-[0.88] tracking-[-0.03em] text-bg">
          {title}
          <span className="block italic text-brand-bright">{accent}</span>
        </h1>
        <p className="mt-6 max-w-md text-[15px] leading-relaxed text-bg/60">{description}</p>

        <div className="mt-10 grid max-w-lg grid-cols-3 gap-5 border-t border-bg/12 pt-5">
          {STEPS.map((s) => (
            <div key={s.n}>
              <span className="font-mono text-[10px] tracking-[0.16em] text-brand-bright/70">{s.n}</span>
              <p className="mt-2 font-display text-xl leading-none tracking-tight text-bg">{s.t}</p>
              <p className="mt-2 text-[11px] leading-relaxed text-bg/45">{s.d}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 border-t border-bg/10 px-10 py-5 xl:px-12">
        <span className="inline-flex items-center gap-2 text-xs text-bg/50">
          <ShieldCheck className="h-4 w-4 shrink-0 text-[#7BDCB5]" /> {trust}
        </span>
        <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-bg/30">
          © 2026 Pulse · AI Chief of Staff
        </span>
      </div>
    </aside>
  );
}
