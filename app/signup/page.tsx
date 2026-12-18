"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Globe, ImagePlus, Lock, Sparkles, UserPlus } from "lucide-react";
import { isMockMode } from "@/lib/data";
import { useSession } from "@/components/providers/SessionProvider";
import type { Region } from "@/lib/types";
import { cn } from "@/lib/utils";
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  useToast,
} from "@/components/ui";
import { createStatsScreenshotSvg } from "@/lib/data/mock/seed";

export default function SignUpPage() {
  const router = useRouter();
  const { signUp } = useSession();
  const { toast } = useToast();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [ign, setIgn] = useState("");
  const [discord, setDiscord] = useState("");
  const [skid, setSkid] = useState("");
  const [kdr, setKdr] = useState("");
  const [region, setRegion] = useState<Region | "">("");
  const [screenshotUrl, setScreenshotUrl] = useState("");
  const [fileName, setFileName] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setErrors((prev) => ({
        ...prev,
        screenshot: "Please select a valid image file (PNG, JPG, WebP).",
      }));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setScreenshotUrl(reader.result);
        setFileName(file.name);
        setErrors((prev) => ({ ...prev, screenshot: "" }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleUseSampleScreenshot = () => {
    const sampleSkid = skid.trim() || "SK-NEW-PLAYER";
    const sampleKdr = Number.parseFloat(kdr) || 2.15;
    setScreenshotUrl(createStatsScreenshotSvg(sampleSkid, sampleKdr));
    setFileName("sample-smash-karts-stats.svg");
    setErrors((prev) => ({ ...prev, screenshot: "" }));
  };

  const validate = (): boolean => {
    const next: Record<string, string> = {};
    if (!email.trim() || !email.includes("@")) {
      next.email = "Enter a valid email address.";
    }
    if (!password || password.length < 6) {
      next.password = "Password must be at least 6 characters.";
    }
    if (confirmPassword !== password) {
      next.confirmPassword = "Passwords do not match.";
    }
    if (!ign.trim() || ign.trim().length < 2 || ign.trim().length > 32) {
      next.ign = "In-game name (IGN) must be between 2 and 32 characters.";
    }
    if (!discord.trim()) {
      next.discord = "Discord username is required.";
    }
    if (!skid.trim()) {
      next.skid = "Smash Karts ID (SKID) is required.";
    }
    const parsedKdr = Number.parseFloat(kdr);
    if (kdr.trim() === "" || Number.isNaN(parsedKdr) || parsedKdr < 0 || parsedKdr > 50) {
      next.kdr = "KDR must be a number between 0 and 50.";
    }
    if (region !== "reg1" && region !== "reg2") {
      next.region = "Select your matchmaking region.";
    }
    if (!screenshotUrl) {
      next.screenshot = "Upload your Smash Karts career stats screenshot.";
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    setSubmitting(true);
    try {
      const profile = await signUp({
        email,
        password,
        ign: ign.trim(),
        discord_username: discord,
        skid,
        kdr: Number.parseFloat(kdr),
        region: region as Region,
        screenshot_url: screenshotUrl,
      });
      toast({
        title: `Welcome to SK Tour Mapper, ${profile.ign}!`,
        description: "Your profile was created. An admin will verify your KDR soon.",
        type: "success",
      });
      router.push("/tournaments");
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to create account.";
      if (message.toLowerCase().includes("discord")) {
        setErrors((prev) => ({ ...prev, discord: message }));
      } else if (message.toLowerCase().includes("skid")) {
        setErrors((prev) => ({ ...prev, skid: message }));
      } else if (message.toLowerCase().includes("email")) {
        setErrors((prev) => ({ ...prev, email: message }));
      } else {
        setErrors((prev) => ({ ...prev, form: message }));
      }
      toast({ title: message, type: "error" });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl px-4 py-10 sm:px-6">
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2.5 text-cyan-400 text-xs font-mono uppercase tracking-wider">
            <UserPlus className="h-4 w-4" />
            Player Registration
          </div>
          <CardTitle className="text-2xl text-white">
            Create Your SK Tour Mapper Profile
          </CardTitle>
          <CardDescription>
            Enter your Smash Karts details and upload your stats screenshot for
            fair team seeding.
          </CardDescription>
        </CardHeader>

        <CardContent>
          <div className="mb-6 flex items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-200">
            <Lock className="h-4 w-4 shrink-0 text-amber-400 mt-0.5" />
            <p>
              <strong>Important:</strong> Your KDR and Region are locked
              immediately after signup. Only admins can edit or verify them once
              registered.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            {errors.form && (
              <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-sm text-rose-200">
                {errors.form}
              </div>
            )}

            <Input
              label="Email"
              type="email"
              placeholder="racer@sktourmapper.gg"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              error={errors.email}
              required
            />

            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="Password"
                type="password"
                placeholder="At least 6 characters"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                error={errors.password}
                required
              />
              <Input
                label="Confirm Password"
                type="password"
                placeholder="Repeat password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                error={errors.confirmPassword}
                required
              />
            </div>

            <Input
              label="In-Game Name (IGN)"
              placeholder="e.g. TurboKart"
              value={ign}
              onChange={(e) => setIgn(e.target.value)}
              error={errors.ign}
              hint="Shown publicly on leaderboards & brackets (2-32 chars)"
              required
            />

            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="Discord Username"
                placeholder="e.g. turbo_kart"
                value={discord}
                onChange={(e) => setDiscord(e.target.value)}
                error={errors.discord}
                hint="Visible only to tournament admins"
                required
              />
              <Input
                label="Smash Karts ID (SKID)"
                placeholder="e.g. SK-TURBO-88"
                value={skid}
                onChange={(e) => setSkid(e.target.value)}
                error={errors.skid}
                hint="Unique ID, visible only to admins for verification"
                required
              />
            </div>

            <Input
              label="Current KDR (0.00 - 50.00)"
              type="number"
              step="0.01"
              min="0"
              max="50"
              placeholder="e.g. 2.45"
              value={kdr}
              onChange={(e) => setKdr(e.target.value)}
              error={errors.kdr}
              required
            />

            {/* Region selection cards */}
            <div className="space-y-2">
              <label className="block text-sm font-medium text-slate-200">
                Region
              </label>
              <div className="grid gap-3 sm:grid-cols-2">
                {(
                  [
                    {
                      id: "reg1" as Region,
                      title: "Region 1: Asia, India",
                      subtitle: "Servers in Asia & India",
                    },
                    {
                      id: "reg2" as Region,
                      title: "Region 2: EU, US",
                      subtitle: "Servers in Europe & North America",
                    },
                  ] as const
                ).map((opt) => {
                  const selected = region === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setRegion(opt.id);
                        setErrors((prev) => ({ ...prev, region: "" }));
                      }}
                      aria-pressed={selected}
                      className={cn(
                        "flex items-start gap-3 rounded-2xl border p-4 text-left transition-all cursor-pointer",
                        selected
                          ? "border-cyan-400 bg-cyan-500/15 shadow-lg shadow-cyan-500/10"
                          : "border-slate-700/80 bg-slate-950/60 hover:border-slate-500"
                      )}
                    >
                      <div
                        className={cn(
                          "mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border",
                          selected
                            ? "border-cyan-400/60 bg-cyan-500/20 text-cyan-300"
                            : "border-slate-700 bg-slate-900 text-slate-400"
                        )}
                      >
                        <Globe className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-white">
                          {opt.title}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-400">
                          {opt.subtitle}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
              {errors.region && (
                <p className="text-xs font-medium text-rose-400">
                  {errors.region}
                </p>
              )}
            </div>

            {/* Stats screenshot upload */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="stats-screenshot"
                  className="block text-sm font-medium text-slate-200"
                >
                  Stats Screenshot
                </label>
                {isMockMode && (
                  <button
                    type="button"
                    onClick={handleUseSampleScreenshot}
                    className="inline-flex items-center gap-1 text-xs font-medium text-cyan-400 hover:text-cyan-300 cursor-pointer"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    Generate sample stats image
                  </button>
                )}
              </div>

              <label
                htmlFor="stats-screenshot"
                className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-700/80 bg-slate-950/60 px-4 py-6 text-center hover:border-cyan-500/60 transition-colors cursor-pointer"
              >
                <ImagePlus className="h-7 w-7 text-cyan-400 mb-2" />
                <span className="text-sm font-semibold text-slate-200">
                  {fileName || "Click to upload career stats screenshot"}
                </span>
                <span className="mt-1 text-xs text-slate-500">
                  PNG, JPG, or WebP
                </span>
                <input
                  id="stats-screenshot"
                  type="file"
                  accept="image/*"
                  onChange={handleFileChange}
                  className="sr-only"
                />
              </label>
              {errors.screenshot && (
                <p className="text-xs font-medium text-rose-400">
                  {errors.screenshot}
                </p>
              )}

              {screenshotUrl && (
                <div className="mt-3 overflow-hidden rounded-xl border border-slate-700 bg-slate-950">
                  <img
                    src={screenshotUrl}
                    alt="Stats screenshot preview"
                    className="max-h-60 w-full object-contain"
                  />
                </div>
              )}
            </div>

            <Button
              type="submit"
              size="lg"
              className="w-full"
              loading={submitting}
            >
              Create Account & Enter Arena
            </Button>

            <p className="text-center text-sm text-slate-400 pt-2">
              Already registered?{" "}
              <Link
                href="/login"
                className="font-semibold text-cyan-400 hover:text-cyan-300"
              >
                Log in
              </Link>
            </p>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
