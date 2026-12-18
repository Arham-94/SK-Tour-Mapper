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
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Settings,
  Trash2,
  Trophy,
  UserMinus,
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
  PlayerName,
  ProgressBar,
  RegionBadge,
  Select,
  Skeleton,
  StatusBadge,
  SuspendedBadge,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Tabs,
  VerifiedBadge,
  useToast,
} from "@/components/ui";
import { AdminGuard } from "@/components/admin/AdminGuard";
import { BracketView } from "@/components/tournaments/BracketView";
import { ScheduleView } from "@/components/tournaments/ScheduleView";
import { StandingsTable } from "@/components/tournaments/StandingsTable";
import { ThumbnailUploader } from "@/components/tournaments/ThumbnailUploader";
import { TournamentThumbnail } from "@/components/tournaments/TournamentThumbnail";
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
  const [activeTab, setActiveTab] = useState("players");

  // Players tab state
  const [playerSearch, setPlayerSearch] = useState("");
  const [removePlayerTarget, setRemovePlayerTarget] = useState<Profile | null>(
    null
  );
  const [removedWhileTeamsExist, setRemovedWhileTeamsExist] = useState(false);

  // Score inputs state keyed by matchId
  const [scoreInputs, setScoreInputs] = useState<
    Record<string, { a: string; b: string }>
  >({});
  const [savingMatchId, setSavingMatchId] = useState<string | null>(null);

  // Superadmin modals & swap state
  const [unverifiedModalOpen, setUnverifiedModalOpen] = useState(false);
  const [lockConfirmOpen, setLockConfirmOpen] = useState(false);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [busyAction, setBusyAction] = useState(false);

  const [swapSlotA, setSwapSlotA] = useState<{
    teamId: string;
    player: Profile;
  } | null>(null);
  const [swapSlotB, setSwapSlotB] = useState<{
    teamId: string;
    player: Profile;
  } | null>(null);

  // Settings / Edit form state
  const [editTitle, setEditTitle] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editFormat, setEditFormat] = useState<TournamentFormat>("2v2");
  const [editTeamSize, setEditTeamSize] = useState(2);
  const [editMaxPlayers, setEditMaxPlayers] = useState(16);
  const [editStartTime, setEditStartTime] = useState("");
  const [editScheduleType, setEditScheduleType] =
    useState<ScheduleType>("round_robin");
  const [editRegion, setEditRegion] = useState<TournamentRegion>("all");
  const [editThumbnailUrl, setEditThumbnailUrl] = useState<string | null>(null);
  const [editIsThirdPlace, setEditIsThirdPlace] = useState(false);

  const isSuperadmin = user?.role === "superuser";

  const syncEditFields = useCallback((t: Tournament) => {
    setEditTitle(t.title);
    setEditDescription(t.description ?? "");
    setEditFormat(t.format);
    setEditTeamSize(t.team_size);
    setEditMaxPlayers(t.max_players);
    setEditStartTime(toLocalInputValue(t.start_time));
    setEditScheduleType(t.schedule_type);
    setEditRegion(t.region);
    setEditThumbnailUrl(t.thumbnail_url);
    setEditIsThirdPlace(t.is_third_place);
  }, []);

  const loadData = useCallback(async () => {
    try {
      const [t, regs, profs, tTeams, tMatches] = await Promise.all([
        dataRepo.getTournamentById(tournamentId),
        dataRepo.getRegistrations(tournamentId),
        dataRepo.getProfiles(),
        dataRepo.getTeams(tournamentId),
        dataRepo.getMatches(tournamentId),
      ]);

      setTournament(t);
      if (t) syncEditFields(t);
      setRegistrations(regs);
      setProfiles(profs);
      setTeams(tTeams);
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
  }, [tournamentId, syncEditFields]);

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

  const profileMap = useMemo(
    () => new Map(profiles.map((p) => [p.id, p])),
    [profiles]
  );

  const anyMatchPlayed = matches.some(
    (m) => m.status === "live" || (m.status === "completed" && !m.is_bye)
  );
  const anyCompletedMatch = matches.some(
    (m) => m.status === "completed" && !m.is_bye
  );

  const registeredEntries = useMemo(() => {
    return registrations
      .map((reg) => {
        const p = profileMap.get(reg.player_id);
        return p ? { reg, profile: p } : null;
      })
      .filter(
        (entry): entry is { reg: Registration; profile: Profile } =>
          entry !== null
      )
      .sort((a, b) => b.profile.kdr - a.profile.kdr);
  }, [profileMap, registrations]);

  const filteredRegisteredEntries = useMemo(() => {
    const q = playerSearch.trim().toLowerCase();
    if (!q) return registeredEntries;
    return registeredEntries.filter(
      ({ profile }) =>
        profile.ign.toLowerCase().includes(q) ||
        profile.discord_username.toLowerCase().includes(q) ||
        profile.skid.toLowerCase().includes(q)
    );
  }, [registeredEntries, playerSearch]);

  const unverifiedRegistered = useMemo(
    () => registeredEntries.map((e) => e.profile).filter((p) => !p.kdr_verified),
    [registeredEntries]
  );

  const isTeamsLocked = Boolean(
    tournament &&
      (tournament.status === "teams_locked" ||
        tournament.status === "live" ||
        tournament.status === "finished")
  );
  const teamsFrozen = isTeamsLocked || matches.length > 0;

  // Detect whether current teams differ from registered players before locking
  const teamsOutOfDate = useMemo(() => {
    if (isTeamsLocked || teams.length === 0) return false;
    if (removedWhileTeamsExist) return true;
    const regIds = new Set(registrations.map((r) => r.player_id));
    const teamMemberIds = new Set(
      teams.flatMap((team) => team.members.map((m) => m.id))
    );
    if (regIds.size !== teamMemberIds.size) return true;
    for (const id of teamMemberIds) {
      if (!regIds.has(id)) return true;
    }
    return false;
  }, [isTeamsLocked, teams, registrations, removedWhileTeamsExist]);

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

    const getKdrList = (members: typeof teamA.members) =>
      members.map((m) => ({
        kdr: profileMap.get(m.id)?.kdr ?? m.kdr,
      }));

    const nextMembersA = teamA.members.map((m) =>
      m.id === swapSlotA.player.id ? swapSlotB.player : m
    );
    const nextMembersB = teamB.members.map((m) =>
      m.id === swapSlotB.player.id ? swapSlotA.player : m
    );

    const newAvgA = calculateAvgKdr(getKdrList(nextMembersA));
    const newAvgB = calculateAvgKdr(getKdrList(nextMembersB));

    return {
      teamA,
      teamB,
      newAvgA,
      newAvgB,
      deltaA: roundTwoDecimals(newAvgA - teamA.avg_kdr),
      deltaB: roundTwoDecimals(newAvgB - teamB.avg_kdr),
    };
  }, [swapSlotA, swapSlotB, teams, profileMap]);

  const runGenerateTeams = async () => {
    if (!tournament) return;
    setBusyAction(true);
    try {
      await dataRepo.generateTournamentTeams(tournament.id);
      setSwapSlotA(null);
      setSwapSlotB(null);
      setUnverifiedModalOpen(false);
      setRemovedWhileTeamsExist(false);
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
      toast({ title: `${player.ign} verified`, type: "success" });
      await loadData();
    } catch (err) {
      toast({
        title: err instanceof Error ? err.message : "Failed to verify",
        type: "error",
      });
    }
  };

  const handleRemovePlayerFromTournament = async () => {
    if (!tournament || !removePlayerTarget || !isSuperadmin) return;
    setBusyAction(true);
    try {
      await dataRepo.adminRemoveFromTournament(
        tournament.id,
        removePlayerTarget.id
      );
      if (teams.length > 0 || matches.length > 0) {
        setRemovedWhileTeamsExist(true);
      }
      toast({
        title: `Removed ${removePlayerTarget.ign} from tournament`,
        type: "success",
      });
      setRemovePlayerTarget(null);
      await loadData();
    } catch (err) {
      toast({
        title:
          err instanceof Error ? err.message : "Failed to remove player",
        type: "error",
      });
    } finally {
      setBusyAction(false);
    }
  };

  const handleResetTeamsAndSchedule = async () => {
    if (!tournament || !isSuperadmin) return;
    setBusyAction(true);
    try {
      await dataRepo.resetTeamsAndSchedule(tournament.id);
      setResetConfirmOpen(false);
      setRemovedWhileTeamsExist(false);
      setSwapSlotA(null);
      setSwapSlotB(null);
      toast({
        title: "Teams and schedule cleared",
        description: "Tournament capacity status updated.",
        type: "success",
      });
      await loadData();
    } catch (err) {
      toast({
        title:
          err instanceof Error
            ? err.message
            : "Failed to reset teams and schedule",
        type: "error",
      });
    } finally {
      setBusyAction(false);
    }
  };

  const handleSelectPlayerForSwap = (teamId: string, player: Profile) => {
    if (!isSuperadmin || teamsFrozen || tournament?.format === "1v1") return;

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
        title: `Swapped ${swapSlotA.player.ign} ↔ ${swapSlotB.player.ign}`,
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
      setActiveTab("schedule");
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
    if (!tournament || !isSuperadmin) return;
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

  const editMaxPlayersError = validateMaxPlayers(editMaxPlayers, editTeamSize);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tournament || !isSuperadmin) return;
    if (!editTitle.trim()) {
      toast({ title: "Tournament title is required.", type: "error" });
      return;
    }
    if (editDescription.trim().length > 1000) {
      toast({
        title: "Description must be 1000 characters or less.",
        type: "error",
      });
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
        description: editDescription.trim() || null,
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
      toast({ title: "Tournament settings updated", type: "success" });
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

  const tabItems = useMemo(() => {
    if (!tournament) return [];
    const playableCount = matches.filter(
      (m) => !m.is_bye && m.team_a && m.team_b
    ).length;

    if (isSuperadmin) {
      return [
        {
          id: "players",
          label: "Players",
          badge: registrations.length,
          icon: <Users className="h-4 w-4" />,
        },
        {
          id: "teams",
          label: tournament.format === "1v1" ? "Seeds" : "Teams",
          badge: teams.length,
          icon: <ArrowLeftRight className="h-4 w-4" />,
        },
        {
          id: "schedule",
          label:
            tournament.schedule_type === "single_elimination"
              ? "Bracket / Schedule"
              : "Schedule / Standings",
          badge: matches.length,
          icon:
            tournament.schedule_type === "single_elimination" ? (
              <GitBranch className="h-4 w-4" />
            ) : (
              <CalendarDays className="h-4 w-4" />
            ),
        },
        {
          id: "results",
          label: "Results",
          badge: playableCount,
          icon: <Trophy className="h-4 w-4" />,
        },
        {
          id: "settings",
          label: "Settings",
          icon: <Settings className="h-4 w-4" />,
        },
      ];
    }

    return [
      {
        id: "players",
        label: "Players",
        badge: registrations.length,
        icon: <Users className="h-4 w-4" />,
      },
      {
        id: "schedule",
        label:
          tournament.schedule_type === "single_elimination"
            ? "Bracket / Schedule"
            : "Schedule / Standings",
        badge: matches.length,
        icon:
          tournament.schedule_type === "single_elimination" ? (
            <GitBranch className="h-4 w-4" />
          ) : (
            <CalendarDays className="h-4 w-4" />
          ),
      },
      {
        id: "results",
        label: "Results",
        badge: playableCount,
        icon: <Trophy className="h-4 w-4" />,
      },
    ];
  }, [
    tournament,
    isSuperadmin,
    registrations.length,
    teams.length,
    matches,
  ]);

  const effectiveTab = tabItems.some((t) => t.id === activeTab)
    ? activeTab
    : "players";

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
          <TournamentThumbnail
            title={tournament.title}
            thumbnailUrl={tournament.thumbnail_url}
            format={tournament.format}
            sizes="(max-width: 1024px) 100vw, 1152px"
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
                {tournament.description && (
                  <p className="whitespace-pre-line text-sm text-slate-300 max-w-2xl">
                    {tournament.description}
                  </p>
                )}
                <p className="text-xs text-slate-400">
                  Starts {formatDateTime(tournament.start_time)} • Team size:{" "}
                  {tournament.team_size} • Registered: {registrations.length} /{" "}
                  {tournament.max_players}
                </p>
              </div>

              {isSuperadmin && (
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
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setActiveTab("settings")}
                  >
                    <Settings className="h-3.5 w-3.5" />
                    Settings
                  </Button>
                </div>
              )}
            </div>

            <ProgressBar
              current={registrations.length}
              max={tournament.max_players}
            />

            {/* Superadmin Action Toolbar */}
            {isSuperadmin && (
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

                {(teams.length > 0 || matches.length > 0) && (
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={busyAction || anyCompletedMatch}
                    title={
                      anyCompletedMatch
                        ? "Cannot reset after a match has been completed."
                        : "Delete teams and schedule and reopen registrations"
                    }
                    onClick={() => setResetConfirmOpen(true)}
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Reset teams and schedule
                  </Button>
                )}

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

        {teamsOutOfDate && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/45 bg-amber-500/10 p-4 text-sm text-amber-100">
            <div className="flex items-center gap-2.5">
              <AlertTriangle className="h-5 w-5 text-amber-400 shrink-0" />
              <span>
                <strong>Teams are out of date. Regenerate them.</strong>{" "}
                Registrations changed after teams were generated.
              </span>
            </div>
            {isSuperadmin && !teamsFrozen && (
              <Button
                size="sm"
                variant="accent"
                disabled={busyAction}
                onClick={handleRequestGenerateTeams}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Regenerate Teams
              </Button>
            )}
          </div>
        )}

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
            <Badge variant="orange">
              Avg KDR {formatKdr(championTeam.avg_kdr)}
            </Badge>
          </div>
        )}

        {/* Tabs */}
        <Tabs
          activeTab={effectiveTab}
          onChange={setActiveTab}
          items={tabItems}
        />

        {/* Players Tab */}
        {effectiveTab === "players" && (
          <Card>
            <CardHeader className="space-y-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <CardTitle>
                    Registered players {registrations.length} /{" "}
                    {tournament.max_players}
                  </CardTitle>
                  {!isSuperadmin && (
                    <p className="mt-1 text-xs text-slate-400">
                      Read-only roster view. Only a superadmin can remove players or reset teams.
                    </p>
                  )}
                </div>
                <div className="relative w-full sm:w-72">
                  <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-500" />
                  <Input
                    aria-label="Search registered players"
                    placeholder="Search IGN, Discord, or SKID..."
                    value={playerSearch}
                    onChange={(e) => setPlayerSearch(e.target.value)}
                    className="pl-10"
                  />
                </div>
              </div>
              <ProgressBar
                current={registrations.length}
                max={tournament.max_players}
              />
            </CardHeader>
            <CardContent className="p-0">
              {filteredRegisteredEntries.length === 0 ? (
                <div className="p-6">
                  <EmptyState
                    icon={Users}
                    title={
                      registrations.length === 0
                        ? "No players registered yet"
                        : "No matching players"
                    }
                    description={
                      registrations.length === 0
                        ? "Players will appear here once they join this tournament."
                        : "Try clearing your search query."
                    }
                  />
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead>IGN</TableHead>
                      <TableHead>Discord</TableHead>
                      <TableHead>SKID</TableHead>
                      <TableHead>KDR</TableHead>
                      <TableHead>Region</TableHead>
                      <TableHead>Verified</TableHead>
                      <TableHead>Joined</TableHead>
                      {isSuperadmin && (
                        <TableHead className="text-right">Actions</TableHead>
                      )}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredRegisteredEntries.map(({ reg, profile }) => (
                      <TableRow key={profile.id}>
                        <TableCell>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-mono font-bold text-white">
                              <PlayerName ign={profile.ign} />
                            </span>
                            {profile.is_suspended && (
                              <SuspendedBadge />
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="font-mono text-xs text-slate-300">
                          {profile.discord_username}
                        </TableCell>
                        <TableCell className="font-mono text-xs text-slate-300">
                          {profile.skid}
                        </TableCell>
                        <TableCell className="font-mono font-bold text-cyan-300 tabular-nums">
                          {formatKdr(profile.kdr)}
                        </TableCell>
                        <TableCell>
                          <RegionBadge region={profile.region} short />
                        </TableCell>
                        <TableCell>
                          <VerifiedBadge verified={profile.kdr_verified} />
                        </TableCell>
                        <TableCell className="text-xs text-slate-400">
                          {formatDateTime(reg.joined_at)}
                        </TableCell>
                        {isSuperadmin && (
                          <TableCell className="text-right">
                            <Button
                              size="sm"
                              variant="danger"
                              disabled={busyAction}
                              onClick={() => setRemovePlayerTarget(profile)}
                            >
                              <UserMinus className="h-3.5 w-3.5" />
                              Remove
                            </Button>
                          </TableCell>
                        )}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        )}

        {/* Teams Tab (Superadmin) */}
        {effectiveTab === "teams" && isSuperadmin && (
          <div className="space-y-5">
            {!teamsFrozen &&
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
                        const fullProfile = profileMap.get(member.id);
                        const isSelected =
                          swapSlotA?.player.id === member.id ||
                          swapSlotB?.player.id === member.id;
                        const canSwap =
                          isSuperadmin &&
                          !teamsFrozen &&
                          tournament.format !== "1v1" &&
                          Boolean(fullProfile);

                        return (
                          <button
                            key={member.id}
                            type="button"
                            disabled={!canSwap}
                            onClick={() =>
                              fullProfile &&
                              handleSelectPlayerForSwap(team.id, fullProfile)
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
                                  <PlayerName ign={member.ign} />
                                </span>
                                <VerifiedBadge verified={member.kdr_verified} />
                              </div>
                              {fullProfile && (
                                <p className="text-[11px] font-mono text-slate-400 truncate">
                                  SKID: {fullProfile.skid} • Discord:{" "}
                                  {fullProfile.discord_username}
                                </p>
                              )}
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

        {/* Bracket / Schedule Tab */}
        {effectiveTab === "schedule" && (
          <div className="space-y-6">
            {matches.length === 0 ? (
              <Card>
                <CardContent className="p-6">
                  <EmptyState
                    icon={CalendarDays}
                    title="Schedule not generated"
                    description={
                      isSuperadmin
                        ? "Generate teams first, then click Generate Schedule above."
                        : "A superadmin must generate the schedule before matches appear."
                    }
                  />
                </CardContent>
              </Card>
            ) : tournament.schedule_type === "single_elimination" ? (
              <Card>
                <CardHeader>
                  <CardTitle>Tournament Bracket</CardTitle>
                </CardHeader>
                <CardContent>
                  <BracketView matches={matches} teams={teams} />
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-6">
                <Card>
                  <CardHeader>
                    <CardTitle>Live Standings</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <StandingsTable rows={standings} />
                  </CardContent>
                </Card>
                <ScheduleView
                  matches={matches}
                  teams={teams}
                  scheduleType={tournament.schedule_type}
                />
              </div>
            )}
          </div>
        )}

        {/* Results / Score Entry Tab */}
        {effectiveTab === "results" && (
          <div className="space-y-6">
            {matches.length === 0 ? (
              <EmptyState
                icon={Trophy}
                title="No schedule generated yet"
                description={
                  isSuperadmin
                    ? "Generate teams first, then click Generate Schedule above."
                    : "A superadmin must generate the match schedule before scores can be entered."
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

        {/* Settings Tab (Superadmin) */}
        {effectiveTab === "settings" && isSuperadmin && (
          <div className="grid gap-6 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle>Tournament Settings</CardTitle>
              </CardHeader>
              <CardContent>
                <form
                  onSubmit={handleSaveSettings}
                  className="space-y-4"
                  noValidate
                >
                  <Input
                    label="Title"
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    required
                  />
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label
                        htmlFor="edit-tournament-description"
                        className="block text-sm font-medium text-slate-200"
                      >
                        Description{" "}
                        <span className="text-slate-500">(optional)</span>
                      </label>
                      <span
                        className={`text-xs font-mono ${
                          editDescription.length > 1000
                            ? "text-rose-400"
                            : "text-slate-400"
                        }`}
                      >
                        {editDescription.length} / 1000
                      </span>
                    </div>
                    <textarea
                      id="edit-tournament-description"
                      rows={4}
                      maxLength={1000}
                      placeholder="Rules, lobby check-in details, prize pool..."
                      value={editDescription}
                      onChange={(e) => setEditDescription(e.target.value)}
                      className="w-full rounded-xl border border-slate-700/80 bg-slate-950/80 px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none focus:ring-2 focus:ring-cyan-400/20"
                    />
                  </div>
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
                        setEditMaxPlayers((prev) =>
                          snapMaxPlayers(prev, nextSize)
                        );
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
                        setEditMaxPlayers((prev) =>
                          snapMaxPlayers(prev, nextSize)
                        );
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
                                snapMaxPlayers(prev, editTeamSize) -
                                  editTeamSize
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
                          value={
                            Number.isNaN(editMaxPlayers) ? "" : editMaxPlayers
                          }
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
                            setEditMaxPlayers(
                              (prev) =>
                                snapMaxPlayers(prev, editTeamSize) +
                                editTeamSize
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
                      <option value="single_elimination">
                        Single Elimination
                      </option>
                    </Select>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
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
                  </div>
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
                    <Button type="submit" loading={busyAction}>
                      <Save className="h-4 w-4" />
                      Save Changes
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>

            <Card className="h-fit border-rose-500/30">
              <CardHeader>
                <CardTitle className="text-rose-300">Danger Zone</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2 text-xs text-slate-400">
                  <p>
                    Resetting teams and schedule removes generated teams and matches and reopens registration based on current capacity.
                  </p>
                  <Button
                    variant="secondary"
                    className="w-full"
                    disabled={
                      busyAction ||
                      anyCompletedMatch ||
                      (teams.length === 0 && matches.length === 0)
                    }
                    onClick={() => setResetConfirmOpen(true)}
                  >
                    <RotateCcw className="h-4 w-4" />
                    Reset teams and schedule
                  </Button>
                  {anyCompletedMatch && (
                    <p className="text-[11px] text-amber-300">
                      Reset is blocked because at least one match is already completed.
                    </p>
                  )}
                </div>

                <div className="border-t border-slate-800 pt-4 space-y-2">
                  <p className="text-xs text-slate-400">
                    Permanently delete this tournament and all associated rosters and match records.
                  </p>
                  <Button
                    variant="danger"
                    className="w-full"
                    onClick={() => setDeleteConfirmOpen(true)}
                  >
                    <Trash2 className="h-4 w-4" />
                    Delete Tournament
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>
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
                      <PlayerName ign={p.ign} />
                    </p>
                    <p className="text-xs text-slate-400">
                      SKID: {p.skid} • Discord: {p.discord_username} • KDR:{" "}
                      {formatKdr(p.kdr)}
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

        {/* Confirm Remove Player from Tournament */}
        <ConfirmDialog
          open={Boolean(removePlayerTarget)}
          onClose={() => setRemovePlayerTarget(null)}
          onConfirm={handleRemovePlayerFromTournament}
          title={`Remove ${removePlayerTarget?.ign ?? "player"}?`}
          description="Removes this player's registration and any unlocked team assignment in this tournament. If the tournament was full, a seat will reopen."
          confirmLabel="Remove from tournament"
          variant="danger"
          loading={busyAction}
        />

        {/* Confirm Reset Teams & Schedule */}
        <ConfirmDialog
          open={resetConfirmOpen}
          onClose={() => setResetConfirmOpen(false)}
          onConfirm={handleResetTeamsAndSchedule}
          title="Reset Teams and Schedule?"
          description="Deletes all generated teams and matches for this tournament and sets status back to Open (or Full if registrations equal max players). Blocked if any match is completed."
          confirmLabel="Reset Teams & Schedule"
          variant="danger"
          loading={busyAction}
        />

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
