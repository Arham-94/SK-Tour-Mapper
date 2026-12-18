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

export interface DataRepository {
  // Profiles & Auth
  getCurrentProfile(): Promise<Profile | null>;
  getProfiles(): Promise<Profile[]>;
  getPublicPlayers(): Promise<PublicPlayerInfo[]>;
  getProfileById(id: string): Promise<Profile | null>;
  getDemoAccountByRole(role: UserRole): Promise<Profile | null>;
  checkSignupAvailability(
    skid: string,
    discordUsername: string
  ): Promise<{ skidTaken: boolean; discordTaken: boolean }>;
  signUp(input: SignUpInput): Promise<Profile>;
  login(email: string, password: string): Promise<Profile>;
  logout(): Promise<void>;
  requestPasswordReset(email: string, redirectTo: string): Promise<void>;
  updatePassword(newPassword: string): Promise<void>;
  updateOwnIgn(playerId: string, ign: string): Promise<Profile>;
  getScreenshotSignedUrl(pathOrUrl: string): Promise<string>;

  // Admin Player Management
  verifyProfileKdr(playerId: string, verified: boolean): Promise<Profile>;
  updateProfileKdr(
    playerId: string,
    newKdr: number,
    changedBy: string
  ): Promise<{ profile: Profile; change: KdrChange }>;
  updateProfileByAdmin(
    playerId: string,
    updates: { ign?: string; kdr?: number; region?: Region },
    changedBy: string
  ): Promise<{ profile: Profile; changes: KdrChange[] }>;
  updateProfileRole(playerId: string, role: UserRole): Promise<Profile>;
  setProfileSuspended(playerId: string, suspended: boolean): Promise<Profile>;
  deletePlayerAccount(playerId: string, callerId: string): Promise<void>;
  resetPlayerPasswordMock(
    playerId: string,
    callerId: string
  ): Promise<{ temporaryPassword: string; ign: string }>;
  getKdrHistory(playerId: string): Promise<KdrChange[]>;

  // Tournaments
  getTournaments(): Promise<Tournament[]>;
  getTournamentById(id: string): Promise<Tournament | null>;
  createTournament(input: CreateTournamentInput): Promise<Tournament>;
  updateTournament(id: string, input: UpdateTournamentInput): Promise<Tournament>;
  deleteTournament(id: string): Promise<void>;
  setTournamentStatus(id: string, status: TournamentStatus): Promise<Tournament>;

  // Registrations
  getRegistrations(tournamentId?: string): Promise<Registration[]>;
  getPlayerTournaments(playerId: string): Promise<Tournament[]>;
  joinTournament(tournamentId: string, playerId: string): Promise<Registration>;
  leaveTournament(tournamentId: string, playerId: string): Promise<void>;
  adminRemoveFromTournament(
    tournamentId: string,
    playerId: string
  ): Promise<void>;

  // Teams
  getTeams(tournamentId: string): Promise<TeamWithMembers[]>;
  generateTournamentTeams(tournamentId: string): Promise<TeamWithMembers[]>;
  swapTeamPlayers(
    tournamentId: string,
    teamAId: string,
    playerAId: string,
    teamBId: string,
    playerBId: string
  ): Promise<TeamWithMembers[]>;
  lockTournamentTeams(tournamentId: string): Promise<Tournament>;
  resetTeamsAndSchedule(tournamentId: string): Promise<Tournament>;

  // Matches & Realtime
  getMatches(tournamentId: string): Promise<Match[]>;
  generateTournamentSchedule(tournamentId: string): Promise<Match[]>;
  updateMatchScore(
    matchId: string,
    scoreA: number,
    scoreB: number,
    markCompleted?: boolean
  ): Promise<Match[]>;
  setMatchStatus(matchId: string, status: MatchStatus): Promise<Match>;
  subscribeToTournamentMatches(
    tournamentId: string,
    onUpdate: () => void
  ): () => void;

  // Session (mock dev convenience; no-op in Supabase cookie mode)
  getSessionProfileId(): Promise<string | null>;
  setSessionProfileId(profileId: string | null): Promise<void>;

  // Utility
  resetMockData(): Promise<void>;
}
