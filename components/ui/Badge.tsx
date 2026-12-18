import React from "react";
import { CheckCircle2, Clock, Globe, ShieldAlert, ShieldCheck, Crown, Ban } from "lucide-react";
import type {
  MatchStatus,
  TournamentFormat,
  TournamentRegion,
  TournamentStatus,
  UserRole,
} from "@/lib/types";
import { cn, getFormatLabel, getRegionLabel, getStatusLabel, roleLabel } from "@/lib/utils";

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?:
    | "default"
    | "purple"
    | "cyan"
    | "orange"
    | "emerald"
    | "rose"
    | "amber"
    | "slate";
}

const badgeVariants: Record<NonNullable<BadgeProps["variant"]>, string> = {
  default: "bg-slate-800/90 text-slate-200 border-slate-700",
  purple: "bg-violet-500/15 text-violet-300 border-violet-500/35",
  cyan: "bg-cyan-500/15 text-cyan-300 border-cyan-500/35",
  orange: "bg-orange-500/15 text-orange-300 border-orange-500/40",
  emerald: "bg-emerald-500/15 text-emerald-300 border-emerald-500/35",
  rose: "bg-rose-500/15 text-rose-300 border-rose-500/35",
  amber: "bg-amber-500/15 text-amber-300 border-amber-500/35",
  slate: "bg-slate-700/40 text-slate-300 border-slate-600/50",
};

export function Badge({
  className,
  variant = "default",
  ...props
}: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold tracking-wide whitespace-nowrap",
        badgeVariants[variant],
        className
      )}
      {...props}
    />
  );
}

export function FormatBadge({ format }: { format: TournamentFormat }) {
  const variant =
    format === "ctf"
      ? "orange"
      : format === "1v1"
        ? "cyan"
        : format === "2v2"
          ? "purple"
          : "emerald";
  return <Badge variant={variant}>{getFormatLabel(format)}</Badge>;
}

export function StatusBadge({
  status,
}: {
  status: TournamentStatus | MatchStatus;
}) {
  const map: Record<string, BadgeProps["variant"]> = {
    draft: "slate",
    open: "cyan",
    full: "amber",
    teams_locked: "purple",
    live: "orange",
    finished: "emerald",
    scheduled: "slate",
    completed: "emerald",
  };
  return (
    <Badge variant={map[status] ?? "default"}>
      {status === "live" && (
        <span className="h-1.5 w-1.5 rounded-full bg-orange-400 animate-pulse" />
      )}
      {getStatusLabel(status)}
    </Badge>
  );
}

export function VerifiedBadge({ verified }: { verified: boolean }) {
  if (verified) {
    return (
      <Badge variant="emerald" title="KDR Verified by Admin">
        <CheckCircle2 className="h-3 w-3" />
        Verified
      </Badge>
    );
  }
  return (
    <Badge variant="amber" title="KDR Pending Admin Verification">
      <Clock className="h-3 w-3" />
      Unverified
    </Badge>
  );
}

export function RoleBadge({ role }: { role: UserRole }) {
  const label = roleLabel(role);
  if (role === "superuser") {
    return (
      <Badge variant="orange">
        <Crown className="h-3 w-3" />
        {label}
      </Badge>
    );
  }
  if (role === "admin") {
    return (
      <Badge variant="purple">
        <ShieldCheck className="h-3 w-3" />
        {label}
      </Badge>
    );
  }
  return (
    <Badge variant="slate">
      <ShieldAlert className="h-3 w-3 opacity-60" />
      {label}
    </Badge>
  );
}

export function SuspendedBadge() {
  return (
    <Badge variant="rose" title="Account is suspended">
      <Ban className="h-3 w-3" />
      Suspended
    </Badge>
  );
}

export function RegionBadge({
  region,
  short = false,
}: {
  region: TournamentRegion;
  short?: boolean;
}) {
  const variant =
    region === "reg1" ? "cyan" : region === "reg2" ? "purple" : "slate";
  return (
    <Badge variant={variant}>
      <Globe className="h-3 w-3" />
      {getRegionLabel(region, short)}
    </Badge>
  );
}
