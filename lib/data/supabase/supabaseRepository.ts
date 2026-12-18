import {
  calculateAvgKdr,
  generateSchedule,
  generateTeams,
  roundTwoDecimals,
  validateAndResolveMatchResult,
} from "@/lib/logic";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { validateIgn, validateMaxPlayers } from "@/lib/utils";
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
  TeamWithMembers,
  Tournament,
  TournamentStatus,
  UpdateTournamentInput,
  UserRole,
} from "@/lib/types";
import type { DataRepository } from "../repository";
import {
  mapKdrChangeRow,
  mapMatchRow,
  mapProfileRow,
  mapPublicPlayerRow,
  mapRegistrationRow,
  mapTeamRow,
  mapTournamentRow,
  translateDbError,
  type DbKdrChangeRow,
  type DbMatchRow,
  type DbProfileRow,
  type DbPublicPlayerRow,
  type DbRegistrationRow,
  type DbTeamRow,
  type DbTournamentRow,
} from "./mappers";

async function dataUrlToBlob(dataUrl: string): Promise<{
  blob: Blob;
  ext: string;
  contentType: string;
}> {
  const res = await fetch(dataUrl);
  const blob = await res.blob();
  const contentType = blob.type || "image/webp";
  let ext = "webp";
  if (contentType.includes("png")) ext = "png";
  else if (contentType.includes("jpeg") || contentType.includes("jpg")) ext = "jpg";
  else if (contentType.includes("svg")) ext = "svg";
  return { blob, ext, contentType };
}

function extractThumbnailStoragePath(
  url: string | null | undefined
): string | null {
  if (!url) return null;
  const marker = "/storage/v1/object/public/tournament-thumbnails/";
  const idx = url.indexOf(marker);
  if (idx === -1) return null;
  const rawPath = url.slice(idx + marker.length).split("?")[0];
  return rawPath ? decodeURIComponent(rawPath) : null;
}

class SupabaseDataRepository implements DataRepository {
  private get client() {
    return createSupabaseBrowserClient();
  }

  // Profiles & Auth
  async getCurrentProfile(): Promise<Profile | null> {
    const supabase = this.client;
    const {
      data: { user },
      error: authErr,
    } = await supabase.auth.getUser();
    if (authErr || !user) return null;

    const { data, error } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", user.id)
      .maybeSingle();

    if (error || !data) return null;
    return mapProfileRow(data as DbProfileRow);
  }

  async getProfiles(): Promise<Profile[]> {
    const { data, error } = await this.client
      .from("profiles")
      .select("*")
      .order("kdr", { ascending: false });

    if (error) throw translateDbError(error);
    return (data as DbProfileRow[]).map(mapProfileRow);
  }

  async getPublicPlayers(): Promise<PublicPlayerInfo[]> {
    const { data, error } = await this.client
      .from("public_players")
      .select("id, ign, kdr, kdr_verified, region, role")
      .order("kdr", { ascending: false });

    if (error) throw translateDbError(error);
    return (data as DbPublicPlayerRow[]).map(mapPublicPlayerRow);
  }

  async getProfileById(id: string): Promise<Profile | null> {
    const { data, error } = await this.client
      .from("profiles")
      .select("*")
      .eq("id", id)
      .maybeSingle();

    if (error) throw translateDbError(error);
    return data ? mapProfileRow(data as DbProfileRow) : null;
  }

  async getDemoAccountByRole(): Promise<Profile | null> {
    return null;
  }

  async checkSignupAvailability(
    skid: string,
    discordUsername: string
  ): Promise<{ skidTaken: boolean; discordTaken: boolean }> {
    const { data, error } = await this.client.rpc("signup_available", {
      p_skid: skid.trim(),
      p_discord: discordUsername.trim(),
    });
    if (error) throw translateDbError(error);
    const result = (data ?? {}) as {
      skid_taken?: boolean;
      discord_taken?: boolean;
    };
    return {
      skidTaken: Boolean(result.skid_taken),
      discordTaken: Boolean(result.discord_taken),
    };
  }

  async signUp(input: SignUpInput): Promise<Profile> {
    const email = input.email.trim().toLowerCase();
    const discord = input.discord_username.trim();
    const skid = input.skid.trim();
    const ignCheck = validateIgn(input.ign);

    if (!email || !input.password || !discord || !skid) {
      throw new Error("All fields are required.");
    }
    if (!ignCheck.valid) {
      throw new Error(ignCheck.error);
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

    const avail = await this.checkSignupAvailability(skid, discord);
    if (avail.discordTaken) {
      throw new Error("This Discord username is already registered.");
    }
    if (avail.skidTaken) {
      throw new Error("This Smash Karts ID (SKID) is already registered.");
    }

    const supabase = this.client;
    const { data: authData, error: signUpError } = await supabase.auth.signUp({
      email,
      password: input.password,
      options: {
        data: {
          ign: ignCheck.trimmed,
          discord_username: discord,
          skid,
          kdr: roundTwoDecimals(input.kdr),
          region: input.region,
        },
      },
    });

    if (signUpError) {
      throw translateDbError(signUpError);
    }

    const user = authData.user;
    if (!user || (user.identities && user.identities.length === 0)) {
      throw new Error("An account with this email already exists.");
    }

    // Upload stats screenshot to private bucket stats-screenshots/<user_id>/<filename>
    let screenshotPath = "";
    if (input.screenshot_url.startsWith("data:")) {
      const { blob, ext, contentType } = await dataUrlToBlob(
        input.screenshot_url
      );
      const path = `${user.id}/stats-${Date.now()}.${ext}`;
      const { error: uploadErr } = await supabase.storage
        .from("stats-screenshots")
        .upload(path, blob, { contentType, upsert: true });
      if (uploadErr) {
        throw new Error(
          `Account created, but screenshot upload failed: ${uploadErr.message}`
        );
      }
      screenshotPath = path;

      const { error: updateErr } = await supabase
        .from("profiles")
        .update({ screenshot_path: screenshotPath })
        .eq("id", user.id);
      if (updateErr) {
        throw translateDbError(updateErr);
      }
    }

    const profile = await this.getProfileById(user.id);
    if (!profile) {
      throw new Error("Profile creation timed out. Please try logging in.");
    }
    return profile;
  }

  async login(email: string, password: string): Promise<Profile> {
    const supabase = this.client;
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    });
    if (error) {
      throw translateDbError(error, "Invalid email or password.");
    }
    if (!data.user) {
      throw new Error("Invalid email or password.");
    }
    const profile = await this.getProfileById(data.user.id);
    if (!profile) {
      throw new Error("Profile record not found for this account.");
    }
    return profile;
  }

  async logout(): Promise<void> {
    const { error } = await this.client.auth.signOut();
    if (error) throw translateDbError(error);
  }

  async requestPasswordReset(email: string, redirectTo: string): Promise<void> {
    const { error } = await this.client.auth.resetPasswordForEmail(
      email.trim().toLowerCase(),
      { redirectTo }
    );
    if (error) throw translateDbError(error);
  }

  async updatePassword(newPassword: string): Promise<void> {
    if (newPassword.length < 8) {
      throw new Error("Password must be at least 8 characters.");
    }
    const { error } = await this.client.auth.updateUser({
      password: newPassword,
    });
    if (error) throw translateDbError(error);
  }

  async updateOwnIgn(playerId: string, ign: string): Promise<Profile> {
    const check = validateIgn(ign);
    if (!check.valid) throw new Error(check.error);

    const { data, error } = await this.client
      .from("profiles")
      .update({ ign: check.trimmed })
      .eq("id", playerId)
      .select("*")
      .single();

    if (error) throw translateDbError(error);
    return mapProfileRow(data as DbProfileRow);
  }

  async getScreenshotSignedUrl(pathOrUrl: string): Promise<string> {
    if (!pathOrUrl) return "";
    if (pathOrUrl.startsWith("http") || pathOrUrl.startsWith("data:")) {
      return pathOrUrl;
    }
    const { data, error } = await this.client.storage
      .from("stats-screenshots")
      .createSignedUrl(pathOrUrl, 3600);
    if (error) throw translateDbError(error);
    return data?.signedUrl ?? "";
  }

  // Admin Player Management
  async verifyProfileKdr(playerId: string, verified: boolean): Promise<Profile> {
    const { data, error } = await this.client
      .from("profiles")
      .update({ kdr_verified: verified })
      .eq("id", playerId)
      .select("*")
      .single();

    if (error) throw translateDbError(error);
    return mapProfileRow(data as DbProfileRow);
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
        id: "db",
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
    const patch: Record<string, unknown> = {};
    if (updates.ign !== undefined) {
      const check = validateIgn(updates.ign);
      if (!check.valid) throw new Error(check.error);
      patch.ign = check.trimmed;
    }
    if (updates.kdr !== undefined) {
      if (Number.isNaN(updates.kdr) || updates.kdr < 0 || updates.kdr > 50) {
        throw new Error("KDR must be between 0 and 50.");
      }
      patch.kdr = roundTwoDecimals(updates.kdr);
    }
    if (updates.region !== undefined) {
      patch.region = updates.region;
    }

    // DB trigger log_kdr_change automatically logs KDR changes to kdr_changes
    const { data, error } = await this.client
      .from("profiles")
      .update(patch)
      .eq("id", playerId)
      .select("*")
      .single();

    if (error) throw translateDbError(error);

    const profile = mapProfileRow(data as DbProfileRow);
    const changes = await this.getKdrHistory(playerId);
    void changedBy;
    return { profile, changes: changes.slice(0, 1) };
  }

  async updateProfileRole(playerId: string, role: UserRole): Promise<Profile> {
    const { data, error } = await this.client
      .from("profiles")
      .update({ role })
      .eq("id", playerId)
      .select("*")
      .single();

    if (error) throw translateDbError(error);
    return mapProfileRow(data as DbProfileRow);
  }

  async setProfileSuspended(
    playerId: string,
    suspended: boolean
  ): Promise<Profile> {
    const { data, error } = await this.client
      .from("profiles")
      .update({ is_suspended: suspended })
      .eq("id", playerId)
      .select("*")
      .single();

    if (error) throw translateDbError(error);
    return mapProfileRow(data as DbProfileRow);
  }

  async deletePlayerAccount(): Promise<void> {
    throw new Error(
      "Account deletion must be invoked via server action in Supabase mode."
    );
  }

  async resetPlayerPasswordMock(): Promise<{
    temporaryPassword: string;
    ign: string;
  }> {
    throw new Error(
      "Password reset must be invoked via server action in Supabase mode."
    );
  }

  async getKdrHistory(playerId: string): Promise<KdrChange[]> {
    const { data, error } = await this.client
      .from("kdr_changes")
      .select("*")
      .eq("player_id", playerId)
      .order("changed_at", { ascending: false });

    if (error) throw translateDbError(error);
    return (data as DbKdrChangeRow[]).map(mapKdrChangeRow);
  }

  // Tournaments
  private async deleteOldThumbnailBestEffort(
    oldUrl: string | null | undefined,
    newUrl: string | null | undefined
  ): Promise<void> {
    if (!oldUrl || oldUrl === newUrl) return;
    const oldPath = extractThumbnailStoragePath(oldUrl);
    if (!oldPath) return;
    try {
      await this.client.storage.from("tournament-thumbnails").remove([oldPath]);
    } catch {
      // Best-effort cleanup of replaced or removed thumbnail
    }
  }

  private async uploadThumbnailIfNeeded(
    thumbnailUrl: string | null | undefined,
    tournamentId: string
  ): Promise<string | null> {
    if (!thumbnailUrl) return null;
    if (!thumbnailUrl.startsWith("data:")) return thumbnailUrl;

    const { blob, ext, contentType } = await dataUrlToBlob(thumbnailUrl);
    const path = `${tournamentId}/${Date.now()}.${ext}`;
    const supabase = this.client;
    const { error } = await supabase.storage
      .from("tournament-thumbnails")
      .upload(path, blob, { contentType, upsert: true });

    if (error) throw translateDbError(error);
    const { data } = supabase.storage
      .from("tournament-thumbnails")
      .getPublicUrl(path);
    return data.publicUrl;
  }

  async getTournaments(): Promise<Tournament[]> {
    const { data, error } = await this.client
      .from("tournaments")
      .select("*")
      .order("start_time", { ascending: true });

    if (error) throw translateDbError(error);
    return (data as DbTournamentRow[]).map(mapTournamentRow);
  }

  async getTournamentById(id: string): Promise<Tournament | null> {
    const { data, error } = await this.client
      .from("tournaments")
      .select("*")
      .eq("id", id)
      .maybeSingle();

    if (error) throw translateDbError(error);
    return data ? mapTournamentRow(data as DbTournamentRow) : null;
  }

  async createTournament(input: CreateTournamentInput): Promise<Tournament> {
    if (!input.title.trim()) {
      throw new Error("Tournament title is required.");
    }
    const trimmedDesc = input.description?.trim() ?? null;
    if (trimmedDesc && trimmedDesc.length > 1000) {
      throw new Error("Description must be 1000 characters or less.");
    }
    const maxErr = validateMaxPlayers(input.max_players, input.team_size);
    if (maxErr) {
      throw new Error(maxErr);
    }

    const tournamentId = crypto.randomUUID();
    const uploadedThumb = await this.uploadThumbnailIfNeeded(
      input.thumbnail_url,
      tournamentId
    );

    const { data, error } = await this.client
      .from("tournaments")
      .insert({
        id: tournamentId,
        title: input.title.trim(),
        description: trimmedDesc || null,
        format: input.format,
        team_size: input.team_size,
        max_players: input.max_players,
        region: input.region ?? "all",
        thumbnail_url: uploadedThumb,
        start_time: input.start_time,
        status: input.status ?? "open",
        schedule_type: input.schedule_type,
        has_third_place: Boolean(input.is_third_place),
      })
      .select("*")
      .single();

    if (error) throw translateDbError(error);
    return mapTournamentRow(data as DbTournamentRow);
  }

  async updateTournament(
    id: string,
    input: UpdateTournamentInput
  ): Promise<Tournament> {
    const current = await this.getTournamentById(id);
    if (!current) throw new Error("Tournament not found.");

    const nextTeamSize = input.team_size ?? current.team_size;
    const nextMaxPlayers = input.max_players ?? current.max_players;
    const maxErr = validateMaxPlayers(nextMaxPlayers, nextTeamSize);
    if (maxErr) {
      throw new Error(maxErr);
    }

    const patch: Record<string, unknown> = {};
    if (input.title !== undefined) patch.title = input.title.trim();
    if (input.description !== undefined) {
      const trimmedDesc = input.description?.trim() ?? null;
      if (trimmedDesc && trimmedDesc.length > 1000) {
        throw new Error("Description must be 1000 characters or less.");
      }
      patch.description = trimmedDesc || null;
    }
    if (input.format !== undefined) patch.format = input.format;
    if (input.team_size !== undefined) patch.team_size = input.team_size;
    if (input.max_players !== undefined) patch.max_players = input.max_players;
    if (input.start_time !== undefined) patch.start_time = input.start_time;
    if (input.schedule_type !== undefined)
      patch.schedule_type = input.schedule_type;
    if (input.status !== undefined) patch.status = input.status;
    if (input.region !== undefined) patch.region = input.region;
    if (input.is_third_place !== undefined)
      patch.has_third_place = input.is_third_place;
    if (input.thumbnail_url !== undefined) {
      patch.thumbnail_url = await this.uploadThumbnailIfNeeded(
        input.thumbnail_url,
        id
      );
      await this.deleteOldThumbnailBestEffort(
        current.thumbnail_url,
        patch.thumbnail_url as string | null
      );
    }

    const { data, error } = await this.client
      .from("tournaments")
      .update(patch)
      .eq("id", id)
      .select("*")
      .single();

    if (error) throw translateDbError(error);
    return mapTournamentRow(data as DbTournamentRow);
  }

  async deleteTournament(id: string): Promise<void> {
    await this.client
      .from("matches")
      .update({ next_match_id: null })
      .eq("tournament_id", id);
    await this.client.from("matches").delete().eq("tournament_id", id);

    const { error } = await this.client
      .from("tournaments")
      .delete()
      .eq("id", id);
    if (error) throw translateDbError(error);
  }

  async setTournamentStatus(
    id: string,
    status: TournamentStatus
  ): Promise<Tournament> {
    return this.updateTournament(id, { status });
  }

  // Registrations
  async getRegistrations(tournamentId?: string): Promise<Registration[]> {
    let query = this.client.from("registrations").select("*");
    if (tournamentId) {
      query = query.eq("tournament_id", tournamentId);
    }
    const { data, error } = await query;
    if (error) throw translateDbError(error);
    return (data as DbRegistrationRow[]).map(mapRegistrationRow);
  }

  async getPlayerTournaments(playerId: string): Promise<Tournament[]> {
    const { data: regs, error: regErr } = await this.client
      .from("registrations")
      .select("tournament_id")
      .eq("player_id", playerId);

    if (regErr) throw translateDbError(regErr);
    const ids = (regs as Array<{ tournament_id: string }>).map(
      (r) => r.tournament_id
    );
    if (ids.length === 0) return [];

    const { data, error } = await this.client
      .from("tournaments")
      .select("*")
      .in("id", ids)
      .order("start_time", { ascending: true });

    if (error) throw translateDbError(error);
    return (data as DbTournamentRow[]).map(mapTournamentRow);
  }

  async joinTournament(
    tournamentId: string,
    playerId: string
  ): Promise<Registration> {
    const { error } = await this.client.rpc("join_tournament", {
      t_id: tournamentId,
    });
    if (error) throw translateDbError(error);
    return {
      tournament_id: tournamentId,
      player_id: playerId,
      joined_at: new Date().toISOString(),
    };
  }

  async leaveTournament(
    tournamentId: string,
    playerId: string
  ): Promise<void> {
    void playerId;
    const { error } = await this.client.rpc("leave_tournament", {
      t_id: tournamentId,
    });
    if (error) throw translateDbError(error);
  }

  async adminRemoveFromTournament(
    tournamentId: string,
    playerId: string
  ): Promise<void> {
    const { error } = await this.client.rpc("admin_remove_from_tournament", {
      t_id: tournamentId,
      p_id: playerId,
    });
    if (error) throw translateDbError(error);
  }

  // Teams
  async getTeams(tournamentId: string): Promise<TeamWithMembers[]> {
    const supabase = this.client;
    const { data: teamRows, error: teamErr } = await supabase
      .from("teams")
      .select("*")
      .eq("tournament_id", tournamentId)
      .order("seed", { ascending: true });

    if (teamErr) throw translateDbError(teamErr);
    const teams = (teamRows as DbTeamRow[]).map(mapTeamRow);
    if (teams.length === 0) return [];

    const teamIds = teams.map((t) => t.id);
    const { data: memberRows, error: memErr } = await supabase
      .from("team_members")
      .select("team_id, player_id")
      .in("team_id", teamIds);

    if (memErr) throw translateDbError(memErr);
    const membersList = memberRows as Array<{
      team_id: string;
      player_id: string;
    }>;

    // Fetch public_players safely so non-admins never see SKID/Discord
    const playerIds = Array.from(new Set(membersList.map((m) => m.player_id)));
    let pubRows: DbPublicPlayerRow[] = [];
    if (playerIds.length > 0) {
      const { data, error: pubErr } = await supabase
        .from("public_players")
        .select("id, ign, kdr, kdr_verified, region, role")
        .in("id", playerIds);

      if (pubErr) throw translateDbError(pubErr);
      pubRows = (data ?? []) as DbPublicPlayerRow[];
    }
    const pubMap = new Map(
      pubRows.map((p) => [p.id, mapPublicPlayerRow(p)])
    );

    return teams.map((team) => {
      const mIds = membersList
        .filter((m) => m.team_id === team.id)
        .map((m) => m.player_id);
      const members: PublicPlayerInfo[] = mIds
        .map((pid) => pubMap.get(pid))
        .filter((p): p is PublicPlayerInfo => Boolean(p));

      return {
        ...team,
        members,
      };
    });
  }

  async generateTournamentTeams(
    tournamentId: string
  ): Promise<TeamWithMembers[]> {
    const supabase = this.client;
    const tournament = await this.getTournamentById(tournamentId);
    if (!tournament) throw new Error("Tournament not found.");

    if (
      tournament.status === "teams_locked" ||
      tournament.status === "live" ||
      tournament.status === "finished"
    ) {
      throw new Error("Teams are locked and cannot be regenerated.");
    }

    const existingMatches = await this.getMatches(tournamentId);
    if (existingMatches.length > 0) {
      throw new Error(
        "Teams cannot be regenerated after the match schedule has been generated."
      );
    }

    const regs = await this.getRegistrations(tournamentId);
    const regIds = regs.map((r) => r.player_id);
    if (regIds.length < tournament.team_size * 2) {
      throw new Error(
        `At least ${tournament.team_size * 2} registered players are needed to generate teams.`
      );
    }

    const { data: profRows, error: profErr } = await supabase
      .from("profiles")
      .select("*")
      .in("id", regIds);
    if (profErr) throw translateDbError(profErr);

    const players = (profRows as DbProfileRow[]).map(mapProfileRow);
    const generated = generateTeams(players, tournament.team_size);

    const { error: delErr } = await supabase
      .from("teams")
      .delete()
      .eq("tournament_id", tournamentId);
    if (delErr) throw translateDbError(delErr);

    const teamInserts: Array<{
      id: string;
      tournament_id: string;
      name: string;
      avg_kdr: number;
      seed: number;
    }> = [];
    const memberInserts: Array<{ team_id: string; player_id: string }> = [];

    generated.forEach((gt, idx) => {
      const teamId = crypto.randomUUID();
      teamInserts.push({
        id: teamId,
        tournament_id: tournamentId,
        name: gt.name,
        avg_kdr: gt.avg_kdr,
        seed: idx + 1,
      });
      gt.players.forEach((pl) => {
        memberInserts.push({ team_id: teamId, player_id: pl.id });
      });
    });

    const { error: insTeamsErr } = await supabase
      .from("teams")
      .insert(teamInserts);
    if (insTeamsErr) throw translateDbError(insTeamsErr);

    const { error: insMemErr } = await supabase
      .from("team_members")
      .insert(memberInserts);
    if (insMemErr) throw translateDbError(insMemErr);

    return this.getTeams(tournamentId);
  }

  async swapTeamPlayers(
    tournamentId: string,
    teamAId: string,
    playerAId: string,
    teamBId: string,
    playerBId: string
  ): Promise<TeamWithMembers[]> {
    const supabase = this.client;
    const tournament = await this.getTournamentById(tournamentId);
    if (!tournament) throw new Error("Tournament not found.");

    if (
      tournament.status === "teams_locked" ||
      tournament.status === "live" ||
      tournament.status === "finished"
    ) {
      throw new Error("Locked teams cannot be modified.");
    }

    const existingMatches = await this.getMatches(tournamentId);
    if (existingMatches.length > 0) {
      throw new Error(
        "Teams cannot be swapped after the match schedule has been generated."
      );
    }

    if (teamAId === teamBId) {
      throw new Error("Select two different teams to swap players.");
    }

    const currentTeams = await this.getTeams(tournamentId);
    const teamA = currentTeams.find((t) => t.id === teamAId);
    const teamB = currentTeams.find((t) => t.id === teamBId);
    if (!teamA || !teamB) throw new Error("Teams not found.");

    const playerA = teamA.members.find((m) => m.id === playerAId);
    const playerB = teamB.members.find((m) => m.id === playerBId);
    if (!playerA || !playerB) {
      throw new Error("Selected players are not on the specified teams.");
    }

    const { error: delErr } = await supabase
      .from("team_members")
      .delete()
      .or(
        `and(team_id.eq.${teamAId},player_id.eq.${playerAId}),and(team_id.eq.${teamBId},player_id.eq.${playerBId})`
      );
    if (delErr) throw translateDbError(delErr);

    const { error: insErr } = await supabase.from("team_members").insert([
      { team_id: teamAId, player_id: playerBId },
      { team_id: teamBId, player_id: playerAId },
    ]);
    if (insErr) throw translateDbError(insErr);

    const nextAvgA = calculateAvgKdr(
      teamA.members.map((m) => (m.id === playerAId ? playerB : m))
    );
    const nextAvgB = calculateAvgKdr(
      teamB.members.map((m) => (m.id === playerBId ? playerA : m))
    );

    await supabase
      .from("teams")
      .update({ avg_kdr: nextAvgA })
      .eq("id", teamAId);
    await supabase
      .from("teams")
      .update({ avg_kdr: nextAvgB })
      .eq("id", teamBId);

    return this.getTeams(tournamentId);
  }

  async lockTournamentTeams(tournamentId: string): Promise<Tournament> {
    const tournament = await this.getTournamentById(tournamentId);
    if (!tournament) throw new Error("Tournament not found.");

    const currentTeams = await this.getTeams(tournamentId);
    if (currentTeams.length < 2) {
      if (tournament.format === "1v1") {
        await this.generateTournamentTeams(tournamentId);
      } else {
        throw new Error("Generate teams before locking.");
      }
    }

    return this.setTournamentStatus(tournamentId, "teams_locked");
  }

  async resetTeamsAndSchedule(tournamentId: string): Promise<Tournament> {
    const supabase = this.client;
    const tournament = await this.getTournamentById(tournamentId);
    if (!tournament) throw new Error("Tournament not found.");

    const existingMatches = await this.getMatches(tournamentId);
    if (
      existingMatches.some(
        (m) => m.status === "completed" && !m.is_bye
      )
    ) {
      throw new Error(
        "Cannot reset teams and schedule after a match has been completed."
      );
    }

    if (existingMatches.length > 0) {
      const { error: unlinkErr } = await supabase
        .from("matches")
        .update({ next_match_id: null })
        .eq("tournament_id", tournamentId);
      if (unlinkErr) throw translateDbError(unlinkErr);

      const { error: delMatchErr } = await supabase
        .from("matches")
        .delete()
        .eq("tournament_id", tournamentId);
      if (delMatchErr) throw translateDbError(delMatchErr);
    }

    const { error: delTeamsErr } = await supabase
      .from("teams")
      .delete()
      .eq("tournament_id", tournamentId);
    if (delTeamsErr) throw translateDbError(delTeamsErr);

    const regs = await this.getRegistrations(tournamentId);
    const nextStatus: TournamentStatus =
      regs.length >= tournament.max_players ? "full" : "open";

    return this.setTournamentStatus(tournamentId, nextStatus);
  }

  // Matches
  async getMatches(tournamentId: string): Promise<Match[]> {
    const { data, error } = await this.client
      .from("matches")
      .select("*")
      .eq("tournament_id", tournamentId)
      .order("round", { ascending: true })
      .order("match_number", { ascending: true });

    if (error) throw translateDbError(error);
    return (data as DbMatchRow[]).map(mapMatchRow);
  }

  async generateTournamentSchedule(tournamentId: string): Promise<Match[]> {
    const supabase = this.client;
    const tournament = await this.getTournamentById(tournamentId);
    if (!tournament) throw new Error("Tournament not found.");

    if (tournament.status === "live" || tournament.status === "finished") {
      throw new Error(
        "Cannot regenerate schedule once tournament is live or finished."
      );
    }

    const existingMatches = await this.getMatches(tournamentId);
    if (
      existingMatches.some(
        (m) => m.status === "live" || (m.status === "completed" && !m.is_bye)
      )
    ) {
      throw new Error(
        "Schedule cannot be regenerated after a match has been played."
      );
    }

    let teams = await this.getTeams(tournamentId);
    if (teams.length < 2 && tournament.format === "1v1") {
      teams = await this.generateTournamentTeams(tournamentId);
    }
    if (teams.length < 2) {
      throw new Error(
        "At least 2 teams (or seeded players) are required to generate a schedule."
      );
    }

    if (tournament.status === "teams_locked" && existingMatches.length > 0) {
      throw new Error("Schedule cannot be regenerated after teams are locked.");
    }

    if (existingMatches.length > 0) {
      const { error: unlinkErr } = await supabase
        .from("matches")
        .update({ next_match_id: null })
        .eq("tournament_id", tournamentId);
      if (unlinkErr) throw translateDbError(unlinkErr);

      const { error: delErr } = await supabase
        .from("matches")
        .delete()
        .eq("tournament_id", tournamentId);
      if (delErr) throw translateDbError(delErr);
    }

    const generated = generateSchedule(
      teams,
      tournament.schedule_type,
      tournament.start_time,
      {
        tournamentId,
        isThirdPlace: tournament.is_third_place,
        idGenerator: () => crypto.randomUUID(),
      }
    );

    const rowsDescending = [...generated]
      .sort((a, b) => b.round - a.round || a.match_number - b.match_number)
      .map((m) => ({
        id: m.id,
        tournament_id: tournamentId,
        round: m.round,
        match_number: m.match_number,
        team_a: m.team_a,
        team_b: m.team_b,
        score_a: m.score_a,
        score_b: m.score_b,
        winner: m.winner,
        status: m.status,
        is_bye: m.is_bye,
        is_third_place: m.is_third_place,
        next_match_id: m.next_match_id,
        next_slot: m.next_slot,
        scheduled_at: m.scheduled_at,
      }));

    const { error: insertErr } = await supabase
      .from("matches")
      .insert(rowsDescending);

    if (insertErr) {
      const withoutLinks = rowsDescending.map((r) => ({
        ...r,
        next_match_id: null,
      }));
      const { error: baseErr } = await supabase
        .from("matches")
        .insert(withoutLinks);
      if (baseErr) throw translateDbError(baseErr);

      for (const row of rowsDescending) {
        if (row.next_match_id) {
          const { error: linkErr } = await supabase
            .from("matches")
            .update({ next_match_id: row.next_match_id })
            .eq("id", row.id);
          if (linkErr) throw translateDbError(linkErr);
        }
      }
    }

    return this.getMatches(tournamentId);
  }

  async updateMatchScore(
    matchId: string,
    scoreA: number,
    scoreB: number,
    markCompleted = true
  ): Promise<Match[]> {
    const supabase = this.client;
    const { data: matchRow, error: fetchErr } = await supabase
      .from("matches")
      .select("*")
      .eq("id", matchId)
      .single();

    if (fetchErr || !matchRow) {
      throw translateDbError(fetchErr, "Match not found.");
    }
    const match = mapMatchRow(matchRow as DbMatchRow);

    const tournament = await this.getTournamentById(match.tournament_id);
    if (!tournament) throw new Error("Tournament not found.");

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

    const nextStatus: MatchStatus = markCompleted
      ? "completed"
      : match.status === "scheduled"
        ? "live"
        : match.status;

    const { error: updateErr } = await supabase
      .from("matches")
      .update({
        score_a: scoreA,
        score_b: scoreB,
        winner: markCompleted ? validation.winner : null,
        status: nextStatus,
      })
      .eq("id", matchId);

    if (updateErr) throw translateDbError(updateErr);

    return this.getMatches(tournament.id);
  }

  async setMatchStatus(matchId: string, status: MatchStatus): Promise<Match> {
    const { data, error } = await this.client
      .from("matches")
      .update({ status })
      .eq("id", matchId)
      .select("*")
      .single();

    if (error) throw translateDbError(error);
    return mapMatchRow(data as DbMatchRow);
  }

  subscribeToTournamentMatches(
    tournamentId: string,
    onUpdate: () => void
  ): () => void {
    const supabase = this.client;
    const channel = supabase
      .channel(`tournament-${tournamentId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "matches",
          filter: `tournament_id=eq.${tournamentId}`,
        },
        () => onUpdate()
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "tournaments",
          filter: `id=eq.${tournamentId}`,
        },
        () => onUpdate()
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }

  async getSessionProfileId(): Promise<string | null> {
    const profile = await this.getCurrentProfile();
    return profile?.id ?? null;
  }

  async setSessionProfileId(): Promise<void> {}

  async resetMockData(): Promise<void> {}
}

export const supabaseRepository = new SupabaseDataRepository();
