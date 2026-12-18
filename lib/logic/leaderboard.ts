import type { PublicPlayerInfo, TournamentRegion, UserRole } from "@/lib/types";

export interface LeaderboardFilterOptions {
  includeUnverified: boolean;
  regionFilter: TournamentRegion;
  search: string;
}

export interface LeaderboardGroup {
  role: UserRole;
  players: PublicPlayerInfo[];
}

function compareByKdrThenIgn(a: PublicPlayerInfo, b: PublicPlayerInfo): number {
  if (b.kdr !== a.kdr) {
    return b.kdr - a.kdr;
  }
  return a.ign.localeCompare(b.ign, undefined, { sensitivity: "base" });
}

/**
 * Groups public_players into Superadmin -> Admin -> Player,
 * applying region and IGN search to all groups and `includeUnverified`
 * strictly to the Players group (staff are always shown).
 */
export function groupAndSortLeaderboard(
  players: PublicPlayerInfo[],
  options: LeaderboardFilterOptions
): LeaderboardGroup[] {
  const q = options.search.trim().toLowerCase();

  const matchesSharedFilters = (p: PublicPlayerInfo) => {
    if (options.regionFilter !== "all" && p.region !== options.regionFilter) {
      return false;
    }
    if (q && !p.ign.toLowerCase().includes(q)) {
      return false;
    }
    return true;
  };

  const superadmins = players
    .filter((p) => p.role === "superuser" && matchesSharedFilters(p))
    .sort(compareByKdrThenIgn);

  const admins = players
    .filter((p) => p.role === "admin" && matchesSharedFilters(p))
    .sort(compareByKdrThenIgn);

  const regularPlayers = players
    .filter((p) => {
      const role = p.role ?? "player";
      if (role !== "player") return false;
      if (!options.includeUnverified && !p.kdr_verified) return false;
      return matchesSharedFilters(p);
    })
    .sort(compareByKdrThenIgn);

  const groups: LeaderboardGroup[] = [];
  if (superadmins.length > 0) {
    groups.push({ role: "superuser", players: superadmins });
  }
  if (admins.length > 0) {
    groups.push({ role: "admin", players: admins });
  }
  if (regularPlayers.length > 0) {
    groups.push({ role: "player", players: regularPlayers });
  }
  return groups;
}
