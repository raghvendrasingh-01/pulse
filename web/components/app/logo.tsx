import { cn } from "@/lib/utils";

export function Logo({
  className,
  showWord = true,
}: {
  className?: string;
  showWord?: boolean;
}) {
  return (
    <div className={cn("flex items-center gap-2.5 text-fg", className)}>
      <span className="relative grid h-8 w-8 shrink-0 place-items-center overflow-hidden rounded-[9px] bg-brand shadow-[inset_0_0_0_1px_rgb(255_255_255_/_0.22)]">
        <svg
          viewBox="0 0 24 24"
          className="h-[18px] w-[18px] text-[#FFF9F0]"
          fill="none"
          stroke="currentColor"
          strokeWidth={2.3}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M2.5 12.5h4l2.2 6 4.4-14 2.2 8h6.2" />
        </svg>
        <span
          aria-hidden="true"
          className="absolute right-1 top-1 h-1 w-1 rounded-full bg-[#FFE9D6]"
        />
      </span>
      {showWord && (
        <span className="font-display text-[27px] leading-none tracking-[-0.02em] text-current">
          Pulse<span className="text-brand">.</span>
        </span>
      )}
    </div>
  );
}
