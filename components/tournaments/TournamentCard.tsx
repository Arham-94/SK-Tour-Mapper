"use client";

import React from "react";
import Link from "next/link";
import { Calendar, ArrowRight, Users, Lock } from "lucide-react";
import type { Tournament } from "@/lib/types";
import {
  Button,
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
  FormatBadge,
  ProgressBar,
  RegionBadge,
  StatusBadge,
} from "@/components/ui";
import { TournamentThumbnail } from "@/components/tournaments/TournamentThumbnail";
import { formatShortDate, getFormatLabel } from "@/lib/utils";

export interface TournamentCardProps {
  tournament: Tournament;
  registeredCount: number;
  isJoined?: boolean;
}

export function TournamentCard({
  tournament,
  registeredCount,
  isJoined = false,
}: TournamentCardProps) {
  const isFull =
    tournament.status === "full" || registeredCount >= tournament.max_players;
  const isOpen = tournament.status === "open" && !isFull;

  return (
    <Card glow className="flex flex-col justify-between h-full overflow-hidden">
      <div>
        <TournamentThumbnail
          title={tournament.title}
          thumbnailUrl={tournament.thumbnail_url}
          format={tournament.format}
          subtitle={`${getFormatLabel(tournament.format)} • ${
            tournament.schedule_type === "round_robin"
              ? "Round Robin"
              : "Single Elimination"
          }`}
        />

        <CardHeader className="pb-3 pt-4">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-1.5 flex-wrap">
              <FormatBadge format={tournament.format} />
              <RegionBadge region={tournament.region} short />
            </div>
            <StatusBadge status={tournament.status} />
          </div>
          <CardTitle className="mt-3 line-clamp-1 text-lg text-white">
            {tournament.title}
          </CardTitle>
          {tournament.description && (
            <p className="mt-1.5 line-clamp-2 text-xs text-slate-400">
              {tournament.description}
            </p>
          )}
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5 text-cyan-400" />
              {formatShortDate(tournament.start_time)}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Users className="h-3.5 w-3.5 text-violet-400" />
              {tournament.team_size === 1
                ? "Solo 1v1"
                : `${tournament.team_size} per team`}
            </span>
          </div>

          <ProgressBar
            current={registeredCount}
            max={tournament.max_players}
            label={isJoined ? "Seats Filled (You're In)" : "Seats Filled"}
          />
        </CardContent>
      </div>

      <CardFooter>
        {isFull && tournament.status === "full" ? (
          <div className="flex w-full items-center gap-2">
            <Button
              variant="secondary"
              disabled
              className="flex-1 opacity-60 cursor-not-allowed"
            >
              <Lock className="h-3.5 w-3.5" />
              Full
            </Button>
            <Link href={`/tournaments/${tournament.id}`}>
              <Button variant="ghost" size="md">
                Details
              </Button>
            </Link>
          </div>
        ) : (
          <Link href={`/tournaments/${tournament.id}`} className="w-full">
            <Button
              variant={isOpen ? "primary" : "secondary"}
              className="w-full justify-between"
            >
              <span>
                {isJoined
                  ? "View Tournament"
                  : isOpen
                    ? "View & Join"
                    : "View Tournament"}
              </span>
              <ArrowRight className="h-4 w-4" />
            </Button>
          </Link>
        )}
      </CardFooter>
    </Card>
  );
}
