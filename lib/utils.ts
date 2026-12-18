import type { UserRole } from "@/lib/types";

export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(" ");
}

export function roleLabel(role: UserRole): "Player" | "Admin" | "Superadmin" {
  switch (role) {
    case "superuser":
      return "Superadmin";
    case "admin":
      return "Admin";
    default:
      return "Player";
  }
}

export function validateIgn(raw: string): { valid: boolean; trimmed: string; error?: string } {
  const trimmed = raw.trim();
  if (trimmed.length < 2 || trimmed.length > 32) {
    return {
      valid: false,
      trimmed,
      error: "In-game name (IGN) must be between 2 and 32 characters.",
    };
  }
  return { valid: true, trimmed };
}

export function getPasswordStrength(password: string): {
  label: "Too short" | "Weak" | "Fair" | "Strong";
  colorClass: string;
} {
  if (password.length < 8) {
    return { label: "Too short", colorClass: "text-rose-400" };
  }
  let score = 0;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score += 1;
  if (/\d/.test(password)) score += 1;
  if (/[^a-zA-Z0-9]/.test(password)) score += 1;
  if (password.length >= 12) score += 1;

  if (score >= 3) return { label: "Strong", colorClass: "text-emerald-400" };
  if (score >= 1) return { label: "Fair", colorClass: "text-amber-300" };
  return { label: "Weak", colorClass: "text-orange-400" };
}

export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

export function formatShortDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

export function formatKdr(kdr: number): string {
  return kdr.toFixed(2);
}

export function getFormatLabel(format: string): string {
  switch (format) {
    case "ctf":
      return "CTF";
    case "1v1":
      return "1v1";
    case "2v2":
      return "2v2";
    case "3v3":
      return "3v3";
    default:
      return format.toUpperCase();
  }
}

export function getStatusLabel(status: string): string {
  switch (status) {
    case "draft":
      return "Draft";
    case "open":
      return "Open";
    case "full":
      return "Full";
    case "teams_locked":
      return "Teams Locked";
    case "live":
      return "Live";
    case "finished":
      return "Finished";
    case "scheduled":
      return "Scheduled";
    case "completed":
      return "Completed";
    default:
      return status;
  }
}

export function getRegionLabel(
  region: "reg1" | "reg2" | "all",
  short = false
): string {
  switch (region) {
    case "reg1":
      return short ? "Region 1" : "Region 1: Asia, India";
    case "reg2":
      return short ? "Region 2" : "Region 2: EU, US";
    case "all":
      return "All Regions";
    default:
      return region;
  }
}

export function snapMaxPlayers(currentMax: number, teamSize: number): number {
  const safeTeamSize = Math.max(1, Math.floor(teamSize || 1));
  const minValid = safeTeamSize * 2;
  if (!Number.isFinite(currentMax) || currentMax <= minValid) {
    return minValid;
  }
  return Math.max(
    minValid,
    Math.round(currentMax / safeTeamSize) * safeTeamSize
  );
}

export function validateMaxPlayers(
  maxPlayers: number,
  teamSize: number
): string | undefined {
  if (!Number.isInteger(teamSize) || teamSize < 1) {
    return "Team size must be a whole number of at least 1.";
  }
  const examples = `${teamSize * 2}, ${teamSize * 3}, ${teamSize * 4}`;
  if (
    !Number.isInteger(maxPlayers) ||
    maxPlayers < teamSize * 2 ||
    maxPlayers % teamSize !== 0
  ) {
    return `Must be a multiple of ${teamSize} (e.g. ${examples})`;
  }
  return undefined;
}
