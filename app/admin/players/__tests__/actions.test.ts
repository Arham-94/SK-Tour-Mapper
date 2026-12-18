import { describe, expect, it, vi, beforeEach } from "vitest";

const serverGetUserMock = vi.fn();
const serverFromMock = vi.fn();
const adminFromMock = vi.fn();
const adminCreateUserMock = vi.fn();
const adminDeleteUserMock = vi.fn();
const adminUpdateUserByIdMock = vi.fn();
const storageRemoveMock = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    auth: { getUser: serverGetUserMock },
    from: serverFromMock,
  }),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: () => ({
    from: adminFromMock,
    storage: {
      from: () => ({
        remove: storageRemoveMock,
      }),
    },
    auth: {
      admin: {
        createUser: adminCreateUserMock,
        deleteUser: adminDeleteUserMock,
        updateUserById: adminUpdateUserByIdMock,
      },
    },
  }),
}));

import {
  createAdminAccountAction,
  deleteUserAccountAction,
  resetUserPasswordAction,
  updateUserRoleAction,
} from "../actions";

describe("Superadmin account management server actions", () => {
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

  it("blocks non-superadmins from updating roles, creating admins, deleting users, or resetting passwords", async () => {
    mockCallerRole("u-admin", "admin");

    const res1 = await updateUserRoleAction("u-player", "admin");
    expect(res1.ok).toBe(false);
    if (!res1.ok) expect(res1.error).toMatch(/superadmin/i);

    const res2 = await createAdminAccountAction({
      email: "newadmin@example.com",
      password: "Password123!",
      ign: "NewAdmin",
      discord_username: "adm_new",
      skid: "SK-ADM-NEW",
      region: "reg1",
    });
    expect(res2.ok).toBe(false);
    if (!res2.ok) expect(res2.error).toMatch(/superadmin/i);

    const res3 = await deleteUserAccountAction("u-player");
    expect(res3.ok).toBe(false);
    if (!res3.ok) expect(res3.error).toMatch(/superadmin/i);

    const res4 = await resetUserPasswordAction("u-player");
    expect(res4.ok).toBe(false);
    if (!res4.ok) expect(res4.error).toMatch(/superadmin/i);
  });

  it("blocks a superadmin from demoting/deleting themselves or another superadmin", async () => {
    mockCallerRole("u-super", "superuser");

    const resSelfRole = await updateUserRoleAction("u-super", "player");
    expect(resSelfRole.ok).toBe(false);
    if (!resSelfRole.ok) expect(resSelfRole.error).toMatch(/own superadmin/i);

    const resSelfDelete = await deleteUserAccountAction("u-super");
    expect(resSelfDelete.ok).toBe(false);
    if (!resSelfDelete.ok) expect(resSelfDelete.error).toMatch(/own account/i);

    adminFromMock.mockImplementation(() => ({
      select: () => ({
        eq: () => ({
          maybeSingle: () =>
            Promise.resolve({
              data: { id: "u-super-2", ign: "OtherSuper", role: "superuser" },
              error: null,
            }),
        }),
      }),
    }));

    const resOtherSuperDelete = await deleteUserAccountAction("u-super-2");
    expect(resOtherSuperDelete.ok).toBe(false);
    if (!resOtherSuperDelete.ok) {
      expect(resOtherSuperDelete.error).toMatch(/another superadmin/i);
    }

    const resOtherSuperPwd = await resetUserPasswordAction("u-super-2");
    expect(resOtherSuperPwd.ok).toBe(false);
    if (!resOtherSuperPwd.ok) {
      expect(resOtherSuperPwd.error).toMatch(/another superadmin/i);
    }
  });

  it("blocks deleting a player registered in a teams_locked or live tournament", async () => {
    mockCallerRole("u-super", "superuser");

    adminFromMock.mockImplementation((table: string) => {
      if (table === "profiles") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: () =>
                Promise.resolve({
                  data: { id: "u-p1", role: "player", screenshot_path: null },
                  error: null,
                }),
            }),
          }),
        };
      }
      if (table === "registrations") {
        return {
          select: () => ({
            eq: () =>
              Promise.resolve({
                data: [{ tournament_id: "t-live-1" }],
                error: null,
              }),
          }),
        };
      }
      if (table === "tournaments") {
        return {
          select: () => ({
            in: () =>
              Promise.resolve({
                data: [{ id: "t-live-1", status: "live", max_players: 8 }],
                error: null,
              }),
          }),
        };
      }
      return {};
    });

    const res = await deleteUserAccountAction("u-p1");
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error).toMatch(/active tournament\. Suspend them instead/i);
    }
    expect(adminDeleteUserMock).not.toHaveBeenCalled();
  });

  it("allows superadmin to reset a player's password and create an admin account", async () => {
    mockCallerRole("u-super", "superuser");

    adminFromMock.mockImplementation(() => ({
      select: () => ({
        eq: () => ({
          maybeSingle: () =>
            Promise.resolve({
              data: { id: "u-p2", ign: "TurboPlayer", role: "player" },
              error: null,
            }),
        }),
        ilike: () => ({
          maybeSingle: () => Promise.resolve({ data: null, error: null }),
        }),
      }),
      update: () => ({ eq: vi.fn().mockResolvedValue({ error: null }) }),
    }));
    adminUpdateUserByIdMock.mockResolvedValue({ error: null });

    const pwdRes = await resetUserPasswordAction("u-p2");
    expect(pwdRes.ok).toBe(true);
    if (pwdRes.ok) {
      expect(pwdRes.ign).toBe("TurboPlayer");
      expect(pwdRes.temporaryPassword.length).toBeGreaterThanOrEqual(12);
    }
    expect(adminUpdateUserByIdMock).toHaveBeenCalled();

    adminCreateUserMock.mockResolvedValue({
      data: { user: { id: "new-admin-uuid" } },
      error: null,
    });

    const createRes = await createAdminAccountAction({
      email: "marshal2@example.com",
      password: "TempPass123!",
      ign: "MarshalTwo",
      discord_username: "marshal_two",
      skid: "SK-MARSHAL-2",
      region: "reg2",
    });

    expect(createRes.ok).toBe(true);
    expect(adminCreateUserMock).toHaveBeenCalledWith({
      email: "marshal2@example.com",
      password: "TempPass123!",
      email_confirm: true,
      user_metadata: {
        ign: "MarshalTwo",
        discord_username: "marshal_two",
        skid: "SK-MARSHAL-2",
        kdr: 0,
        region: "reg2",
      },
    });
  });
});
