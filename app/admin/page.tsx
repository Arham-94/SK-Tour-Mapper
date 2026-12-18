"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  Flame,
  Plus,
  Shield,
  Trophy,
  Users,
} from "lucide-react";
import { dataRepo } from "@/lib/data";
import type { Profile, Tournament } from "@/lib/types";
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  FormatBadge,
  PlayerName,
  RoleBadge,
  Skeleton,
  StatusBadge,
} from "@/components/ui";
import { AdminGuard } from "@/components/admin/AdminGuard";
import { useSession } from "@/components/providers/SessionProvider";
import { formatKdr } from "@/lib/utils";

export default function AdminDashboardPage() {
  const { user } = useSession();
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [p, t] = await Promise.all([
          dataRepo.getProfiles(),
          dataRepo.getTournaments(),
        ]);
        if (!active) return;
        setProfiles(p);
        setTournaments(t);
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, []);

  // const playerCount = profiles.filter((p) => p.role === "player").length;
  const playerCount = profiles.length;
  const unverifiedPlayers = profiles.filter((p) => !p.kdr_verified);
  const openCount = tournaments.filter((t) => t.status === "open").length;
  const liveCount = tournaments.filter((t) => t.status === "live").length;

  const isSuperadmin = user?.role === "superuser";

  return (
    <AdminGuard>
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-8">
        {/* Header */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-widest text-violet-400">
              <Shield className="h-4 w-4" />
              Command Center
            </div>
            <h1 className="mt-1 text-3xl font-extrabold text-white">
              Admin Dashboard
            </h1>
            <p className="mt-1 text-sm text-slate-400 flex items-center gap-2">
              Signed in as{" "}
              <span className="font-mono text-slate-200">
                {user ? <PlayerName ign={user.ign} /> : ""}
              </span>
              {user && <RoleBadge role={user.role} />}
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <Link href="/admin/players">
              <Button variant="secondary">Manage Players</Button>
            </Link>
            <Link href="/admin/tournaments">
              <Button variant="outline">All Tournaments</Button>
            </Link>
            {isSuperadmin && (
              <Link href="/admin/tournaments/new">
                <Button variant="primary">
                  <Plus className="h-4 w-4" />
                  New Tournament
                </Button>
              </Link>
            )}
          </div>
        </div>

        {/* Stat Cards */}
        {loading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Skeleton className="h-28" />
            <Skeleton className="h-28" />
            <Skeleton className="h-28" />
            <Skeleton className="h-28" />
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card className="p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Players
                </span>
                <Users className="h-4 w-4 text-cyan-400" />
              </div>
              <p className="mt-3 font-mono text-3xl font-extrabold text-white">
                {playerCount}
              </p>
              <Link
                href="/admin/players"
                className="mt-2 inline-flex items-center gap-1 text-xs text-cyan-400 hover:underline"
              >
                View roster <ArrowRight className="h-3 w-3" />
              </Link>
            </Card>

            <Card className="p-5 border-amber-500/30">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-amber-300">
                  Unverified Players
                </span>
                <AlertCircle className="h-4 w-4 text-amber-400" />
              </div>
              <p className="mt-3 font-mono text-3xl font-extrabold text-amber-300">
                {unverifiedPlayers.length}
              </p>
              <Link
                href="/admin/players?filter=unverified"
                className="mt-2 inline-flex items-center gap-1 text-xs text-amber-300 hover:underline"
              >
                Review screenshots <ArrowRight className="h-3 w-3" />
              </Link>
            </Card>

            <Card className="p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Open Tournaments
                </span>
                <Trophy className="h-4 w-4 text-violet-400" />
              </div>
              <p className="mt-3 font-mono text-3xl font-extrabold text-white">
                {openCount}
              </p>
              <Link
                href="/admin/tournaments"
                className="mt-2 inline-flex items-center gap-1 text-xs text-violet-300 hover:underline"
              >
                Manage events <ArrowRight className="h-3 w-3" />
              </Link>
            </Card>

            <Card className="p-5 border-orange-500/30">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-orange-300">
                  Live Tournaments
                </span>
                <Flame className="h-4 w-4 text-orange-400" />
              </div>
              <p className="mt-3 font-mono text-3xl font-extrabold text-orange-300">
                {liveCount}
              </p>
              <Link
                href="/admin/tournaments"
                className="mt-2 inline-flex items-center gap-1 text-xs text-orange-300 hover:underline"
              >
                Enter match scores <ArrowRight className="h-3 w-3" />
              </Link>
            </Card>
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-2">
          {/* Unverified Queue */}
          <Card>
            <CardHeader>
              <CardTitle>Pending KDR Verification</CardTitle>
              <CardDescription>
                Players waiting for stats screenshot review
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {unverifiedPlayers.slice(0, 5).map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/60 px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="font-mono text-sm font-bold text-white truncate">
                      <PlayerName ign={p.ign} />
                    </p>
                    <p className="text-xs text-slate-400 truncate">
                      SKID: {p.skid} • Discord: {p.discord_username}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="font-mono text-sm font-bold text-cyan-300">
                      {formatKdr(p.kdr)}
                    </span>
                    <Link href="/admin/players?filter=unverified">
                      <Button size="sm" variant="secondary">
                        Review
                      </Button>
                    </Link>
                  </div>
                </div>
              ))}
              {unverifiedPlayers.length === 0 && (
                <p className="text-sm text-slate-400 py-4 text-center">
                  All players are verified!
                </p>
              )}
            </CardContent>
          </Card>

          {/* Tournaments Quick Access */}
          <Card>
            <CardHeader>
              <CardTitle>Active & Upcoming Tournaments</CardTitle>
              <CardDescription>
                Jump directly into score reporting or roster management
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {tournaments.slice(0, 5).map((t) => (
                <Link
                  key={t.id}
                  href={`/admin/tournaments/${t.id}`}
                  className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/60 px-3.5 py-2.5 hover:border-cyan-500/40 transition-colors"
                >
                  <div className="min-w-0 space-y-1">
                    <p className="text-sm font-semibold text-white truncate">
                      {t.title}
                    </p>
                    <div className="flex items-center gap-2">
                      <FormatBadge format={t.format} />
                      <StatusBadge status={t.status} />
                    </div>
                  </div>
                  <ArrowRight className="h-4 w-4 text-slate-400 shrink-0" />
                </Link>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>
    </AdminGuard>
  );
}
