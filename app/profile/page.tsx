"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { KeyRound, Lock, Trophy, User } from "lucide-react";
import { dataRepo } from "@/lib/data";
import type { Tournament } from "@/lib/types";
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  FormatBadge,
  RegionBadge,
  RoleBadge,
  StatusBadge,
  VerifiedBadge,
} from "@/components/ui";
import { useSession } from "@/components/providers/SessionProvider";
import { formatDateTime, formatKdr } from "@/lib/utils";

export default function ProfilePage() {
  const { user, loading: sessionLoading } = useSession();
  const [joinedTournaments, setJoinedTournaments] = useState<Tournament[]>([]);
  const [screenshotSrc, setScreenshotSrc] = useState<string>("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      if (!user) {
        setJoinedTournaments([]);
        setScreenshotSrc("");
        setLoading(false);
        return;
      }
      setLoading(true);
      try {
        const [list, signed] = await Promise.all([
          dataRepo.getPlayerTournaments(user.id),
          user.screenshot_url
            ? dataRepo.getScreenshotSignedUrl(user.screenshot_url)
            : Promise.resolve(""),
        ]);
        if (active) {
          setJoinedTournaments(list);
          setScreenshotSrc(signed);
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [user]);

  if (sessionLoading) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12 text-slate-400">
        Loading profile...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16">
        <EmptyState
          icon={User}
          title="Sign in to view your profile"
          description="Log in or create a Smash Karts player account to see your verified KDR, stats screenshot, and joined tournaments."
          action={
            <div className="flex gap-3">
              <Link href="/login">
                <Button variant="primary">Log in</Button>
              </Link>
              <Link href="/signup">
                <Button variant="secondary">Sign up</Button>
              </Link>
            </div>
          }
        />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8 space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-mono uppercase tracking-widest text-cyan-400">
            Player Card
          </p>
          <h1 className="mt-1 text-3xl font-extrabold text-white">My Profile</h1>
        </div>
        <Link href="/change-password">
          <Button variant="secondary" size="sm">
            <KeyRound className="h-4 w-4" />
            Change Password
          </Button>
        </Link>
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        {/* Identity & Locked KDR */}
        <Card className="lg:col-span-3">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="font-mono text-2xl text-white">
                {user.skid}
              </CardTitle>
              <div className="flex items-center gap-2 flex-wrap">
                <VerifiedBadge verified={user.kdr_verified} />
                <RegionBadge region={user.region} />
                <RoleBadge role={user.role} />
              </div>
            </div>
            <CardDescription>
              Discord:{" "}
              <span className="font-mono text-slate-200">
                {user.discord_username}
              </span>{" "}
              (private to admins)
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-5">
            <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4 flex items-center justify-between">
              <div className="space-y-1">
                <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
                  <Lock className="h-3.5 w-3.5 text-amber-400" />
                  Locked KDR & Region
                </div>
                <p className="text-xs text-slate-500">
                  Only admins can adjust or verify your KDR or region.
                </p>
              </div>
              <div className="font-mono text-3xl font-extrabold text-cyan-300 tabular-nums">
                {formatKdr(user.kdr)}
              </div>
            </div>

            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-slate-200">
                Submitted Stats Screenshot
              </h3>
              {screenshotSrc ? (
                <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-950">
                  <img
                    src={screenshotSrc}
                    alt={`${user.skid} career stats screenshot`}
                    className="max-h-64 w-full object-contain"
                  />
                </div>
              ) : (
                <p className="text-xs text-slate-500">
                  No stats screenshot on file.
                </p>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Joined Tournaments */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Trophy className="h-5 w-5 text-orange-400" />
              My Tournaments
            </CardTitle>
            <CardDescription>
              Events you are registered for ({joinedTournaments.length})
            </CardDescription>
          </CardHeader>
          <CardContent>
            {loading ? (
              <p className="text-sm text-slate-400">Loading tournaments...</p>
            ) : joinedTournaments.length === 0 ? (
              <EmptyState
                icon={Trophy}
                title="No tournaments yet"
                description="Join an open tournament to appear on the roster."
                action={
                  <Link href="/tournaments">
                    <Button size="sm">Browse Tournaments</Button>
                  </Link>
                }
              />
            ) : (
              <div className="space-y-3">
                {joinedTournaments.map((t) => (
                  <Link
                    key={t.id}
                    href={`/tournaments/${t.id}`}
                    className="block rounded-xl border border-slate-800 bg-slate-900/70 p-3.5 hover:border-cyan-500/40 transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <FormatBadge format={t.format} />
                      <StatusBadge status={t.status} />
                    </div>
                    <p className="font-semibold text-white text-sm">{t.title}</p>
                    <p className="mt-1 text-xs text-slate-400">
                      {formatDateTime(t.start_time)}
                    </p>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
