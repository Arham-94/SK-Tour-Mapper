"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Calendar, Plus, Settings2, Trophy, Users } from "lucide-react";
import { dataRepo } from "@/lib/data";
import type { Registration, Tournament } from "@/lib/types";
import {
  Button,
  Card,
  EmptyState,
  FormatBadge,
  ProgressBar,
  RegionBadge,
  Skeleton,
  StatusBadge,
} from "@/components/ui";
import { AdminGuard } from "@/components/admin/AdminGuard";
import { TournamentThumbnail } from "@/components/tournaments/TournamentThumbnail";
import { useSession } from "@/components/providers/SessionProvider";
import { formatDateTime } from "@/lib/utils";

export default function AdminTournamentsPage() {
  const { user } = useSession();
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [registrations, setRegistrations] = useState<Registration[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [t, r] = await Promise.all([
          dataRepo.getTournaments(),
          dataRepo.getRegistrations(),
        ]);
        if (!active) return;
        setTournaments(t);
        setRegistrations(r);
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, []);

  const isSuperadmin = user?.role === "superuser";

  return (
    <AdminGuard>
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-mono uppercase tracking-widest text-violet-400">
              Event Control
            </p>
            <h1 className="mt-1 text-3xl font-extrabold text-white">
              All Tournaments
            </h1>
            <p className="mt-1 text-sm text-slate-400">
              Includes drafts, open events, live brackets, and finished history.
            </p>
          </div>
          {isSuperadmin && (
            <Link href="/admin/tournaments/new">
              <Button variant="primary">
                <Plus className="h-4 w-4" />
                Create Tournament
              </Button>
            </Link>
          )}
        </div>

        {loading ? (
          <div className="space-y-4">
            <Skeleton className="h-28 w-full" />
            <Skeleton className="h-28 w-full" />
          </div>
        ) : tournaments.length === 0 ? (
          <EmptyState
            icon={Trophy}
            title="No tournaments created"
            description="Create a tournament to start taking player registrations."
            action={
              isSuperadmin ? (
                <Link href="/admin/tournaments/new">
                  <Button>Create Tournament</Button>
                </Link>
              ) : undefined
            }
          />
        ) : (
          <div className="space-y-4">
            {tournaments.map((t) => {
              const count = registrations.filter(
                (r) => r.tournament_id === t.id
              ).length;
              return (
                <Card
                  key={t.id}
                  className="p-4 sm:p-5 flex flex-col gap-4 md:flex-row md:items-center md:justify-between"
                >
                  <div className="w-full md:w-44 shrink-0 overflow-hidden rounded-xl border border-slate-800/80">
                    <TournamentThumbnail
                      title={t.title}
                      thumbnailUrl={t.thumbnail_url}
                      format={t.format}
                      sizes="(max-width: 768px) 100vw, 176px"
                      compact
                    />
                  </div>

                  <div className="space-y-2 flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <FormatBadge format={t.format} />
                      <RegionBadge region={t.region} short />
                      <StatusBadge status={t.status} />
                      <span className="text-xs font-mono text-slate-400">
                        {t.schedule_type === "round_robin"
                          ? "Round Robin"
                          : "Single Elimination"}
                      </span>
                    </div>
                    <h2 className="text-lg font-bold text-white truncate">
                      {t.title}
                    </h2>
                    <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-slate-400">
                      <span className="inline-flex items-center gap-1.5">
                        <Calendar className="h-3.5 w-3.5 text-cyan-400" />
                        {formatDateTime(t.start_time)}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <Users className="h-3.5 w-3.5 text-violet-400" />
                        Team size: {t.team_size}
                      </span>
                    </div>
                  </div>

                  <div className="w-full md:w-56">
                    <ProgressBar current={count} max={t.max_players} />
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <Link href={`/tournaments/${t.id}`}>
                      <Button variant="ghost" size="sm">
                        Public View
                      </Button>
                    </Link>
                    <Link href={`/admin/tournaments/${t.id}`}>
                      <Button variant="primary" size="sm">
                        <Settings2 className="h-3.5 w-3.5" />
                        Manage
                      </Button>
                    </Link>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </AdminGuard>
  );
}
