import React from "react";
import { cn } from "@/lib/utils";

export interface PlayerNameProps {
  ign: string;
  isSelf?: boolean;
  className?: string;
}

/**
 * Shared public player display component.
 * Never displays SKID or Discord username — renders IGN only.
 */
export function PlayerName({ ign, isSelf = false, className }: PlayerNameProps) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 min-w-0", className)}>
      <span className="truncate font-semibold text-white">{ign}</span>
      {isSelf && (
        <span className="rounded bg-cyan-500/20 px-1.5 py-0.5 text-[10px] font-sans font-semibold text-cyan-300 shrink-0">
          YOU
        </span>
      )}
    </span>
  );
}
