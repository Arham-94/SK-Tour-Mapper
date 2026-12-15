import React from "react";
import { Flame } from "lucide-react";
import { cn } from "@/lib/utils";

const PALETTES = [
  "from-violet-700/80 via-indigo-900/90 to-cyan-700/80",
  "from-cyan-700/80 via-slate-900/95 to-violet-700/80",
  "from-orange-600/75 via-slate-900/95 to-violet-700/80",
  "from-emerald-700/70 via-slate-900/95 to-cyan-700/80",
  "from-fuchsia-700/75 via-indigo-950/95 to-orange-600/75",
];

function hashTitle(title: string): number {
  let h = 0;
  for (let i = 0; i < title.length; i++) {
    h = (h * 31 + title.charCodeAt(i)) >>> 0;
  }
  return h;
}

export interface TournamentBannerProps {
  title: string;
  thumbnailUrl: string | null;
  subtitle?: string;
  className?: string;
  heightClass?: string;
}

export function TournamentBanner({
  title,
  thumbnailUrl,
  subtitle,
  className,
  heightClass = "h-36",
}: TournamentBannerProps) {
  const palette = PALETTES[hashTitle(title) % PALETTES.length];

  if (thumbnailUrl) {
    return (
      <div
        className={cn(
          "relative w-full overflow-hidden bg-slate-950",
          heightClass,
          className
        )}
      >
        <img
          src={thumbnailUrl}
          alt={`${title} banner`}
          className="h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0d1326] via-transparent to-black/25" />
      </div>
    );
  }

  return (
    <div
      className={cn(
        "relative w-full overflow-hidden bg-gradient-to-br arena-grid-bg flex items-end p-4",
        palette,
        heightClass,
        className
      )}
    >
      <div className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-xl bg-black/30 backdrop-blur-sm border border-white/10 text-white/75">
        <Flame className="h-4 w-4" />
      </div>
      <div className="relative z-10 min-w-0">
        {subtitle && (
          <p className="text-[10px] font-mono uppercase tracking-widest text-white/75 mb-0.5">
            {subtitle}
          </p>
        )}
        <p className="truncate text-sm font-extrabold tracking-tight text-white/90 drop-shadow">
          {title || "SK Tour Mapper Event"}
        </p>
      </div>
    </div>
  );
}
