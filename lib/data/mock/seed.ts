import {
  generateRoundRobinSchedule,
  generateSingleEliminationSchedule,
  generateTeams,
} from "@/lib/logic";
import type {
  AuthCredentials,
  KdrChange,
  Match,
  Profile,
  Region,
  Registration,
  Team,
  TeamMember,
  Tournament,
} from "@/lib/types";

export interface MockDatabaseState {
  profiles: Profile[];
  credentials: AuthCredentials[];
  kdrChanges: KdrChange[];
  tournaments: Tournament[];
  registrations: Registration[];
  teams: Team[];
  teamMembers: TeamMember[];
  matches: Match[];
}

export function createStatsScreenshotSvg(skid: string, kdr: number): string {
  const kills = Math.round(kdr * 420);
  const deaths = Math.max(50, Math.round(kills / Math.max(0.25, kdr)));
  const wins = Math.round(kills * 0.14);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360" viewBox="0 0 640 360">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#0b1026"/>
      <stop offset="100%" stop-color="#1a103d"/>
    </linearGradient>
    <linearGradient id="accent" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#8b5cf6"/>
      <stop offset="100%" stop-color="#06b6d4"/>
    </linearGradient>
  </defs>
  <rect width="640" height="360" rx="16" fill="url(#bg)"/>
  <rect x="20" y="20" width="600" height="320" rx="12" fill="#0f172a" stroke="#334155" stroke-width="2"/>
  <rect x="20" y="20" width="600" height="56" rx="12" fill="#1e1b4b"/>
  <text x="44" y="55" fill="#f8fafc" font-family="system-ui, sans-serif" font-size="20" font-weight="700">SMASH KARTS // CAREER STATS</text>
  <rect x="470" y="34" width="130" height="28" rx="14" fill="url(#accent)"/>
  <text x="535" y="53" text-anchor="middle" fill="#ffffff" font-family="monospace" font-size="13" font-weight="700">${skid}</text>
  <rect x="44" y="102" width="170" height="104" rx="10" fill="#1e293b" stroke="#06b6d4" stroke-width="1.5"/>
  <text x="60" y="132" fill="#94a3b8" font-family="system-ui, sans-serif" font-size="13">OVERALL KDR</text>
  <text x="60" y="182" fill="#22d3ee" font-family="monospace" font-size="40" font-weight="800">${kdr.toFixed(2)}</text>
  <rect x="234" y="102" width="170" height="104" rx="10" fill="#1e293b"/>
  <text x="250" y="132" fill="#94a3b8" font-family="system-ui, sans-serif" font-size="13">TOTAL KILLS</text>
  <text x="250" y="182" fill="#f8fafc" font-family="monospace" font-size="34" font-weight="700">${kills}</text>
  <rect x="424" y="102" width="172" height="104" rx="10" fill="#1e293b"/>
  <text x="440" y="132" fill="#94a3b8" font-family="system-ui, sans-serif" font-size="13">DEATHS</text>
  <text x="440" y="182" fill="#f8fafc" font-family="monospace" font-size="34" font-weight="700">${deaths}</text>
  <rect x="44" y="226" width="552" height="86" rx="10" fill="#1e293b"/>
  <text x="64" y="260" fill="#94a3b8" font-family="system-ui, sans-serif" font-size="13">ARENA WINS</text>
  <text x="64" y="292" fill="#f97316" font-family="monospace" font-size="26" font-weight="700">${wins} VICTORIES</text>
  <text x="576" y="286" text-anchor="end" fill="#64748b" font-family="monospace" font-size="12">CAPTURED FOR SK TOUR MAPPER</text>
</svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

const RAW_PLAYERS: Array<{
  id: string;
  ign: string;
  discord: string;
  skid: string;
  kdr: number;
  verified: boolean;
  region: Region;
}> = [
  { id: "p-01", ign: "Vortex", discord: "vortex_gg", skid: "SK-VORTEX-01", kdr: 6.0, verified: true, region: "reg1" },
  { id: "p-02", ign: "NeonDrift", discord: "neondrift#102", skid: "SK-DRIFT-02", kdr: 5.42, verified: true, region: "reg2" },
  { id: "p-03", ign: "ApexRocket", discord: "apex_rocket", skid: "SK-APEX-03", kdr: 4.85, verified: true, region: "reg1" },
  { id: "p-04", ign: "CyberKart", discord: "cyber_kart", skid: "SK-CYBER-04", kdr: 4.3, verified: true, region: "reg2" },
  { id: "p-05", ign: "NovaBlast", discord: "nova_blast", skid: "SK-NOVA-05", kdr: 3.95, verified: true, region: "reg1" },
  { id: "p-06", ign: "PhantomTire", discord: "phantom_tire", skid: "SK-PHANTOM-06", kdr: 3.6, verified: false, region: "reg2" },
  { id: "p-07", ign: "BlazeKart", discord: "blaze_kart", skid: "SK-BLAZE-07", kdr: 3.25, verified: true, region: "reg1" },
  { id: "p-08", ign: "NitroFox", discord: "nitro_fox", skid: "SK-NITRO-08", kdr: 2.9, verified: true, region: "reg2" },
  { id: "p-09", ign: "PixelNuke", discord: "pixel_nuke", skid: "SK-PIXEL-09", kdr: 2.74, verified: false, region: "reg1" },
  { id: "p-10", ign: "VoltRacer", discord: "volt_racer", skid: "SK-VOLT-10", kdr: 2.55, verified: true, region: "reg2" },
  { id: "p-11", ign: "SonicMine", discord: "sonic_mine", skid: "SK-SONIC-11", kdr: 2.38, verified: true, region: "reg1" },
  { id: "p-12", ign: "OrbitSpike", discord: "orbit_spike", skid: "SK-ORBIT-12", kdr: 2.15, verified: false, region: "reg2" },
  { id: "p-13", ign: "EchoTurbo", discord: "echo_turbo", skid: "SK-ECHO-13", kdr: 1.95, verified: true, region: "reg1" },
  { id: "p-14", ign: "BlitzShield", discord: "blitz_shield", skid: "SK-BLITZ-14", kdr: 1.82, verified: true, region: "reg2" },
  { id: "p-15", ign: "DriftKing", discord: "drift_king99", skid: "SK-DKING-15", kdr: 1.68, verified: false, region: "reg1" },
  { id: "p-16", ign: "ChromaWheel", discord: "chroma_wheel", skid: "SK-CHROMA-16", kdr: 1.54, verified: true, region: "reg2" },
  { id: "p-17", ign: "PulseCannon", discord: "pulse_cannon", skid: "SK-PULSE-17", kdr: 1.4, verified: true, region: "reg1" },
  { id: "p-18", ign: "HyperSpark", discord: "hyper_spark", skid: "SK-HYPER-18", kdr: 1.28, verified: false, region: "reg2" },
  { id: "p-19", ign: "FrostBumper", discord: "frost_bumper", skid: "SK-FROST-19", kdr: 1.15, verified: true, region: "reg1" },
  { id: "p-20", ign: "CobaltShell", discord: "cobalt_shell", skid: "SK-COBALT-20", kdr: 0.98, verified: true, region: "reg2" },
  { id: "p-21", ign: "KryptonAxl", discord: "krypton_axl", skid: "SK-KRYPT-21", kdr: 0.85, verified: false, region: "reg1" },
  { id: "p-22", ign: "MeteorDash", discord: "meteor_dash", skid: "SK-METEOR-22", kdr: 0.72, verified: true, region: "reg2" },
  { id: "p-23", ign: "RustyBolt", discord: "rusty_bolt", skid: "SK-RUSTY-23", kdr: 0.56, verified: false, region: "reg1" },
  { id: "p-24", ign: "BumperBuddy", discord: "bumper_buddy", skid: "SK-BUMPER-24", kdr: 0.4, verified: false, region: "reg2" },
];

export function createSeedData(): MockDatabaseState {
  const baseDate = "2026-12-01T10:00:00.000Z";

  const playerProfiles: Profile[] = RAW_PLAYERS.map((p, idx) => ({
    id: p.id,
    ign: p.ign,
    discord_username: p.discord,
    skid: p.skid,
    kdr: p.kdr,
    kdr_verified: p.verified,
    is_suspended: false,
    screenshot_url: createStatsScreenshotSvg(p.skid, p.kdr),
    region: p.region,
    role: "player",
    created_at: new Date(
      Date.parse(baseDate) + idx * 3600_000
    ).toISOString(),
  }));

  const staffProfiles: Profile[] = [
    {
      id: "p-admin",
      ign: "MarshalAdmin",
      discord_username: "marshal_admin",
      skid: "SK-MARSHAL-99",
      kdr: 2.45,
      kdr_verified: true,
      is_suspended: false,
      screenshot_url: createStatsScreenshotSvg("SK-MARSHAL-99", 2.45),
      region: "reg1",
      role: "admin",
      created_at: "2026-11-28T09:00:00.000Z",
    },
    {
      id: "p-super",
      ign: "ArenaDirector",
      discord_username: "arena_director",
      skid: "SK-DIRECTOR-00",
      kdr: 4.1,
      kdr_verified: true,
      is_suspended: false,
      screenshot_url: createStatsScreenshotSvg("SK-DIRECTOR-00", 4.1),
      region: "reg2",
      role: "superuser",
      created_at: "2026-11-25T09:00:00.000Z",
    },
  ];

  const profiles: Profile[] = [...playerProfiles, ...staffProfiles];

  const credentials: AuthCredentials[] = [
    {
      profile_id: "p-07",
      email: "player@sktourmapper.gg",
      password: "password123",
    },
    {
      profile_id: "p-admin",
      email: "admin@sktourmapper.gg",
      password: "password123",
    },
    {
      profile_id: "p-super",
      email: "super@sktourmapper.gg",
      password: "password123",
    },
  ];

  const kdrChanges: KdrChange[] = [
    {
      id: "kc-1",
      player_id: "p-01",
      old_kdr: 5.8,
      new_kdr: 6.0,
      change_type: "kdr",
      changed_by: "p-admin",
      changed_at: "2026-12-09T14:20:00.000Z",
    },
    {
      id: "kc-2",
      player_id: "p-07",
      old_kdr: 3.1,
      new_kdr: 3.25,
      change_type: "kdr",
      changed_by: "p-admin",
      changed_at: "2026-12-10T18:05:00.000Z",
    },
    {
      id: "kc-3",
      player_id: "p-04",
      old_kdr: 4.45,
      new_kdr: 4.3,
      change_type: "kdr",
      changed_by: "p-super",
      changed_at: "2026-12-11T11:30:00.000Z",
    },
  ];

  const tournaments: Tournament[] = [
    {
      id: "t-open",
      title: "Neon Drift 2v2 Open",
      description:
        "Weekly 2v2 round-robin clash. Verified players only — teams are snake-drafted by KDR 15 minutes before start.",
      format: "2v2",
      team_size: 2,
      max_players: 16,
      start_time: "2026-12-18T19:00:00.000Z",
      status: "open",
      schedule_type: "round_robin",
      region: "all",
      thumbnail_url: null,
      is_third_place: false,
    },
    {
      id: "t-full",
      title: "Apex Flag Rush 3v3",
      description:
        "High-tempo 3v3 single-elimination knockout cup. Top seeds earn Round 1 byes when brackets expand.",
      format: "3v3",
      team_size: 3,
      max_players: 12,
      start_time: "2026-12-16T20:00:00.000Z",
      status: "full",
      schedule_type: "single_elimination",
      region: "all",
      thumbnail_url: null,
      is_third_place: false,
    },
    {
      id: "t-live",
      title: "Turbo Showdown CTF",
      description:
        "Capture the Flag league night. Scores reflect total flag captures per match.",
      format: "ctf",
      team_size: 3,
      max_players: 12,
      start_time: "2026-12-13T18:00:00.000Z",
      status: "live",
      schedule_type: "round_robin",
      region: "all",
      thumbnail_url: null,
      is_third_place: false,
    },
    {
      id: "t-finished",
      title: "Midnight Duel 1v1 Championship",
      description:
        "1v1 solo seeded knockout championship with a third-place consolation match.",
      format: "1v1",
      team_size: 1,
      max_players: 8,
      start_time: "2026-12-10T21:00:00.000Z",
      status: "finished",
      schedule_type: "single_elimination",
      region: "all",
      thumbnail_url: null,
      is_third_place: true,
    },
    {
      id: "t-eu-open",
      title: "Euro-NA Rocket Cup 2v2",
      description:
        "Region 2 exclusive tournament for EU & US servers. Low ping lobbies guaranteed.",
      format: "2v2",
      team_size: 2,
      max_players: 8,
      start_time: "2026-12-21T19:00:00.000Z",
      status: "open",
      schedule_type: "single_elimination",
      region: "reg2",
      thumbnail_url: null,
      is_third_place: false,
    },
  ];

  const registrations: Registration[] = [];
  const addReg = (tournamentId: string, playerIds: string[], baseIso: string) => {
    playerIds.forEach((pid, i) => {
      registrations.push({
        tournament_id: tournamentId,
        player_id: pid,
        joined_at: new Date(Date.parse(baseIso) + i * 600_000).toISOString(),
      });
    });
  };

  // t-open: 12 of 16 seats filled (p-07 left free to join!)
  addReg(
    "t-open",
    [
      "p-01",
      "p-02",
      "p-03",
      "p-04",
      "p-05",
      "p-06",
      "p-08",
      "p-09",
      "p-10",
      "p-11",
      "p-12",
      "p-13",
    ],
    "2026-12-12T12:00:00.000Z"
  );

  // t-full: 12 of 12 seats filled (includes p-07 so player can test leaving to reopen)
  addReg(
    "t-full",
    [
      "p-01",
      "p-02",
      "p-03",
      "p-04",
      "p-05",
      "p-06",
      "p-07",
      "p-08",
      "p-09",
      "p-10",
      "p-11",
      "p-12",
    ],
    "2026-12-11T15:00:00.000Z"
  );

  // t-eu-open: 4 reg2 players joined out of 8
  addReg(
    "t-eu-open",
    ["p-02", "p-04", "p-08", "p-10"],
    "2026-12-13T14:00:00.000Z"
  );

  // t-live: 12 players (includes p-07)
  const livePlayerIds = [
    "p-01",
    "p-02",
    "p-03",
    "p-04",
    "p-05",
    "p-06",
    "p-07",
    "p-08",
    "p-09",
    "p-10",
    "p-11",
    "p-12",
  ];
  addReg("t-live", livePlayerIds, "2026-12-10T10:00:00.000Z");

  // t-finished: 8 players (includes p-07)
  const finishedPlayerIds = [
    "p-01",
    "p-02",
    "p-03",
    "p-04",
    "p-05",
    "p-06",
    "p-07",
    "p-08",
  ];
  addReg("t-finished", finishedPlayerIds, "2026-12-08T10:00:00.000Z");

  const teams: Team[] = [];
  const teamMembers: TeamMember[] = [];
  const matches: Match[] = [];

  // Build teams & live schedule for t-live
  const livePlayers = profiles.filter((p) => livePlayerIds.includes(p.id));
  const generatedLiveTeams = generateTeams(livePlayers, 3);
  const liveTeamEntities: Team[] = generatedLiveTeams.map((gt, idx) => {
    const teamId = `team-live-${idx + 1}`;
    gt.players.forEach((pl) => {
      teamMembers.push({ team_id: teamId, player_id: pl.id });
    });
    const entity: Team = {
      id: teamId,
      tournament_id: "t-live",
      name: gt.name,
      avg_kdr: gt.avg_kdr,
    };
    teams.push(entity);
    return entity;
  });

  const liveSchedule = generateRoundRobinSchedule(
    liveTeamEntities,
    "2026-12-13T18:00:00.000Z",
    20,
    "t-live"
  );
  liveSchedule.forEach((gm, idx) => {
    const match: Match = {
      tournament_id: "t-live",
      ...gm,
    };
    if (gm.round === 1) {
      match.status = "completed";
      match.score_a = idx % 2 === 0 ? 5 : 2;
      match.score_b = idx % 2 === 0 ? 3 : 4;
      match.winner = match.score_a > match.score_b ? match.team_a : match.team_b;
    } else if (gm.round === 2) {
      match.status = "live";
      match.score_a = idx === 2 ? 2 : 1;
      match.score_b = idx === 2 ? 1 : 1;
    }
    matches.push(match);
  });

  // Build 1v1 seeds & completed single-elimination bracket for t-finished
  const finPlayers = profiles.filter((p) => finishedPlayerIds.includes(p.id));
  const generatedFinSeeds = generateTeams(finPlayers, 1);
  const finTeamEntities: Team[] = generatedFinSeeds.map((gt, idx) => {
    const teamId = `team-fin-${idx + 1}`;
    gt.players.forEach((pl) => {
      teamMembers.push({ team_id: teamId, player_id: pl.id });
    });
    const entity: Team = {
      id: teamId,
      tournament_id: "t-finished",
      name: gt.name,
      avg_kdr: gt.avg_kdr,
    };
    teams.push(entity);
    return entity;
  });

  const finSchedule = generateSingleEliminationSchedule(
    finTeamEntities,
    "2026-12-10T21:00:00.000Z",
    { tournamentId: "t-finished", isThirdPlace: true }
  );
  const finMatches: Match[] = finSchedule.map((gm) => ({
    tournament_id: "t-finished",
    ...gm,
  }));

  // Complete QF (4 matches: indices 0..3)
  const qfScores: Array<[number, number]> = [
    [10, 4],
    [10, 8],
    [10, 5],
    [10, 7],
  ];
  for (let i = 0; i < 4; i++) {
    const m = finMatches[i];
    const [sa, sb] = qfScores[i];
    m.score_a = sa;
    m.score_b = sb;
    m.winner = sa > sb ? m.team_a : m.team_b;
    m.status = "completed";
    const sfIdx = 4 + Math.floor(i / 2);
    if (i % 2 === 0) finMatches[sfIdx].team_a = m.winner;
    else finMatches[sfIdx].team_b = m.winner;
  }

  // Complete SF (2 matches: indices 4..5) -> feeds Final (index 6) and 3rd place (index 7)
  const sfScores: Array<[number, number]> = [
    [10, 6],
    [8, 10],
  ];
  for (let i = 0; i < 2; i++) {
    const m = finMatches[4 + i];
    const [sa, sb] = sfScores[i];
    m.score_a = sa;
    m.score_b = sb;
    m.winner = sa > sb ? m.team_a : m.team_b;
    const loser = sa > sb ? m.team_b : m.team_a;
    m.status = "completed";
    if (i === 0) {
      finMatches[6].team_a = m.winner;
      finMatches[7].team_a = loser;
    } else {
      finMatches[6].team_b = m.winner;
      finMatches[7].team_b = loser;
    }
  }

  // Complete Final (index 6) & Third-Place Match (index 7)
  const finalMatch = finMatches[6];
  finalMatch.score_a = 10;
  finalMatch.score_b = 9;
  finalMatch.winner = finalMatch.team_a;
  finalMatch.status = "completed";

  const thirdPlaceMatch = finMatches[7];
  thirdPlaceMatch.score_a = 10;
  thirdPlaceMatch.score_b = 7;
  thirdPlaceMatch.winner = thirdPlaceMatch.team_a;
  thirdPlaceMatch.status = "completed";

  matches.push(...finMatches);

  return {
    profiles,
    credentials,
    kdrChanges,
    tournaments,
    registrations,
    teams,
    teamMembers,
    matches,
  };
}
