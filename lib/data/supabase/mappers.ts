import { normalizeSupabaseUrl } from "@/lib/supabase/url";
import type {
  KdrChange,
  Match,
  MatchStatus,
  Profile,
  PublicPlayerInfo,
  Region,
  Registration,
  ScheduleType,
  Team,
  Tournament,
  TournamentFormat,
  TournamentRegion,
  TournamentStatus,
  UserRole,
} from "@/lib/types";

export interface DbProfileRow {
  id: string;
  ign: string;
  discord_username: string;
  skid: string;
  kdr: number | string;
  region: Region;
  kdr_verified: boolean;
  is_suspended: boolean;
  screenshot_path: string | null;
  role: UserRole;
  created_at: string;
}

export interface DbPublicPlayerRow {
  id: string;
  ign: string;
  kdr: number | string;
  kdr_verified: boolean;
  region: Region;
  role: UserRole;
}

export interface DbKdrChangeRow {
  id: number | string;
  player_id: string;
  old_kdr: number | string;
  new_kdr: number | string;
  changed_by: string | null;
  changed_at: string;
}

export interface DbTournamentRow {
  id: string;
  title: string;
  description: string | null;
  format: TournamentFormat;
  team_size: number;
  max_players: number;
  region: TournamentRegion;
  thumbnail_url: string | null;
  start_time: string;
  status: TournamentStatus;
  schedule_type: ScheduleType;
  has_third_place: boolean;
  created_at?: string;
}

export interface DbRegistrationRow {
  tournament_id: string;
  player_id: string;
  joined_at: string;
}

export interface DbTeamRow {
  id: string;
  tournament_id: string;
  name: string;
  avg_kdr: number | string | null;
  seed: number | null;
}

export interface DbMatchRow {
  id: string;
  tournament_id: string;
  round: number;
  match_number: number;
  team_a: string | null;
  team_b: string | null;
  score_a: number | null;
  score_b: number | null;
  winner: string | null;
  status: MatchStatus;
  is_bye: boolean;
  is_third_place: boolean;
  next_match_id: string | null;
  next_slot: "a" | "b" | null;
  scheduled_at: string | null;
}

export function mapProfileRow(row: DbProfileRow): Profile {
  return {
    id: row.id,
    ign: row.ign || row.discord_username,
    discord_username: row.discord_username,
    skid: row.skid,
    kdr: Number(row.kdr),
    kdr_verified: Boolean(row.kdr_verified),
    is_suspended: Boolean(row.is_suspended),
    screenshot_url: row.screenshot_path ?? "",
    region: row.region,
    role: row.role,
    created_at: row.created_at,
  };
}

export function mapPublicPlayerRow(row: DbPublicPlayerRow): PublicPlayerInfo {
  return {
    id: row.id,
    ign: row.ign,
    kdr: Number(row.kdr),
    kdr_verified: Boolean(row.kdr_verified),
    region: row.region,
    role: row.role,
  };
}

export function mapKdrChangeRow(row: DbKdrChangeRow): KdrChange {
  return {
    id: String(row.id),
    player_id: row.player_id,
    old_kdr: Number(row.old_kdr),
    new_kdr: Number(row.new_kdr),
    change_type: "kdr",
    changed_by: row.changed_by ?? "system",
    changed_at: row.changed_at,
  };
}

function resolveTournamentThumbnailUrl(
  raw: string | null | undefined
): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (
    trimmed.startsWith("data:") ||
    trimmed.startsWith("http://") ||
    trimmed.startsWith("https://") ||
    trimmed.startsWith("/")
  ) {
    return trimmed;
  }
  const baseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  if (!baseUrl) return trimmed;
  const cleanPath = trimmed.replace(/^tournament-thumbnails\//, "");
  return `${normalizeSupabaseUrl(baseUrl)}/storage/v1/object/public/tournament-thumbnails/${cleanPath}`;
}

export function mapTournamentRow(row: DbTournamentRow): Tournament {
  return {
    id: row.id,
    title: row.title,
    description: row.description ?? null,
    format: row.format,
    team_size: Number(row.team_size),
    max_players: Number(row.max_players),
    start_time: row.start_time,
    status: row.status,
    schedule_type: row.schedule_type,
    region: row.region ?? "all",
    thumbnail_url: resolveTournamentThumbnailUrl(row.thumbnail_url),
    is_third_place: Boolean(row.has_third_place),
  };
}

export function mapRegistrationRow(row: DbRegistrationRow): Registration {
  return {
    tournament_id: row.tournament_id,
    player_id: row.player_id,
    joined_at: row.joined_at,
  };
}

export function mapTeamRow(row: DbTeamRow): Team {
  return {
    id: row.id,
    tournament_id: row.tournament_id,
    name: row.name,
    avg_kdr: Number(row.avg_kdr ?? 0),
    seed: row.seed,
  };
}

export function mapMatchRow(row: DbMatchRow): Match {
  return {
    id: row.id,
    tournament_id: row.tournament_id,
    round: row.round,
    match_number: row.match_number,
    team_a: row.team_a,
    team_b: row.team_b,
    score_a: row.score_a,
    score_b: row.score_b,
    winner: row.winner,
    next_match_id: row.next_match_id,
    next_slot: row.next_slot,
    is_bye: Boolean(row.is_bye),
    is_third_place: Boolean(row.is_third_place),
    status: row.status,
    scheduled_at: row.scheduled_at ?? new Date().toISOString(),
  };
}

export function translateDbError(
  error: { message?: string; code?: string; status?: number } | null | undefined,
  fallback = "Database request failed."
): Error {
  const msg = error?.message ?? fallback;
  const lower = msg.toLowerCase();

  if (
    error?.status === 429 ||
    lower.includes("rate limit") ||
    lower.includes("too many requests") ||
    lower.includes("for security purposes")
  ) {
    return new Error("Too many requests. Please try again in a few minutes.");
  }
  if (lower.includes("kdr must be verified")) {
    return new Error(
      "Your KDR must be verified by an admin before you can join."
    );
  }
  if (lower.includes("account is suspended")) {
    return new Error(
      "Your account is suspended. Contact an admin on Discord."
    );
  }
  if (lower.includes("tournament full")) {
    return new Error("This tournament is already full.");
  }
  if (lower.includes("registration closed")) {
    return new Error("Registration for this tournament is closed.");
  }
  if (lower.includes("another region")) {
    return new Error("This tournament is for another region.");
  }
  if (lower.includes("reset the teams before removing")) {
    return new Error("Teams are locked. Reset the teams before removing players");
  }
  if (lower.includes("teams are locked")) {
    return new Error("Cannot leave after teams have been locked.");
  }
  if (lower.includes("already registered") || error?.code === "23505") {
    if (lower.includes("registrations")) {
      return new Error("You already joined this tournament.");
    }
    if (lower.includes("skid")) {
      return new Error("This Smash Karts ID (SKID) is already registered.");
    }
    if (lower.includes("discord")) {
      return new Error("This Discord username is already registered.");
    }
  }
  if (lower.includes("jwt expired") || lower.includes("session")) {
    return new Error("Your session has expired. Please log in again.");
  }
  return new Error(msg);
}
