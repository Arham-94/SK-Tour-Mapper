"use server";

import crypto from "node:crypto";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Region, UserRole } from "@/lib/types";
import { validateIgn } from "@/lib/utils";

async function assertSuperadminCaller(): Promise<string> {
  if (process.env.NEXT_PUBLIC_USE_MOCK === "true") {
    throw new Error(
      "Admin account server actions are only active in Supabase mode."
    );
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    throw new Error("You must be signed in to perform this action.");
  }

  const { data: profile, error: profError } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();

  if (profError || profile?.role !== "superuser") {
    throw new Error("Forbidden: only a superadmin can manage admin accounts.");
  }

  return user.id;
}

function generateStrongTemporaryPassword(): string {
  const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const lower = "abcdefghijkmnopqrstuvwxyz";
  const digits = "23456789";
  const symbols = "!@#$%^&*";
  const all = upper + lower + digits + symbols;

  const pick = (pool: string) => pool[crypto.randomInt(0, pool.length)];
  const chars = [
    pick(upper),
    pick(lower),
    pick(digits),
    pick(symbols),
    ...Array.from({ length: 10 }, () => pick(all)),
  ];
  for (let i = chars.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
}

export async function updateUserRoleAction(
  targetProfileId: string,
  newRole: UserRole
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const callerId = await assertSuperadminCaller();

    if (targetProfileId === callerId && newRole !== "superuser") {
      return {
        ok: false,
        error: "You cannot demote your own superadmin account.",
      };
    }

    const admin = createSupabaseAdminClient();
    const { data: target, error: targetErr } = await admin
      .from("profiles")
      .select("id, role")
      .eq("id", targetProfileId)
      .maybeSingle();

    if (targetErr || !target) {
      return { ok: false, error: targetErr?.message ?? "Player not found." };
    }

    if (target.role === "superuser") {
      return {
        ok: false,
        error: "Cannot change another superadmin's role.",
      };
    }

    const { error } = await admin
      .from("profiles")
      .update({ role: newRole })
      .eq("id", targetProfileId);

    if (error) {
      return { ok: false, error: error.message };
    }

    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Failed to update user role.",
    };
  }
}

export async function createAdminAccountAction(input: {
  email: string;
  password: string;
  ign?: string;
  discord_username: string;
  skid: string;
  region: Region;
}): Promise<
  | {
      ok: true;
      email: string;
      temporaryPassword: string;
      skid: string;
      ign: string;
    }
  | { ok: false; error: string }
> {
  try {
    await assertSuperadminCaller();

    const email = input.email.trim().toLowerCase();
    const discord = input.discord_username.trim();
    const skid = input.skid.trim();
    const ignCheck = validateIgn(input.ign?.trim() || discord);
    if (!ignCheck.valid) {
      return { ok: false, error: ignCheck.error ?? "Invalid IGN." };
    }
    const ign = ignCheck.trimmed;

    if (!email || !email.includes("@")) {
      return { ok: false, error: "Enter a valid email address." };
    }
    if (!input.password || input.password.length < 8) {
      return {
        ok: false,
        error: "Temporary password must be at least 8 characters.",
      };
    }
    if (!discord) {
      return { ok: false, error: "Discord username is required." };
    }
    if (!skid) {
      return { ok: false, error: "SKID is required." };
    }
    if (input.region !== "reg1" && input.region !== "reg2") {
      return { ok: false, error: "Select a valid region." };
    }

    const admin = createSupabaseAdminClient();

    const { data: existingDiscord } = await admin
      .from("profiles")
      .select("id")
      .ilike("discord_username", discord)
      .maybeSingle();
    if (existingDiscord) {
      return {
        ok: false,
        error: "This Discord username is already registered.",
      };
    }

    const { data: existingSkid } = await admin
      .from("profiles")
      .select("id")
      .ilike("skid", skid)
      .maybeSingle();
    if (existingSkid) {
      return {
        ok: false,
        error: "This Smash Karts ID (SKID) is already registered.",
      };
    }

    const { data: created, error: createErr } =
      await admin.auth.admin.createUser({
        email,
        password: input.password,
        email_confirm: true,
        user_metadata: {
          ign,
          discord_username: discord,
          skid,
          kdr: 0,
          region: input.region,
        },
      });

    if (createErr || !created.user) {
      return {
        ok: false,
        error: createErr?.message ?? "Could not create admin user.",
      };
    }

    const { error: updateErr } = await admin
      .from("profiles")
      .update({ ign, role: "admin", kdr_verified: true })
      .eq("id", created.user.id);

    if (updateErr) {
      return {
        ok: false,
        error: `User created, but failed to assign admin role: ${updateErr.message}`,
      };
    }

    return {
      ok: true,
      email,
      temporaryPassword: input.password,
      skid,
      ign,
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "Failed to create admin account.",
    };
  }
}

export async function deleteUserAccountAction(
  targetProfileId: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const callerId = await assertSuperadminCaller();

    if (targetProfileId === callerId) {
      return { ok: false, error: "You cannot delete your own account." };
    }

    const admin = createSupabaseAdminClient();
    const { data: target, error: targetErr } = await admin
      .from("profiles")
      .select("id, role, screenshot_path")
      .eq("id", targetProfileId)
      .maybeSingle();

    if (targetErr || !target) {
      return { ok: false, error: targetErr?.message ?? "Player not found." };
    }

    if (target.role === "superuser") {
      return {
        ok: false,
        error: "Cannot delete another superadmin account.",
      };
    }

    // Check active tournament registrations (teams_locked or live)
    const { data: regs, error: regErr } = await admin
      .from("registrations")
      .select("tournament_id")
      .eq("player_id", targetProfileId);

    if (regErr) {
      return { ok: false, error: regErr.message };
    }

    const regIds = (regs ?? []).map((r) => r.tournament_id as string);
    let fullTournamentIds: string[] = [];
    if (regIds.length > 0) {
      const { data: tourns, error: tErr } = await admin
        .from("tournaments")
        .select("id, status, max_players")
        .in("id", regIds);

      if (tErr) {
        return { ok: false, error: tErr.message };
      }

      const active = (tourns ?? []).some(
        (t) => t.status === "teams_locked" || t.status === "live"
      );
      if (active) {
        return {
          ok: false,
          error:
            "This player is in an active tournament. Suspend them instead, or finish the tournament first.",
        };
      }

      fullTournamentIds = (tourns ?? [])
        .filter((t) => t.status === "full")
        .map((t) => t.id as string);
    }

    // Best-effort screenshot deletion
    const screenshotPath = target.screenshot_path as string | null;
    if (
      screenshotPath &&
      !screenshotPath.startsWith("http") &&
      !screenshotPath.startsWith("data:")
    ) {
      try {
        await admin.storage.from("stats-screenshots").remove([screenshotPath]);
      } catch {
        // Best effort
      }
    }

    const { error: deleteErr } =
      await admin.auth.admin.deleteUser(targetProfileId);
    if (deleteErr) {
      return { ok: false, error: deleteErr.message };
    }

    // Reopen any previously full tournaments where a seat freed up
    if (fullTournamentIds.length > 0) {
      await admin
        .from("tournaments")
        .update({ status: "open" })
        .in("id", fullTournamentIds)
        .eq("status", "full");
    }

    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "Failed to delete user account.",
    };
  }
}

export async function resetUserPasswordAction(
  targetProfileId: string
): Promise<
  | { ok: true; temporaryPassword: string; ign: string }
  | { ok: false; error: string }
> {
  try {
    const callerId = await assertSuperadminCaller();

    const admin = createSupabaseAdminClient();
    const { data: target, error: targetErr } = await admin
      .from("profiles")
      .select("id, ign, role")
      .eq("id", targetProfileId)
      .maybeSingle();

    if (targetErr || !target) {
      return { ok: false, error: targetErr?.message ?? "Player not found." };
    }

    if (target.role === "superuser" && target.id !== callerId) {
      return {
        ok: false,
        error: "Cannot reset another superadmin's password.",
      };
    }

    if (target.id === callerId) {
      return {
        ok: false,
        error: "Use the Change Password page to update your own password.",
      };
    }

    const temporaryPassword = generateStrongTemporaryPassword();
    const { error: updErr } = await admin.auth.admin.updateUserById(
      targetProfileId,
      { password: temporaryPassword }
    );

    if (updErr) {
      return { ok: false, error: updErr.message };
    }

    return {
      ok: true,
      temporaryPassword,
      ign: (target.ign as string) || "Player",
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "Failed to reset user password.",
    };
  }
}
