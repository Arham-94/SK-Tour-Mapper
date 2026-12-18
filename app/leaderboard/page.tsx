"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Crown, Medal, Search, Shield, Users } from "lucide-react";
import { dataRepo } from "@/lib/data";
import { groupAndSortLeaderboard } from "@/lib/logic";
import type { PublicPlayerInfo, TournamentRegion, UserRole } from "@/lib/types";
import {
  Badge,
  Card,
  CardContent,
  EmptyState,
  Input,
  PlayerName,
  RegionBadge,
  Select,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  VerifiedBadge,
} from "@/components/ui";
import { formatKdr, roleLabel } from "@/lib/utils";

function renderGroupHeader(role: UserRole, count: number) {
  if (role === "superuser") {
    return (
      <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-slate-800/80 bg-orange-500/5">
        <div className="flex items-center gap-2">
          <Badge variant="orange">
            <Crown className="h-3.5 w-3.5" />
            {roleLabel("superuser")}
          </Badge>
          <span className="text-xs text-slate-400">Tournament Directors</span>
        </div>
        <span className="text-xs font-mono text-slate-400">{count}</span>
      </div>
    );
  }
  if (role === "admin") {
    return (
      <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-slate-800/80 bg-cyan-500/5">
        <div className="flex items-center gap-2">
          <Badge variant="cyan">
            <Shield className="h-3.5 w-3.5" />
            {roleLabel("admin")}
          </Badge>
          <span className="text-xs text-slate-400">Match Marshals</span>
        </div>
        <span className="text-xs font-mono text-slate-400">{count}</span>
      </div>
    );
  }
  return (
    <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-slate-800/80 bg-slate-900/40">
      <div className="flex items-center gap-2">
        <span className="text-xs font-mono font-bold uppercase tracking-wider text-slate-200">
          {roleLabel("player")}s
        </span>
      </div>
      <span className="text-xs font-mono text-slate-400">{count}</span>
    </div>
  );
}

function renderRankCell(groupRole: UserRole, index: number) {
  const rank = index + 1;
  if (groupRole === "player" && index < 3) {
    const medalColor =
      index === 0
        ? "text-amber-400"
        : index === 1
          ? "text-slate-300"
          : "text-amber-600";
    return (
      <span className={`inline-flex items-center gap-1.5 ${medalColor}`}>
        <Medal className="h-4 w-4 shrink-0" />
        {rank}
      </span>
    );
  }
  return <span className="text-slate-400">{rank}</span>;
}

export default function LeaderboardPage() {
  const [players, setPlayers] = useState<PublicPlayerInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [includeUnverified, setIncludeUnverified] = useState(false);
  const [regionFilter, setRegionFilter] = useState<TournamentRegion>("all");
  const [search, setSearch] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const list = await dataRepo.getPublicPlayers();
        if (active) setPlayers(list);
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, []);

  const groups = useMemo(
    () =>
      groupAndSortLeaderboard(players, {
        includeUnverified,
        regionFilter,
        search,
      }),
    [players, includeUnverified, regionFilter, search]
  );

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-mono uppercase tracking-widest text-orange-400">
            Global Rankings
          </p>
          <h1 className="mt-1 text-3xl font-extrabold text-white">
            Leaderboard
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Ranked by KDR within each group. Showing in-game names (IGN) only.
          </p>
        </div>

        <label className="inline-flex items-center gap-3 rounded-xl border border-slate-800 bg-[#0d1326] px-4 py-2.5 text-sm font-medium text-slate-200 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={includeUnverified}
            onChange={(e) => setIncludeUnverified(e.target.checked)}
            className="h-4 w-4 rounded border-slate-600 bg-slate-900 text-cyan-500 focus:ring-cyan-400"
          />
          Include unverified players
        </label>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1 max-w-sm">
          <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-500" />
          <Input
            aria-label="Search IGN"
            placeholder="Search by IGN..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-10"
          />
        </div>
        <div className="w-full sm:w-56">
          <Select
            aria-label="Filter by region"
            value={regionFilter}
            onChange={(e) =>
              setRegionFilter(e.target.value as TournamentRegion)
            }
          >
            <option value="all">All Regions</option>
            <option value="reg1">Region 1: Asia, India</option>
            <option value="reg2">Region 2: EU, US</option>
          </Select>
        </div>
      </div>

      {loading ? (
        <Skeleton className="h-96 w-full" />
      ) : groups.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No players found"
          description="Try including unverified players or clearing your search."
        />
      ) : (
        <div className="space-y-6">
          {groups.map((group) => (
            <Card key={group.role} className="overflow-hidden">
              {renderGroupHeader(group.role, group.players.length)}
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead className="w-12 sm:w-16 px-3 sm:px-4">
                        Rank
                      </TableHead>
                      <TableHead className="px-3 sm:px-4">Player</TableHead>
                      <TableHead className="px-2 sm:px-4">Region</TableHead>
                      <TableHead className="hidden sm:table-cell px-4">
                        Status
                      </TableHead>
                      <TableHead className="text-right px-3 sm:px-4">
                        KDR
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {group.players.map((player, idx) => (
                      <TableRow key={player.id}>
                        <TableCell className="font-mono font-bold px-3 sm:px-4 py-2.5 sm:py-3.5">
                          {renderRankCell(group.role, idx)}
                        </TableCell>
                        <TableCell className="px-3 sm:px-4 py-2.5 sm:py-3.5">
                          <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-2">
                            <span className="font-mono font-bold text-white truncate max-w-[140px] sm:max-w-none">
                              <PlayerName ign={player.ign} />
                            </span>
                            <span className="sm:hidden">
                              <VerifiedBadge verified={player.kdr_verified} />
                            </span>
                          </div>
                        </TableCell>
                        <TableCell className="px-2 sm:px-4 py-2.5 sm:py-3.5">
                          <RegionBadge region={player.region} short />
                        </TableCell>
                        <TableCell className="hidden sm:table-cell px-4 py-3.5">
                          <VerifiedBadge verified={player.kdr_verified} />
                        </TableCell>
                        <TableCell className="text-right font-mono text-sm sm:text-base font-extrabold text-cyan-300 tabular-nums px-3 sm:px-4 py-2.5 sm:py-3.5">
                          {formatKdr(player.kdr)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
