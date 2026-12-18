import {
  applySingleEliminationMatchResult,
  calculateAvgKdr,
  generateSchedule,
  generateTeams,
  roundTwoDecimals,
  validateAndResolveMatchResult,
} from "@/lib/logic";
import { getRegionLabel, validateIgn, validateMaxPlayers } from "@/lib/utils";
import type {
  CreateTournamentInput,
  KdrChange,
  Match,
  MatchStatus,
  Profile,
  PublicPlayerInfo,
  Region,
  Registration,
  SignUpInput,
  Team,
  TeamWithMembers,
  Tournament,
  TournamentStatus,
  UpdateTournamentInput,
  UserRole,
} from "@/lib/types";
import type { DataRepository } from "../repository";
import { createSeedData, type MockDatabaseState } from "./seed";

const STORAGE_KEY = "sk_tour_mapper_mock_db_v1";
const SESSION_KEY = "sk_tour_mapper_session_profile_id";

function cloneState(state: MockDatabaseState): MockDatabaseState {
  return JSON.parse(JSON.stringify(state)) as MockDatabaseState;
}

function makeId(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 6)}`;
}

class MockDataRepository implements DataRepository {
  private memoryStore: MockDatabaseState | null = null;

  private loadState(): MockDatabaseState {
    if (this.memoryStore) {
      return this.memoryStore;
    }

    if (typeof window !== "undefined") {
      try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as MockDatabaseState;
          if (
            parsed &&
            Array.isArray(parsed.profiles) &&
            Array.isArray(parsed.tournaments)
          ) {
            this.memoryStore = parsed;
            return this.memoryStore;
          }
        }
      } catch {
        // Fallback to fresh seed if localStorage is corrupt
      }
    }

    this.memoryStore = createSeedData();
    this.saveState(this.memoryStore);
    return this.memoryStore;
  }

  private saveState(state: MockDatabaseState): void {
    this.memoryStore = state;
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      } catch {
        // Ignore quota errors in restricted environments
      }
    }
  }

  async resetMockData(): Promise<void> {
    const fresh = createSeedData();
    this.saveState(fresh);
  }

  async getSessionProfileId(): Promise<string | null> {
    if (typeof window === "undefined") return "p-07";
    try {
      const stored = window.localStorage.getItem(SESSION_KEY);
      if (stored === "__none__") return null;
      if (stored) return stored;
      return "p-07";
    } catch {
      return "p-07";
    }
  }

  async setSessionProfileId(profileId: string | null): Promise<void> {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.setItem(SESSION_KEY, profileId ?? "__none__");
    } catch {
      // Ignore storage errors
    }
  }

  // Profiles & Auth
  async getCurrentProfile(): Promise<Profile | null> {
    const id = await this.getSessionProfileId();
    if (!id) return null;
    return this.getProfileById(id);
  }

  async getProfiles(): Promise<Profile[]> {
    const db = this.loadState();
    return cloneState(db).profiles;
  }

  async getPublicPlayers(): Promise<PublicPlayerInfo[]> {
    const db = this.loadState();
    return db.profiles.map((p) => ({
      id: p.id,
      ign: p.ign,
      kdr: p.kdr,
      kdr_verified: p.kdr_verified,
      region: p.region,
      role: p.role,
    }));
  }

  async checkSignupAvailability(
    skid: string,
    discordUsername: string
  ): Promise<{ skidTaken: boolean; discordTaken: boolean }> {
    const db = this.loadState();
    const s = skid.trim().toLowerCase();
    const d = discordUsername.trim().toLowerCase();
    return {
      skidTaken: db.profiles.some((p) => p.skid.toLowerCase() === s),
      discordTaken: db.profiles.some(
        (p) => p.discord_username.toLowerCase() === d
      ),
    };
  }

  async logout(): Promise<void> {
    await this.setSessionProfileId(null);
  }

  async requestPasswordReset(): Promise<void> {
    // Mock no-op: no email sent in local mock mode
  }

  async updatePassword(newPassword: string): Promise<void> {
    const id = await this.getSessionProfileId();
    if (!id) throw new Error("Not signed in.");
    if (newPassword.length < 8) {
      throw new Error("Password must be at least 8 characters.");
    }
    const db = this.loadState();
    const cred = db.credentials.find((c) => c.profile_id === id);
    if (cred) {
      cred.password = newPassword;
      this.saveState(db);
    }
  }

  async updateOwnIgn(playerId: string, ign: string): Promise<Profile> {
    const ignCheck = validateIgn(ign);
    if (!ignCheck.valid) {
      throw new Error(ignCheck.error ?? "Invalid IGN.");
    }
    const db = this.loadState();
    const profile = db.profiles.find((p) => p.id === playerId);
    if (!profile) throw new Error("Player not found.");
    profile.ign = ignCheck.trimmed;
    this.saveState(db);
    return { ...profile };
  }

  async getScreenshotSignedUrl(pathOrUrl: string): Promise<string> {
    return pathOrUrl;
  }

  async getProfileById(id: string): Promise<Profile | null> {
    const db = this.loadState();
    const found = db.profiles.find((p) => p.id === id);
    return found ? { ...found } : null;
  }

  async getDemoAccountByRole(role: UserRole): Promise<Profile | null> {
    const db = this.loadState();
    if (role === "player") {
      const demo =
        db.profiles.find((p) => p.id === "p-07") ??
        db.profiles.find((p) => p.role === "player");
      return demo ? { ...demo } : null;
    }
    const found = db.profiles.find((p) => p.role === role);
    return found ? { ...found } : null;
  }

  async signUp(input: SignUpInput): Promise<Profile> {
    const db = this.loadState();

    const email = input.email.trim().toLowerCase();
    const discord = input.discord_username.trim();
    const skid = input.skid.trim();

    if (!email || !input.password || !discord || !skid) {
      throw new Error("All fields are required.");
    }
    if (input.password.length < 6) {
      throw new Error("Password must be at least 6 characters.");
    }
    if (Number.isNaN(input.kdr) || input.kdr < 0 || input.kdr > 50) {
      throw new Error("KDR must be between 0 and 50.");
    }
    if (input.region !== "reg1" && input.region !== "reg2") {
      throw new Error("Please select a region.");
    }
    if (!input.screenshot_url) {
      throw new Error("Please upload a stats screenshot.");
    }

    if (db.credentials.some((c) => c.email.toLowerCase() === email)) {
      throw new Error("An account with this email already exists.");
    }
    if (
      db.profiles.some(
        (p) => p.discord_username.toLowerCase() === discord.toLowerCase()
      )
    ) {
      throw new Error("This Discord username is already registered.");
    }
    if (db.profiles.some((p) => p.skid.toLowerCase() === skid.toLowerCase())) {
      throw new Error("This Smash Karts ID (SKID) is already registered.");
    }

    const ignCheck = validateIgn(input.ign);
    if (!ignCheck.valid) {
      throw new Error(ignCheck.error ?? "Invalid IGN.");
    }
    const newProfile: Profile = {
      id: makeId("p"),
      ign: ignCheck.trimmed,
      discord_username: discord,
      skid,
      kdr: roundTwoDecimals(input.kdr),
      kdr_verified: false,
      is_suspended: false,
      screenshot_url: input.screenshot_url,
      region: input.region,
      role: "player",
      created_at: new Date().toISOString(),
    };

    db.profiles.push(newProfile);
    db.credentials.push({
      profile_id: newProfile.id,
      email,
      password: input.password,
    });

    this.saveState(db);
    return { ...newProfile };
  }

  async login(email: string, password: string): Promise<Profile> {
    const db = this.loadState();
    const normalized = email.trim().toLowerCase();
    const cred = db.credentials.find(
      (c) => c.email.toLowerCase() === normalized && c.password === password
    );
    if (!cred) {
      throw new Error("Invalid email or password.");
    }
    const profile = db.profiles.find((p) => p.id === cred.profile_id);
    if (!profile) {
      throw new Error("Account profile not found.");
    }
    return { ...profile };
  }

  // Admin Player Management
  async verifyProfileKdr(playerId: string, verified: boolean): Promise<Profile> {
    const db = this.loadState();
    const profile = db.profiles.find((p) => p.id === playerId);
    if (!profile) throw new Error("Player not found.");
    profile.kdr_verified = verified;
    this.saveState(db);
    return { ...profile };
  }

  async updateProfileKdr(
    playerId: string,
    newKdr: number,
    changedBy: string
  ): Promise<{ profile: Profile; change: KdrChange }> {
    const res = await this.updateProfileByAdmin(
      playerId,
      { kdr: newKdr },
      changedBy
    );
    return {
      profile: res.profile,
      change: res.changes[0] ?? {
        id: makeId("kc"),
        player_id: playerId,
        old_kdr: res.profile.kdr,
        new_kdr: res.profile.kdr,
        change_type: "kdr",
        changed_by: changedBy,
        changed_at: new Date().toISOString(),
      },
    };
  }

  async updateProfileByAdmin(
    playerId: string,
    updates: { ign?: string; kdr?: number; region?: Region },
    changedBy: string
  ): Promise<{ profile: Profile; changes: KdrChange[] }> {
    const db = this.loadState();
    const profile = db.profiles.find((p) => p.id === playerId);
    if (!profile) throw new Error("Player not found.");

    const changes: KdrChange[] = [];
    const now = new Date().toISOString();

    if (updates.ign !== undefined) {
      const ignCheck = validateIgn(updates.ign);
      if (!ignCheck.valid) {
        throw new Error(ignCheck.error ?? "Invalid IGN.");
      }
      const cleanIgn = ignCheck.trimmed;
      if (cleanIgn !== profile.ign) {
        const oldIgn = profile.ign;
        profile.ign = cleanIgn;
        const change: KdrChange = {
          id: makeId("kc"),
          player_id: playerId,
          old_kdr: profile.kdr,
          new_kdr: profile.kdr,
          change_type: "ign",
          old_ign: oldIgn,
          new_ign: cleanIgn,
          changed_by: changedBy,
          changed_at: now,
        };
        db.kdrChanges.unshift(change);
        changes.push({ ...change });
      }
    }

    if (updates.kdr !== undefined) {
      if (Number.isNaN(updates.kdr) || updates.kdr < 0 || updates.kdr > 50) {
        throw new Error("KDR must be between 0 and 50.");
      }
      const rounded = roundTwoDecimals(updates.kdr);
      if (rounded !== profile.kdr) {
        const oldKdr = profile.kdr;
        profile.kdr = rounded;
        const change: KdrChange = {
          id: makeId("kc"),
          player_id: playerId,
          old_kdr: oldKdr,
          new_kdr: rounded,
          change_type: "kdr",
          changed_by: changedBy,
          changed_at: now,
        };
        db.kdrChanges.unshift(change);
        changes.push({ ...change });

        // Recalculate avg_kdr for unlocked teams containing this player
        const unlockedTournamentIds = new Set(
          db.tournaments
            .filter(
              (t) =>
                t.status === "open" ||
                t.status === "full" ||
                t.status === "draft"
            )
            .map((t) => t.id)
        );
        for (const team of db.teams) {
          if (!unlockedTournamentIds.has(team.tournament_id)) continue;
          const memberIds = db.teamMembers
            .filter((tm) => tm.team_id === team.id)
            .map((tm) => tm.player_id);
          if (memberIds.includes(playerId)) {
            const members = db.profiles.filter((p) =>
              memberIds.includes(p.id)
            );
            team.avg_kdr = calculateAvgKdr(members);
          }
        }
      }
    }

    if (updates.region !== undefined && updates.region !== profile.region) {
      const oldRegion = profile.region;
      profile.region = updates.region;
      const change: KdrChange = {
        id: makeId("kc"),
        player_id: playerId,
        old_kdr: profile.kdr,
        new_kdr: profile.kdr,
        change_type: "region",
        old_region: oldRegion,
        new_region: updates.region,
        changed_by: changedBy,
        changed_at: now,
      };
      db.kdrChanges.unshift(change);
      changes.push({ ...change });
    }

    this.saveState(db);
    return { profile: { ...profile }, changes };
  }

  async updateProfileRole(playerId: string, role: UserRole): Promise<Profile> {
    const db = this.loadState();
    const profile = db.profiles.find((p) => p.id === playerId);
    if (!profile) throw new Error("Player not found.");
    if (profile.role === "superuser") {
      throw new Error("Another superadmin's role cannot be changed.");
    }
    profile.role = role;
    this.saveState(db);
    return { ...profile };
  }

  async setProfileSuspended(
    playerId: string,
    suspended: boolean
  ): Promise<Profile> {
    const db = this.loadState();
    const profile = db.profiles.find((p) => p.id === playerId);
    if (!profile) throw new Error("Player not found.");
    if (profile.role === "superuser") {
      throw new Error("Superadmin accounts cannot be suspended.");
    }
    profile.is_suspended = suspended;
    this.saveState(db);
    return { ...profile };
  }

  async deletePlayerAccount(playerId: string, callerId: string): Promise<void> {
    const db = this.loadState();
    if (playerId === callerId) {
      throw new Error("You cannot delete your own account.");
    }
    const target = db.profiles.find((p) => p.id === playerId);
    if (!target) throw new Error("Player not found.");
    if (target.role === "superuser") {
      throw new Error("Cannot delete another superadmin account.");
    }

    const activeRegTournamentIds = new Set(
      db.registrations
        .filter((r) => r.player_id === playerId)
        .map((r) => r.tournament_id)
    );
    const inActive = db.tournaments.some(
      (t) =>
        activeRegTournamentIds.has(t.id) &&
        (t.status === "teams_locked" || t.status === "live")
    );
    if (inActive) {
      throw new Error(
        "This player is in an active tournament. Suspend them instead, or finish the tournament first."
      );
    }

    db.registrations = db.registrations.filter((r) => r.player_id !== playerId);
    db.teamMembers = db.teamMembers.filter((tm) => tm.player_id !== playerId);
    db.kdrChanges = db.kdrChanges.filter((kc) => kc.player_id !== playerId);
    db.credentials = db.credentials.filter((c) => c.profile_id !== playerId);
    db.profiles = db.profiles.filter((p) => p.id !== playerId);

    for (const t of db.tournaments) {
      if (t.status === "full") {
        const count = db.registrations.filter(
          (r) => r.tournament_id === t.id
        ).length;
        if (count < t.max_players) {
          t.status = "open";
        }
      }
    }

    this.saveState(db);
  }

  async resetPlayerPasswordMock(
    playerId: string,
    callerId: string
  ): Promise<{ temporaryPassword: string; ign: string }> {
    const db = this.loadState();
    const target = db.profiles.find((p) => p.id === playerId);
    if (!target) throw new Error("Player not found.");
    if (target.role === "superuser" && target.id !== callerId) {
      throw new Error("Cannot reset another superadmin's password.");
    }
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$";
    let temp = "SK-";
    for (let i = 0; i < 10; i++) {
      temp += chars[Math.floor(Math.random() * chars.length)];
    }
    const cred = db.credentials.find((c) => c.profile_id === playerId);
    if (cred) {
      cred.password = temp;
    }
    this.saveState(db);
    return { temporaryPassword: temp, ign: target.ign };
  }

  async getKdrHistory(playerId: string): Promise<KdrChange[]> {
    const db = this.loadState();
    return db.kdrChanges
      .filter((c) => c.player_id === playerId)
      .sort((a, b) => Date.parse(b.changed_at) - Date.parse(a.changed_at))
      .map((c) => ({ ...c }));
  }

  // Tournaments
  async getTournaments(): Promise<Tournament[]> {
    const db = this.loadState();
    return cloneState(db).tournaments.sort(
      (a, b) => Date.parse(a.start_time) - Date.parse(b.start_time)
    );
  }

  async getTournamentById(id: string): Promise<Tournament | null> {
    const db = this.loadState();
    const t = db.tournaments.find((item) => item.id === id);
    return t ? { ...t } : null;
  }

  async createTournament(input: CreateTournamentInput): Promise<Tournament> {
    const db = this.loadState();
    if (!input.title.trim()) {
      throw new Error("Tournament title is required.");
    }
    const maxErr = validateMaxPlayers(input.max_players, input.team_size);
    if (maxErr) {
      throw new Error(maxErr);
    }
    const desc =
      input.description !== undefined && input.description !== null
        ? input.description.trim() || null
        : null;
    if (desc && desc.length > 1000) {
      throw new Error("Description must be 1000 characters or less.");
    }

    const tournament: Tournament = {
      id: makeId("t"),
      title: input.title.trim(),
      description: desc,
      format: input.format,
      team_size: input.team_size,
      max_players: input.max_players,
      start_time: input.start_time,
      status: input.status ?? "open",
      schedule_type: input.schedule_type,
      region: input.region ?? "all",
      thumbnail_url: input.thumbnail_url ?? null,
      is_third_place: Boolean(input.is_third_place),
    };

    db.tournaments.push(tournament);
    this.saveState(db);
    return { ...tournament };
  }

  async updateTournament(
    id: string,
    input: UpdateTournamentInput
  ): Promise<Tournament> {
    const db = this.loadState();
    const tournament = db.tournaments.find((t) => t.id === id);
    if (!tournament) throw new Error("Tournament not found.");

    const nextTeamSize = input.team_size ?? tournament.team_size;
    const nextMaxPlayers = input.max_players ?? tournament.max_players;
    const maxErr = validateMaxPlayers(nextMaxPlayers, nextTeamSize);
    if (maxErr) {
      throw new Error(maxErr);
    }

    let nextDescription = tournament.description;
    if (input.description !== undefined) {
      nextDescription =
        input.description !== null ? input.description.trim() || null : null;
      if (nextDescription && nextDescription.length > 1000) {
        throw new Error("Description must be 1000 characters or less.");
      }
    }

    Object.assign(tournament, {
      ...input,
      title: input.title !== undefined ? input.title.trim() : tournament.title,
      description: nextDescription,
    });

    this.saveState(db);
    return { ...tournament };
  }

  async deleteTournament(id: string): Promise<void> {
    const db = this.loadState();
    const teamIds = new Set(
      db.teams.filter((t) => t.tournament_id === id).map((t) => t.id)
    );
    db.tournaments = db.tournaments.filter((t) => t.id !== id);
    db.registrations = db.registrations.filter((r) => r.tournament_id !== id);
    db.teams = db.teams.filter((t) => t.tournament_id !== id);
    db.teamMembers = db.teamMembers.filter((tm) => !teamIds.has(tm.team_id));
    db.matches = db.matches.filter((m) => m.tournament_id !== id);
    this.saveState(db);
  }

  async setTournamentStatus(
    id: string,
    status: TournamentStatus
  ): Promise<Tournament> {
    const db = this.loadState();
    const tournament = db.tournaments.find((t) => t.id === id);
    if (!tournament) throw new Error("Tournament not found.");
    tournament.status = status;
    this.saveState(db);
    return { ...tournament };
  }

  // Registrations
  async getRegistrations(tournamentId?: string): Promise<Registration[]> {
    const db = this.loadState();
    const list = tournamentId
      ? db.registrations.filter((r) => r.tournament_id === tournamentId)
      : db.registrations;
    return list.map((r) => ({ ...r }));
  }

  async getPlayerTournaments(playerId: string): Promise<Tournament[]> {
    const db = this.loadState();
    const joinedIds = new Set(
      db.registrations
        .filter((r) => r.player_id === playerId)
        .map((r) => r.tournament_id)
    );
    return db.tournaments
      .filter((t) => joinedIds.has(t.id))
      .map((t) => ({ ...t }));
  }

  async joinTournament(
    tournamentId: string,
    playerId: string
  ): Promise<Registration> {
    const db = this.loadState();
    const tournament = db.tournaments.find((t) => t.id === tournamentId);
    if (!tournament) throw new Error("Tournament not found.");

    const player = db.profiles.find((p) => p.id === playerId);
    if (!player) throw new Error("Player profile not found.");

    if (player.is_suspended) {
      throw new Error("Your account is suspended. Contact an admin on Discord.");
    }

    if (!player.kdr_verified) {
      throw new Error("Your KDR must be verified by an admin before you can join.");
    }

    if (tournament.status !== "open") {
      throw new Error("This tournament is not open for registration.");
    }

    if (tournament.region !== "all" && tournament.region !== player.region) {
      throw new Error(
        `This tournament is for ${getRegionLabel(tournament.region)}.`
      );
    }

    const existing = db.registrations.find(
      (r) => r.tournament_id === tournamentId && r.player_id === playerId
    );
    if (existing) {
      throw new Error("You are already registered for this tournament.");
    }

    const currentCount = db.registrations.filter(
      (r) => r.tournament_id === tournamentId
    ).length;

    if (currentCount >= tournament.max_players) {
      tournament.status = "full";
      this.saveState(db);
      throw new Error("This tournament is already full.");
    }

    const reg: Registration = {
      tournament_id: tournamentId,
      player_id: playerId,
      joined_at: new Date().toISOString(),
    };
    db.registrations.push(reg);

    // Handle filling exactly on the last seat
    if (currentCount + 1 >= tournament.max_players) {
      tournament.status = "full";
    }

    this.saveState(db);
    return { ...reg };
  }

  async leaveTournament(tournamentId: string, playerId: string): Promise<void> {
    const db = this.loadState();
    const tournament = db.tournaments.find((t) => t.id === tournamentId);
    if (!tournament) throw new Error("Tournament not found.");

    if (
      tournament.status === "teams_locked" ||
      tournament.status === "live" ||
      tournament.status === "finished"
    ) {
      throw new Error("Cannot leave after teams have been locked.");
    }

    const beforeLen = db.registrations.length;
    db.registrations = db.registrations.filter(
      (r) => !(r.tournament_id === tournamentId && r.player_id === playerId)
    );

    if (db.registrations.length === beforeLen) {
      throw new Error("You are not registered in this tournament.");
    }

    // If unlocked draft teams exist without a schedule, clear them so rosters stay valid
    const teamIds = new Set(
      db.teams.filter((t) => t.tournament_id === tournamentId).map((t) => t.id)
    );
    if (teamIds.size > 0) {
      db.teams = db.teams.filter((t) => t.tournament_id !== tournamentId);
      db.teamMembers = db.teamMembers.filter((tm) => !teamIds.has(tm.team_id));
      db.matches = db.matches.filter((m) => m.tournament_id !== tournamentId);
    }

    // Leaving a full tournament reopens it
    const remainingCount = db.registrations.filter(
      (r) => r.tournament_id === tournamentId
    ).length;
    if (
      tournament.status === "full" &&
      remainingCount < tournament.max_players
    ) {
      tournament.status = "open";
    }

    this.saveState(db);
  }

  async adminRemoveFromTournament(
    tournamentId: string,
    playerId: string
  ): Promise<void> {
    const db = this.loadState();
    const tournament = db.tournaments.find((t) => t.id === tournamentId);
    if (!tournament) throw new Error("Tournament not found.");

    if (
      tournament.status !== "draft" &&
      tournament.status !== "open" &&
      tournament.status !== "full"
    ) {
      throw new Error(
        "Teams are locked. Reset the teams before removing players."
      );
    }

    db.registrations = db.registrations.filter(
      (r) => !(r.tournament_id === tournamentId && r.player_id === playerId)
    );
    const teamIds = new Set(
      db.teams.filter((t) => t.tournament_id === tournamentId).map((t) => t.id)
    );
    db.teamMembers = db.teamMembers.filter(
      (tm) => !(teamIds.has(tm.team_id) && tm.player_id === playerId)
    );

    const remainingCount = db.registrations.filter(
      (r) => r.tournament_id === tournamentId
    ).length;
    if (tournament.status === "full" && remainingCount < tournament.max_players) {
      tournament.status = "open";
    }

    this.saveState(db);
  }

  async resetTeamsAndSchedule(tournamentId: string): Promise<Tournament> {
    const db = this.loadState();
    const tournament = db.tournaments.find((t) => t.id === tournamentId);
    if (!tournament) throw new Error("Tournament not found.");

    const hasCompletedMatch = db.matches.some(
      (m) =>
        m.tournament_id === tournamentId &&
        m.status === "completed" &&
        !m.is_bye
    );
    if (hasCompletedMatch) {
      throw new Error(
        "Cannot reset teams and schedule after a match has been completed."
      );
    }

    const teamIds = new Set(
      db.teams.filter((t) => t.tournament_id === tournamentId).map((t) => t.id)
    );
    db.matches = db.matches.filter((m) => m.tournament_id !== tournamentId);
    db.teamMembers = db.teamMembers.filter((tm) => !teamIds.has(tm.team_id));
    db.teams = db.teams.filter((t) => t.tournament_id !== tournamentId);

    const regCount = db.registrations.filter(
      (r) => r.tournament_id === tournamentId
    ).length;
    tournament.status = regCount >= tournament.max_players ? "full" : "open";

    this.saveState(db);
    return { ...tournament };
  }

  // Teams
  async getTeams(tournamentId: string): Promise<TeamWithMembers[]> {
    const db = this.loadState();
    const profileMap = new Map(db.profiles.map((p) => [p.id, p]));
    return db.teams
      .filter((t) => t.tournament_id === tournamentId)
      .map((team) => {
        const memberIds = db.teamMembers
          .filter((tm) => tm.team_id === team.id)
          .map((tm) => tm.player_id);
        const members: PublicPlayerInfo[] = memberIds
          .map((pid) => profileMap.get(pid))
          .filter((p): p is Profile => Boolean(p))
          .map((p) => ({
            id: p.id,
            ign: p.ign,
            kdr: p.kdr,
            kdr_verified: p.kdr_verified,
            region: p.region,
            role: p.role,
          }));
        return {
          ...team,
          members,
        };
      });
  }

  async generateTournamentTeams(
    tournamentId: string
  ): Promise<TeamWithMembers[]> {
    const db = this.loadState();
    const tournament = db.tournaments.find((t) => t.id === tournamentId);
    if (!tournament) throw new Error("Tournament not found.");

    if (
      tournament.status === "teams_locked" ||
      tournament.status === "live" ||
      tournament.status === "finished"
    ) {
      throw new Error("Teams are locked and cannot be regenerated.");
    }

    const existingMatches = db.matches.filter(
      (m) => m.tournament_id === tournamentId
    );
    if (existingMatches.length > 0) {
      throw new Error(
        "Teams cannot be regenerated after the match schedule has been generated."
      );
    }

    const regPlayerIds = new Set(
      db.registrations
        .filter((r) => r.tournament_id === tournamentId)
        .map((r) => r.player_id)
    );
    const players = db.profiles.filter((p) => regPlayerIds.has(p.id));

    if (players.length < tournament.team_size * 2) {
      throw new Error(
        `At least ${tournament.team_size * 2} registered players are needed to generate teams.`
      );
    }

    const generated = generateTeams(players, tournament.team_size);

    const oldTeamIds = new Set(
      db.teams.filter((t) => t.tournament_id === tournamentId).map((t) => t.id)
    );
    db.teams = db.teams.filter((t) => t.tournament_id !== tournamentId);
    db.teamMembers = db.teamMembers.filter((tm) => !oldTeamIds.has(tm.team_id));

    generated.forEach((gt, idx) => {
      const teamId = `team-${tournamentId}-${String(idx + 1).padStart(2, "0")}`;
      db.teams.push({
        id: teamId,
        tournament_id: tournamentId,
        name: gt.name,
        avg_kdr: gt.avg_kdr,
      });
      gt.players.forEach((p) => {
        db.teamMembers.push({ team_id: teamId, player_id: p.id });
      });
    });

    this.saveState(db);
    return this.getTeams(tournamentId);
  }

  async swapTeamPlayers(
    tournamentId: string,
    teamAId: string,
    playerAId: string,
    teamBId: string,
    playerBId: string
  ): Promise<TeamWithMembers[]> {
    const db = this.loadState();
    const tournament = db.tournaments.find((t) => t.id === tournamentId);
    if (!tournament) throw new Error("Tournament not found.");

    if (
      tournament.status === "teams_locked" ||
      tournament.status === "live" ||
      tournament.status === "finished"
    ) {
      throw new Error("Locked teams cannot be modified.");
    }

    const existingMatches = db.matches.filter(
      (m) => m.tournament_id === tournamentId
    );
    if (existingMatches.length > 0) {
      throw new Error(
        "Teams cannot be swapped after the match schedule has been generated."
      );
    }

    if (teamAId === teamBId) {
      throw new Error("Select two different teams to swap players.");
    }

    const teamA = db.teams.find(
      (t) => t.id === teamAId && t.tournament_id === tournamentId
    );
    const teamB = db.teams.find(
      (t) => t.id === teamBId && t.tournament_id === tournamentId
    );
    if (!teamA || !teamB) throw new Error("Teams not found.");

    const memberA = db.teamMembers.find(
      (tm) => tm.team_id === teamAId && tm.player_id === playerAId
    );
    const memberB = db.teamMembers.find(
      (tm) => tm.team_id === teamBId && tm.player_id === playerBId
    );
    if (!memberA || !memberB) {
      throw new Error("Selected players are not on the specified teams.");
    }

    memberA.player_id = playerBId;
    memberB.player_id = playerAId;

    const profileMap = new Map(db.profiles.map((p) => [p.id, p]));
    const recalc = (team: Team) => {
      const members = db.teamMembers
        .filter((tm) => tm.team_id === team.id)
        .map((tm) => profileMap.get(tm.player_id))
        .filter((p): p is Profile => Boolean(p));
      team.avg_kdr = calculateAvgKdr(members);
    };
    recalc(teamA);
    recalc(teamB);

    this.saveState(db);
    return this.getTeams(tournamentId);
  }

  async lockTournamentTeams(tournamentId: string): Promise<Tournament> {
    const db = this.loadState();
    const tournament = db.tournaments.find((t) => t.id === tournamentId);
    if (!tournament) throw new Error("Tournament not found.");

    const currentTeams = db.teams.filter(
      (t) => t.tournament_id === tournamentId
    );
    if (currentTeams.length < 2) {
      if (tournament.format === "1v1") {
        await this.generateTournamentTeams(tournamentId);
      } else {
        throw new Error("Generate teams before locking.");
      }
    }

    const freshDb = this.loadState();
    const target = freshDb.tournaments.find((t) => t.id === tournamentId)!;
    target.status = "teams_locked";
    this.saveState(freshDb);
    return { ...target };
  }

  // Matches
  async getMatches(tournamentId: string): Promise<Match[]> {
    const db = this.loadState();
    return db.matches
      .filter((m) => m.tournament_id === tournamentId)
      .sort((a, b) => {
        if (a.round !== b.round) return a.round - b.round;
        return a.match_number - b.match_number;
      })
      .map((m) => ({ ...m }));
  }

  async generateTournamentSchedule(tournamentId: string): Promise<Match[]> {
    const db = this.loadState();
    const tournament = db.tournaments.find((t) => t.id === tournamentId);
    if (!tournament) throw new Error("Tournament not found.");

    if (tournament.status === "live" || tournament.status === "finished") {
      throw new Error(
        "Cannot regenerate schedule once tournament is live or finished."
      );
    }

    let teams = db.teams.filter((t) => t.tournament_id === tournamentId);
    if (teams.length < 2 && tournament.format === "1v1") {
      await this.generateTournamentTeams(tournamentId);
      const refreshed = this.loadState();
      teams = refreshed.teams.filter((t) => t.tournament_id === tournamentId);
    }

    if (teams.length < 2) {
      throw new Error(
        "At least 2 teams (or seeded players) are required to generate a schedule."
      );
    }

    const latestDb = this.loadState();
    const existingMatches = latestDb.matches.filter(
      (m) => m.tournament_id === tournamentId
    );
    if (tournament.status === "teams_locked" && existingMatches.length > 0) {
      throw new Error("Schedule cannot be regenerated after teams are locked.");
    }

    const generated = generateSchedule(
      teams,
      tournament.schedule_type,
      tournament.start_time,
      {
        tournamentId,
        isThirdPlace: tournament.is_third_place,
      }
    );

    latestDb.matches = latestDb.matches.filter(
      (m) => m.tournament_id !== tournamentId
    );
    generated.forEach((gm) => {
      latestDb.matches.push({
        tournament_id: tournamentId,
        ...gm,
      });
    });

    this.saveState(latestDb);
    return this.getMatches(tournamentId);
  }

  async updateMatchScore(
    matchId: string,
    scoreA: number,
    scoreB: number,
    markCompleted = true
  ): Promise<Match[]> {
    const db = this.loadState();
    const match = db.matches.find((m) => m.id === matchId);
    if (!match) throw new Error("Match not found.");

    const tournament = db.tournaments.find(
      (t) => t.id === match.tournament_id
    );
    if (!tournament) throw new Error("Tournament not found.");

    if (tournament.schedule_type === "single_elimination") {
      const tournamentMatches = db.matches.filter(
        (m) => m.tournament_id === tournament.id
      );
      const updated = applySingleEliminationMatchResult(
        tournamentMatches,
        match.id,
        scoreA,
        scoreB,
        markCompleted
      );
      const advMap = new Map(updated.map((m) => [m.id, m]));
      db.matches = db.matches.map((m) => advMap.get(m.id) ?? m);

      // When the Final completes, mark tournament finished
      const finalMatch = updated.find(
        (m) => !m.is_third_place && m.next_match_id === null
      );
      if (finalMatch && finalMatch.status === "completed") {
        tournament.status = "finished";
      }
    } else {
      const validation = validateAndResolveMatchResult(
        scoreA,
        scoreB,
        match.team_a,
        match.team_b,
        tournament.schedule_type
      );
      if (!validation.isValid) {
        throw new Error(validation.error ?? "Invalid match score.");
      }

      match.score_a = scoreA;
      match.score_b = scoreB;
      match.winner = markCompleted ? validation.winner : null;
      if (markCompleted) {
        match.status = "completed";
      } else if (match.status === "scheduled") {
        match.status = "live";
      }
    }

    this.saveState(db);
    return this.getMatches(tournament.id);
  }

  async setMatchStatus(matchId: string, status: MatchStatus): Promise<Match> {
    const db = this.loadState();
    const match = db.matches.find((m) => m.id === matchId);
    if (!match) throw new Error("Match not found.");
    match.status = status;
    this.saveState(db);
    return { ...match };
  }

  subscribeToTournamentMatches(): () => void {
    return () => {};
  }
}

export const mockRepository = new MockDataRepository();
