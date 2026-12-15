"use client";

import React from "react";
import { CalendarClock, Coffee } from "lucide-react";
import type { Match, ScheduleType, TeamWithMembers } from "@/lib/types";
import { getBracketRoundName } from "@/lib/logic";
import { Badge, Card, StatusBadge } from "@/components/ui";
import { cn, formatShortDate } from "@/lib/utils";

export interface ScheduleViewProps {
  matches: Match[];
  teams: TeamWithMembers[];
  scheduleType: ScheduleType;
}

export function ScheduleView({
  matches,
  teams,
  scheduleType,
}: ScheduleViewProps) {
  const teamMap = new Map(teams.map((t) => [t.id, t]));
  const rounds = new Map<number, Match[]>();

  for (const m of matches) {
    const arr = rounds.get(m.round) ?? [];
    arr.push(m);
    rounds.set(m.round, arr);
  }

  const roundNumbers = Array.from(rounds.keys()).sort((a, b) => a - b);
  const totalMainRounds = Math.max(
    ...matches.filter((m) => !m.is_third_place).map((m) => m.round),
    1
  );

  return (
    <div className="space-y-6">
      {roundNumbers.map((round) => {
        const roundMatches = rounds.get(round) ?? [];

        // Detect bye teams for odd round-robin tournaments
        const activeTeamIds = new Set<string>();
        roundMatches.forEach((m) => {
          if (m.team_a) activeTeamIds.add(m.team_a);
          if (m.team_b) activeTeamIds.add(m.team_b);
        });
        const byeTeams =
          scheduleType === "round_robin"
            ? teams.filter((t) => !activeTeamIds.has(t.id))
            : [];

        return (
          <div key={round} className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <h4 className="text-sm font-bold uppercase tracking-wider text-cyan-300">
                  {scheduleType === "single_elimination"
                    ? getBracketRoundName(round, totalMainRounds)
                    : `Round ${round}`}
                </h4>
                {roundMatches[0] && (
                  <span className="inline-flex items-center gap-1 text-xs text-slate-400">
                    <CalendarClock className="h-3.5 w-3.5" />
                    {formatShortDate(roundMatches[0].scheduled_at)}
                  </span>
                )}
              </div>
              {byeTeams.map((bt) => (
                <Badge key={bt.id} variant="slate">
                  <Coffee className="h-3 w-3" />
                  Bye: {bt.name}
                </Badge>
              ))}
            </div>

            <div className="grid gap-3 md:grid-cols-2">
              {roundMatches.map((m) => {
                const teamA = m.team_a ? teamMap.get(m.team_a) : null;
                const teamB = m.team_b ? teamMap.get(m.team_b) : null;
                const isByeMatch =
                  m.status === "completed" && m.team_a !== null && m.team_b === null;

                return (
                  <Card
                    key={m.id}
                    className={cn(
                      "p-4 flex items-center justify-between gap-3",
                      m.status === "live" && "border-orange-500/50"
                    )}
                  >
                    <div className="flex-1 min-w-0 space-y-2">
                      <div className="flex items-center justify-between text-[11px] font-mono text-slate-500">
                        <span>
                          Match #{m.match_number}
                          {m.is_third_place ? " • Third-Place Match" : ""}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={cn(
                            "truncate text-sm font-semibold",
                            m.winner === m.team_a
                              ? "text-emerald-300"
                              : "text-slate-100"
                          )}
                        >
                          {teamA ? teamA.name : "TBD"}
                        </span>
                        <span className="font-mono text-base font-bold tabular-nums text-white">
                          {m.score_a !== null ? m.score_a : "—"}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={cn(
                            "truncate text-sm font-semibold",
                            m.winner === m.team_b
                              ? "text-emerald-300"
                              : "text-slate-300"
                          )}
                        >
                          {isByeMatch ? "BYE" : teamB ? teamB.name : "TBD"}
                        </span>
                        <span className="font-mono text-base font-bold tabular-nums text-white">
                          {isByeMatch
                            ? "—"
                            : m.score_b !== null
                              ? m.score_b
                              : "—"}
                        </span>
                      </div>
                    </div>

                    <div className="shrink-0 pl-2 border-l border-slate-800 flex flex-col items-end gap-1">
                      <StatusBadge status={m.status} />
                    </div>
                  </Card>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
