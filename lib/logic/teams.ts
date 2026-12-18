import type { GeneratedTeamResult, Profile } from "@/lib/types";

export function roundTwoDecimals(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function calculateAvgKdr(players: Array<{ kdr: number }>): number {
  if (players.length === 0) return 0;
  const total = players.reduce((sum, p) => sum + p.kdr, 0);
  return roundTwoDecimals(total / players.length);
}

function getRawAvg(players: Array<{ kdr: number }>): number {
  if (players.length === 0) return 0;
  return players.reduce((sum, p) => sum + p.kdr, 0) / players.length;
}

/**
 * Generates fair teams from registered players using KDR descending sort,
 * snake draft distribution, and a greedy swap balancing pass.
 *
 * For 1v1 (teamSize === 1), skips team drafting and returns individual
 * players seeded by KDR descending (using IGN so private SKID is never leaked).
 */
export function generateTeams(
  players: Profile[],
  teamSize: number
): GeneratedTeamResult[] {
  if (players.length === 0 || teamSize < 1) {
    return [];
  }

  const sorted = [...players].sort((a, b) => {
    if (b.kdr !== a.kdr) return b.kdr - a.kdr;
    return a.ign.localeCompare(b.ign);
  });

  // For 1v1, skip teams and seed individual players by KDR
  if (teamSize === 1) {
    return sorted.map((player) => ({
      name: player.ign,
      avg_kdr: roundTwoDecimals(player.kdr),
      players: [player],
    }));
  }

  if (sorted.length % teamSize !== 0) {
    throw new Error(
      `Player count (${sorted.length}) must be a multiple of team size (${teamSize}).`
    );
  }

  const numTeams = sorted.length / teamSize;
  const buckets: Profile[][] = Array.from({ length: numTeams }, () => []);

  // Snake draft: 0..N-1, then N-1..0, then 0..N-1, ...
  for (let i = 0; i < sorted.length; i++) {
    const round = Math.floor(i / numTeams);
    const pos = i % numTeams;
    const teamIdx = round % 2 === 0 ? pos : numTeams - 1 - pos;
    buckets[teamIdx].push(sorted[i]);
  }

  // Balancing pass: swap a player between highest-avg team and lowest-avg team
  // as long as the global max-min average KDR gap shrinks.
  if (numTeams > 1) {
    const MAX_ITERATIONS = 500;
    for (let iter = 0; iter < MAX_ITERATIONS; iter++) {
      const avgs = buckets.map(getRawAvg);
      let maxIdx = 0;
      let minIdx = 0;
      for (let t = 1; t < numTeams; t++) {
        if (avgs[t] > avgs[maxIdx]) maxIdx = t;
        if (avgs[t] < avgs[minIdx]) minIdx = t;
      }

      const currentGap = avgs[maxIdx] - avgs[minIdx];
      if (maxIdx === minIdx || currentGap <= 1e-9) {
        break;
      }

      let bestSwap: { i: number; j: number; newGap: number } | null = null;
      const highTeam = buckets[maxIdx];
      const lowTeam = buckets[minIdx];

      for (let i = 0; i < highTeam.length; i++) {
        for (let j = 0; j < lowTeam.length; j++) {
          const newHighSum =
            avgs[maxIdx] * highTeam.length - highTeam[i].kdr + lowTeam[j].kdr;
          const newLowSum =
            avgs[minIdx] * lowTeam.length - lowTeam[j].kdr + highTeam[i].kdr;
          const newHighAvg = newHighSum / highTeam.length;
          const newLowAvg = newLowSum / lowTeam.length;

          let globalMax = -Infinity;
          let globalMin = Infinity;
          for (let t = 0; t < numTeams; t++) {
            const val =
              t === maxIdx ? newHighAvg : t === minIdx ? newLowAvg : avgs[t];
            if (val > globalMax) globalMax = val;
            if (val < globalMin) globalMin = val;
          }

          const candidateGap = globalMax - globalMin;
          if (
            candidateGap < currentGap - 1e-9 &&
            (bestSwap === null || candidateGap < bestSwap.newGap)
          ) {
            bestSwap = { i, j, newGap: candidateGap };
          }
        }
      }

      if (!bestSwap) {
        break;
      }

      const temp = buckets[maxIdx][bestSwap.i];
      buckets[maxIdx][bestSwap.i] = buckets[minIdx][bestSwap.j];
      buckets[minIdx][bestSwap.j] = temp;
    }
  }

  // Sort teams by avg KDR descending for consistent presentation
  const results: GeneratedTeamResult[] = buckets.map((teamPlayers, idx) => ({
    name: `Team ${idx + 1}`,
    avg_kdr: calculateAvgKdr(teamPlayers),
    players: teamPlayers,
  }));

  return results;
}
