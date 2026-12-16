import { cn } from "@/lib/utils";

/**
 * Pulse mark: a 12-notch bezel around a cardioid trace — the product's
 * twin obsessions, time and heartbeat, in one 36px object.
 */
export function Logo({
  className,
  showWord = true,
}: {
  className?: string;
  showWord?: boolean;
}) {
  return (
    <div className={cn("flex items-center gap-2.5 text-fg", className)}>
      <span className="relative grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-full border border-current/25 bg-ink shadow-[inset_0_1px_0_rgb(255_255_255_/_0.08),0_1px_0_rgb(255_255_255_/_0.06)]">
        <svg
          viewBox="0 0 36 36"
          className="absolute inset-0 h-full w-full text-current opacity-40"
          fill="none"
          aria-hidden="true"
        >
          {Array.from({ length: 12 }, (_, i) => {
            const major = i % 3 === 0;
            return (
              <line
                key={i}
                x1="18"
                y1={major ? 2 : 3.5}
                x2="18"
                y2={major ? 5.5 : 5}
                transform={`rotate(${i * 30} 18 18)`}
                stroke="currentColor"
                strokeWidth="0.8"
              />
            );
          })}
        </svg>
        <svg
          viewBox="0 0 24 24"
          className="relative h-[18px] w-[18px] text-brand"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M2.5 12.5h4l2.2 6 4.4-14 2.2 8h6.2" />
        </svg>
        <span className="absolute right-[5px] top-[5px] h-1 w-1 rounded-full bg-brand-2 animate-blink" />
      </span>
      {showWord && (
        <span className="font-display text-[27px] leading-none tracking-[-0.02em] text-current">
          Pulse<span className="text-brand">.</span>
        </span>
      )}
    </div>
  );
}
