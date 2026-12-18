"use client";

import React, { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Crown, Flag, ShieldCheck, Trophy, Users } from "lucide-react";
import { cn } from "@/lib/utils";

const CYCLE_MS = 11000;

interface ConfettiSpec {
  id: number;
  dx: number;
  dy: number;
  rotate: number;
  color: string;
}

const CONFETTI: ConfettiSpec[] = [
  { id: 1, dx: -52, dy: -38, rotate: -45, color: "bg-amber-400" },
  { id: 2, dx: 48, dy: -42, rotate: 50, color: "bg-cyan-400" },
  { id: 3, dx: -36, dy: -56, rotate: -20, color: "bg-violet-400" },
  { id: 4, dx: 34, dy: -58, rotate: 35, color: "bg-orange-400" },
  { id: 5, dx: -64, dy: -16, rotate: -70, color: "bg-emerald-400" },
  { id: 6, dx: 62, dy: -18, rotate: 65, color: "bg-amber-300" },
  { id: 7, dx: -16, dy: -66, rotate: 15, color: "bg-cyan-300" },
  { id: 8, dx: 18, dy: -64, rotate: -25, color: "bg-orange-300" },
];

const MINI_LEADERS = [
  { ign: "Smasher Rush", targetKdr: 5.84, badge: "1" },
  { ign: "ApexRocket", targetKdr: 4.92, badge: "2" },
  { ign: "NeonDrift", targetKdr: 4.35, badge: "3" },
];

const PARTICLES = [
  {
    id: "pt1",
    top: "14%",
    left: "16%",
    delay: 0,
    dur: 5.5,
    color: "bg-cyan-400/50",
  },
  {
    id: "pt2",
    top: "24%",
    left: "82%",
    delay: 1.1,
    dur: 6.2,
    color: "bg-violet-400/50",
  },
  {
    id: "pt3",
    top: "74%",
    left: "18%",
    delay: 0.6,
    dur: 5.8,
    color: "bg-orange-400/45",
  },
  {
    id: "pt4",
    top: "82%",
    left: "78%",
    delay: 1.8,
    dur: 6.5,
    color: "bg-cyan-300/45",
  },
];

type CycleStage = "intro" | "sf1" | "sf2" | "final" | "champion";

function getStageFromElapsed(ms: number): CycleStage {
  if (ms < 1800) return "intro";
  if (ms < 4400) return "sf1";
  if (ms < 7000) return "sf2";
  if (ms < 8800) return "final";
  return "champion";
}

export function HeroBracketVisual() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const prefersReducedMotion = Boolean(useReducedMotion());

  const [inView, setInView] = useState(true);
  const [tabVisible, setTabVisible] = useState(true);
  const [elapsedMs, setElapsedMs] = useState(0);

  // Observe viewport visibility to pause off-screen animations
  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) {
          setInView(entry.isIntersecting);
        }
      },
      { threshold: 0.1 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Pause when browser tab is backgrounded
  useEffect(() => {
    if (typeof document === "undefined") return;
    const handleVisibility = () => {
      setTabVisible(document.visibilityState === "visible");
    };
    document.addEventListener("visibilitychange", handleVisibility);
    return () =>
      document.removeEventListener("visibilitychange", handleVisibility);
  }, []);

  const isRunning = !prefersReducedMotion && inView && tabVisible;

  useEffect(() => {
    if (!isRunning) return;
    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(100, now - lastTs);
      lastTs = now;
      setElapsedMs((prev) => (prev + dt) % CYCLE_MS);
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isRunning]);

  // Static final frame when prefers-reduced-motion is enabled
  const effectiveElapsed = prefersReducedMotion ? CYCLE_MS - 600 : elapsedMs;
  const stage: CycleStage = prefersReducedMotion
    ? "champion"
    : getStageFromElapsed(effectiveElapsed);
  const progress = effectiveElapsed / CYCLE_MS;

  const sf1Done =
    stage === "sf1" ||
    stage === "sf2" ||
    stage === "final" ||
    stage === "champion";
  const sf2Done = stage === "sf2" || stage === "final" || stage === "champion";
  const finalDone = stage === "final" || stage === "champion";
  const showTrophy = stage === "champion";

  // Count-up numbers synced to cycle progress (or final values in reduced motion)
  const kdrFactor = prefersReducedMotion
    ? 1
    : Math.min(1, Math.max(0.15, progress * 1.45));
  const seatsRatio = prefersReducedMotion
    ? 11 / 12
    : Math.min(11 / 12, 0.35 + progress * 0.72);
  const seatsDisplay = prefersReducedMotion
    ? 11
    : Math.min(11, Math.max(5, Math.round(seatsRatio * 12)));
  const ctfScoreA = prefersReducedMotion ? 5 : finalDone ? 5 : sf1Done ? 3 : 1;
  const ctfScoreB = prefersReducedMotion ? 3 : finalDone ? 3 : sf2Done ? 2 : 1;

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="relative mx-auto w-full max-w-xl select-none min-h-[290px] md:min-h-[430px] flex items-center justify-center"
    >
      {/* Neon ambient background glow */}
      <div className="pointer-events-none absolute -inset-6 rounded-3xl bg-[radial-gradient(circle_at_30%_30%,rgba(139,92,246,0.28),transparent_55%),radial-gradient(circle_at_75%_65%,rgba(6,182,212,0.24),transparent_55%),radial-gradient(circle_at_55%_15%,rgba(249,115,22,0.16),transparent_50%)] blur-2xl" />

      {/* Faint drifting background particles (desktop) */}
      <div className="pointer-events-none absolute inset-0 hidden md:block overflow-hidden rounded-3xl">
        {PARTICLES.map((pt) => (
          <motion.span
            key={pt.id}
            style={{ top: pt.top, left: pt.left }}
            animate={
              isRunning
                ? {
                    y: [-6, 8, -6],
                    opacity: [0.25, 0.75, 0.25],
                  }
                : { y: 0, opacity: 0.45 }
            }
            transition={{
              duration: pt.dur,
              delay: pt.delay,
              repeat: Infinity,
              ease: "easeInOut",
            }}
            className={cn("absolute h-1.5 w-1.5 rounded-full", pt.color)}
          />
        ))}
      </div>

      {/* Main Glowing Live Bracket Panel */}
      <motion.div
        initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45 }}
        className="relative z-10 w-full rounded-2xl border border-slate-700/80 bg-[#0b1124]/92 p-4 sm:p-5 shadow-2xl shadow-violet-950/40 backdrop-blur-xl"
      >
        {/* Header bar */}
        <div className="flex items-center justify-between border-b border-slate-800/90 pb-3 mb-4">
          <div className="flex items-center gap-2">
            <span className="relative flex h-2.5 w-2.5">
              {isRunning && (
                <motion.span
                  animate={{ scale: [1, 1.8, 1], opacity: [0.75, 0, 0.75] }}
                  transition={{ duration: 1.6, repeat: Infinity }}
                  className="absolute inline-flex h-full w-full rounded-full bg-emerald-400"
                />
              )}
              <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-400" />
            </span>
            <span className="text-xs font-mono font-bold uppercase tracking-wider text-cyan-300">
              Live Bracket // Finals
            </span>
          </div>
          <span className="rounded-full border border-violet-500/35 bg-violet-500/15 px-2.5 py-0.5 text-[10px] font-mono font-semibold text-violet-200">
            KDR Balanced
          </span>
        </div>

        {/* Bracket SVG + Team Chips */}
        <div className="relative grid grid-cols-[1fr_44px_1fr] sm:grid-cols-[1fr_56px_1fr] items-center gap-1 min-h-[210px] sm:min-h-[235px]">
          {/* Left Column: Semifinals */}
          <div className="space-y-4">
            {/* Semifinal 1 */}
            <motion.div
              animate={{ opacity: 1, x: 0 }}
              initial={prefersReducedMotion ? false : { opacity: 0, x: -10 }}
              transition={{ duration: 0.4 }}
              className="rounded-xl border border-slate-800 bg-slate-900/90 p-2 space-y-1.5"
            >
              <div className="flex items-center justify-between text-[9px] font-mono uppercase text-slate-500 px-1">
                <span>Semi #1</span>
                <span
                  className={sf1Done ? "text-emerald-400" : "text-cyan-400"}
                >
                  {sf1Done ? "Done" : "Live"}
                </span>
              </div>
              <div
                className={cn(
                  "flex items-center justify-between rounded-lg px-2 py-1 text-xs font-mono transition-colors duration-300",
                  sf1Done
                    ? "bg-emerald-500/15 text-emerald-200 border border-emerald-500/40"
                    : "bg-slate-800/70 text-slate-200 border border-transparent",
                )}
              >
                <span className="truncate font-semibold">Vortex</span>
                <span className="text-[11px] font-bold">
                  {sf1Done ? "4" : "2"}
                </span>
              </div>
              <div className="flex items-center justify-between rounded-lg bg-slate-950/70 px-2 py-1 text-xs font-mono text-slate-400">
                <span className="truncate">NitroFox</span>
                <span className="text-[11px]">{sf1Done ? "2" : "1"}</span>
              </div>
            </motion.div>

            {/* Semifinal 2 */}
            <motion.div
              animate={{ opacity: 1, x: 0 }}
              initial={prefersReducedMotion ? false : { opacity: 0, x: -10 }}
              transition={{ duration: 0.4, delay: 0.1 }}
              className="rounded-xl border border-slate-800 bg-slate-900/90 p-2 space-y-1.5"
            >
              <div className="flex items-center justify-between text-[9px] font-mono uppercase text-slate-500 px-1">
                <span>Semi #2</span>
                <span
                  className={sf2Done ? "text-emerald-400" : "text-slate-500"}
                >
                  {sf2Done ? "Done" : sf1Done ? "Live" : "Next"}
                </span>
              </div>
              <div
                className={cn(
                  "flex items-center justify-between rounded-lg px-2 py-1 text-xs font-mono transition-colors duration-300",
                  sf2Done
                    ? "bg-emerald-500/15 text-emerald-200 border border-emerald-500/40"
                    : "bg-slate-800/70 text-slate-200 border border-transparent",
                )}
              >
                <span className="truncate font-semibold">ApexRocket</span>
                <span className="text-[11px] font-bold">
                  {sf2Done ? "5" : "1"}
                </span>
              </div>
              <div className="flex items-center justify-between rounded-lg bg-slate-950/70 px-2 py-1 text-xs font-mono text-slate-400">
                <span className="truncate">BlazeKart</span>
                <span className="text-[11px]">{sf2Done ? "3" : "1"}</span>
              </div>
            </motion.div>
          </div>

          {/* Center SVG Animated Connector Lines */}
          <svg
            viewBox="0 0 60 200"
            className="h-full w-full overflow-visible"
            fill="none"
          >
            {/* Base track lines */}
            <path
              d="M 0 46 H 28 V 100 H 60"
              stroke="rgba(71,85,105,0.45)"
              strokeWidth="2"
              strokeLinecap="round"
            />
            <path
              d="M 0 154 H 28 V 100 H 60"
              stroke="rgba(71,85,105,0.45)"
              strokeWidth="2"
              strokeLinecap="round"
            />

            {/* Animated draw-in paths */}
            <motion.path
              d="M 0 46 H 28 V 100 H 60"
              stroke={sf1Done ? "#22d3ee" : "#8b5cf6"}
              strokeWidth="2.5"
              strokeLinecap="round"
              initial={false}
              animate={{
                pathLength: prefersReducedMotion || sf1Done ? 1 : 0.45,
                opacity: sf1Done ? 1 : 0.55,
              }}
              transition={{ duration: 0.55, ease: "easeOut" }}
            />
            <motion.path
              d="M 0 154 H 28 V 100 H 60"
              stroke={sf2Done ? "#22d3ee" : "#8b5cf6"}
              strokeWidth="2.5"
              strokeLinecap="round"
              initial={false}
              animate={{
                pathLength: prefersReducedMotion || sf2Done ? 1 : 0.35,
                opacity: sf2Done ? 1 : 0.45,
              }}
              transition={{ duration: 0.55, ease: "easeOut" }}
            />
          </svg>

          {/* Right Column: Grand Final & Trophy Celebration */}
          <div className="relative space-y-3">
            <div
              className={cn(
                "rounded-xl border p-2.5 space-y-2 transition-colors duration-300",
                finalDone
                  ? "border-amber-400/55 bg-gradient-to-br from-amber-500/12 via-slate-900/95 to-violet-900/20"
                  : "border-slate-800 bg-slate-900/90",
              )}
            >
              <div className="flex items-center justify-between text-[9px] font-mono uppercase px-1">
                <span className="text-orange-300 font-bold">Grand Final</span>
                <span
                  className={
                    finalDone ? "text-amber-300 font-bold" : "text-slate-400"
                  }
                >
                  {finalDone ? "Champion" : sf2Done ? "Live" : "Waiting"}
                </span>
              </div>

              {/* Slot A */}
              <motion.div
                initial={false}
                animate={{
                  opacity: sf1Done ? 1 : 0.45,
                  x: sf1Done ? 0 : -6,
                }}
                transition={{ duration: 0.35 }}
                className={cn(
                  "flex items-center justify-between rounded-lg px-2.5 py-1.5 text-xs font-mono border",
                  finalDone
                    ? "border-amber-400/50 bg-amber-400/15 text-amber-200 font-bold"
                    : sf1Done
                      ? "border-cyan-500/40 bg-cyan-500/10 text-cyan-100"
                      : "border-slate-800 bg-slate-950/60 text-slate-500",
                )}
              >
                <span className="truncate flex items-center gap-1">
                  {finalDone && (
                    <Crown className="h-3 w-3 text-amber-400 shrink-0" />
                  )}
                  {sf1Done ? "Vortex" : "TBD"}
                </span>
                <span>{finalDone ? "5" : sf1Done ? "0" : "-"}</span>
              </motion.div>

              {/* Slot B */}
              <motion.div
                initial={false}
                animate={{
                  opacity: sf2Done ? 1 : 0.45,
                  x: sf2Done ? 0 : -6,
                }}
                transition={{ duration: 0.35 }}
                className={cn(
                  "flex items-center justify-between rounded-lg px-2.5 py-1.5 text-xs font-mono border",
                  finalDone
                    ? "border-slate-800 bg-slate-950/80 text-slate-400"
                    : sf2Done
                      ? "border-cyan-500/40 bg-cyan-500/10 text-cyan-100"
                      : "border-slate-800 bg-slate-950/60 text-slate-500",
                )}
              >
                <span className="truncate">
                  {sf2Done ? "ApexRocket" : "TBD"}
                </span>
                <span>{finalDone ? "3" : sf2Done ? "0" : "-"}</span>
              </motion.div>
            </div>

            {/* Rising Golden Trophy + Confetti */}
            <div className="relative flex items-center justify-center h-11">
              {showTrophy &&
                CONFETTI.map((c) => (
                  <motion.span
                    key={c.id}
                    initial={
                      prefersReducedMotion
                        ? {
                            opacity: 0.85,
                            x: c.dx * 0.7,
                            y: c.dy * 0.7,
                            scale: 1,
                          }
                        : { opacity: 1, x: 0, y: 0, scale: 0.6, rotate: 0 }
                    }
                    animate={{
                      opacity: prefersReducedMotion ? 0.75 : [1, 1, 0],
                      x: c.dx,
                      y: c.dy,
                      scale: 1,
                      rotate: c.rotate,
                    }}
                    transition={{ duration: 1.1, ease: "easeOut" }}
                    className={cn(
                      "pointer-events-none absolute h-1.5 w-1.5 rounded-sm",
                      c.color,
                    )}
                  />
                ))}

              <motion.div
                initial={false}
                animate={{
                  opacity: showTrophy ? 1 : 0,
                  y: showTrophy ? 0 : 12,
                  scale: showTrophy ? 1 : 0.85,
                }}
                transition={{ duration: 0.45, ease: "easeOut" }}
                className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/50 bg-amber-500/15 px-3 py-1 text-[11px] font-bold text-amber-200 shadow-lg shadow-amber-500/20"
              >
                <Trophy className="h-3.5 w-3.5 text-amber-400" />
                Vortex Wins!
              </motion.div>
            </div>
          </div>
        </div>
      </motion.div>

      {/* Floating Glass Card 1 (Top Left): Mini Leaderboard (desktop md+) */}
      <motion.div
        animate={isRunning ? { y: [0, -7, 0] } : { y: 0 }}
        transition={{ duration: 4.8, repeat: Infinity, ease: "easeInOut" }}
        className="hidden md:block absolute -left-5 -top-5 z-20 w-44 rounded-xl border border-slate-700/80 bg-[#0d142b]/90 p-2.5 shadow-xl backdrop-blur-md"
      >
        <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-wider text-cyan-300 mb-1.5">
          <ShieldCheck className="h-3 w-3 text-emerald-400" />
          Top Verified KDR
        </div>
        <div className="space-y-1">
          {MINI_LEADERS.map((p) => (
            <div
              key={p.ign}
              className="flex items-center justify-between text-[11px] font-mono"
            >
              <span className="text-slate-200 truncate">
                <span className="text-slate-500 mr-1">#{p.badge}</span>
                {p.ign}
              </span>
              <span className="text-cyan-300 font-bold tabular-nums">
                {(p.targetKdr * kdrFactor).toFixed(2)}
              </span>
            </div>
          ))}
        </div>
      </motion.div>

      {/* Floating Glass Card 2 (Bottom Left): Seats Progress (desktop md+) */}
      <motion.div
        animate={isRunning ? { y: [0, 6, 0] } : { y: 0 }}
        transition={{
          duration: 5.4,
          repeat: Infinity,
          ease: "easeInOut",
          delay: 0.4,
        }}
        className="hidden md:block absolute -left-4 -bottom-4 z-20 w-44 rounded-xl border border-slate-700/80 bg-[#0d142b]/90 p-2.5 shadow-xl backdrop-blur-md"
      >
        <div className="flex items-center justify-between text-[11px] font-mono mb-1.5">
          <span className="inline-flex items-center gap-1 text-slate-300">
            <Users className="h-3 w-3 text-violet-400" />
            Seats
          </span>
          <span className="font-bold text-orange-300 tabular-nums">
            {seatsDisplay}/12
          </span>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
          <div
            style={{
              transform: `scaleX(${seatsRatio})`,
              transformOrigin: "left",
            }}
            className="h-full w-full rounded-full bg-gradient-to-r from-violet-500 via-cyan-400 to-orange-400 transition-transform duration-300"
          />
        </div>
      </motion.div>

      {/* Floating Glass Card 3 (Top Right): CTF Flag Captures (desktop md+) */}
      <motion.div
        animate={isRunning ? { y: [0, -6, 0] } : { y: 0 }}
        transition={{
          duration: 5.1,
          repeat: Infinity,
          ease: "easeInOut",
          delay: 0.8,
        }}
        className="hidden md:block absolute -right-4 -bottom-5 z-20 w-44 rounded-xl border border-slate-700/80 bg-[#0d142b]/90 p-2.5 shadow-xl backdrop-blur-md"
      >
        <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-wider text-orange-300 mb-1.5">
          <Flag className="h-3 w-3" />
          CTF Flag Captures
        </div>
        <div className="flex items-center justify-between text-xs font-mono">
          <span className="text-slate-200 truncate">Nova</span>
          <span className="font-extrabold text-cyan-300 tabular-nums">
            {ctfScoreA}
          </span>
          <span className="text-slate-500">-</span>
          <span className="font-extrabold text-slate-300 tabular-nums">
            {ctfScoreB}
          </span>
          <span className="text-slate-400 truncate">Orbit</span>
        </div>
      </motion.div>
    </div>
  );
}
