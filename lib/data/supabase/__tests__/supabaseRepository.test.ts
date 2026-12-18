import { describe, expect, it, vi, beforeEach } from "vitest";
import {
  mapKdrChangeRow,
  mapMatchRow,
  mapProfileRow,
  mapPublicPlayerRow,
  mapTournamentRow,
  translateDbError,
} from "../mappers";
import { normalizeSupabaseUrl } from "@/lib/supabase/url";

// Mock browser client for repository API contract tests
const rpcMock = vi.fn();
const fromMock = vi.fn();
const storageUploadMock = vi.fn();
const storageGetPublicUrlMock = vi.fn();
const storageCreateSignedUrlMock = vi.fn();
const authSignUpMock = vi.fn();
const authSignInMock = vi.fn();
const authSignOutMock = vi.fn();
const authGetUserMock = vi.fn();

vi.mock("@/lib/supabase/client", () => ({
  createSupabaseBrowserClient: () => ({
    rpc: rpcMock,
    from: fromMock,
    auth: {
      signUp: authSignUpMock,
      signInWithPassword: authSignInMock,
      signOut: authSignOutMock,
      getUser: authGetUserMock,
    },
    storage: {
      from: () => ({
        upload: storageUploadMock,
        getPublicUrl: storageGetPublicUrlMock,
        createSignedUrl: storageCreateSignedUrlMock,
      }),
    },
  }),
}));

import { supabaseRepository } from "../supabaseRepository";

describe("Supabase URL normalizer & mappers", () => {
  it("strips /rest/v1/ and trailing paths from NEXT_PUBLIC_SUPABASE_URL", () => {
    expect(normalizeSupabaseUrl("https://abcxyz.supabase.co/rest/v1/")).toBe(
      "https://abcxyz.supabase.co"
    );
    expect(normalizeSupabaseUrl("https://abcxyz.supabase.co/")).toBe(
      "https://abcxyz.supabase.co"
    );
    expect(normalizeSupabaseUrl("https://abcxyz.supabase.co")).toBe(
      "https://abcxyz.supabase.co"
    );
  });

  it("maps DB rows accurately including ign, is_suspended, description, and has_third_place", () => {
    const prof = mapProfileRow({
      id: "u-1",
      ign: "TurboKart",
      discord_username: "disc",
      skid: "SK-1",
      kdr: "3.25",
      region: "reg1",
      kdr_verified: true,
      is_suspended: false,
      screenshot_path: "u-1/stats.png",
      role: "player",
      created_at: "2026-12-14T00:00:00Z",
    });
    expect(prof.ign).toBe("TurboKart");
    expect(prof.kdr).toBe(3.25);
    expect(prof.is_suspended).toBe(false);
    expect(prof.screenshot_url).toBe("u-1/stats.png");

    const pub = mapPublicPlayerRow({
      id: "u-1",
      ign: "TurboKart",
      kdr: "3.25",
      kdr_verified: true,
      region: "reg1",
      role: "player",
    });
    expect(pub).toEqual({
      id: "u-1",
      ign: "TurboKart",
      kdr: 3.25,
      kdr_verified: true,
      region: "reg1",
      role: "player",
    });

    const tourney = mapTournamentRow({
      id: "t-1",
      title: "Cup",
      description: "Winner takes all",
      format: "ctf",
      team_size: 6,
      max_players: 12,
      region: "reg1",
      thumbnail_url: null,
      start_time: "2026-12-20T00:00:00Z",
      status: "open",
      schedule_type: "single_elimination",
      has_third_place: true,
    });
    expect(tourney.is_third_place).toBe(true);
    expect(tourney.description).toBe("Winner takes all");
    expect(tourney.region).toBe("reg1");
    expect(tourney.thumbnail_url).toBeNull();

    const dataUriTourney = mapTournamentRow({
      id: "t-2",
      title: "Mock Cup",
      description: null,
      format: "2v2",
      team_size: 2,
      max_players: 8,
      region: "all",
      thumbnail_url: "data:image/webp;base64,AAAA",
      start_time: "2026-12-20T00:00:00Z",
      status: "open",
      schedule_type: "round_robin",
      has_third_place: false,
    });
    expect(dataUriTourney.thumbnail_url).toBe("data:image/webp;base64,AAAA");

    const kdr = mapKdrChangeRow({
      id: 42,
      player_id: "u-1",
      old_kdr: "2.10",
      new_kdr: "3.25",
      changed_by: "adm-1",
      changed_at: "2026-12-14T00:00:00Z",
    });
    expect(kdr.id).toBe("42");
    expect(kdr.new_kdr).toBe(3.25);

    const match = mapMatchRow({
      id: "m-1",
      tournament_id: "t-1",
      round: 1,
      match_number: 1,
      team_a: "tm-1",
      team_b: null,
      score_a: null,
      score_b: null,
      winner: "tm-1",
      status: "completed",
      is_bye: true,
      is_third_place: false,
      next_match_id: "m-2",
      next_slot: "a",
      scheduled_at: null,
    });
    expect(match.is_bye).toBe(true);
    expect(match.next_match_id).toBe("m-2");
  });

  it("translates database RPC & trigger errors to friendly UI messages", () => {
    expect(translateDbError({ message: "Tournament full" }).message).toBe(
      "This tournament is already full."
    );
    expect(translateDbError({ message: "Registration closed" }).message).toBe(
      "Registration for this tournament is closed."
    );
    expect(
      translateDbError({ message: "This tournament is for another region" }).message
    ).toBe("This tournament is for another region.");
    expect(translateDbError({ message: "Teams are locked" }).message).toBe(
      "Cannot leave after teams have been locked."
    );
    expect(
      translateDbError({ message: "Your KDR must be verified by an admin before you can join" }).message
    ).toBe("Your KDR must be verified by an admin before you can join.");
    expect(
      translateDbError({ message: "Your account is suspended" }).message
    ).toBe("Your account is suspended. Contact an admin on Discord.");
    expect(
      translateDbError({ code: "23505", message: "duplicate key value violates unique constraint registrations_pkey" }).message
    ).toBe("You already joined this tournament.");
    expect(
      translateDbError({
        message: "Next-round match already has a result; cannot change this one",
      }).message
    ).toBe("Next-round match already has a result; cannot change this one");
  });
});

describe("supabaseRepository API logic", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("calls join_tournament / leave_tournament RPCs and translates errors", async () => {
    rpcMock.mockResolvedValueOnce({
      error: { message: "This tournament is for another region" },
    });
    await expect(
      supabaseRepository.joinTournament("t-1", "p-1")
    ).rejects.toThrow("This tournament is for another region.");
    expect(rpcMock).toHaveBeenCalledWith("join_tournament", { t_id: "t-1" });

    rpcMock.mockResolvedValueOnce({ error: null });
    await supabaseRepository.leaveTournament("t-1", "p-1");
    expect(rpcMock).toHaveBeenCalledWith("leave_tournament", { t_id: "t-1" });
  });

  it("reads leaderboard/public roster from public_players view, never profiles", async () => {
    const orderMock = vi.fn().mockResolvedValue({
      data: [
        {
          id: "u-1",
          ign: "ProKart",
          kdr: 4.5,
          kdr_verified: true,
          region: "reg2",
          role: "player",
        },
      ],
      error: null,
    });
    const selectMock = vi.fn().mockReturnValue({ order: orderMock });
    fromMock.mockReturnValue({ select: selectMock });

    const list = await supabaseRepository.getPublicPlayers();
    expect(fromMock).toHaveBeenCalledWith("public_players");
    expect(list).toHaveLength(1);
    expect(list[0].ign).toBe("ProKart");
  });

  it("updates only score_a, score_b, winner, status on match score save (lets triggers handle next slot & status)", async () => {
    const matchRow = {
      id: "m-1",
      tournament_id: "t-1",
      round: 1,
      match_number: 1,
      team_a: "tm-a",
      team_b: "tm-b",
      score_a: null,
      score_b: null,
      winner: null,
      status: "scheduled",
      is_bye: false,
      is_third_place: false,
      next_match_id: "m-2",
      next_slot: "a",
      scheduled_at: "2026-12-14T18:00:00Z",
    };

    const tournamentRow = {
      id: "t-1",
      title: "Knockout",
      format: "2v2",
      team_size: 2,
      max_players: 8,
      region: "all",
      thumbnail_url: null,
      start_time: "2026-12-14T18:00:00Z",
      status: "teams_locked",
      schedule_type: "single_elimination",
      has_third_place: false,
    };

    const updateMatchEq = vi.fn().mockResolvedValue({ error: null });
    const updateMatchFn = vi.fn().mockReturnValue({ eq: updateMatchEq });

    fromMock.mockImplementation((table: string) => {
      if (table === "matches") {
        return {
          select: () => ({
            eq: () => ({
              single: () => Promise.resolve({ data: matchRow, error: null }),
              order: () => ({
                order: () =>
                  Promise.resolve({
                    data: [{ ...matchRow, score_a: 5, score_b: 2, winner: "tm-a", status: "completed" }],
                    error: null,
                  }),
              }),
            }),
          }),
          update: updateMatchFn,
        };
      }
      if (table === "tournaments") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: () =>
                Promise.resolve({ data: tournamentRow, error: null }),
            }),
          }),
        };
      }
      return {};
    });

    // Ties rejected in knockout
    await expect(
      supabaseRepository.updateMatchScore("m-1", 3, 3, true)
    ).rejects.toThrow(/Ties/i);
    expect(updateMatchFn).not.toHaveBeenCalled();

    // Valid score updates only score_a, score_b, winner, status
    const refreshed = await supabaseRepository.updateMatchScore("m-1", 5, 2, true);
    expect(updateMatchFn).toHaveBeenCalledWith({
      score_a: 5,
      score_b: 2,
      winner: "tm-a",
      status: "completed",
    });
    expect(refreshed[0].winner).toBe("tm-a");
  });
});
