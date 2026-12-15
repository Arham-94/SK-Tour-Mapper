import { describe, expect, it, vi, beforeEach } from "vitest";

const serverGetUserMock = vi.fn();
const serverFromMock = vi.fn();
const adminFromMock = vi.fn();
const adminCreateUserMock = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    auth: { getUser: serverGetUserMock },
    from: serverFromMock,
  }),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: () => ({
    from: adminFromMock,
    auth: { admin: { createUser: adminCreateUserMock } },
  }),
}));

import {
  createAdminAccountAction,
  updateUserRoleAction,
} from "../actions";

describe("Superuser admin management server actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.NEXT_PUBLIC_USE_MOCK = "false";
  });

  function mockCallerRole(userId: string | null, role: string | null) {
    serverGetUserMock.mockResolvedValue({
      data: { user: userId ? { id: userId } : null },
      error: null,
    });
    serverFromMock.mockReturnValue({
      select: () => ({
        eq: () => ({
          maybeSingle: () =>
            Promise.resolve({ data: role ? { role } : null, error: null }),
        }),
      }),
    });
  }

  it("blocks non-superusers from updating roles or creating admin accounts", async () => {
    mockCallerRole("u-admin", "admin");

    const res1 = await updateUserRoleAction("u-player", "admin");
    expect(res1.ok).toBe(false);
    if (!res1.ok) expect(res1.error).toMatch(/superuser/i);

    const res2 = await createAdminAccountAction({
      email: "newadmin@example.com",
      password: "Password123!",
      discord_username: "adm_new",
      skid: "SK-ADM-NEW",
      region: "reg1",
    });
    expect(res2.ok).toBe(false);
    if (!res2.ok) expect(res2.error).toMatch(/superuser/i);
  });

  it("blocks a superuser from demoting their own account", async () => {
    mockCallerRole("u-super", "superuser");

    const res = await updateUserRoleAction("u-super", "player");
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error).toMatch(/own superuser/i);
    expect(adminFromMock).not.toHaveBeenCalled();
  });

  it("allows superuser to create a pre-confirmed admin account and set role=admin + kdr_verified=true", async () => {
    mockCallerRole("u-super", "superuser");

    const updateEqMock = vi.fn().mockResolvedValue({ error: null });
    adminFromMock.mockImplementation(() => ({
      select: () => ({
        ilike: () => ({
          maybeSingle: () => Promise.resolve({ data: null, error: null }),
        }),
      }),
      update: () => ({ eq: updateEqMock }),
    }));
    adminCreateUserMock.mockResolvedValue({
      data: { user: { id: "new-admin-uuid" } },
      error: null,
    });

    const res = await createAdminAccountAction({
      email: "marshal2@example.com",
      password: "TempPass123!",
      discord_username: "marshal_two",
      skid: "SK-MARSHAL-2",
      region: "reg2",
    });

    expect(res.ok).toBe(true);
    expect(adminCreateUserMock).toHaveBeenCalledWith({
      email: "marshal2@example.com",
      password: "TempPass123!",
      email_confirm: true,
      user_metadata: {
        discord_username: "marshal_two",
        skid: "SK-MARSHAL-2",
        kdr: 0,
        region: "reg2",
      },
    });
    expect(updateEqMock).toHaveBeenCalledWith("id", "new-admin-uuid");
  });
});
