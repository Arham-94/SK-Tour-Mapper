export type UserRole = "player" | "admin" | "superuser";

export type Region = "reg1" | "reg2";

export type TournamentRegion = Region | "all";

export type TournamentFormat = "ctf" | "1v1" | "2v2" | "3v3";

export type TournamentStatus =
  | "draft"
  | "open"
  | "full"
  | "teams_locked"
  | "live"
  | "finished";

export type ScheduleType = "round_robin" | "single_elimination";

export type MatchStatus = "scheduled" | "live" | "completed";

export interface Profile {
  id: string;
  ign: string;
  discord_username: string;
  skid: string;
  kdr: number;
  kdr_verified: boolean;
  is_suspended: boolean;
  screenshot_url: string;
  region: Region;
  role: UserRole;
  created_at: string;
}

export interface KdrChange {
  id: string;
  player_id: string;
  old_kdr: number;
  new_kdr: number;
  change_type?: "kdr" | "region" | "ign";
  old_region?: Region;
  new_region?: Region;
  old_ign?: string;
  new_ign?: string;
  changed_by: string;
  changed_at: string;
}

export interface Tournament {
  id: string;
  title: string;
  description: string | null;
  format: TournamentFormat;
  team_size: number;
  max_players: number;
  start_time: string;
  status: TournamentStatus;
  schedule_type: ScheduleType;
  region: TournamentRegion;
  thumbnail_url: string | null;
  is_third_place: boolean;
}

export interface Registration {
  tournament_id: string;
  player_id: string;
  joined_at: string;
}

export interface Team {
  id: string;
  tournament_id: string;
  name: string;
  avg_kdr: number;
  seed?: number | null;
}

export interface TeamMember {
  team_id: string;
  player_id: string;
}

export interface Match {
  id: string;
  tournament_id: string;
  round: number;
  match_number: number;
  team_a: string | null;
  team_b: string | null;
  score_a: number | null;
  score_b: number | null;
  winner: string | null;
  next_match_id: string | null;
  next_slot: "a" | "b" | null;
  is_bye?: boolean;
  is_third_place: boolean;
  status: MatchStatus;
  scheduled_at: string;
}

// Composite & View Helper Types

export interface PublicPlayerInfo {
  id: string;
  ign: string;
  kdr: number;
  kdr_verified: boolean;
  region: Region;
  role: UserRole;
  joined_at?: string;
}

export interface TeamWithMembers extends Team {
  members: PublicPlayerInfo[];
}

export interface StandingRow {
  team_id: string;
  team_name: string;
  avg_kdr: number;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  points: number;
  score_for: number;
  score_against: number;
  score_diff: number;
}

export interface AuthCredentials {
  profile_id: string;
  email: string;
  password: string;
}

export interface SignUpInput {
  email: string;
  password: string;
  ign: string;
  discord_username: string;
  skid: string;
  kdr: number;
  region: Region;
  screenshot_url: string;
}

export interface CreateTournamentInput {
  title: string;
  description?: string | null;
  format: TournamentFormat;
  team_size: number;
  max_players: number;
  start_time: string;
  schedule_type: ScheduleType;
  status?: TournamentStatus;
  region?: TournamentRegion;
  thumbnail_url?: string | null;
  is_third_place?: boolean;
}

export interface UpdateTournamentInput {
  title?: string;
  description?: string | null;
  format?: TournamentFormat;
  team_size?: number;
  max_players?: number;
  start_time?: string;
  schedule_type?: ScheduleType;
  status?: TournamentStatus;
  region?: TournamentRegion;
  thumbnail_url?: string | null;
  is_third_place?: boolean;
}

export interface GeneratedTeamResult {
  name: string;
  avg_kdr: number;
  players: Profile[];
}

export interface GeneratedMatchResult {
  id: string;
  round: number;
  match_number: number;
  team_a: string | null;
  team_b: string | null;
  score_a: number | null;
  score_b: number | null;
  winner: string | null;
  next_match_id: string | null;
  next_slot: "a" | "b" | null;
  is_bye: boolean;
  is_third_place: boolean;
  status: MatchStatus;
  scheduled_at: string;
}
