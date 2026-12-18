"use client";

import React, { useEffect, useState } from "react";
import Image from "next/image";
import { Flag, Shield, Swords, Trophy, Users } from "lucide-react";
import type { TournamentFormat } from "@/lib/types";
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

function renderFormatIcon(
  format: TournamentFormat | undefined,
  className: string
) {
  switch (format) {
    case "1v1":
      return <Swords className={className} />;
    case "2v2":
      return <Users className={className} />;
    case "3v3":
      return <Shield className={className} />;
    case "ctf":
      return <Flag className={className} />;
    default:
      return <Trophy className={className} />;
  }
}

function isSupabasePublicUrl(src: string): boolean {
  const configured = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  if (!configured) return false;
  try {
    const allowedOrigin = new URL(
      configured.startsWith("http") ? configured : `https://${configured}`
    ).hostname;
    const parsed = new URL(src);
    return (
      parsed.hostname === allowedOrigin &&
      parsed.pathname.startsWith("/storage/v1/object/public/")
    );
  } catch {
    return false;
  }
}

function isRenderableImageUrl(src: string | null | undefined): src is string {
  if (!src) return false;
  const trimmed = src.trim();
  if (!trimmed) return false;
  return (
    trimmed.startsWith("data:image/") ||
    trimmed.startsWith("https://") ||
    trimmed.startsWith("http://") ||
    trimmed.startsWith("/")
  );
}

export interface TournamentThumbnailProps {
  title: string;
  thumbnailUrl: string | null | undefined;
  format?: TournamentFormat;
  subtitle?: string;
  sizes?: string;
  priority?: boolean;
  compact?: boolean;
  className?: string;
}

export function TournamentThumbnail({
  title,
  thumbnailUrl,
  format,
  subtitle,
  sizes = "(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw",
  priority = false,
  compact = false,
  className,
}: TournamentThumbnailProps) {
  const validSrc = isRenderableImageUrl(thumbnailUrl)
    ? thumbnailUrl.trim()
    : null;
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);

  // Reset loaded state when src changes without synchronous setState inside effect
  useEffect(() => {
    if (!validSrc) return;
    // Data URLs decode virtually instantaneously; allow onLoad to clear shimmer cleanly
  }, [validSrc]);

  const showImage = Boolean(validSrc && failedSrc !== validSrc);
  const isLoaded = Boolean(validSrc && loadedSrc === validSrc);
  const palette = PALETTES[hashTitle(title || "SK Tour Mapper") % PALETTES.length];

  if (showImage && validSrc) {
    const isDataUrl = validSrc.startsWith("data:");
    const useNextOptimized = !isDataUrl && isSupabasePublicUrl(validSrc);

    return (
      <div
        className={cn(
          "relative aspect-video w-full overflow-hidden bg-slate-950",
          className
        )}
      >
        {!isLoaded && (
          <div
            aria-hidden="true"
            className="absolute inset-0 animate-pulse bg-gradient-to-r from-slate-900 via-slate-800/80 to-slate-900"
          />
        )}

        {isDataUrl ? (
          // Plain img avoids next/image processing for legacy base64 data URLs
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={validSrc}
            alt={`${title} thumbnail`}
            loading={priority ? "eager" : "lazy"}
            onLoad={() => setLoadedSrc(validSrc)}
            onError={() => setFailedSrc(validSrc)}
            className={cn(
              "h-full w-full object-cover transition-opacity duration-300",
              isLoaded ? "opacity-100" : "opacity-0"
            )}
          />
        ) : (
          <Image
            src={validSrc}
            alt={`${title} thumbnail`}
            fill
            sizes={sizes}
            priority={priority}
            unoptimized={!useNextOptimized}
            onLoad={() => setLoadedSrc(validSrc)}
            onError={() => setFailedSrc(validSrc)}
            className={cn(
              "object-cover transition-opacity duration-300",
              isLoaded ? "opacity-100" : "opacity-0"
            )}
          />
        )}

        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0d1326]/90 via-[#0d1326]/15 to-black/25"
        />
      </div>
    );
  }

  return (
    <div
      className={cn(
        "relative aspect-video w-full overflow-hidden bg-gradient-to-br arena-grid-bg flex items-end",
        compact ? "p-2.5" : "p-4",
        palette,
        className
      )}
    >
      <div
        className={cn(
          "absolute flex items-center justify-center rounded-xl bg-black/30 backdrop-blur-sm border border-white/10 text-white/80",
          compact ? "right-2 top-2 h-6 w-6" : "right-3 top-3 h-8 w-8"
        )}
      >
        {renderFormatIcon(format, compact ? "h-3.5 w-3.5" : "h-4 w-4")}
      </div>

      <div className="relative z-10 min-w-0">
        {!compact && subtitle && (
          <p className="text-[10px] font-mono uppercase tracking-widest text-white/75 mb-0.5 truncate">
            {subtitle}
          </p>
        )}
        <p
          className={cn(
            "truncate font-extrabold tracking-tight text-white/95 drop-shadow",
            compact ? "text-xs" : "text-sm sm:text-base"
          )}
        >
          {title || "SK Tour Mapper Event"}
        </p>
      </div>

      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0d1326]/65 via-transparent to-transparent"
      />
    </div>
  );
}
