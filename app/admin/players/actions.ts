"use server";

import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Region, UserRole } from "@/lib/types";

async function assertSuperuserCaller(): Promise<string> {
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
    throw new Error("Forbidden: only a superuser can manage admin accounts.");
  }

  return user.id;
}

export async function updateUserRoleAction(
  targetProfileId: string,
  newRole: UserRole
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const callerId = await assertSuperuserCaller();

    if (targetProfileId === callerId && newRole !== "superuser") {
      return {
        ok: false,
        error: "You cannot demote your own superuser account.",
      };
    }

    const admin = createSupabaseAdminClient();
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
  discord_username: string;
  skid: string;
  region: Region;
}): Promise<
  | { ok: true; email: string; temporaryPassword: string; skid: string }
  | { ok: false; error: string }
> {
  try {
    await assertSuperuserCaller();

    const email = input.email.trim().toLowerCase();
    const discord = input.discord_username.trim();
    const skid = input.skid.trim();

    if (!email || !email.includes("@")) {
      return { ok: false, error: "Enter a valid email address." };
    }
    if (!input.password || input.password.length < 6) {
      return {
        ok: false,
        error: "Temporary password must be at least 6 characters.",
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

    // Pre-check uniqueness for friendly error messages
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
      .update({ role: "admin", kdr_verified: true })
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
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "Failed to create admin account.",
    };
  }
}
