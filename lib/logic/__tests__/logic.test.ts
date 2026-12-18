import { describe, expect, it } from "vitest";
import {
  advanceSingleEliminationBracket,
  applySingleEliminationMatchResult,
  computeRoundRobinStandings,
  generateRoundRobinSchedule,
  generateSingleEliminationSchedule,
  generateTeams,
  getBracketRoundName,
  getBracketSeedOrder,
  groupAndSortLeaderboard,
  validateAndResolveMatchResult,
} from "../index";
import { computeCoverDrawRect } from "@/lib/image";
import type { Match, Profile, PublicPlayerInfo, Team } from "@/lib/types";

function makePlayer(id: string, kdr: number): Profile {
  return {
    id,
    ign: `Player_${id}`,
    discord_username: `user_${id}`,
    skid: `SK_${id}`,
    kdr,
    kdr_verified: true,
    is_suspended: false,
    screenshot_url: "",
    region: "reg1",
    role: "player",
    created_at: "2026-12-01T00:00:00.000Z",
  };
}

function makeTeams(count: number): Team[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: `t${idx + 1}`,
    tournament_id: "t-1",
    name: `Team ${idx + 1}`,
    avg_kdr: Number((6.0 - idx * 0.25).toFixed(2)),
  }));
}

describe("generateTeams", () => {
  it("skips teams and seeds individual players by KDR descending for 1v1", () => {
    const players = [
      makePlayer("1", 1.2),
      makePlayer("2", 4.5),
      makePlayer("3", 2.8),
    ];
    const result = generateTeams(players, 1);
    expect(result).toHaveLength(3);
    expect(result.map((t) => t.name)).toEqual([
      "Player_2",
      "Player_3",
      "Player_1",
    ]);
    expect(result.map((t) => t.avg_kdr)).toEqual([4.5, 2.8, 1.2]);
  });

  it("balances teams via snake draft and greedy swaps to minimize avg KDR gap", () => {
    const players = [
      makePlayer("1", 5.0),
      makePlayer("2", 4.2),
      makePlayer("3", 3.6),
      makePlayer("4", 3.0),
      makePlayer("5", 2.4),
      makePlayer("6", 1.8),
      makePlayer("7", 1.2),
      makePlayer("8", 0.6),
    ];
    const teams = generateTeams(players, 2);
    expect(teams).toHaveLength(4);
    for (const t of teams) {
      expect(t.players).toHaveLength(2);
    }
    const avgs = teams.map((t) => t.avg_kdr);
    const gap = Math.max(...avgs) - Math.min(...avgs);
    expect(gap).toBeLessThanOrEqual(0.2);
  });

  it("handles odd team counts (3 teams of 3 = 9 players)", () => {
    const players = [
      makePlayer("1", 5.1),
      makePlayer("2", 4.4),
      makePlayer("3", 3.9),
      makePlayer("4", 3.1),
      makePlayer("5", 2.7),
      makePlayer("6", 2.2),
      makePlayer("7", 1.6),
      makePlayer("8", 1.1),
      makePlayer("9", 0.5),
    ];
    const teams = generateTeams(players, 3);
    expect(teams).toHaveLength(3);
    expect(teams.every((t) => t.players.length === 3)).toBe(true);
  });

  it("throws if player count is not a multiple of teamSize > 1", () => {
    const players = [
      makePlayer("1", 2.0),
      makePlayer("2", 3.0),
      makePlayer("3", 1.0),
    ];
    expect(() => generateTeams(players, 2)).toThrow();
  });
});

describe("generateRoundRobinSchedule", () => {
  it.each([4, 6])(
    "generates N-1 rounds where every pair plays once for even team count %i",
    (n) => {
      const teams = makeTeams(n);
      const matches = generateRoundRobinSchedule(
        teams,
        "2026-12-14T18:00:00.000Z"
      );
      expect(matches).toHaveLength((n * (n - 1)) / 2);
      const rounds = new Set(matches.map((m) => m.round));
      expect(rounds.size).toBe(n - 1);
      const pairs = new Set(
        matches.map((m) => [m.team_a, m.team_b].sort().join("-"))
      );
      expect(pairs.size).toBe((n * (n - 1)) / 2);
    }
  );

  it.each([3, 5])(
    "handles odd team count %i with 1 bye per round and every pair playing once",
    (n) => {
      const teams = makeTeams(n);
      const matches = generateRoundRobinSchedule(
        teams,
        "2026-12-14T18:00:00.000Z"
      );
      expect(matches).toHaveLength((n * (n - 1)) / 2);
      const rounds = new Set(matches.map((m) => m.round));
      expect(rounds.size).toBe(n);
      for (let r = 1; r <= n; r++) {
        expect(matches.filter((m) => m.round === r)).toHaveLength((n - 1) / 2);
      }
      const pairs = new Set(
        matches.map((m) => [m.team_a, m.team_b].sort().join("-"))
      );
      expect(pairs.size).toBe((n * (n - 1)) / 2);
    }
  );
});

describe("Single elimination bracket generation and progression", () => {
  it("produces recursive seed order so seed 1 and seed 2 are in opposite halves", () => {
    expect(getBracketSeedOrder(2)).toEqual([1, 2]);
    expect(getBracketSeedOrder(4)).toEqual([1, 4, 2, 3]);
    expect(getBracketSeedOrder(8)).toEqual([1, 8, 4, 5, 2, 7, 3, 6]);
    const order16 = getBracketSeedOrder(16);
    expect(order16.slice(0, 8)).toContain(1);
    expect(order16.slice(8, 16)).toContain(2);
  });

  it("maps round names correctly", () => {
    expect(getBracketRoundName(4, 4)).toBe("Final");
    expect(getBracketRoundName(3, 4)).toBe("Semi-finals");
    expect(getBracketRoundName(2, 4)).toBe("Quarter-finals");
    expect(getBracketRoundName(1, 4)).toBe("Round of 16");
    expect(getBracketRoundName(1, 5)).toBe("Round 1");
    expect(getBracketRoundName(4, 4, true)).toBe("Third-Place Match");
  });

  it.each([2, 3, 4, 5, 6, 7, 8, 12, 16])(
    "builds valid bracket for %i teams with top-seed byes and next_match_id links",
    (n) => {
      const teams = makeTeams(n);
      const generated = generateSingleEliminationSchedule(
        teams,
        "2026-12-14T18:00:00.000Z",
        { tournamentId: "t-se" }
      );

      let bracketSize = 2;
      while (bracketSize < n) bracketSize *= 2;
      const expectedTotalMatches = bracketSize - 1;
      const expectedByes = bracketSize - n;

      expect(generated).toHaveLength(expectedTotalMatches);
      expect(generated.map((m) => m.match_number)).toEqual(
        Array.from({ length: expectedTotalMatches }, (_, i) => i + 1)
      );

      const r1 = generated.filter((m) => m.round === 1);
      const byes = r1.filter((m) => m.status === "completed");
      expect(byes).toHaveLength(expectedByes);

      // Top `expectedByes` seeds receive the byes
      const byeWinners = byes.map((m) => m.winner).sort();
      const expectedTopSeeds = teams
        .slice(0, expectedByes)
        .map((t) => t.id)
        .sort();
      expect(byeWinners).toEqual(expectedTopSeeds);

      // Every bye winner is already placed in its next_match_id slot
      for (const bye of byes) {
        if (bye.next_match_id) {
          const next = generated.find((m) => m.id === bye.next_match_id)!;
          const slotVal = bye.next_slot === "a" ? next.team_a : next.team_b;
          expect(slotVal).toBe(bye.winner);
        }
      }

      // Final has next_match_id === null
      const totalRounds = Math.log2(bracketSize);
      const finals = generated.filter((m) => m.round === totalRounds);
      expect(finals).toHaveLength(1);
      expect(finals[0].next_match_id).toBeNull();
      expect(finals[0].next_slot).toBeNull();
    }
  );

  it("supports third-place match fed by semi-final losers and blocks edits after next round completes", () => {
    const teams = makeTeams(5); // 5 teams -> bracket size 8 -> 7 main + 1 third-place = 8 matches
    const generated = generateSingleEliminationSchedule(
      teams,
      "2026-12-14T18:00:00.000Z",
      { tournamentId: "t-5", isThirdPlace: true }
    );
    expect(generated).toHaveLength(8);
    const thirdPlace = generated.find((m) => m.is_third_place)!;
    expect(thirdPlace.round).toBe(3);

    const matches: Match[] = generated.map((gm) => ({
      tournament_id: "t-5",
      ...gm,
    }));

    // Round 1 has 1 real match (Seed 4 vs Seed 5 -> m-t-5-002)
    const r1Real = matches.find((m) => m.round === 1 && m.status === "scheduled")!;
    expect(r1Real.team_a).toBe("t4");
    expect(r1Real.team_b).toBe("t5");

    // Advance t4 into SF 1 (m-t-5-005 slot b, playing t1)
    let state = applySingleEliminationMatchResult(matches, r1Real.id, 5, 2, true);
    const sf1 = state.find((m) => m.id === r1Real.next_match_id)!;
    expect(sf1.team_a).toBe("t1");
    expect(sf1.team_b).toBe("t4");

    // Complete SF1 (t1 wins, t4 goes to 3rd place slot a) and SF2 (t2 vs t3 -> t3 wins, t2 goes to 3rd place slot b)
    state = applySingleEliminationMatchResult(state, sf1.id, 6, 3, true);
    const sf2 = state.find(
      (m) => m.round === 2 && !m.is_third_place && m.id !== sf1.id
    )!;
    state = applySingleEliminationMatchResult(state, sf2.id, 2, 4, true);

    const finalMatch = state.find((m) => m.round === 3 && !m.is_third_place)!;
    expect(finalMatch.team_a).toBe("t1");
    expect(finalMatch.team_b).toBe("t3");

    const updatedThird = state.find((m) => m.is_third_place)!;
    expect(updatedThird.team_a).toBe("t4");
    expect(updatedThird.team_b).toBe("t2");

    // Re-editing r1Real is BLOCKED because SF1 is already completed
    expect(() =>
      applySingleEliminationMatchResult(state, r1Real.id, 1, 5, true)
    ).toThrow(/already has a result/i);

    // Re-editing Final is allowed before anything downstream (Final has no downstream),
    // and re-editing SF2 is allowed BEFORE Final and 3rd place are completed
    state = applySingleEliminationMatchResult(state, sf2.id, 5, 1, true);
    expect(
      state.find((m) => m.id === finalMatch.id)?.team_b
    ).toBe("t2");
    expect(state.find((m) => m.is_third_place)?.team_b).toBe("t3");

    // Once Final completes, SF1 & SF2 cannot be edited
    state = applySingleEliminationMatchResult(state, finalMatch.id, 7, 4, true);
    expect(() =>
      applySingleEliminationMatchResult(state, sf1.id, 1, 5, true)
    ).toThrow(/already has a result/i);
  });

  it("advances winner using next_match_id helper", () => {
    const matches: Match[] = [
      {
        id: "m-1",
        tournament_id: "t-1",
        round: 1,
        match_number: 1,
        team_a: "t1",
        team_b: "t4",
        score_a: 3,
        score_b: 1,
        winner: "t1",
        next_match_id: "m-3",
        next_slot: "a",
        is_third_place: false,
        status: "completed",
        scheduled_at: "2026-12-14T18:00:00.000Z",
      },
      {
        id: "m-2",
        tournament_id: "t-1",
        round: 1,
        match_number: 2,
        team_a: "t2",
        team_b: "t3",
        score_a: null,
        score_b: null,
        winner: null,
        next_match_id: "m-3",
        next_slot: "b",
        is_third_place: false,
        status: "scheduled",
        scheduled_at: "2026-12-14T18:00:00.000Z",
      },
      {
        id: "m-3",
        tournament_id: "t-1",
        round: 2,
        match_number: 3,
        team_a: null,
        team_b: null,
        score_a: null,
        score_b: null,
        winner: null,
        next_match_id: null,
        next_slot: null,
        is_third_place: false,
        status: "scheduled",
        scheduled_at: "2026-12-14T18:25:00.000Z",
      },
    ];

    const updated = advanceSingleEliminationBracket(matches, "m-1");
    expect(updated.find((m) => m.id === "m-3")?.team_a).toBe("t1");
  });
});

describe("standings and score validation", () => {
  it("forbids ties in single elimination and allows ties in round robin", () => {
    const knockoutTie = validateAndResolveMatchResult(
      2,
      2,
      "t1",
      "t2",
      "single_elimination"
    );
    expect(knockoutTie.isValid).toBe(false);

    const rrTie = validateAndResolveMatchResult(
      2,
      2,
      "t1",
      "t2",
      "round_robin"
    );
    expect(rrTie.isValid).toBe(true);
    expect(rrTie.winner).toBeNull();
  });

  it("counts only completed matches and orders by points, score diff, then total score", () => {
    const teams = makeTeams(3);
    const matches: Match[] = [
      {
        id: "m1",
        tournament_id: "t-1",
        round: 1,
        match_number: 1,
        team_a: "t1",
        team_b: "t2",
        score_a: 5,
        score_b: 2,
        winner: "t1",
        next_match_id: null,
        next_slot: null,
        is_third_place: false,
        status: "completed",
        scheduled_at: "2026-12-14T18:00:00.000Z",
      },
      {
        id: "m2",
        tournament_id: "t-1",
        round: 2,
        match_number: 2,
        team_a: "t2",
        team_b: "t3",
        score_a: 4,
        score_b: 0,
        winner: "t2",
        next_match_id: null,
        next_slot: null,
        is_third_place: false,
        status: "completed",
        scheduled_at: "2026-12-14T18:20:00.000Z",
      },
      {
        id: "m3",
        tournament_id: "t-1",
        round: 3,
        match_number: 3,
        team_a: "t3",
        team_b: "t1",
        score_a: 10,
        score_b: 0,
        winner: null,
        next_match_id: null,
        next_slot: null,
        is_third_place: false,
        status: "live", // Not completed -> must be ignored!
        scheduled_at: "2026-12-14T18:40:00.000Z",
      },
    ];

    const standings = computeRoundRobinStandings(teams, matches, true);
    expect(standings.map((r) => r.team_id)).toEqual(["t1", "t2", "t3"]);
    expect(standings[0].points).toBe(3);
    expect(standings[0].score_diff).toBe(3);
    expect(standings[1].points).toBe(3);
    expect(standings[1].score_diff).toBe(1);
    expect(standings[2].played).toBe(1); // Live match m3 ignored
  });
});

describe("groupAndSortLeaderboard", () => {
  const sample: PublicPlayerInfo[] = [
    { id: "p1", ign: "BetaPlayer", kdr: 4.0, kdr_verified: true, region: "reg1", role: "player" },
    { id: "p2", ign: "AlphaPlayer", kdr: 4.0, kdr_verified: true, region: "reg1", role: "player" },
    { id: "p3", ign: "UnverifiedAce", kdr: 9.0, kdr_verified: false, region: "reg1", role: "player" },
    { id: "a1", ign: "ZetaMarshal", kdr: 1.5, kdr_verified: false, region: "reg1", role: "admin" },
    { id: "a2", ign: "AlphaMarshal", kdr: 3.1, kdr_verified: true, region: "reg2", role: "admin" },
    { id: "s1", ign: "DirectorOne", kdr: 2.2, kdr_verified: false, region: "reg1", role: "superuser" },
  ];

  it("orders groups Superadmin -> Admin -> Player, shows unverified staff always, and ties break alphabetically by IGN", () => {
    const groups = groupAndSortLeaderboard(sample, {
      includeUnverified: false,
      regionFilter: "all",
      search: "",
    });
    expect(groups.map((g) => g.role)).toEqual(["superuser", "admin", "player"]);
    expect(groups[0].players.map((p) => p.ign)).toEqual(["DirectorOne"]);
    expect(groups[1].players.map((p) => p.ign)).toEqual([
      "AlphaMarshal",
      "ZetaMarshal",
    ]);
    expect(groups[2].players.map((p) => p.ign)).toEqual([
      "AlphaPlayer",
      "BetaPlayer",
    ]);
  });

  it("applies includeUnverified only to players and applies region/IGN search to all groups", () => {
    const withUnverified = groupAndSortLeaderboard(sample, {
      includeUnverified: true,
      regionFilter: "reg1",
      search: "",
    });
    expect(withUnverified.map((g) => g.role)).toEqual([
      "superuser",
      "admin",
      "player",
    ]);
    expect(withUnverified[1].players.map((p) => p.ign)).toEqual(["ZetaMarshal"]);
    expect(withUnverified[2].players.map((p) => p.ign)).toEqual([
      "UnverifiedAce",
      "AlphaPlayer",
      "BetaPlayer",
    ]);

    const searched = groupAndSortLeaderboard(sample, {
      includeUnverified: true,
      regionFilter: "all",
      search: "marshal",
    });
    expect(searched.map((g) => g.role)).toEqual(["admin"]);
    expect(searched[0].players.map((p) => p.ign)).toEqual([
      "AlphaMarshal",
      "ZetaMarshal",
    ]);
  });
});

describe("computeCoverDrawRect (16:9 thumbnail cropping)", () => {
  it("covers 1280x720 cleanly for landscape, portrait, and tiny source images", () => {
    const landscape = computeCoverDrawRect(1920, 1080, 1280, 720, {
      panX: 0,
      panY: 0,
      zoom: 1,
    });
    expect(landscape.drawW).toBe(1280);
    expect(landscape.drawH).toBe(720);

    const portrait = computeCoverDrawRect(600, 1200, 1280, 720, {
      panX: 0,
      panY: -1,
      zoom: 1,
    });
    expect(portrait.drawW).toBe(1280);
    expect(portrait.drawH).toBe(2560);
    expect(portrait.destY).toBeLessThan(0);

    const tiny = computeCoverDrawRect(160, 90, 1280, 720, {
      panX: 0,
      panY: 0,
      zoom: 1,
    });
    expect(tiny.drawW).toBe(1280);
    expect(tiny.drawH).toBe(720);
  });
});
