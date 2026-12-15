import React from "react";
import { cn } from "@/lib/utils";

export interface ProgressBarProps {
  current: number;
  max: number;
  label?: string;
  showCounts?: boolean;
  className?: string;
}

export function ProgressBar({
  current,
  max,
  label,
  showCounts = true,
  className,
}: ProgressBarProps) {
  const safeMax = Math.max(1, max);
  const ratio = Math.min(1, Math.max(0, current / safeMax));
  const pct = Math.round(ratio * 100);

  const barColor =
    ratio >= 1
      ? "from-orange-500 to-rose-500"
      : ratio >= 0.75
        ? "from-amber-400 to-orange-500"
        : "from-violet-500 to-cyan-400";

  const textColor =
    ratio >= 1
      ? "text-orange-400"
      : ratio >= 0.75
        ? "text-amber-300"
        : "text-cyan-300";

  return (
    <div className={cn("w-full space-y-1.5", className)}>
      {(label || showCounts) && (
        <div className="flex items-center justify-between text-xs">
          <span className="text-slate-400 font-medium">
            {label ?? "Seats Filled"}
          </span>
          {showCounts && (
            <span className={cn("font-mono font-semibold tabular-nums", textColor)}>
              {current} / {max}
            </span>
          )}
        </div>
      )}
      <div
        role="progressbar"
        aria-valuenow={current}
        aria-valuemin={0}
        aria-valuemax={max}
        className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800/90 border border-slate-700/60"
      >
        <div
          className={cn(
            "h-full rounded-full bg-gradient-to-r transition-all duration-300",
            barColor
          )}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}
