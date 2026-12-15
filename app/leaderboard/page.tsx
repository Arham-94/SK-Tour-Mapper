"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Award, Search, Users } from "lucide-react";
import { dataRepo } from "@/lib/data";
import type { PublicPlayerInfo, TournamentRegion } from "@/lib/types";
import {
  Card,
  CardContent,
  EmptyState,
  Input,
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
import { formatKdr } from "@/lib/utils";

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

  const ranked = useMemo(() => {
    const q = search.trim().toLowerCase();
    return players
      .filter((p) => (includeUnverified ? true : p.kdr_verified))
      .filter((p) => (regionFilter === "all" ? true : p.region === regionFilter))
      .filter((p) => (q ? p.skid.toLowerCase().includes(q) : true))
      .sort((a, b) => b.kdr - a.kdr);
  }, [players, includeUnverified, regionFilter, search]);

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
            Players ranked by KDR. Showing in-game SKIDs only.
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
            aria-label="Search SKID"
            placeholder="Search by SKID..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-10"
          />
        </div>
        <div className="w-full sm:w-56">
          <Select
            aria-label="Filter by region"
            value={regionFilter}
            onChange={(e) => setRegionFilter(e.target.value as TournamentRegion)}
          >
            <option value="all">All Regions</option>
            <option value="reg1">Region 1: Asia, India</option>
            <option value="reg2">Region 2: EU, US</option>
          </Select>
        </div>
      </div>

      {loading ? (
        <Skeleton className="h-96 w-full" />
      ) : ranked.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No players found"
          description="Try including unverified players or clearing your search."
        />
      ) : (
        <Card>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="w-16">Rank</TableHead>
                  <TableHead>SKID</TableHead>
                  <TableHead>Region</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">KDR</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {ranked.map((player, idx) => (
                  <TableRow key={player.id}>
                    <TableCell className="font-mono font-bold">
                      {idx < 3 ? (
                        <span className="inline-flex items-center gap-1.5 text-amber-400">
                          <Award className="h-4 w-4" />
                          {idx + 1}
                        </span>
                      ) : (
                        <span className="text-slate-400">{idx + 1}</span>
                      )}
                    </TableCell>
                    <TableCell className="font-mono font-bold text-white">
                      {player.skid}
                    </TableCell>
                    <TableCell>
                      <RegionBadge region={player.region} short />
                    </TableCell>
                    <TableCell>
                      <VerifiedBadge verified={player.kdr_verified} />
                    </TableCell>
                    <TableCell className="text-right font-mono text-base font-extrabold text-cyan-300 tabular-nums">
                      {formatKdr(player.kdr)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
