"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Minus, Plus, Sparkles } from "lucide-react";
import { snapMaxPlayers, validateMaxPlayers } from "@/lib/utils";
import { dataRepo } from "@/lib/data";
import type {
  ScheduleType,
  TournamentFormat,
  TournamentRegion,
  TournamentStatus,
} from "@/lib/types";
import { ThumbnailUploader } from "@/components/tournaments/ThumbnailUploader";
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Select,
  useToast,
} from "@/components/ui";
import { AdminGuard } from "@/components/admin/AdminGuard";

function defaultDateTimeLocal(): string {
  const date = new Date(Date.now() + 48 * 3600_000);
  date.setMinutes(0, 0, 0);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate()
  )}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export default function NewTournamentPage() {
  const router = useRouter();
  const { toast } = useToast();

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [format, setFormat] = useState<TournamentFormat>("2v2");
  const [teamSize, setTeamSize] = useState<number>(2);
  const [maxPlayers, setMaxPlayers] = useState<number>(16);
  const [startTime, setStartTime] = useState<string>(defaultDateTimeLocal());
  const [scheduleType, setScheduleType] =
    useState<ScheduleType>("round_robin");
  const [status, setStatus] = useState<TournamentStatus>("open");
  const [region, setRegion] = useState<TournamentRegion>("all");
  const [thumbnailUrl, setThumbnailUrl] = useState<string | null>(null);
  const [isThirdPlace, setIsThirdPlace] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState(false);

  const handleFormatChange = (nextFormat: TournamentFormat) => {
    setFormat(nextFormat);
    const nextTeamSize =
      nextFormat === "1v1"
        ? 1
        : nextFormat === "2v2"
          ? 2
          : 3;
    setTeamSize(nextTeamSize);
    setMaxPlayers((prev) => snapMaxPlayers(prev, nextTeamSize));
  };

  const handleTeamSizeChange = (raw: string) => {
    const parsed = Number.parseInt(raw, 10);
    const nextTeamSize = Number.isNaN(parsed) ? 1 : Math.max(1, Math.min(12, parsed));
    setTeamSize(nextTeamSize);
    setMaxPlayers((prev) => snapMaxPlayers(prev, nextTeamSize));
  };

  const maxPlayersError = validateMaxPlayers(maxPlayers, teamSize);
  const teamCountPreview = !maxPlayersError ? maxPlayers / teamSize : null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      toast({ title: "Tournament title is required.", type: "error" });
      return;
    }
    if (maxPlayersError) {
      toast({ title: maxPlayersError, type: "error" });
      return;
    }

    if (description.trim().length > 1000) {
      toast({
        title: "Description must be 1000 characters or less.",
        type: "error",
      });
      return;
    }

    setSubmitting(true);
    try {
      const created = await dataRepo.createTournament({
        title,
        description: description.trim() || null,
        format,
        team_size: teamSize,
        max_players: maxPlayers,
        start_time: new Date(startTime).toISOString(),
        schedule_type: scheduleType,
        status,
        region,
        thumbnail_url: thumbnailUrl,
        is_third_place: scheduleType === "single_elimination" ? isThirdPlace : false,
      });
      toast({
        title: `Created "${created.title}"`,
        type: "success",
      });
      router.push(`/admin/tournaments/${created.id}`);
    } catch (err) {
      toast({
        title: err instanceof Error ? err.message : "Failed to create tournament",
        type: "error",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AdminGuard requireSuperuser>
      <div className="mx-auto max-w-2xl px-4 py-8 sm:px-6 space-y-6">
        <Link
          href="/admin/tournaments"
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-400 hover:text-cyan-300"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Tournaments
        </Link>

        <Card>
          <CardHeader>
            <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-orange-400">
              <Plus className="h-4 w-4" />
              Superadmin Only
            </div>
            <CardTitle className="text-2xl text-white">
              Create Tournament
            </CardTitle>
            <CardDescription>
              Configure format, squad size, player capacity, and schedule type.
            </CardDescription>
          </CardHeader>

          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-5" noValidate>
              <Input
                label="Tournament Title"
                placeholder="e.g. Hyper Kart Weekend 2v2"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
              />

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="tournament-description"
                    className="block text-sm font-medium text-slate-200"
                  >
                    Description <span className="text-slate-500">(optional)</span>
                  </label>
                  <span
                    className={`text-xs font-mono ${
                      description.length > 1000
                        ? "text-rose-400"
                        : "text-slate-400"
                    }`}
                  >
                    {description.length} / 1000
                  </span>
                </div>
                <textarea
                  id="tournament-description"
                  rows={4}
                  maxLength={1000}
                  placeholder="Add rules, prize pool, lobby schedule, or Discord check-in instructions..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full rounded-xl border border-slate-700/80 bg-slate-950/80 px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none focus:ring-2 focus:ring-cyan-400/20"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <Select
                  label="Format"
                  value={format}
                  onChange={(e) =>
                    handleFormatChange(e.target.value as TournamentFormat)
                  }
                >
                  <option value="1v1">1v1 (Solo)</option>
                  <option value="2v2">2v2</option>
                  <option value="3v3">3v3</option>
                  <option value="ctf">CTF (Capture the Flag)</option>
                </Select>

                <Input
                  label="Team Size"
                  type="number"
                  step="any"
                  value={teamSize}
                  disabled={format !== "ctf"}
                  onChange={(e) => handleTeamSizeChange(e.target.value)}
                  hint={
                    format === "ctf"
                      ? "Editable for CTF events (auto-snaps max players)"
                      : "Auto-filled from selected format"
                  }
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label
                    htmlFor="max-players-input"
                    className="block text-sm font-medium text-slate-200"
                  >
                    Max Players
                  </label>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="secondary"
                      size="md"
                      aria-label="Decrease max players by one team"
                      disabled={maxPlayers <= teamSize * 2}
                      onClick={() =>
                        setMaxPlayers((prev) =>
                          Math.max(teamSize * 2, snapMaxPlayers(prev, teamSize) - teamSize)
                        )
                      }
                      className="px-3 shrink-0"
                    >
                      <Minus className="h-4 w-4" />
                    </Button>
                    <Input
                      id="max-players-input"
                      type="number"
                      step="any"
                      value={Number.isNaN(maxPlayers) ? "" : maxPlayers}
                      onChange={(e) => {
                        const val = Number.parseInt(e.target.value, 10);
                        setMaxPlayers(Number.isNaN(val) ? 0 : val);
                      }}
                    />
                    <Button
                      type="button"
                      variant="secondary"
                      size="md"
                      aria-label="Increase max players by one team"
                      onClick={() =>
                        setMaxPlayers((prev) =>
                          snapMaxPlayers(prev, teamSize) + teamSize
                        )
                      }
                      className="px-3 shrink-0"
                    >
                      <Plus className="h-4 w-4" />
                    </Button>
                  </div>
                  {maxPlayersError && (
                    <p className="text-xs text-rose-400 font-medium">
                      {maxPlayersError}
                    </p>
                  )}
                </div>

                <Select
                  label="Schedule Type"
                  value={scheduleType}
                  onChange={(e) =>
                    setScheduleType(e.target.value as ScheduleType)
                  }
                >
                  <option value="round_robin">Round Robin</option>
                  <option value="single_elimination">Single Elimination</option>
                </Select>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  label="Start Time"
                  type="datetime-local"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  required
                />

                <Select
                  label="Initial Status"
                  value={status}
                  onChange={(e) =>
                    setStatus(e.target.value as TournamentStatus)
                  }
                >
                  <option value="open">Open (Accepting Players)</option>
                  <option value="draft">Draft (Hidden from Public)</option>
                </Select>
              </div>

              <div className="grid gap-4 sm:grid-cols-2 items-end">
                <Select
                  label="Region"
                  value={region}
                  onChange={(e) =>
                    setRegion(e.target.value as TournamentRegion)
                  }
                >
                  <option value="all">All Regions (Global)</option>
                  <option value="reg1">Region 1: Asia, India</option>
                  <option value="reg2">Region 2: EU, US</option>
                </Select>

                {scheduleType === "single_elimination" && (
                  <label className="flex h-10 items-center gap-3 rounded-xl border border-slate-700/80 bg-slate-950/80 px-3.5 text-sm text-slate-200 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={isThirdPlace}
                      onChange={(e) => setIsThirdPlace(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-600 bg-slate-900 text-cyan-500 focus:ring-cyan-400"
                    />
                    <span>Include third-place match</span>
                  </label>
                )}
              </div>

              <ThumbnailUploader
                value={thumbnailUrl}
                onChange={setThumbnailUrl}
              />

              {/* Live preview */}
              <div className="rounded-2xl border border-cyan-500/35 bg-cyan-500/10 p-4 flex items-center justify-between gap-4">
                <div className="flex items-center gap-2.5 text-sm text-cyan-200">
                  <Sparkles className="h-4 w-4 text-cyan-400 shrink-0" />
                  <span>
                    {teamCountPreview !== null ? (
                      format === "1v1" ? (
                        <>
                          This seeds{" "}
                          <strong className="font-mono text-white">
                            {teamCountPreview}
                          </strong>{" "}
                          solo players
                        </>
                      ) : (
                        <>
                          This creates{" "}
                          <strong className="font-mono text-white">
                            {teamCountPreview}
                          </strong>{" "}
                          teams
                        </>
                      )
                    ) : (
                      "Fix max players to preview team count"
                    )}
                  </span>
                </div>
                {teamCountPreview !== null && (
                  <span className="font-mono text-xs text-cyan-300">
                    {maxPlayers} / {teamSize} = {teamCountPreview}
                  </span>
                )}
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <Link href="/admin/tournaments">
                  <Button variant="secondary">Cancel</Button>
                </Link>
                <Button type="submit" loading={submitting}>
                  Create Tournament
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>
    </AdminGuard>
  );
}
