import { beforeEach, describe, expect, it } from "vitest";
import { mockRepository } from "../mockRepository";
import { computeRoundRobinStandings } from "@/lib/logic";

describe("End-to-end SK Tour Mapper repository flows", () => {
  beforeEach(async () => {
    await mockRepository.resetMockData();
  });

  it("validates signup with region, rejects duplicate SKID/Discord, and creates player unverified", async () => {
    await expect(
      mockRepository.signUp({
        email: "new@sktourmapper.gg",
        password: "password123",
        discord_username: "vortex_gg",
        skid: "SK-UNIQUE-99",
        kdr: 2.5,
        region: "reg1",
        screenshot_url: "data:image/png;base64,abc",
      })
    ).rejects.toThrow(/Discord/i);

    await expect(
      mockRepository.signUp({
        email: "new@sktourmapper.gg",
        password: "password123",
        discord_username: "unique_discord",
        skid: "SK-VORTEX-01",
        kdr: 2.5,
        region: "reg2",
        screenshot_url: "data:image/png;base64,abc",
      })
    ).rejects.toThrow(/SKID/i);

    const pReg1 = await mockRepository.signUp({
      email: "asia@sktourmapper.gg",
      password: "password123",
      discord_username: "asia_racer",
      skid: "SK-ASIA-77",
      kdr: 3.126,
      region: "reg1",
      screenshot_url: "data:image/png;base64,abc",
    });

    const pReg2 = await mockRepository.signUp({
      email: "eu@sktourmapper.gg",
      password: "password123",
      discord_username: "eu_racer",
      skid: "SK-EU-88",
      kdr: 2.8,
      region: "reg2",
      screenshot_url: "data:image/png;base64,abc",
    });

    expect(pReg1.kdr).toBe(3.13);
    expect(pReg1.region).toBe("reg1");
    expect(pReg2.region).toBe("reg2");
    expect(pReg1.kdr_verified).toBe(false);

    // Region-mismatched join is blocked by data layer (t-eu-open is reg2)
    await expect(
      mockRepository.joinTournament("t-eu-open", pReg1.id)
    ).rejects.toThrow(/Region 2/i);

    // Matching region player can join t-eu-open
    const reg = await mockRepository.joinTournament("t-eu-open", pReg2.id);
    expect(reg.player_id).toBe(pReg2.id);
  });

  it("enforces max_players multiple of team_size, 6-per-team CTF with 12 max, fill, leave, and rejoin", async () => {
    await expect(
      mockRepository.createTournament({
        title: "Invalid CTF",
        format: "ctf",
        team_size: 6,
        max_players: 10,
        start_time: "2026-12-22T18:00:00.000Z",
        schedule_type: "single_elimination",
      })
    ).rejects.toThrow(/multiple of 6/i);

    const ctf = await mockRepository.createTournament({
      title: "Mega CTF 6v6",
      format: "ctf",
      team_size: 6,
      max_players: 12,
      start_time: "2026-12-22T18:00:00.000Z",
      schedule_type: "single_elimination",
      region: "all",
      status: "open",
    });
    expect(ctf.team_size).toBe(6);
    expect(ctf.max_players).toBe(12);

    // Join 12 players until full
    for (let i = 1; i <= 12; i++) {
      const pid = `p-${String(i).padStart(2, "0")}`;
      await mockRepository.joinTournament(ctf.id, pid);
    }

    let t = await mockRepository.getTournamentById(ctf.id);
    expect(t?.status).toBe("full");

    await expect(mockRepository.joinTournament(ctf.id, "p-13")).rejects.toThrow();

    // Leaving reopens full tournament
    await mockRepository.leaveTournament(ctf.id, "p-07");
    t = await mockRepository.getTournamentById(ctf.id);
    expect(t?.status).toBe("open");

    // Rejoining fills again
    await mockRepository.joinTournament(ctf.id, "p-07");
    t = await mockRepository.getTournamentById(ctf.id);
    expect(t?.status).toBe("full");
  });

  it("generates 5-team single elimination bracket, advances winners to final, and marks finished", async () => {
    const tourney = await mockRepository.createTournament({
      title: "5-Team Single Elim 2v2",
      format: "2v2",
      team_size: 2,
      max_players: 10,
      start_time: "2026-12-20T18:00:00.000Z",
      schedule_type: "single_elimination",
      status: "open",
      is_third_place: true,
    });

    for (let i = 1; i <= 10; i++) {
      await mockRepository.joinTournament(
        tourney.id,
        `p-${String(i).padStart(2, "0")}`
      );
    }

    const teams = await mockRepository.generateTournamentTeams(tourney.id);
    expect(teams).toHaveLength(5);

    // Swap players before locking
    const swapped = await mockRepository.swapTeamPlayers(
      tourney.id,
      teams[0].id,
      teams[0].members[0].id,
      teams[1].id,
      teams[1].members[0].id
    );
    expect(
      swapped[0].members.some((m) => m.id === teams[1].members[0].id)
    ).toBe(true);

    // Lock teams & generate 5-team bracket (7 main + 1 3rd place = 8)
    await mockRepository.lockTournamentTeams(tourney.id);
    const matches = await mockRepository.generateTournamentSchedule(tourney.id);
    expect(matches).toHaveLength(8);

    // Cannot change teams after schedule exists
    await expect(
      mockRepository.generateTournamentTeams(tourney.id)
    ).rejects.toThrow();

    // Complete Round 1 non-bye match (seed 4 vs seed 5)
    const r1Real = matches.find(
      (m) => m.round === 1 && m.status === "scheduled"
    )!;
    let updated = await mockRepository.updateMatchScore(r1Real.id, 6, 3, true);

    // Complete Semi-finals
    const sfMatches = updated.filter(
      (m) => m.round === 2 && !m.is_third_place
    );
    expect(sfMatches.every((m) => m.team_a && m.team_b)).toBe(true);

    updated = await mockRepository.updateMatchScore(sfMatches[0].id, 5, 2, true);
    updated = await mockRepository.updateMatchScore(sfMatches[1].id, 4, 7, true);

    const finalMatch = updated.find((m) => m.round === 3 && !m.is_third_place)!;
    expect(finalMatch.team_a).toBe(sfMatches[0].team_a);
    expect(finalMatch.team_b).toBe(sfMatches[1].team_b);

    // Complete Final -> tournament automatically becomes finished
    await mockRepository.updateMatchScore(finalMatch.id, 8, 5, true);
    const finished = await mockRepository.getTournamentById(tourney.id);
    expect(finished?.status).toBe("finished");
  });

  it("updates round-robin standings and logs both KDR and Region admin edits", async () => {
    const liveMatches = await mockRepository.getMatches("t-live");
    const liveMatch = liveMatches.find((m) => m.status === "live")!;
    await mockRepository.updateMatchScore(liveMatch.id, 6, 2, true);

    const teams = await mockRepository.getTeams("t-live");
    const updatedMatches = await mockRepository.getMatches("t-live");
    const standings = computeRoundRobinStandings(teams, updatedMatches, true);
    expect(standings[0].points).toBeGreaterThanOrEqual(3);

    const { profile, changes } = await mockRepository.updateProfileByAdmin(
      "p-08",
      { kdr: 3.45, region: "reg1" },
      "p-admin"
    );
    expect(profile.kdr).toBe(3.45);
    expect(profile.region).toBe("reg1");
    expect(changes).toHaveLength(2);

    const history = await mockRepository.getKdrHistory("p-08");
    expect(history[0].player_id).toBe("p-08");
  });
});
