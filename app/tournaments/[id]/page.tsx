"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  Calendar,
  CalendarDays,
  CheckCircle2,
  GitBranch,
  Lock,
  LogOut,
  Trophy,
  UserPlus,
  Users,
} from "lucide-react";
import { dataRepo } from "@/lib/data";
import { computeRoundRobinStandings } from "@/lib/logic";
import type {
  Match,
  PublicPlayerInfo,
  Registration,
  TeamWithMembers,
  Tournament,
} from "@/lib/types";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  FormatBadge,
  PlayerName,
  ProgressBar,
  RegionBadge,
  Skeleton,
  StatusBadge,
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
import { BracketView } from "@/components/tournaments/BracketView";
import { ScheduleView } from "@/components/tournaments/ScheduleView";
import { StandingsTable } from "@/components/tournaments/StandingsTable";
import { TournamentThumbnail } from "@/components/tournaments/TournamentThumbnail";
import { useSession } from "@/components/providers/SessionProvider";
import {
  formatDateTime,
  formatKdr,
  getFormatLabel,
  getRegionLabel,
} from "@/lib/utils";

export default function TournamentDetailPage() {
  const params = useParams<{ id: string }>();
  const tournamentId = params.id;
  const { user } = useSession();
  const { toast } = useToast();

  const [tournament, setTournament] = useState<Tournament | null>(null);
  const [registrations, setRegistrations] = useState<Registration[]>([]);
  const [publicPlayers, setPublicPlayers] = useState<PublicPlayerInfo[]>([]);
  const [teams, setTeams] = useState<TeamWithMembers[]>([]);
  const [matches, setMatches] = useState<Match[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [activeTab, setActiveTab] = useState("players");

  const loadData = useCallback(async () => {
    try {
      const [t, regs, pubPlayers, tTeams, tMatches] = await Promise.all([
        dataRepo.getTournamentById(tournamentId),
        dataRepo.getRegistrations(tournamentId),
        dataRepo.getPublicPlayers(),
        dataRepo.getTeams(tournamentId),
        dataRepo.getMatches(tournamentId),
      ]);
      setTournament(t);
      setRegistrations(regs);
      setPublicPlayers(pubPlayers);
      setTeams(tTeams);
      setMatches(tMatches);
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

  // Public player list: in-game info ONLY (from public_players view; never Discord or screenshots)
  const registeredPlayers: PublicPlayerInfo[] = useMemo(() => {
    const playerMap = new Map(publicPlayers.map((p) => [p.id, p]));
    return registrations
      .flatMap((reg): PublicPlayerInfo[] => {
        const p = playerMap.get(reg.player_id);
        if (!p) return [];
        return [
          {
            id: p.id,
            ign: p.ign,
            kdr: p.kdr,
            kdr_verified: p.kdr_verified,
            region: p.region,
            role: p.role,
            joined_at: reg.joined_at,
          },
        ];
      })
      .sort((a, b) => b.kdr - a.kdr);
  }, [publicPlayers, registrations]);

  const isJoined = Boolean(
    user && registrations.some((r) => r.player_id === user.id)
  );
  const seatsLeft = tournament
    ? Math.max(0, tournament.max_players - registrations.length)
    : 0;
  const isRegionMismatch = Boolean(
    user &&
      tournament &&
      tournament.region !== "all" &&
      tournament.region !== user.region
  );
  const isUnverified = Boolean(user && !user.kdr_verified);
  const isSuspended = Boolean(user && user.is_suspended);
  const canJoin = Boolean(
    tournament &&
      tournament.status === "open" &&
      seatsLeft > 0 &&
      !isJoined &&
      !isRegionMismatch &&
      !isUnverified &&
      !isSuspended
  );
  const canLeave = Boolean(
    tournament &&
      isJoined &&
      (tournament.status === "open" || tournament.status === "full")
  );
  const isLockedOrActive = Boolean(
    tournament &&
      (tournament.status === "teams_locked" ||
        tournament.status === "live" ||
        tournament.status === "finished")
  );

  const standings = useMemo(() => {
    if (!tournament || tournament.schedule_type !== "round_robin") return [];
    return computeRoundRobinStandings(teams, matches, true);
  }, [tournament, teams, matches]);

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

  const handleJoin = async () => {
    if (!user || !tournament) return;
    setBusy(true);
    try {
      await dataRepo.joinTournament(tournament.id, user.id);
      toast({
        title: `Joined ${tournament.title}!`,
        type: "success",
      });
      await loadData();
    } catch (err) {
      toast({
        title: err instanceof Error ? err.message : "Could not join tournament.",
        type: "error",
      });
    } finally {
      setBusy(false);
    }
  };

  const handleLeave = async () => {
    if (!user || !tournament) return;
    setBusy(true);
    try {
      await dataRepo.leaveTournament(tournament.id, user.id);
      toast({
        title: `Left ${tournament.title}`,
        description:
          tournament.status === "full"
            ? "A seat has reopened for other players."
            : undefined,
        type: "info",
      });
      await loadData();
    } catch (err) {
      toast({
        title: err instanceof Error ? err.message : "Could not leave tournament.",
        type: "error",
      });
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 space-y-6">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-44 w-full" />
        <Skeleton className="h-72 w-full" />
      </div>
    );
  }

  if (!tournament) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-16">
        <EmptyState
          icon={Trophy}
          title="Tournament not found"
          description="This tournament may have been removed or the link is invalid."
          action={
            <Link href="/tournaments">
              <Button>Back to Tournaments</Button>
            </Link>
          }
        />
      </div>
    );
  }

  const tabItems = [
    {
      id: "players",
      label: "Players",
      badge: `${registrations.length}/${tournament.max_players}`,
      icon: <Users className="h-4 w-4" />,
    },
    ...(teams.length > 0
      ? [
          {
            id: "teams",
            label: tournament.format === "1v1" ? "Seeds" : "Teams",
            badge: teams.length,
            icon: <Users className="h-4 w-4" />,
          },
        ]
      : []),
    ...(matches.length > 0
      ? [
          {
            id: "schedule",
            label: "Schedule",
            badge: matches.length,
            icon: <CalendarDays className="h-4 w-4" />,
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
        ]
      : []),
  ];

  const effectiveTab = tabItems.some((t) => t.id === activeTab)
    ? activeTab
    : "players";

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8 space-y-8">
      <Link
        href="/tournaments"
        className="inline-flex items-center gap-2 text-sm font-medium text-slate-400 hover:text-cyan-300 transition-colors"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Tournaments
      </Link>

      {/* Hero summary card */}
      <Card className="overflow-hidden">
        <TournamentThumbnail
          title={tournament.title}
          thumbnailUrl={tournament.thumbnail_url}
          format={tournament.format}
          subtitle={`${getFormatLabel(tournament.format)} • ${getRegionLabel(
            tournament.region
          )}`}
          sizes="(max-width: 1024px) 100vw, 1152px"
          priority
        />

        <div className="p-6 sm:p-8 space-y-6">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <FormatBadge format={tournament.format} />
              <RegionBadge region={tournament.region} />
              <StatusBadge status={tournament.status} />
              <Badge variant="slate">
                {tournament.schedule_type === "round_robin"
                  ? "Round Robin"
                  : "Single Elimination"}
              </Badge>
            </div>
            <h1 className="text-2xl sm:text-4xl font-extrabold text-white">
              {tournament.title}
            </h1>
            {tournament.description && (
              <p className="whitespace-pre-line text-sm text-slate-300 max-w-2xl leading-relaxed">
                {tournament.description}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-slate-300">
              <span className="inline-flex items-center gap-2">
                <Calendar className="h-4 w-4 text-cyan-400" />
                {formatDateTime(tournament.start_time)}
              </span>
              <span className="inline-flex items-center gap-2">
                <Users className="h-4 w-4 text-violet-400" />
                {tournament.team_size === 1
                  ? "1v1 Solo Seeds"
                  : `${tournament.team_size} players per team`}
              </span>
            </div>
          </div>

          {/* Join / Leave Action Box */}
          <div className="flex flex-col items-stretch sm:items-end gap-3 lg:min-w-[260px]">
            {!user ? (
              tournament.status === "full" || seatsLeft === 0 ? (
                <Button variant="secondary" disabled className="w-full sm:w-auto">
                  <Lock className="h-4 w-4" />
                  Full
                </Button>
              ) : tournament.status === "open" ? (
                <Link href="/login" className="w-full sm:w-auto">
                  <Button variant="primary" size="lg" className="w-full">
                    <UserPlus className="h-4 w-4" />
                    Log in to Join
                  </Button>
                </Link>
              ) : (
                <Button variant="secondary" disabled>
                  Registration Closed
                </Button>
              )
            ) : isJoined ? (
              <div className="flex flex-col items-stretch sm:items-end gap-2 w-full sm:w-auto">
                <div className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-300">
                  <CheckCircle2 className="h-4 w-4" />
                  You are registered
                </div>
                {canLeave ? (
                  <Button
                    variant="secondary"
                    size="md"
                    onClick={handleLeave}
                    loading={busy}
                  >
                    <LogOut className="h-4 w-4" />
                    Leave Tournament
                  </Button>
                ) : (
                  isLockedOrActive && (
                    <span className="inline-flex items-center gap-1.5 text-xs text-slate-400">
                      <Lock className="h-3.5 w-3.5 text-violet-400" />
                      Teams locked — cannot leave
                    </span>
                  )
                )}
              </div>
            ) : isSuspended ? (
              <Button variant="secondary" disabled size="lg">
                <Lock className="h-4 w-4" />
                Account suspended
              </Button>
            ) : isUnverified && tournament.status === "open" ? (
              <Button
                variant="secondary"
                disabled
                size="lg"
                className="text-xs sm:text-sm"
              >
                <Lock className="h-4 w-4 shrink-0" />
                Your KDR is waiting for admin verification
              </Button>
            ) : tournament.status === "full" || seatsLeft === 0 ? (
              <Button variant="secondary" disabled size="lg">
                <Lock className="h-4 w-4" />
                Full
              </Button>
            ) : isRegionMismatch && tournament.status === "open" ? (
              <Button
                variant="secondary"
                disabled
                size="lg"
                className="text-xs sm:text-sm"
              >
                <Lock className="h-4 w-4 shrink-0" />
                This tournament is for {getRegionLabel(tournament.region, true)}
              </Button>
            ) : canJoin ? (
              <Button
                variant="primary"
                size="lg"
                onClick={handleJoin}
                loading={busy}
              >
                <UserPlus className="h-4 w-4" />
                Join Tournament ({seatsLeft} left)
              </Button>
            ) : (
              <Button variant="secondary" disabled>
                Registration Closed
              </Button>
            )}
          </div>
        </div>

        <ProgressBar
          current={registrations.length}
          max={tournament.max_players}
          label="Tournament Capacity"
        />
        </div>
      </Card>

      {championTeam && (
        <div className="rounded-2xl border border-amber-400/45 bg-gradient-to-r from-amber-500/15 via-orange-500/10 to-violet-500/15 p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 shadow-xl shadow-amber-950/20">
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-amber-400/20 border border-amber-400/40 text-amber-300">
              <Trophy className="h-6 w-6" />
            </div>
            <div>
              <p className="text-xs font-mono uppercase tracking-widest text-amber-300">
                Tournament Champion
              </p>
              <h2 className="text-xl sm:text-2xl font-extrabold text-white">
                {championTeam.name}
              </h2>
              <p className="text-xs text-slate-300">
                {championTeam.members.map((m) => m.ign).join(" • ")}
              </p>
            </div>
          </div>
          <Badge variant="orange" className="self-start sm:self-center">
            Avg KDR {formatKdr(championTeam.avg_kdr)}
          </Badge>
        </div>
      )}

      {/* Tabs */}
      <div className="space-y-6">
        <Tabs
          items={tabItems}
          activeTab={effectiveTab}
          onChange={setActiveTab}
        />

        {effectiveTab === "players" && (
          <Card>
            <CardHeader>
              <CardTitle>Registered Competitors</CardTitle>
            </CardHeader>
            <CardContent>
              {registeredPlayers.length === 0 ? (
                <EmptyState
                  icon={Users}
                  title="No players registered yet"
                  description="Be the first Smash Karts player to grab a seat."
                />
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead className="w-14">#</TableHead>
                      <TableHead>Player</TableHead>
                      <TableHead>Region</TableHead>
                      <TableHead>KDR</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {registeredPlayers.map((p, idx) => (
                      <TableRow key={p.id}>
                        <TableCell className="font-mono text-slate-400">
                          {idx + 1}
                        </TableCell>
                        <TableCell className="font-mono font-bold text-white">
                          <PlayerName ign={p.ign} />
                          {user?.id === p.id && (
                            <span className="ml-2 rounded bg-cyan-500/20 px-1.5 py-0.5 text-[10px] font-sans text-cyan-300">
                              YOU
                            </span>
                          )}
                        </TableCell>
                        <TableCell>
                          <RegionBadge region={p.region} short />
                        </TableCell>
                        <TableCell className="font-mono font-semibold text-cyan-300 tabular-nums">
                          {formatKdr(p.kdr)}
                        </TableCell>
                        <TableCell>
                          <VerifiedBadge verified={p.kdr_verified} />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        )}

        {effectiveTab === "teams" && (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {teams.map((team, idx) => (
              <Card key={team.id} className="p-5 space-y-4">
                <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-3">
                  <div>
                    <span className="text-[11px] font-mono uppercase tracking-wider text-slate-500">
                      {tournament.format === "1v1"
                        ? `Seed #${idx + 1}`
                        : "Squad"}
                    </span>
                    <h3 className="text-lg font-bold text-white">{team.name}</h3>
                  </div>
                  <div className="text-right">
                    <span className="text-[11px] uppercase tracking-wider text-slate-500">
                      Avg KDR
                    </span>
                    <p className="font-mono text-lg font-extrabold text-cyan-300 tabular-nums">
                      {formatKdr(team.avg_kdr)}
                    </p>
                  </div>
                </div>

                <div className="space-y-2">
                  {team.members.map((member) => (
                    <div
                      key={member.id}
                      className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/60 px-3 py-2"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="truncate font-mono text-sm font-semibold text-slate-100">
                          <PlayerName ign={member.ign} />
                        </span>
                        <VerifiedBadge verified={member.kdr_verified} />
                      </div>
                      <span className="font-mono text-xs font-bold text-cyan-300 tabular-nums pl-2">
                        {formatKdr(member.kdr)}
                      </span>
                    </div>
                  ))}
                </div>
              </Card>
            ))}
          </div>
        )}

        {effectiveTab === "schedule" && (
          <ScheduleView
            matches={matches}
            teams={teams}
            scheduleType={tournament.schedule_type}
          />
        )}

        {effectiveTab === "standings" && (
          <Card>
            <CardHeader>
              <CardTitle>
                {tournament.schedule_type === "single_elimination"
                  ? "Tournament Bracket"
                  : "Round Robin Standings"}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {tournament.schedule_type === "single_elimination" ? (
                <BracketView matches={matches} teams={teams} />
              ) : (
                <StandingsTable rows={standings} />
              )}
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
