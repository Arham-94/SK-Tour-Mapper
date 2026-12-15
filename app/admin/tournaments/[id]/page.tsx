"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowLeftRight,
  CalendarDays,
  CheckCircle2,
  GitBranch,
  Lock,
  Minus,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Save,
  Trash2,
  Trophy,
  Users,
} from "lucide-react";
import { dataRepo } from "@/lib/data";
import {
  calculateAvgKdr,
  computeRoundRobinStandings,
  getBracketRoundName,
  roundTwoDecimals,
} from "@/lib/logic";
import type {
  Match,
  Profile,
  Registration,
  ScheduleType,
  TeamWithMembers,
  Tournament,
  TournamentFormat,
  TournamentRegion,
  TournamentStatus,
} from "@/lib/types";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  ConfirmDialog,
  EmptyState,
  FormatBadge,
  Input,
  Modal,
  ProgressBar,
  RegionBadge,
  Select,
  Skeleton,
  StatusBadge,
  Tabs,
  VerifiedBadge,
  useToast,
} from "@/components/ui";
import { AdminGuard } from "@/components/admin/AdminGuard";
import { BracketView } from "@/components/tournaments/BracketView";
import { StandingsTable } from "@/components/tournaments/StandingsTable";
import { ThumbnailUploader } from "@/components/tournaments/ThumbnailUploader";
import { TournamentBanner } from "@/components/tournaments/TournamentBanner";
import { useSession } from "@/components/providers/SessionProvider";
import {
  cn,
  formatDateTime,
  formatKdr,
  formatShortDate,
  snapMaxPlayers,
  validateMaxPlayers,
} from "@/lib/utils";

function toLocalInputValue(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate()
  )}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export default function AdminManageTournamentPage() {
  const params = useParams<{ id: string }>();
  const tournamentId = params.id;
  const router = useRouter();
  const { user } = useSession();
  const { toast } = useToast();

  const [tournament, setTournament] = useState<Tournament | null>(null);
  const [registrations, setRegistrations] = useState<Registration[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [teams, setTeams] = useState<TeamWithMembers[]>([]);
  const [matches, setMatches] = useState<Match[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState("matches");

  // Score inputs state keyed by matchId
  const [scoreInputs, setScoreInputs] = useState<
    Record<string, { a: string; b: string }>
  >({});
  const [savingMatchId, setSavingMatchId] = useState<string | null>(null);

  // Superuser modals & swap state
  const [unverifiedModalOpen, setUnverifiedModalOpen] = useState(false);
  const [lockConfirmOpen, setLockConfirmOpen] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [busyAction, setBusyAction] = useState(false);

  const [swapSlotA, setSwapSlotA] = useState<{
    teamId: string;
    player: Profile;
  } | null>(null);
  const [swapSlotB, setSwapSlotB] = useState<{
    teamId: string;
    player: Profile;
  } | null>(null);

  // Edit form state
  const [editTitle, setEditTitle] = useState("");
  const [editFormat, setEditFormat] = useState<TournamentFormat>("2v2");
  const [editTeamSize, setEditTeamSize] = useState(2);
  const [editMaxPlayers, setEditMaxPlayers] = useState(16);
  const [editStartTime, setEditStartTime] = useState("");
  const [editScheduleType, setEditScheduleType] =
    useState<ScheduleType>("round_robin");
  const [editRegion, setEditRegion] = useState<TournamentRegion>("all");
  const [editThumbnailUrl, setEditThumbnailUrl] = useState<string | null>(null);
  const [editIsThirdPlace, setEditIsThirdPlace] = useState(false);

  const isSuperuser = user?.role === "superuser";

  const loadData = useCallback(async () => {
    try {
      const [t, regs, profs, tTeams, tMatches] = await Promise.all([
        dataRepo.getTournamentById(tournamentId),
        dataRepo.getRegistrations(tournamentId),
        dataRepo.getProfiles(),
        dataRepo.getTeams(tournamentId),
        dataRepo.getMatches(tournamentId),
      ]);
      const profileMap = new Map(profs.map((p) => [p.id, p]));
      const enrichedTeams = tTeams.map((team) => ({
        ...team,
        members: team.members.map((m) => profileMap.get(m.id) ?? m),
      }));

      setTournament(t);
      setRegistrations(regs);
      setProfiles(profs);
      setTeams(enrichedTeams);
      setMatches(tMatches);

      const initialScores: Record<string, { a: string; b: string }> = {};
      tMatches.forEach((m) => {
        initialScores[m.id] = {
          a: m.score_a !== null ? String(m.score_a) : "",
          b: m.score_b !== null ? String(m.score_b) : "",
        };
      });
      setScoreInputs(initialScores);
    } finally {
      setLoading(false);
    }
  }, [tournamentId]);

  useEffect(() => {
    void loadData();
    const unsubscribe = dataRepo.subscribeToTournamentMatches(
      tournamentId,
      () => {
        void loadData();
      }
    );
    return unsubscribe;
  }, [loadData, tournamentId]);

  const anyMatchPlayed = matches.some(
    (m) => m.status === "live" || (m.status === "completed" && !m.is_bye)
  );
  const registeredProfiles = useMemo(() => {
    const map = new Map(profiles.map((p) => [p.id, p]));
    return registrations
      .map((r) => map.get(r.player_id))
      .filter((p): p is Profile => Boolean(p))
      .sort((a, b) => b.kdr - a.kdr);
  }, [profiles, registrations]);

  const unverifiedRegistered = useMemo(
    () => registeredProfiles.filter((p) => !p.kdr_verified),
    [registeredProfiles]
  );

  const isTeamsLocked = Boolean(
    tournament &&
      (tournament.status === "teams_locked" ||
        tournament.status === "live" ||
        tournament.status === "finished")
  );
  const teamsFrozen = isTeamsLocked || matches.length > 0;

  const standings = useMemo(() => {
    if (!tournament || tournament.schedule_type !== "round_robin") return [];
    return computeRoundRobinStandings(teams, matches, true);
  }, [tournament, teams, matches]);

  // Swap live avg-KDR preview
  const swapPreview = useMemo(() => {
    if (!swapSlotA || !swapSlotB) return null;
    const teamA = teams.find((t) => t.id === swapSlotA.teamId);
    const teamB = teams.find((t) => t.id === swapSlotB.teamId);
    if (!teamA || !teamB) return null;

    const nextMembersA = teamA.members.map((m) =>
      m.id === swapSlotA.player.id ? swapSlotB.player : m
    );
    const nextMembersB = teamB.members.map((m) =>
      m.id === swapSlotB.player.id ? swapSlotA.player : m
    );

    const newAvgA = calculateAvgKdr(nextMembersA);
    const newAvgB = calculateAvgKdr(nextMembersB);

    return {
      teamA,
      teamB,
      newAvgA,
      newAvgB,
      deltaA: roundTwoDecimals(newAvgA - teamA.avg_kdr),
      deltaB: roundTwoDecimals(newAvgB - teamB.avg_kdr),
    };
  }, [swapSlotA, swapSlotB, teams]);

  const runGenerateTeams = async () => {
    if (!tournament) return;
    setBusyAction(true);
    try {
      await dataRepo.generateTournamentTeams(tournament.id);
      setSwapSlotA(null);
      setSwapSlotB(null);
      setUnverifiedModalOpen(false);
      toast({
        title:
          tournament.format === "1v1"
            ? "1v1 seeds generated!"
            : "Balanced teams generated!",
        type: "success",
      });
      await loadData();
      setActiveTab("teams");
    } catch (err) {
      toast({
        title: err instanceof Error ? err.message : "Failed to generate teams",
        type: "error",
      });
    } finally {
      setBusyAction(false);
    }
  };

  const handleRequestGenerateTeams = () => {
    if (unverifiedRegistered.length > 0) {
      setUnverifiedModalOpen(true);
    } else {
      void runGenerateTeams();
    }
  };

  const handleQuickVerify = async (player: Profile) => {
    try {
      await dataRepo.verifyProfileKdr(player.id, true);
      toast({ title: `${player.skid} verified`, type: "success" });
      await loadData();
    } catch (err) {
      toast({
        title: err instanceof Error ? err.message : "Failed to verify",
        type: "error",
      });
    }
  };

  const handleSelectPlayerForSwap = (teamId: string, player: Profile) => {
    if (!isSuperuser || teamsFrozen || tournament?.format === "1v1") return;

    if (swapSlotA?.player.id === player.id) {
      setSwapSlotA(null);
      return;
    }
    if (swapSlotB?.player.id === player.id) {
      setSwapSlotB(null);
      return;
    }

    if (!swapSlotA) {
      setSwapSlotA({ teamId, player });
      return;
    }

    if (swapSlotA.teamId === teamId) {
      // Replace slot A within same team
      setSwapSlotA({ teamId, player });
      return;
    }

    setSwapSlotB({ teamId, player });
  };

  const handleConfirmSwap = async () => {
    if (!tournament || !swapSlotA || !swapSlotB) return;
    setBusyAction(true);
    try {
      await dataRepo.swapTeamPlayers(
        tournament.id,
        swapSlotA.teamId,
        swapSlotA.player.id,
        swapSlotB.teamId,
        swapSlotB.player.id
      );
      toast({
        title: `Swapped ${swapSlotA.player.skid} ↔ ${swapSlotB.player.skid}`,
        type: "success",
      });
      setSwapSlotA(null);
      setSwapSlotB(null);
      await loadData();
    } catch (err) {
      toast({
        title: err instanceof Error ? err.message : "Failed to swap players",
        type: "error",
      });
    } finally {
      setBusyAction(false);
    }
  };

  const handleLockTeams = async () => {
    if (!tournament) return;
    setBusyAction(true);
    try {
      await dataRepo.lockTournamentTeams(tournament.id);
      setLockConfirmOpen(false);
      setSwapSlotA(null);
      setSwapSlotB(null);
      toast({ title: "Teams locked!", type: "success" });
      await loadData();
    } catch (err) {
      toast({
        title: err instanceof Error ? err.message : "Failed to lock teams",
        type: "error",
      });
    } finally {
      setBusyAction(false);
    }
  };

  const handleGenerateSchedule = async () => {
    if (!tournament) return;
    setBusyAction(true);
    try {
      await dataRepo.generateTournamentSchedule(tournament.id);
      toast({ title: "Match schedule generated!", type: "success" });
      await loadData();
      setActiveTab("matches");
    } catch (err) {
      toast({
        title:
          err instanceof Error ? err.message : "Failed to generate schedule",
        type: "error",
      });
    } finally {
      setBusyAction(false);
    }
  };

  const handleStatusChange = async (nextStatus: TournamentStatus) => {
    if (!tournament || !isSuperuser) return;
    try {
      await dataRepo.setTournamentStatus(tournament.id, nextStatus);
      toast({
        title: `Status updated to ${nextStatus}`,
        type: "success",
      });
      await loadData();
    } catch (err) {
      toast({
        title: err instanceof Error ? err.message : "Failed to update status",
        type: "error",
      });
    }
  };

  const openEditModal = () => {
    if (!tournament) return;
    setEditTitle(tournament.title);
    setEditFormat(tournament.format);
    setEditTeamSize(tournament.team_size);
    setEditMaxPlayers(tournament.max_players);
    setEditStartTime(toLocalInputValue(tournament.start_time));
    setEditScheduleType(tournament.schedule_type);
    setEditRegion(tournament.region);
    setEditThumbnailUrl(tournament.thumbnail_url);
    setEditIsThirdPlace(tournament.is_third_place);
    setEditModalOpen(true);
  };

  const editMaxPlayersError = validateMaxPlayers(editMaxPlayers, editTeamSize);

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tournament) return;
    if (!editTitle.trim()) {
      toast({ title: "Tournament title is required.", type: "error" });
      return;
    }
    if (editMaxPlayersError) {
      toast({ title: editMaxPlayersError, type: "error" });
      return;
    }
    setBusyAction(true);
    try {
      await dataRepo.updateTournament(tournament.id, {
        title: editTitle,
        format: editFormat,
        team_size: editTeamSize,
        max_players: editMaxPlayers,
        start_time: new Date(editStartTime).toISOString(),
        schedule_type: editScheduleType,
        region: editRegion,
        thumbnail_url: editThumbnailUrl,
        is_third_place:
          editScheduleType === "single_elimination" ? editIsThirdPlace : false,
      });
      setEditModalOpen(false);
      toast({ title: "Tournament details updated", type: "success" });
      await loadData();
    } catch (err) {
      toast({
        title: err instanceof Error ? err.message : "Failed to update tournament",
        type: "error",
      });
    } finally {
      setBusyAction(false);
    }
  };

  const handleDeleteTournament = async () => {
    if (!tournament) return;
    setBusyAction(true);
    try {
      await dataRepo.deleteTournament(tournament.id);
      toast({ title: "Tournament deleted", type: "info" });
      router.push("/admin/tournaments");
    } catch (err) {
      toast({
        title: err instanceof Error ? err.message : "Failed to delete",
        type: "error",
      });
      setBusyAction(false);
    }
  };

  const handleSaveScore = async (match: Match) => {
    const raw = scoreInputs[match.id];
    if (!raw || raw.a.trim() === "" || raw.b.trim() === "") {
      toast({ title: "Enter both scores before saving.", type: "error" });
      return;
    }
    const scoreA = Number(raw.a);
    const scoreB = Number(raw.b);

    setSavingMatchId(match.id);
    try {
      await dataRepo.updateMatchScore(match.id, scoreA, scoreB, true);
      toast({
        title: "Match result saved",
        description:
          tournament?.schedule_type === "single_elimination"
            ? "Winner advanced in bracket."
            : "Standings updated.",
        type: "success",
      });
      await loadData();
    } catch (err) {
      toast({
        title: err instanceof Error ? err.message : "Invalid match score",
        type: "error",
      });
    } finally {
      setSavingMatchId(null);
    }
  };

  const handleSetMatchLive = async (matchId: string) => {
    try {
      await dataRepo.setMatchStatus(matchId, "live");
      toast({ title: "Match marked Live", type: "info" });
      await loadData();
    } catch (err) {
      toast({
        title: err instanceof Error ? err.message : "Failed to set live",
        type: "error",
      });
    }
  };

  const teamMap = useMemo(
    () => new Map(teams.map((t) => [t.id, t])),
    [teams]
  );

  const totalMainRounds = useMemo(() => {
    const main = matches.filter((m) => !m.is_third_place);
    if (main.length === 0) return 0;
    return Math.max(...main.map((m) => m.round));
  }, [matches]);

  const championTeam = useMemo(() => {
    if (!tournament || tournament.status !== "finished") return null;
    if (tournament.schedule_type === "single_elimination") {
      const finalMatch = matches.find(
        (m) => !m.is_third_place && m.next_match_id === null && m.winner
      );
      if (!finalMatch?.winner) return null;
      return teams.find((t) => t.id === finalMatch.winner) ?? null;
    }
    if (standings.length > 0 && standings[0].played > 0) {
      return teams.find((t) => t.id === standings[0].team_id) ?? null;
    }
    return null;
  }, [tournament, matches, teams, standings]);

  const matchesByRound = useMemo(() => {
    const map = new Map<number, Match[]>();
    for (const m of matches) {
      const list = map.get(m.round) ?? [];
      list.push(m);
      map.set(m.round, list);
    }
    return Array.from(map.entries()).sort((a, b) => a[0] - b[0]);
  }, [matches]);

  if (loading) {
    return (
      <AdminGuard>
        <div className="mx-auto max-w-7xl px-4 py-10 space-y-6">
          <Skeleton className="h-36 w-full" />
          <Skeleton className="h-96 w-full" />
        </div>
      </AdminGuard>
    );
  }

  if (!tournament) {
    return (
      <AdminGuard>
        <div className="mx-auto max-w-4xl px-4 py-16">
          <EmptyState
            icon={Trophy}
            title="Tournament not found"
            description="It may have been deleted."
            action={
              <Link href="/admin/tournaments">
                <Button>Back to Admin Tournaments</Button>
              </Link>
            }
          />
        </div>
      </AdminGuard>
    );
  }

  return (
    <AdminGuard>
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/admin/tournaments"
            className="inline-flex items-center gap-2 text-sm font-medium text-slate-400 hover:text-cyan-300"
          >
            <ArrowLeft className="h-4 w-4" />
            All Tournaments
          </Link>
          <Link href={`/tournaments/${tournament.id}`}>
            <Button variant="ghost" size="sm">
              View Public Page
            </Button>
          </Link>
        </div>

        {/* Summary & Controls */}
        <Card className="overflow-hidden">
          <TournamentBanner
            title={tournament.title}
            thumbnailUrl={tournament.thumbnail_url}
            heightClass="h-32 sm:h-40"
          />
          <div className="p-6 space-y-5">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <FormatBadge format={tournament.format} />
                <RegionBadge region={tournament.region} />
                <StatusBadge status={tournament.status} />
                <Badge variant="slate">
                  {tournament.schedule_type === "round_robin"
                    ? "Round Robin"
                    : "Single Elimination"}
                </Badge>
                {tournament.is_third_place && (
                  <Badge variant="purple">3rd Place Match</Badge>
                )}
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-white">
                {tournament.title}
              </h1>
              <p className="text-xs text-slate-400">
                Starts {formatDateTime(tournament.start_time)} • Team size:{" "}
                {tournament.team_size} • Registered: {registrations.length} /{" "}
                {tournament.max_players}
              </p>
            </div>

            {isSuperuser && (
              <div className="flex flex-wrap items-center gap-2.5">
                <select
                  aria-label="Tournament status"
                  value={tournament.status}
                  onChange={(e) =>
                    handleStatusChange(e.target.value as TournamentStatus)
                  }
                  className="h-9 rounded-xl border border-slate-700 bg-slate-900 px-3 text-xs font-semibold text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-400"
                >
                  <option value="draft">Draft</option>
                  <option value="open">Open</option>
                  <option value="full">Full</option>
                  <option value="teams_locked">Teams Locked</option>
                  <option value="live">Live</option>
                  <option value="finished">Finished</option>
                </select>
                <Button variant="secondary" size="sm" onClick={openEditModal}>
                  <Pencil className="h-3.5 w-3.5" />
                  Edit
                </Button>
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => setDeleteConfirmOpen(true)}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete
                </Button>
              </div>
            )}
          </div>

          <ProgressBar
            current={registrations.length}
            max={tournament.max_players}
          />

          {/* Superuser Action Toolbar */}
          {isSuperuser && (
            <div className="flex flex-wrap items-center gap-2.5 border-t border-slate-800 pt-4">
              <Button
                variant="primary"
                size="sm"
                disabled={teamsFrozen || busyAction}
                onClick={handleRequestGenerateTeams}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                {teams.length > 0
                  ? tournament.format === "1v1"
                    ? "Regenerate Seeds"
                    : "Regenerate Teams"
                  : tournament.format === "1v1"
                    ? "Seed 1v1 Players"
                    : "Generate Teams"}
              </Button>

              <Button
                variant="outline"
                size="sm"
                disabled={
                  isTeamsLocked ||
                  busyAction ||
                  (teams.length < 2 && tournament.format !== "1v1")
                }
                onClick={() => setLockConfirmOpen(true)}
              >
                <Lock className="h-3.5 w-3.5" />
                Lock Teams
              </Button>

              <Button
                variant="accent"
                size="sm"
                disabled={
                  busyAction ||
                  tournament.status === "live" ||
                  tournament.status === "finished" ||
                  anyMatchPlayed ||
                  (isTeamsLocked && matches.length > 0)
                }
                onClick={handleGenerateSchedule}
              >
                <CalendarDays className="h-3.5 w-3.5" />
                {matches.length > 0
                  ? "Regenerate Schedule"
                  : "Generate Schedule"}
              </Button>

              {teamsFrozen && (
                <span className="text-xs text-violet-300 flex items-center gap-1 ml-auto">
                  <Lock className="h-3.5 w-3.5" />
                  {isTeamsLocked
                    ? "Teams locked — roster changes disabled"
                    : "Schedule exists — team changes disabled"}
                </span>
              )}
            </div>
          )}
          </div>
        </Card>

        {championTeam && (
          <div className="rounded-2xl border border-amber-400/45 bg-gradient-to-r from-amber-500/15 via-orange-500/10 to-violet-500/15 p-4 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <Trophy className="h-6 w-6 text-amber-300 shrink-0" />
              <div>
                <p className="text-[11px] font-mono uppercase tracking-wider text-amber-300">
                  Champion Crowned
                </p>
                <p className="text-lg font-extrabold text-white">
                  {championTeam.name}
                </p>
              </div>
            </div>
            <Badge variant="orange">Avg KDR {formatKdr(championTeam.avg_kdr)}</Badge>
          </div>
        )}

        {/* Tabs */}
        <Tabs
          activeTab={activeTab}
          onChange={setActiveTab}
          items={[
            {
              id: "matches",
              label: "Matches & Scores",
              badge: matches.length,
              icon: <CalendarDays className="h-4 w-4" />,
            },
            {
              id: "teams",
              label:
                tournament.format === "1v1"
                  ? "Seeds & Roster"
                  : "Teams & Swap",
              badge: teams.length,
              icon: <Users className="h-4 w-4" />,
            },
            {
              id: "standings",
              label:
                tournament.schedule_type === "single_elimination"
                  ? "Bracket"
                  : "Standings",
              icon:
                tournament.schedule_type === "single_elimination" ? (
                  <GitBranch className="h-4 w-4" />
                ) : (
                  <Trophy className="h-4 w-4" />
                ),
            },
          ]}
        />

        {/* Tab 1: Matches & Score Entry */}
        {activeTab === "matches" && (
          <div className="space-y-6">
            {matches.length === 0 ? (
              <EmptyState
                icon={CalendarDays}
                title="No schedule generated yet"
                description={
                  isSuperuser
                    ? "Generate teams first, then click Generate Schedule above."
                    : "A superuser must generate the match schedule before scores can be entered."
                }
              />
            ) : (
              matchesByRound.map(([round, roundMatches]) => (
                <div key={round} className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold uppercase tracking-wider text-cyan-300">
                      {tournament.schedule_type === "single_elimination"
                        ? getBracketRoundName(round, totalMainRounds)
                        : `Round ${round}`}
                    </h3>
                    {tournament.format === "ctf" && (
                      <span className="text-xs text-orange-300">
                        CTF Score = Flag Captures
                      </span>
                    )}
                  </div>

                  <div className="grid gap-4 lg:grid-cols-2">
                    {roundMatches.map((match) => {
                      const teamA = match.team_a
                        ? teamMap.get(match.team_a)
                        : null;
                      const teamB = match.team_b
                        ? teamMap.get(match.team_b)
                        : null;
                      const isBye =
                        match.status === "completed" &&
                        match.team_a !== null &&
                        match.team_b === null;
                      const canScore = Boolean(teamA && teamB);
                      const vals = scoreInputs[match.id] ?? { a: "", b: "" };

                      return (
                        <Card key={match.id} className="p-4 space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-mono text-slate-400">
                              Match #{match.match_number}
                              {match.is_third_place ? " (3rd Place)" : ""} •{" "}
                              {formatShortDate(match.scheduled_at)}
                            </span>
                            <StatusBadge status={match.status} />
                          </div>

                          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
                            {/* Team A */}
                            <div className="space-y-1">
                              <p
                                className={cn(
                                  "text-sm font-bold truncate",
                                  match.winner === match.team_a
                                    ? "text-emerald-300"
                                    : "text-white"
                                )}
                              >
                                {teamA ? teamA.name : "TBD"}
                              </p>
                              {canScore && (
                                <input
                                  type="number"
                                  min={0}
                                  step={1}
                                  aria-label={`Score for ${teamA?.name}`}
                                  value={vals.a}
                                  onChange={(e) =>
                                    setScoreInputs((prev) => ({
                                      ...prev,
                                      [match.id]: {
                                        ...vals,
                                        a: e.target.value,
                                      },
                                    }))
                                  }
                                  className="h-9 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 font-mono text-sm font-bold text-white focus:outline-none focus:ring-2 focus:ring-cyan-400"
                                />
                              )}
                            </div>

                            <span className="text-xs font-mono font-bold text-slate-500 pt-4">
                              VS
                            </span>

                            {/* Team B */}
                            <div className="space-y-1">
                              <p
                                className={cn(
                                  "text-sm font-bold truncate text-right",
                                  match.winner === match.team_b
                                    ? "text-emerald-300"
                                    : "text-white"
                                )}
                              >
                                {isBye ? "BYE" : teamB ? teamB.name : "TBD"}
                              </p>
                              {canScore && (
                                <input
                                  type="number"
                                  min={0}
                                  step={1}
                                  aria-label={`Score for ${teamB?.name}`}
                                  value={vals.b}
                                  onChange={(e) =>
                                    setScoreInputs((prev) => ({
                                      ...prev,
                                      [match.id]: {
                                        ...vals,
                                        b: e.target.value,
                                      },
                                    }))
                                  }
                                  className="h-9 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 text-right font-mono text-sm font-bold text-white focus:outline-none focus:ring-2 focus:ring-cyan-400"
                                />
                              )}
                            </div>
                          </div>

                          {canScore && (
                            <div className="flex items-center justify-end gap-2 pt-1 border-t border-slate-800/80">
                              {match.status === "scheduled" && (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => handleSetMatchLive(match.id)}
                                >
                                  <Play className="h-3.5 w-3.5" />
                                  Set Live
                                </Button>
                              )}
                              <Button
                                size="sm"
                                variant="primary"
                                loading={savingMatchId === match.id}
                                onClick={() => handleSaveScore(match)}
                              >
                                <Save className="h-3.5 w-3.5" />
                                {match.status === "completed"
                                  ? "Update Result"
                                  : "Save & Complete"}
                              </Button>
                            </div>
                          )}
                        </Card>
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* Tab 2: Teams & Swap */}
        {activeTab === "teams" && (
          <div className="space-y-5">
            {isSuperuser &&
              !teamsFrozen &&
              tournament.format !== "1v1" &&
              teams.length > 1 && (
                <Card className="p-4 border-cyan-500/35 bg-cyan-500/5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-sm font-semibold text-cyan-200">
                      <ArrowLeftRight className="h-4 w-4 text-cyan-400" />
                      <span>
                        Manual Swap: Click one player on a team, then a player
                        on another team to preview KDR impact.
                      </span>
                    </div>
                    {(swapSlotA || swapSlotB) && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setSwapSlotA(null);
                          setSwapSlotB(null);
                        }}
                      >
                        Clear Selection
                      </Button>
                    )}
                  </div>

                  {swapPreview && (
                    <div className="rounded-xl border border-slate-700 bg-slate-900/90 p-3.5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="grid gap-3 sm:grid-cols-2 flex-1 text-xs">
                        <div>
                          <span className="text-slate-400">
                            {swapPreview.teamA.name}:{" "}
                          </span>
                          <span className="font-mono text-slate-200">
                            {formatKdr(swapPreview.teamA.avg_kdr)} →{" "}
                            <strong className="text-cyan-300">
                              {formatKdr(swapPreview.newAvgA)}
                            </strong>{" "}
                            ({swapPreview.deltaA >= 0 ? "+" : ""}
                            {swapPreview.deltaA.toFixed(2)})
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400">
                            {swapPreview.teamB.name}:{" "}
                          </span>
                          <span className="font-mono text-slate-200">
                            {formatKdr(swapPreview.teamB.avg_kdr)} →{" "}
                            <strong className="text-cyan-300">
                              {formatKdr(swapPreview.newAvgB)}
                            </strong>{" "}
                            ({swapPreview.deltaB >= 0 ? "+" : ""}
                            {swapPreview.deltaB.toFixed(2)})
                          </span>
                        </div>
                      </div>
                      <Button
                        size="sm"
                        variant="primary"
                        loading={busyAction}
                        onClick={handleConfirmSwap}
                      >
                        Confirm Swap
                      </Button>
                    </div>
                  )}
                </Card>
              )}

            {teams.length === 0 ? (
              <EmptyState
                icon={Users}
                title="No teams generated yet"
                description={`${registrations.length} of ${tournament.max_players} players registered.`}
              />
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {teams.map((team, idx) => (
                  <Card key={team.id} className="p-5 space-y-3">
                    <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                      <div>
                        <span className="text-[11px] font-mono uppercase text-slate-500">
                          {tournament.format === "1v1"
                            ? `Seed #${idx + 1}`
                            : "Team"}
                        </span>
                        <h3 className="text-base font-bold text-white">
                          {team.name}
                        </h3>
                      </div>
                      <div className="text-right">
                        <span className="text-[11px] uppercase text-slate-500">
                          Avg KDR
                        </span>
                        <p className="font-mono text-lg font-extrabold text-cyan-300">
                          {formatKdr(team.avg_kdr)}
                        </p>
                      </div>
                    </div>

                    <div className="space-y-2">
                      {team.members.map((member) => {
                        const isSelected =
                          swapSlotA?.player.id === member.id ||
                          swapSlotB?.player.id === member.id;
                        const canSwap =
                          isSuperuser &&
                          !teamsFrozen &&
                          tournament.format !== "1v1";

                        return (
                          <button
                            key={member.id}
                            type="button"
                            disabled={!canSwap}
                            onClick={() =>
                              handleSelectPlayerForSwap(team.id, member)
                            }
                            className={cn(
                              "flex w-full items-center justify-between rounded-xl border px-3 py-2 text-left transition-all",
                              canSwap && "cursor-pointer hover:border-cyan-500/50",
                              isSelected
                                ? "border-cyan-400 bg-cyan-500/15"
                                : "border-slate-800 bg-slate-900/70"
                            )}
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="font-mono text-sm font-bold text-white truncate">
                                  {member.skid}
                                </span>
                                <VerifiedBadge verified={member.kdr_verified} />
                              </div>
                              <p className="text-[11px] font-mono text-slate-400 truncate">
                                {member.discord_username}
                              </p>
                            </div>
                            <span className="font-mono text-xs font-bold text-cyan-300 pl-2">
                              {formatKdr(member.kdr)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </Card>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Tab 3: Standings / Bracket */}
        {activeTab === "standings" && (
          <Card>
            <CardHeader>
              <CardTitle>
                {tournament.schedule_type === "single_elimination"
                  ? "Live Bracket"
                  : "Live Standings"}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {matches.length === 0 ? (
                <EmptyState
                  icon={Trophy}
                  title="Schedule not generated"
                  description="Generate the schedule to view standings or the bracket."
                />
              ) : tournament.schedule_type === "single_elimination" ? (
                <BracketView matches={matches} teams={teams} />
              ) : (
                <StandingsTable rows={standings} />
              )}
            </CardContent>
          </Card>
        )}

        {/* Unverified Players Warning Modal */}
        <Modal
          open={unverifiedModalOpen}
          onClose={() => setUnverifiedModalOpen(false)}
          title="Unverified Players Detected"
          description="The following registered players still have unverified KDR ratings. Verify them before generating teams or proceed anyway."
          size="md"
        >
          <div className="space-y-4">
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 text-xs text-amber-200">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400 mt-0.5" />
              <span>
                {unverifiedRegistered.length} player(s) have unverified KDRs,
                which may skew snake-draft balancing.
              </span>
            </div>

            <div className="max-h-60 overflow-y-auto space-y-2">
              {unverifiedRegistered.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/70 px-3 py-2"
                >
                  <div>
                    <p className="font-mono text-sm font-bold text-white">
                      {p.skid}
                    </p>
                    <p className="text-xs text-slate-400">
                      Discord: {p.discord_username} • KDR: {formatKdr(p.kdr)}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => handleQuickVerify(p)}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                    Verify
                  </Button>
                </div>
              ))}
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <Button
                variant="secondary"
                onClick={() => setUnverifiedModalOpen(false)}
              >
                Cancel
              </Button>
              <Button
                variant="accent"
                loading={busyAction}
                onClick={runGenerateTeams}
              >
                Proceed Anyway
              </Button>
            </div>
          </div>
        </Modal>

        {/* Edit Tournament Modal */}
        <Modal
          open={editModalOpen}
          onClose={() => setEditModalOpen(false)}
          title="Edit Tournament"
          size="md"
        >
          <form onSubmit={handleSaveEdit} className="space-y-4" noValidate>
            <Input
              label="Title"
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
              required
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <Select
                label="Format"
                value={editFormat}
                onChange={(e) => {
                  const f = e.target.value as TournamentFormat;
                  setEditFormat(f);
                  const nextSize =
                    f === "1v1" ? 1 : f === "2v2" ? 2 : 3;
                  setEditTeamSize(nextSize);
                  setEditMaxPlayers((prev) => snapMaxPlayers(prev, nextSize));
                }}
              >
                <option value="1v1">1v1</option>
                <option value="2v2">2v2</option>
                <option value="3v3">3v3</option>
                <option value="ctf">CTF</option>
              </Select>
              <Input
                label="Team Size"
                type="number"
                step="any"
                disabled={editFormat !== "ctf"}
                value={editTeamSize}
                onChange={(e) => {
                  const parsed = Number.parseInt(e.target.value, 10);
                  const nextSize = Number.isNaN(parsed)
                    ? 1
                    : Math.max(1, Math.min(12, parsed));
                  setEditTeamSize(nextSize);
                  setEditMaxPlayers((prev) => snapMaxPlayers(prev, nextSize));
                }}
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label
                  htmlFor="edit-max-players"
                  className="block text-sm font-medium text-slate-200"
                >
                  Max Players
                </label>
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    variant="secondary"
                    size="md"
                    aria-label="Decrease max players by one team"
                    disabled={editMaxPlayers <= editTeamSize * 2}
                    onClick={() =>
                      setEditMaxPlayers((prev) =>
                        Math.max(
                          editTeamSize * 2,
                          snapMaxPlayers(prev, editTeamSize) - editTeamSize
                        )
                      )
                    }
                    className="px-2.5 shrink-0"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </Button>
                  <Input
                    id="edit-max-players"
                    type="number"
                    step="any"
                    value={Number.isNaN(editMaxPlayers) ? "" : editMaxPlayers}
                    onChange={(e) => {
                      const val = Number.parseInt(e.target.value, 10);
                      setEditMaxPlayers(Number.isNaN(val) ? 0 : val);
                    }}
                  />
                  <Button
                    type="button"
                    variant="secondary"
                    size="md"
                    aria-label="Increase max players by one team"
                    onClick={() =>
                      setEditMaxPlayers((prev) =>
                        snapMaxPlayers(prev, editTeamSize) + editTeamSize
                      )
                    }
                    className="px-2.5 shrink-0"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </Button>
                </div>
                {editMaxPlayersError ? (
                  <p className="text-xs text-rose-400 font-medium">
                    {editMaxPlayersError}
                  </p>
                ) : (
                  <p className="text-xs text-cyan-300">
                    This creates {editMaxPlayers / editTeamSize}{" "}
                    {editFormat === "1v1" ? "solo seeds" : "teams"}
                  </p>
                )}
              </div>
              <Select
                label="Schedule Type"
                value={editScheduleType}
                onChange={(e) =>
                  setEditScheduleType(e.target.value as ScheduleType)
                }
              >
                <option value="round_robin">Round Robin</option>
                <option value="single_elimination">Single Elimination</option>
              </Select>
            </div>
            <Input
              label="Start Time"
              type="datetime-local"
              value={editStartTime}
              onChange={(e) => setEditStartTime(e.target.value)}
              required
            />
            <Select
              label="Region"
              value={editRegion}
              onChange={(e) =>
                setEditRegion(e.target.value as TournamentRegion)
              }
            >
              <option value="all">All Regions (Global)</option>
              <option value="reg1">Region 1: Asia, India</option>
              <option value="reg2">Region 2: EU, US</option>
            </Select>
            {editScheduleType === "single_elimination" && (
              <label className="flex h-10 items-center gap-3 rounded-xl border border-slate-700/80 bg-slate-950/80 px-3.5 text-sm text-slate-200 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={editIsThirdPlace}
                  onChange={(e) => setEditIsThirdPlace(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-600 bg-slate-900 text-cyan-500 focus:ring-cyan-400"
                />
                <span>Include third-place match</span>
              </label>
            )}
            <ThumbnailUploader
              value={editThumbnailUrl}
              onChange={setEditThumbnailUrl}
            />
            <div className="flex justify-end gap-3 pt-2">
              <Button
                variant="secondary"
                onClick={() => setEditModalOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" loading={busyAction}>
                Save Changes
              </Button>
            </div>
          </form>
        </Modal>

        {/* Confirm Lock Teams */}
        <ConfirmDialog
          open={lockConfirmOpen}
          onClose={() => setLockConfirmOpen(false)}
          onConfirm={handleLockTeams}
          title="Lock Tournament Teams?"
          description="Once locked, players cannot leave, teams cannot be regenerated, and player swaps are disabled."
          confirmLabel="Lock Teams"
          variant="primary"
          loading={busyAction}
        />

        {/* Confirm Delete Tournament */}
        <ConfirmDialog
          open={deleteConfirmOpen}
          onClose={() => setDeleteConfirmOpen(false)}
          onConfirm={handleDeleteTournament}
          title="Delete Tournament?"
          description={`Permanently delete "${tournament.title}" along with all registrations, teams, and matches?`}
          confirmLabel="Delete Forever"
          variant="danger"
          loading={busyAction}
        />
      </div>
    </AdminGuard>
  );
}
