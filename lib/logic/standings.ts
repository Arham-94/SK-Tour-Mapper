import type { Match, ScheduleType, StandingRow, Team } from "@/lib/types";

export interface ScoreValidationResult {
  isValid: boolean;
  winner: string | null;
  error?: string;
}

/**
 * Validates match scores and derives the winner.
 * Ties are disallowed in single-elimination knockout matches.
 */
export function validateAndResolveMatchResult(
  scoreA: number,
  scoreB: number,
  teamAId: string | null,
  teamBId: string | null,
  scheduleType: ScheduleType
): ScoreValidationResult {
  if (!teamAId || !teamBId) {
    return {
      isValid: false,
      winner: null,
      error: "Both teams must be assigned before recording a score.",
    };
  }

  if (
    !Number.isFinite(scoreA) ||
    !Number.isFinite(scoreB) ||
    !Number.isInteger(scoreA) ||
    !Number.isInteger(scoreB) ||
    scoreA < 0 ||
    scoreB < 0
  ) {
    return {
      isValid: false,
      winner: null,
      error: "Scores must be non-negative whole numbers.",
    };
  }

  if (scheduleType === "single_elimination" && scoreA === scoreB) {
    return {
      isValid: false,
      winner: null,
      error: "Ties are not allowed in single-elimination knockout matches.",
    };
  }

  if (scoreA > scoreB) {
    return { isValid: true, winner: teamAId };
  }
  if (scoreB > scoreA) {
    return { isValid: true, winner: teamBId };
  }
  return { isValid: true, winner: null };
}

/**
 * Computes round-robin standings from completed matches only.
 * Points: 3 per win, 1 per draw (when allowDraws is true), 0 per loss.
 * Tiebreakers: points -> score differential -> total score -> avg KDR -> name.
 */
export function computeRoundRobinStandings(
  teams: Team[],
  matches: Match[],
  allowDraws = true
): StandingRow[] {
  const rows = new Map<string, StandingRow>();

  for (const team of teams) {
    rows.set(team.id, {
      team_id: team.id,
      team_name: team.name,
      avg_kdr: team.avg_kdr,
      played: 0,
      wins: 0,
      draws: 0,
      losses: 0,
      points: 0,
      score_for: 0,
      score_against: 0,
      score_diff: 0,
    });
  }

  for (const match of matches) {
    if (
      match.status !== "completed" ||
      !match.team_a ||
      !match.team_b ||
      match.score_a === null ||
      match.score_b === null
    ) {
      continue;
    }

    const rowA = rows.get(match.team_a);
    const rowB = rows.get(match.team_b);
    if (!rowA || !rowB) continue;

    rowA.played += 1;
    rowB.played += 1;
    rowA.score_for += match.score_a;
    rowA.score_against += match.score_b;
    rowB.score_for += match.score_b;
    rowB.score_against += match.score_a;

    if (match.score_a > match.score_b) {
      rowA.wins += 1;
      rowA.points += 3;
      rowB.losses += 1;
    } else if (match.score_b > match.score_a) {
      rowB.wins += 1;
      rowB.points += 3;
      rowA.losses += 1;
    } else {
      rowA.draws += 1;
      rowB.draws += 1;
      if (allowDraws) {
        rowA.points += 1;
        rowB.points += 1;
      }
    }
  }

  const result = Array.from(rows.values()).map((row) => ({
    ...row,
    score_diff: row.score_for - row.score_against,
  }));

  result.sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (b.score_diff !== a.score_diff) return b.score_diff - a.score_diff;
    if (b.score_for !== a.score_for) return b.score_for - a.score_for;
    if (b.avg_kdr !== a.avg_kdr) return b.avg_kdr - a.avg_kdr;
    return a.team_name.localeCompare(b.team_name);
  });

  return result;
}
