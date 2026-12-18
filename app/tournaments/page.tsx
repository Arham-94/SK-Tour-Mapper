"use client";

import React, { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Search, ShieldAlert, Trophy, X } from "lucide-react";
import { dataRepo } from "@/lib/data";
import type {
  Registration,
  Tournament,
  TournamentFormat,
  TournamentRegion,
  TournamentStatus,
} from "@/lib/types";
import {
  EmptyState,
  Input,
  Select,
  TournamentCardSkeleton,
} from "@/components/ui";
import { TournamentCard } from "@/components/tournaments/TournamentCard";
import { useSession } from "@/components/providers/SessionProvider";

export default function TournamentsPage() {
  const { user, verificationBannerDismissed, dismissVerificationBanner } =
    useSession();
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [registrations, setRegistrations] = useState<Registration[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | TournamentStatus>("all");
  const [formatFilter, setFormatFilter] = useState<"all" | TournamentFormat>("all");
  const [regionFilter, setRegionFilter] = useState<"all_filter" | TournamentRegion>("all_filter");

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [allT, allR] = await Promise.all([
          dataRepo.getTournaments(),
          dataRepo.getRegistrations(),
        ]);
        if (!active) return;
        // Hide draft tournaments on public browse page
        setTournaments(allT.filter((t) => t.status !== "draft"));
        setRegistrations(allR);
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tournaments.filter((t) => {
      if (statusFilter !== "all" && t.status !== statusFilter) return false;
      if (formatFilter !== "all" && t.format !== formatFilter) return false;
      if (regionFilter !== "all_filter" && t.region !== regionFilter) return false;
      if (q && !t.title.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [tournaments, statusFilter, formatFilter, regionFilter, search]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-8">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-mono uppercase tracking-widest text-cyan-400">
            Arena Schedule
          </p>
          <h1 className="mt-1 text-3xl font-extrabold text-white">
            Tournaments
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Find an open tournament, reserve your seat, and compete for the top
            spot.
          </p>
        </div>
      </div>

      {user?.is_suspended && (
        <div className="flex items-start gap-3 rounded-2xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-200">
          <ShieldAlert className="h-5 w-5 shrink-0 text-rose-400 mt-0.5" />
          <div>
            <p className="font-semibold">
              Your account is suspended. Contact an admin on Discord.
            </p>
            <p className="mt-0.5 text-xs text-rose-300/80">
              Joining tournaments is disabled while your account is suspended.
            </p>
          </div>
        </div>
      )}

      {user && !user.kdr_verified && !verificationBannerDismissed && (
        <div className="flex items-start justify-between gap-3 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-100">
          <div className="flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 shrink-0 text-amber-400 mt-0.5" />
            <div>
              <p className="font-semibold">
                Your KDR is waiting for admin verification
              </p>
              <p className="mt-0.5 text-xs text-amber-200/80">
                An admin checks your uploaded stats screenshot before you can join a tournament. You can browse brackets and schedules right now.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={dismissVerificationBanner}
            aria-label="Dismiss verification notice"
            className="rounded-lg p-1 text-amber-300 hover:bg-amber-500/20 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Filters */}
      <div className="grid gap-3 rounded-2xl border border-slate-800/90 bg-[#0d1326]/90 p-4 sm:grid-cols-5">
        <div className="sm:col-span-2 relative">
          <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-500" />
          <Input
            aria-label="Search tournaments"
            placeholder="Search by tournament title..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-10"
          />
        </div>
        <Select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) =>
            setStatusFilter(e.target.value as "all" | TournamentStatus)
          }
        >
          <option value="all">All Statuses</option>
          <option value="open">Open</option>
          <option value="full">Full</option>
          <option value="teams_locked">Teams Locked</option>
          <option value="live">Live</option>
          <option value="finished">Finished</option>
        </Select>
        <Select
          aria-label="Filter by format"
          value={formatFilter}
          onChange={(e) =>
            setFormatFilter(e.target.value as "all" | TournamentFormat)
          }
        >
          <option value="all">All Formats</option>
          <option value="1v1">1v1</option>
          <option value="2v2">2v2</option>
          <option value="3v3">3v3</option>
          <option value="ctf">CTF</option>
        </Select>
        <Select
          aria-label="Filter by region"
          value={regionFilter}
          onChange={(e) =>
            setRegionFilter(e.target.value as "all_filter" | TournamentRegion)
          }
        >
          <option value="all_filter">Any Region</option>
          <option value="all">Global (All Regions)</option>
          <option value="reg1">Region 1: Asia, India</option>
          <option value="reg2">Region 2: EU, US</option>
        </Select>
      </div>

      {/* Results */}
      {loading ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          <TournamentCardSkeleton />
          <TournamentCardSkeleton />
          <TournamentCardSkeleton />
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Trophy}
          title="No tournaments match those filters"
          description="Try clearing your search or switching the status and format filters."
        />
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((t) => {
            const count = registrations.filter(
              (r) => r.tournament_id === t.id
            ).length;
            const isJoined = Boolean(
              user &&
                registrations.some(
                  (r) => r.tournament_id === t.id && r.player_id === user.id
                )
            );
            return (
              <TournamentCard
                key={t.id}
                tournament={t}
                registeredCount={count}
                isJoined={isJoined}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}
