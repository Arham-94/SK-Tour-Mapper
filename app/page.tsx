"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  ArrowRight,
  Award,
  Flame,
  Scale,
  ShieldCheck,
  Swords,
  Trophy,
  UserPlus,
} from "lucide-react";
import { dataRepo } from "@/lib/data";
import type { PublicPlayerInfo, Registration, Tournament } from "@/lib/types";
import {
  Button,
  Card,
  CardContent,
  PlayerName,
  TournamentCardSkeleton,
  VerifiedBadge,
} from "@/components/ui";
import { TournamentCard } from "@/components/tournaments/TournamentCard";
import { HeroBracketVisual } from "@/components/home/HeroBracketVisual";
import { useSession } from "@/components/providers/SessionProvider";
import { formatKdr } from "@/lib/utils";

const STEPS = [
  {
    step: "01",
    title: "Verify Your KDR",
    description:
      "Sign up with your Smash Karts ID (SKID) and upload a stats screenshot. Admins verify your KDR so every bracket stays fair.",
    icon: UserPlus,
    accent: "text-cyan-400 bg-cyan-500/10 border-cyan-500/30",
  },
  {
    step: "02",
    title: "Claim Your Seat",
    description:
      "Browse open 1v1, 2v2, 3v3, and CTF tournaments. Join before seats fill up — leave anytime before teams lock.",
    icon: Swords,
    accent: "text-violet-400 bg-violet-500/10 border-violet-500/30",
  },
  {
    step: "03",
    title: "Balanced Teams & Brackets",
    description:
      "Our snake-draft balancer creates razor-close squads from player KDR and auto-generates round-robin or knockout brackets.",
    icon: Scale,
    accent: "text-orange-400 bg-orange-500/10 border-orange-500/30",
  },
];

export default function HomePage() {
  const { user } = useSession();
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [registrations, setRegistrations] = useState<Registration[]>([]);
  const [topPlayers, setTopPlayers] = useState<PublicPlayerInfo[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [allTournaments, allRegs, allPublic] = await Promise.all([
          dataRepo.getTournaments(),
          dataRepo.getRegistrations(),
          dataRepo.getPublicPlayers(),
        ]);
        if (!active) return;

        setTournaments(
          allTournaments.filter((t) => t.status !== "draft").slice(0, 3),
        );
        setRegistrations(allRegs);
        setTopPlayers(
          allPublic
            .filter((p) => p.kdr_verified)
            .sort((a, b) => b.kdr - a.kdr)
            .slice(0, 5),
        );
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="space-y-16 pb-12">
      {/* Hero */}
      <section className="relative overflow-hidden border-b border-slate-800/80 arena-grid-bg">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-20 lg:px-8">
          <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-12">
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35 }}
              className="lg:col-span-6 space-y-6"
            >
              <div className="inline-flex items-center gap-2 rounded-full border border-cyan-500/30 bg-cyan-500/10 px-3.5 py-1 text-xs font-semibold text-cyan-300">
                <Flame className="h-3.5 w-3.5 text-orange-400" />
                Season 1 // KDR-Balanced Smash Karts League
              </div>

              <h1 className="text-4xl font-extrabold tracking-tight text-white sm:text-5xl lg:text-6xl leading-[1.08]">
                Fair Squads.{" "}
                <span className="bg-gradient-to-r from-violet-400 via-cyan-300 to-orange-400 bg-clip-text text-transparent">
                  Pure Kart Mayhem.
                </span>
              </h1>

              <p className="text-base sm:text-lg text-slate-300 max-w-2xl leading-relaxed">
                Join verified Smash Karts tournaments across 1v1, 2v2, 3v3, and
                Capture the Flag. SK Tour Mapper balances teams automatically by
                KDR and runs live schedules, brackets, and standings.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <Link href="/tournaments">
                  <Button size="lg" variant="primary">
                    <Trophy className="h-5 w-5" />
                    Browse Tournaments
                  </Button>
                </Link>
                {!user ? (
                  <Link href="/signup">
                    <Button size="lg" variant="outline">
                      Sign Up to Compete
                      <ArrowRight className="h-4 w-4" />
                    </Button>
                  </Link>
                ) : (
                  <Link href="/profile">
                    <Button size="lg" variant="secondary">
                      My Profile (<PlayerName ign={user.ign} />)
                      <ArrowRight className="h-4 w-4" />
                    </Button>
                  </Link>
                )}
              </div>
            </motion.div>

            <div className="lg:col-span-6">
              <HeroBracketVisual />
            </div>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-6">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="text-xs font-mono uppercase tracking-widest text-cyan-400">
              How It Works
            </p>
            <h2 className="mt-1 text-2xl font-bold text-white sm:text-3xl">
              From Signup to Finals in 3 Steps
            </h2>
          </div>
        </div>

        <div className="grid gap-5 md:grid-cols-3">
          {STEPS.map((item) => {
            const Icon = item.icon;
            return (
              <Card key={item.step} glow className="p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <div
                    className={`flex h-11 w-11 items-center justify-center rounded-xl border ${item.accent}`}
                  >
                    <Icon className="h-5 w-5" />
                  </div>
                  <span className="font-mono text-2xl font-extrabold text-slate-700">
                    {item.step}
                  </span>
                </div>
                <div className="space-y-1.5">
                  <h3 className="text-lg font-bold text-white">{item.title}</h3>
                  <p className="text-sm text-slate-400 leading-relaxed">
                    {item.description}
                  </p>
                </div>
              </Card>
            );
          })}
        </div>
      </section>

      {/* Upcoming / Active Tournaments */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-mono uppercase tracking-widest text-violet-400">
              Featured Events
            </p>
            <h2 className="mt-1 text-2xl font-bold text-white sm:text-3xl">
              Upcoming & Live Tournaments
            </h2>
          </div>
          <Link href="/tournaments">
            <Button variant="ghost" size="sm">
              View all tournaments
              <ArrowRight className="h-4 w-4" />
            </Button>
          </Link>
        </div>

        {loading ? (
          <div className="grid gap-5 md:grid-cols-3">
            <TournamentCardSkeleton />
            <TournamentCardSkeleton />
            <TournamentCardSkeleton />
          </div>
        ) : (
          <div className="grid gap-5 md:grid-cols-3">
            {tournaments.map((t) => {
              const count = registrations.filter(
                (r) => r.tournament_id === t.id,
              ).length;
              const isJoined = Boolean(
                user &&
                registrations.some(
                  (r) => r.tournament_id === t.id && r.player_id === user.id,
                ),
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
      </section>

      {/* Top 5 Leaderboard */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-mono uppercase tracking-widest text-orange-400">
              Verified Aces
            </p>
            <h2 className="mt-1 text-2xl font-bold text-white sm:text-3xl">
              Top 5 Leaderboard
            </h2>
          </div>
          <Link href="/leaderboard">
            <Button variant="outline" size="sm">
              Full leaderboard
              <ArrowRight className="h-4 w-4" />
            </Button>
          </Link>
        </div>

        <Card>
          <CardContent className="p-0">
            <div className="divide-y divide-slate-800/80">
              {topPlayers.map((player, index) => (
                <div
                  key={player.id}
                  className="flex items-center justify-between gap-4 px-5 py-4 hover:bg-slate-800/30 transition-colors"
                >
                  <div className="flex items-center gap-4 min-w-0">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-slate-800 font-mono text-sm font-bold text-slate-200">
                      {index === 0 ? (
                        <Award className="h-4 w-4 text-amber-400" />
                      ) : (
                        index + 1
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate font-mono text-sm font-bold text-white">
                        <PlayerName ign={player.ign} />
                      </p>
                      <div className="mt-0.5 flex items-center gap-2">
                        <VerifiedBadge verified={player.kdr_verified} />
                      </div>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <p className="font-mono text-lg font-extrabold text-cyan-300 tabular-nums">
                      {formatKdr(player.kdr)}
                    </p>
                    <p className="text-[11px] uppercase tracking-wider text-slate-500">
                      KDR
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <div className="flex items-center gap-2 text-xs text-slate-500">
          <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0" />
          <span>
            Only verified KDR ratings appear on the featured top 5. Discord tags,
            SKIDs, and verification screenshots are kept private to admins.
          </span>
        </div>
      </section>
    </div>
  );
}
