"use client";

import React from "react";
import { Award, Trophy } from "lucide-react";
import { getBracketRoundName } from "@/lib/logic";
import type { Match, TeamWithMembers } from "@/lib/types";
import { StatusBadge } from "@/components/ui";
import { cn, formatKdr } from "@/lib/utils";

export interface BracketViewProps {
  matches: Match[];
  teams: TeamWithMembers[];
}

function MatchCard({
  match,
  teamMap,
  isFinal,
}: {
  match: Match;
  teamMap: Map<string, TeamWithMembers>;
  isFinal: boolean;
}) {
  const teamA = match.team_a ? teamMap.get(match.team_a) : null;
  const teamB = match.team_b ? teamMap.get(match.team_b) : null;
  const isBye =
    match.status === "completed" &&
    match.team_a !== null &&
    match.team_b === null;
  const isLive = match.status === "live";
  const isFinalChampion = isFinal && !match.is_third_place && Boolean(match.winner);

  return (
    <div
      className={cn(
        "rounded-2xl border bg-[#0d1326]/95 p-3 shadow-lg transition-all w-full",
        isBye && "opacity-55 border-dashed border-slate-700/80",
        isLive &&
          "border-orange-500 ring-2 ring-orange-500/25 shadow-orange-500/15",
        !isBye && !isLive && isFinalChampion && "border-amber-400/60",
        !isBye && !isLive && !isFinalChampion && "border-slate-800"
      )}
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="text-[11px] font-mono text-slate-500">
          {match.is_third_place
            ? `3RD PLACE • #${match.match_number}`
            : isBye
              ? `BYE • #${match.match_number}`
              : `MATCH #${match.match_number}`}
        </span>
        <StatusBadge status={match.status} />
      </div>

      <div className="space-y-1.5">
        {/* Slot A */}
        <div
          className={cn(
            "flex items-center justify-between rounded-xl px-3 py-2 text-sm border",
            match.winner && match.winner === match.team_a
              ? "border-emerald-500/45 bg-emerald-500/12 text-emerald-100 font-semibold"
              : "border-slate-800/80 bg-slate-900/70 text-slate-200"
          )}
        >
          <div className="flex items-center gap-2 min-w-0">
            {isFinalChampion && match.winner === match.team_a && (
              <Trophy className="h-3.5 w-3.5 text-amber-400 shrink-0" />
            )}
            {match.is_third_place && match.winner === match.team_a && (
              <Award className="h-3.5 w-3.5 text-amber-300 shrink-0" />
            )}
            <span
              className={cn(
                "truncate",
                !teamA && "italic text-slate-500 font-normal"
              )}
            >
              {teamA ? teamA.name : "TBD"}
            </span>
            {teamA && (
              <span className="text-[10px] font-mono text-slate-400 shrink-0">
                ({formatKdr(teamA.avg_kdr)})
              </span>
            )}
          </div>
          <span className="font-mono font-bold tabular-nums pl-2">
            {isBye ? "ADV" : match.score_a !== null ? match.score_a : "—"}
          </span>
        </div>

        {/* Slot B */}
        <div
          className={cn(
            "flex items-center justify-between rounded-xl px-3 py-2 text-sm border",
            match.winner && match.winner === match.team_b
              ? "border-emerald-500/45 bg-emerald-500/12 text-emerald-100 font-semibold"
              : "border-slate-800/80 bg-slate-900/70 text-slate-200"
          )}
        >
          <div className="flex items-center gap-2 min-w-0">
            {isFinalChampion && match.winner === match.team_b && (
              <Trophy className="h-3.5 w-3.5 text-amber-400 shrink-0" />
            )}
            {match.is_third_place && match.winner === match.team_b && (
              <Award className="h-3.5 w-3.5 text-amber-300 shrink-0" />
            )}
            <span
              className={cn(
                "truncate",
                !isBye && !teamB && "italic text-slate-500 font-normal",
                isBye && "text-slate-500"
              )}
            >
              {isBye ? "BYE" : teamB ? teamB.name : "TBD"}
            </span>
            {teamB && (
              <span className="text-[10px] font-mono text-slate-400 shrink-0">
                ({formatKdr(teamB.avg_kdr)})
              </span>
            )}
          </div>
          <span className="font-mono font-bold tabular-nums pl-2">
            {isBye ? "—" : match.score_b !== null ? match.score_b : "—"}
          </span>
        </div>
      </div>
    </div>
  );
}

export function BracketView({ matches, teams }: BracketViewProps) {
  const teamMap = new Map(teams.map((t) => [t.id, t]));
  const mainMatches = matches.filter((m) => !m.is_third_place);
  const thirdPlaceMatch = matches.find((m) => m.is_third_place) ?? null;

  const roundsMap = new Map<number, Match[]>();
  for (const m of mainMatches) {
    const list = roundsMap.get(m.round) ?? [];
    list.push(m);
    roundsMap.set(m.round, list);
  }

  const roundNumbers = Array.from(roundsMap.keys()).sort((a, b) => a - b);
  const totalRounds = roundNumbers.length;

  if (totalRounds === 0) {
    return null;
  }

  return (
    <div className="space-y-6">
      <div className="w-full overflow-x-auto pb-4">
        <div className="inline-flex min-w-full items-stretch">
          {roundNumbers.map((roundNum, roundIdx) => {
            const roundMatches = (roundsMap.get(roundNum) ?? []).sort(
              (a, b) => a.match_number - b.match_number
            );
            const hasNextRound = roundIdx < roundNumbers.length - 1;

            // Group matches in pairs to draw clean bracket connector arms
            const pairs: Match[][] = [];
            for (let i = 0; i < roundMatches.length; i += 2) {
              pairs.push(roundMatches.slice(i, i + 2));
            }

            return (
              <div key={roundNum} className="flex items-stretch">
                <div className="flex w-[265px] sm:w-[285px] shrink-0 flex-col">
                  <div className="mb-4 flex items-center justify-between border-b border-slate-800 pb-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-cyan-300">
                      {getBracketRoundName(roundNum, totalRounds)}
                    </span>
                    <span className="text-[11px] font-mono text-slate-500">
                      {roundMatches.length}{" "}
                      {roundMatches.length === 1 ? "match" : "matches"}
                    </span>
                  </div>

                  <div className="flex flex-1 flex-col justify-around gap-4">
                    {pairs.map((pair, pIdx) => (
                      <div
                        key={pIdx}
                        className="relative flex flex-1 flex-col justify-around gap-4"
                      >
                        {pair.map((match) => (
                          <div key={match.id} className="relative flex items-center">
                            <MatchCard
                              match={match}
                              teamMap={teamMap}
                              isFinal={roundNum === totalRounds}
                            />
                          </div>
                        ))}
                      </div>
                    ))}
                  </div>
                </div>

                {/* SVG Connector column between roundNum and roundNum + 1 */}
                {hasNextRound && (
                  <div className="flex w-10 shrink-0 flex-col pt-10">
                    <div className="flex flex-1 flex-col justify-around">
                      {pairs.map((pair, pIdx) => (
                        <div key={pIdx} className="relative flex-1 w-full">
                          {pair.length === 2 ? (
                            <svg
                              className="h-full w-full text-slate-700"
                              viewBox="0 0 40 100"
                              preserveAspectRatio="none"
                              aria-hidden="true"
                            >
                              <path
                                d="M 0 25 H 20 V 75 H 0 M 20 50 H 40"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2"
                                vectorEffect="non-scaling-stroke"
                              />
                            </svg>
                          ) : (
                            <svg
                              className="h-full w-full text-slate-700"
                              viewBox="0 0 40 100"
                              preserveAspectRatio="none"
                              aria-hidden="true"
                            >
                              <path
                                d="M 0 50 H 40"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2"
                                vectorEffect="non-scaling-stroke"
                              />
                            </svg>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Optional Third-Place Match */}
      {thirdPlaceMatch && (
        <div className="border-t border-slate-800/80 pt-5 max-w-sm">
          <div className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-violet-300">
            <Award className="h-4 w-4 text-violet-400" />
            Third-Place Match
          </div>
          <MatchCard
            match={thirdPlaceMatch}
            teamMap={teamMap}
            isFinal={false}
          />
        </div>
      )}
    </div>
  );
}
