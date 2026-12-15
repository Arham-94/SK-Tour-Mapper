import type {
  GeneratedMatchResult,
  Match,
  ScheduleType,
  Team,
} from "@/lib/types";
import { validateAndResolveMatchResult } from "./standings";

function addMinutesIso(iso: string, minutes: number): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return new Date(Date.now() + minutes * 60_000).toISOString();
  }
  return new Date(date.getTime() + minutes * 60_000).toISOString();
}

export function getBracketRoundName(
  round: number,
  totalRounds: number,
  isThirdPlace = false
): string {
  if (isThirdPlace) return "Third-Place Match";
  const remaining = totalRounds - round;
  if (remaining === 0) return "Final";
  if (remaining === 1) return "Semi-finals";
  if (remaining === 2) return "Quarter-finals";
  if (remaining === 3) return "Round of 16";
  return `Round ${round}`;
}

/**
 * Generates a round-robin schedule using the circle method.
 * - N teams (even) -> N - 1 rounds
 * - N teams (odd) -> N rounds, each team receives 1 bye
 * - Every pair plays exactly once; alternates home/away where possible
 */
export function generateRoundRobinSchedule(
  teams: Team[],
  startTime: string,
  intervalMinutes = 20,
  tournamentId = "rr",
  idGenerator?: () => string
): GeneratedMatchResult[] {
  if (teams.length < 2) {
    return [];
  }

  const ordered = [...teams].sort((a, b) => b.avg_kdr - a.avg_kdr);
  const slots: (Team | null)[] = [...ordered];
  if (slots.length % 2 !== 0) {
    slots.push(null); // Bye sentinel
  }

  const totalSlots = slots.length;
  const numRounds = totalSlots - 1;
  const half = totalSlots / 2;

  const homeCounts = new Map<string, number>();
  for (const team of ordered) {
    homeCounts.set(team.id, 0);
  }

  const matches: GeneratedMatchResult[] = [];
  const fixed = slots[0];
  const rotating = slots.slice(1);
  let matchNumber = 1;

  for (let round = 1; round <= numRounds; round++) {
    const current = [fixed, ...rotating];
    const scheduledAt = addMinutesIso(startTime, (round - 1) * intervalMinutes);

    for (let i = 0; i < half; i++) {
      const side1 = current[i];
      const side2 = current[totalSlots - 1 - i];

      // Skip bye pairings in stored matches; UI shows BYE chip for resting team
      if (!side1 || !side2) {
        continue;
      }

      const home1 = homeCounts.get(side1.id) ?? 0;
      const home2 = homeCounts.get(side2.id) ?? 0;

      let teamA = side1;
      let teamB = side2;
      if (home1 > home2 || (home1 === home2 && (round + i) % 2 === 0)) {
        teamA = side2;
        teamB = side1;
      }

      homeCounts.set(teamA.id, (homeCounts.get(teamA.id) ?? 0) + 1);

      matches.push({
        id: idGenerator
          ? idGenerator()
          : `m-${tournamentId}-${String(matchNumber).padStart(3, "0")}`,
        round,
        match_number: matchNumber,
        team_a: teamA.id,
        team_b: teamB.id,
        score_a: null,
        score_b: null,
        winner: null,
        next_match_id: null,
        next_slot: null,
        is_bye: false,
        is_third_place: false,
        status: "scheduled",
        scheduled_at: scheduledAt,
      });
      matchNumber += 1;
    }

    // Rotate clockwise: move last element to front of rotating slice
    const last = rotating.pop();
    if (last !== undefined) {
      rotating.unshift(last);
    }
  }

  return matches;
}

/**
 * Recursive seed ordering for single elimination:
 * [1, 2] -> [1, 4, 2, 3] -> [1, 8, 4, 5, 2, 7, 3, 6] -> ...
 * Ensures seed 1 and seed 2 can only meet in the final and top seeds get byes.
 */
export function getBracketSeedOrder(bracketSize: number): number[] {
  if (bracketSize <= 2) return [1, 2];
  const prev = getBracketSeedOrder(bracketSize / 2);
  const expanded: number[] = [];
  for (const seed of prev) {
    expanded.push(seed, bracketSize + 1 - seed);
  }
  return expanded;
}

export interface SingleEliminationOptions {
  intervalMinutes?: number;
  tournamentId?: string;
  isThirdPlace?: boolean;
  idGenerator?: () => string;
}

/**
 * Generates all rounds' matches up front for a single-elimination bracket
 * with `match_number`, `next_match_id`, `next_slot`, and optional third-place match.
 */
export function generateSingleEliminationSchedule(
  teams: Team[],
  startTime: string,
  optionsOrInterval: number | SingleEliminationOptions = 25
): GeneratedMatchResult[] {
  if (teams.length < 2) {
    return [];
  }

  const opts: SingleEliminationOptions =
    typeof optionsOrInterval === "number"
      ? { intervalMinutes: optionsOrInterval }
      : optionsOrInterval;

  const intervalMinutes = opts.intervalMinutes ?? 25;
  const tournamentId = opts.tournamentId ?? "se";
  const includeThirdPlace = Boolean(opts.isThirdPlace) && teams.length >= 4;
  const makeMatchId = (num: number) =>
    opts.idGenerator
      ? opts.idGenerator()
      : `m-${tournamentId}-${String(num).padStart(3, "0")}`;

  const seeded = [...teams].sort((a, b) => {
    if (b.avg_kdr !== a.avg_kdr) return b.avg_kdr - a.avg_kdr;
    return a.name.localeCompare(b.name);
  });

  let bracketSize = 2;
  while (bracketSize < seeded.length) {
    bracketSize *= 2;
  }

  const totalRounds = Math.log2(bracketSize);
  const seedOrder = getBracketSeedOrder(bracketSize);

  const rounds: GeneratedMatchResult[][] = [];
  let matchNumber = 1;

  // Create empty match shells for every round up front so next_match_id links are exact
  for (let r = 1; r <= totalRounds; r++) {
    const matchCount = bracketSize / Math.pow(2, r);
    const roundTime = addMinutesIso(startTime, (r - 1) * intervalMinutes);
    const roundMatches: GeneratedMatchResult[] = [];
    for (let m = 0; m < matchCount; m++) {
      roundMatches.push({
        id: makeMatchId(matchNumber),
        round: r,
        match_number: matchNumber,
        team_a: null,
        team_b: null,
        score_a: null,
        score_b: null,
        winner: null,
        next_match_id: null,
        next_slot: null,
        is_bye: false,
        is_third_place: false,
        status: "scheduled",
        scheduled_at: roundTime,
      });
      matchNumber += 1;
    }
    rounds.push(roundMatches);
  }

  // Wire next_match_id and next_slot from round r to round r + 1
  for (let r = 0; r < rounds.length - 1; r++) {
    const currentRound = rounds[r];
    const nextRound = rounds[r + 1];
    for (let i = 0; i < currentRound.length; i++) {
      const target = nextRound[Math.floor(i / 2)];
      currentRound[i].next_match_id = target.id;
      currentRound[i].next_slot = i % 2 === 0 ? "a" : "b";
    }
  }

  // Populate Round 1 pairings and auto-complete BYE matches
  const round1 = rounds[0];
  for (let i = 0; i < round1.length; i++) {
    const seedA = seedOrder[i * 2];
    const seedB = seedOrder[i * 2 + 1];
    const teamA = seeded[seedA - 1] ?? null;
    const teamB = seeded[seedB - 1] ?? null;
    const match = round1[i];

    if (teamA && !teamB) {
      match.team_a = teamA.id;
      match.team_b = null;
      match.winner = teamA.id;
      match.is_bye = true;
      match.status = "completed";
    } else if (!teamA && teamB) {
      match.team_a = teamB.id;
      match.team_b = null;
      match.winner = teamB.id;
      match.is_bye = true;
      match.status = "completed";
    } else {
      match.team_a = teamA?.id ?? null;
      match.team_b = teamB?.id ?? null;
    }
  }

  // Propagate Round 1 bye winners immediately into their next_match_id slots
  const allMatches: GeneratedMatchResult[] = rounds.flat();
  const matchMap = new Map(allMatches.map((m) => [m.id, m]));

  for (const m of round1) {
    if (m.status === "completed" && m.winner && m.next_match_id) {
      const next = matchMap.get(m.next_match_id);
      if (next) {
        if (m.next_slot === "a") next.team_a = m.winner;
        else if (m.next_slot === "b") next.team_b = m.winner;
      }
    }
  }

  // Optional third-place match in final round, fed by semi-final losers
  if (includeThirdPlace && totalRounds >= 2) {
    const finalTime = addMinutesIso(startTime, (totalRounds - 1) * intervalMinutes);
    allMatches.push({
      id: makeMatchId(matchNumber),
      round: totalRounds,
      match_number: matchNumber,
      team_a: null,
      team_b: null,
      score_a: null,
      score_b: null,
      winner: null,
      next_match_id: null,
      next_slot: null,
      is_bye: false,
      is_third_place: true,
      status: "scheduled",
      scheduled_at: finalTime,
    });
  }

  return allMatches;
}

export function generateSchedule(
  teams: Team[],
  scheduleType: ScheduleType,
  startTime: string,
  options?: {
    tournamentId?: string;
    isThirdPlace?: boolean;
    idGenerator?: () => string;
  }
): GeneratedMatchResult[] {
  if (scheduleType === "round_robin") {
    return generateRoundRobinSchedule(
      teams,
      startTime,
      20,
      options?.tournamentId ?? "rr",
      options?.idGenerator
    );
  }
  return generateSingleEliminationSchedule(teams, startTime, {
    tournamentId: options?.tournamentId ?? "se",
    isThirdPlace: options?.isThirdPlace ?? false,
    idGenerator: options?.idGenerator,
  });
}

/**
 * Completes or updates a single-elimination match result and propagates:
 * - Winner into `next_match_id` (`next_slot`)
 * - Semi-final loser into `is_third_place` match (if present)
 * Blocks editing a completed match if its downstream next-round match (or
 * third-place match for semi-finals) already has a completed result.
 */
export function applySingleEliminationMatchResult(
  tournamentMatches: Match[],
  matchId: string,
  scoreA: number,
  scoreB: number,
  markCompleted = true
): Match[] {
  const cloned = tournamentMatches.map((m) => ({ ...m }));
  const matchMap = new Map(cloned.map((m) => [m.id, m]));
  const target = matchMap.get(matchId);
  if (!target) {
    throw new Error("Match not found.");
  }

  const validation = validateAndResolveMatchResult(
    scoreA,
    scoreB,
    target.team_a,
    target.team_b,
    "single_elimination"
  );
  if (!validation.isValid) {
    throw new Error(validation.error ?? "Invalid match score.");
  }

  const maxMainRound = Math.max(
    ...cloned.filter((m) => !m.is_third_place).map((m) => m.round),
    1
  );
  const thirdPlaceMatch = cloned.find((m) => m.is_third_place);
  const isSemiFinal =
    !target.is_third_place && maxMainRound >= 2 && target.round === maxMainRound - 1;

  // Block re-editing if downstream match already has a completed result
  if (target.status === "completed") {
    if (target.next_match_id) {
      const nextMatch = matchMap.get(target.next_match_id);
      if (nextMatch && nextMatch.status === "completed") {
        throw new Error(
          `Cannot edit this match because the next-round match (#${nextMatch.match_number}) already has a result.`
        );
      }
    }
    if (isSemiFinal && thirdPlaceMatch && thirdPlaceMatch.status === "completed") {
      throw new Error(
        `Cannot edit this semi-final because the third-place match (#${thirdPlaceMatch.match_number}) already has a result.`
      );
    }
  }

  target.score_a = scoreA;
  target.score_b = scoreB;
  target.winner = markCompleted ? validation.winner : null;
  if (markCompleted) {
    target.status = "completed";
  } else if (target.status === "scheduled") {
    target.status = "live";
  }

  if (markCompleted && target.winner) {
    if (target.next_match_id) {
      const nextMatch = matchMap.get(target.next_match_id);
      if (nextMatch) {
        if (target.next_slot === "a") nextMatch.team_a = target.winner;
        else if (target.next_slot === "b") nextMatch.team_b = target.winner;
      }
    }

    if (isSemiFinal && thirdPlaceMatch && target.team_a && target.team_b) {
      const loser =
        target.winner === target.team_a ? target.team_b : target.team_a;
      const semiFinals = cloned
        .filter((m) => !m.is_third_place && m.round === target.round)
        .sort((a, b) => a.match_number - b.match_number);
      const sfIdx = semiFinals.findIndex((m) => m.id === target.id);
      if (sfIdx === 0) thirdPlaceMatch.team_a = loser;
      else if (sfIdx === 1) thirdPlaceMatch.team_b = loser;
    }
  }

  return cloned;
}

/**
 * Propagates a completed match's winner using `next_match_id` and `next_slot`.
 */
export function advanceSingleEliminationBracket(
  tournamentMatches: Match[],
  completedMatchId: string
): Match[] {
  const cloned = tournamentMatches.map((m) => ({ ...m }));
  const matchMap = new Map(cloned.map((m) => [m.id, m]));
  const target = matchMap.get(completedMatchId);
  if (!target || !target.next_match_id) return cloned;

  const nextMatch = matchMap.get(target.next_match_id);
  if (!nextMatch) return cloned;

  const slotValue = target.status === "completed" ? target.winner : null;
  if (target.next_slot === "a") nextMatch.team_a = slotValue;
  else if (target.next_slot === "b") nextMatch.team_b = slotValue;

  return cloned;
}
