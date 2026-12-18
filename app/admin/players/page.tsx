"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  Ban,
  CheckCircle2,
  Copy,
  Eye,
  History,
  KeyRound,
  Lock,
  Pencil,
  Search,
  ShieldCheck,
  ShieldPlus,
  Trash2,
  X,
  XCircle,
} from "lucide-react";
import { dataRepo, isMockMode } from "@/lib/data";
import {
  createAdminAccountAction,
  deleteUserAccountAction,
  resetUserPasswordAction,
  updateUserRoleAction,
} from "./actions";
import type {
  KdrChange,
  Profile,
  Region,
  TournamentRegion,
  UserRole,
} from "@/lib/types";
import {
  Button,
  Card,
  CardContent,
  ConfirmDialog,
  EmptyState,
  Input,
  Modal,
  PlayerName,
  RegionBadge,
  RoleBadge,
  Select,
  Skeleton,
  SuspendedBadge,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  VerifiedBadge,
  useToast,
} from "@/components/ui";
import { AdminGuard } from "@/components/admin/AdminGuard";
import { useSession } from "@/components/providers/SessionProvider";
import {
  formatDateTime,
  formatKdr,
  getRegionLabel,
  roleLabel,
  validateIgn,
} from "@/lib/utils";

function AdminPlayersContent() {
  const { user, refreshUser } = useSession();
  const { toast } = useToast();
  const searchParams = useSearchParams();
  const initialFilterParam = searchParams.get("filter");

  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [verifiedFilterOverride, setVerifiedFilterOverride] = useState<
    "all" | "verified" | "unverified" | null
  >(null);
  const verifiedFilter =
    verifiedFilterOverride ??
    (initialFilterParam === "unverified" ? "unverified" : "all");
  const [roleFilter, setRoleFilter] = useState<"all" | UserRole>("all");
  const [regionFilter, setRegionFilter] = useState<TournamentRegion>("all");

  // Modals & Drawers
  const [screenshotPlayer, setScreenshotPlayer] = useState<Profile | null>(null);
  const [screenshotSignedUrl, setScreenshotSignedUrl] = useState<string>("");
  const [loadingScreenshot, setLoadingScreenshot] = useState(false);

  const [editPlayer, setEditPlayer] = useState<Profile | null>(null);
  const [newIgnInput, setNewIgnInput] = useState("");
  const [newKdrInput, setNewKdrInput] = useState("");
  const [newRegionInput, setNewRegionInput] = useState<Region>("reg1");
  const [savingEdit, setSavingEdit] = useState(false);

  const [historyPlayer, setHistoryPlayer] = useState<Profile | null>(null);
  const [historyItems, setHistoryItems] = useState<KdrChange[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  // Create Admin Modal (superadmin only)
  const [createAdminOpen, setCreateAdminOpen] = useState(false);
  const [adminEmail, setAdminEmail] = useState("");
  const [adminPassword, setAdminPassword] = useState("");
  const [adminIgn, setAdminIgn] = useState("");
  const [adminDiscord, setAdminDiscord] = useState("");
  const [adminSkid, setAdminSkid] = useState("");
  const [adminRegion, setAdminRegion] = useState<Region>("reg1");
  const [creatingAdmin, setCreatingAdmin] = useState(false);
  const [createdAdminCreds, setCreatedAdminCreds] = useState<{
    email: string;
    temporaryPassword: string;
    skid: string;
    ign: string;
  } | null>(null);

  // Superadmin Account Management Modals
  const [suspendTarget, setSuspendTarget] = useState<Profile | null>(null);
  const [suspending, setSuspending] = useState(false);

  const [resetPwdTarget, setResetPwdTarget] = useState<Profile | null>(null);
  const [resettingPwd, setResettingPwd] = useState(false);
  const [resetPwdResult, setResetPwdResult] = useState<{
    ign: string;
    temporaryPassword: string;
  } | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<Profile | null>(null);
  const [deleteConfirmIgn, setDeleteConfirmIgn] = useState("");
  const [deletingUser, setDeletingUser] = useState(false);

  const isSuperadmin = user?.role === "superuser";

  const canEditPlayer = useCallback(
    (target: Profile): boolean => {
      if (!user) return false;
      if (user.role === "superuser") return true;
      if (user.role === "admin") {
        return target.role === "player" && target.id !== user.id;
      }
      return false;
    },
    [user]
  );

  const loadProfiles = useCallback(async () => {
    try {
      const list = await dataRepo.getProfiles();
      setProfiles(list);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadProfiles();
  }, [loadProfiles]);

  const profileMap = useMemo(
    () => new Map(profiles.map((p) => [p.id, p])),
    [profiles]
  );

  const unverifiedCount = useMemo(
    () => profiles.filter((p) => !p.kdr_verified).length,
    [profiles]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return profiles
      .filter((p) => {
        if (verifiedFilter === "verified" && !p.kdr_verified) return false;
        if (verifiedFilter === "unverified" && p.kdr_verified) return false;
        if (roleFilter !== "all" && p.role !== roleFilter) return false;
        if (regionFilter !== "all" && p.region !== regionFilter) return false;
        if (
          q &&
          !p.ign.toLowerCase().includes(q) &&
          !p.skid.toLowerCase().includes(q) &&
          !p.discord_username.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => b.kdr - a.kdr);
  }, [profiles, search, verifiedFilter, roleFilter, regionFilter]);

  const handleToggleVerified = async (player: Profile) => {
    if (!canEditPlayer(player)) {
      toast({
        title: "Only a superadmin can edit this account",
        type: "error",
      });
      return;
    }
    try {
      const updated = await dataRepo.verifyProfileKdr(
        player.id,
        !player.kdr_verified
      );
      toast({
        title: updated.kdr_verified
          ? `${updated.ign} marked Verified`
          : `${updated.ign} marked Unverified`,
        type: "success",
      });
      await loadProfiles();
      if (user?.id === player.id) await refreshUser();
    } catch (err) {
      toast({
        title: err instanceof Error ? err.message : "Failed to update status",
        type: "error",
      });
    }
  };

  const openEditModal = (player: Profile) => {
    if (!canEditPlayer(player)) {
      toast({
        title: "Only a superadmin can edit this account",
        type: "error",
      });
      return;
    }
    setEditPlayer(player);
    setNewIgnInput(player.ign);
    setNewKdrInput(player.kdr.toFixed(2));
    setNewRegionInput(player.region);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editPlayer || !user) return;
    const parsed = Number.parseFloat(newKdrInput);
    if (Number.isNaN(parsed) || parsed < 0 || parsed > 50) {
      toast({ title: "KDR must be between 0 and 50.", type: "error" });
      return;
    }
    const ignCheck = validateIgn(newIgnInput);
    if (!ignCheck.valid) {
      toast({
        title: ignCheck.error ?? "Invalid IGN.",
        type: "error",
      });
      return;
    }
    const cleanIgn = ignCheck.trimmed;
    setSavingEdit(true);
    try {
      const res = await dataRepo.updateProfileByAdmin(
        editPlayer.id,
        { ign: cleanIgn, kdr: parsed, region: newRegionInput },
        user.id
      );
      toast({
        title: `Updated ${res.profile.ign}`,
        description:
          res.changes.length > 0
            ? `${res.changes.length} change(s) saved`
            : "Player details saved",
        type: "success",
      });
      setEditPlayer(null);
      await loadProfiles();
      if (user.id === editPlayer.id) await refreshUser();
    } catch (err) {
      toast({
        title: err instanceof Error ? err.message : "Failed to update player",
        type: "error",
      });
    } finally {
      setSavingEdit(false);
    }
  };

  const openHistoryDrawer = async (player: Profile) => {
    setHistoryPlayer(player);
    setLoadingHistory(true);
    try {
      const logs = await dataRepo.getKdrHistory(player.id);
      setHistoryItems(logs);
    } finally {
      setLoadingHistory(false);
    }
  };

  const handleRoleChange = async (player: Profile, role: UserRole) => {
    if (!isSuperadmin) return;
    if (user?.id === player.id && role !== "superuser") {
      toast({
        title: "You cannot demote your own superadmin account.",
        type: "error",
      });
      return;
    }
    if (player.role === "superuser") {
      toast({
        title: "Cannot change another superadmin's role.",
        type: "error",
      });
      return;
    }
    try {
      if (isMockMode) {
        await dataRepo.updateProfileRole(player.id, role);
      } else {
        const res = await updateUserRoleAction(player.id, role);
        if (!res.ok) {
          throw new Error(res.error);
        }
      }
      toast({
        title: `Updated ${player.ign} role to ${roleLabel(role)}`,
        type: "success",
      });
      await loadProfiles();
      if (user?.id === player.id) await refreshUser();
    } catch (err) {
      toast({
        title: err instanceof Error ? err.message : "Failed to update role",
        type: "error",
      });
    }
  };

  const handleConfirmSuspend = async () => {
    if (!suspendTarget || !isSuperadmin) return;
    setSuspending(true);
    try {
      const nextSuspended = !suspendTarget.is_suspended;
      await dataRepo.setProfileSuspended(suspendTarget.id, nextSuspended);
      toast({
        title: nextSuspended
          ? `${suspendTarget.ign} has been suspended`
          : `${suspendTarget.ign} has been unsuspended`,
        type: "success",
      });
      setSuspendTarget(null);
      await loadProfiles();
    } catch (err) {
      toast({
        title: err instanceof Error ? err.message : "Failed to update suspension",
        type: "error",
      });
    } finally {
      setSuspending(false);
    }
  };

  const handleConfirmResetPassword = async () => {
    if (!resetPwdTarget || !isSuperadmin || !user) return;
    setResettingPwd(true);
    try {
      if (isMockMode) {
        const res = await dataRepo.resetPlayerPasswordMock(
          resetPwdTarget.id,
          user.id
        );
        setResetPwdResult(res);
      } else {
        const res = await resetUserPasswordAction(resetPwdTarget.id);
        if (!res.ok) {
          throw new Error(res.error);
        }
        setResetPwdResult({
          ign: res.ign,
          temporaryPassword: res.temporaryPassword,
        });
      }
      setResetPwdTarget(null);
    } catch (err) {
      toast({
        title:
          err instanceof Error ? err.message : "Failed to reset password",
        type: "error",
      });
    } finally {
      setResettingPwd(false);
    }
  };

  const handleConfirmDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deleteTarget || !isSuperadmin || !user) return;
    if (deleteConfirmIgn.trim() !== deleteTarget.ign) {
      toast({
        title: `Type "${deleteTarget.ign}" exactly to confirm deletion.`,
        type: "error",
      });
      return;
    }
    setDeletingUser(true);
    try {
      if (isMockMode) {
        await dataRepo.deletePlayerAccount(deleteTarget.id, user.id);
      } else {
        const res = await deleteUserAccountAction(deleteTarget.id);
        if (!res.ok) {
          throw new Error(res.error);
        }
      }
      toast({
        title: `Deleted account for ${deleteTarget.ign}`,
        type: "success",
      });
      setDeleteTarget(null);
      setDeleteConfirmIgn("");
      await loadProfiles();
    } catch (err) {
      toast({
        title:
          err instanceof Error ? err.message : "Failed to delete account",
        type: "error",
      });
    } finally {
      setDeletingUser(false);
    }
  };

  const openScreenshotModal = async (player: Profile) => {
    setScreenshotPlayer(player);
    setScreenshotSignedUrl("");
    if (!player.screenshot_url) return;
    setLoadingScreenshot(true);
    try {
      const url = await dataRepo.getScreenshotSignedUrl(player.screenshot_url);
      setScreenshotSignedUrl(url);
    } catch (err) {
      toast({
        title:
          err instanceof Error
            ? err.message
            : "Could not load screenshot.",
        type: "error",
      });
    } finally {
      setLoadingScreenshot(false);
    }
  };

  const handleCreateAdminSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingAdmin(true);
    try {
      const res = await createAdminAccountAction({
        email: adminEmail,
        password: adminPassword,
        ign: adminIgn,
        discord_username: adminDiscord,
        skid: adminSkid,
        region: adminRegion,
      });
      if (!res.ok) {
        toast({ title: res.error, type: "error" });
        return;
      }
      setCreatedAdminCreds({
        email: res.email,
        temporaryPassword: res.temporaryPassword,
        skid: res.skid,
        ign: res.ign,
      });
      toast({
        title: `Admin account created for ${res.ign}`,
        type: "success",
      });
      await loadProfiles();
    } finally {
      setCreatingAdmin(false);
    }
  };

  const openCreateAdminModal = () => {
    setAdminEmail("");
    setAdminPassword("");
    setAdminIgn("");
    setAdminDiscord("");
    setAdminSkid("");
    setAdminRegion("reg1");
    setCreatedAdminCreds(null);
    setCreateAdminOpen(true);
  };

  return (
    <AdminGuard>
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-mono uppercase tracking-widest text-violet-400">
              Admin Roster
            </p>
            <h1 className="mt-1 text-3xl font-extrabold text-white">
              Players & Verification
            </h1>
            <p className="mt-1 text-sm text-slate-400">
              Review stats screenshots, verify KDRs, and moderate player details
              {isSuperadmin
                ? ", plus manage roles, suspensions, and accounts."
                : "."}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                setVerifiedFilterOverride(
                  verifiedFilter === "unverified" ? "all" : "unverified"
                )
              }
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                verifiedFilter === "unverified"
                  ? "border-amber-400/60 bg-amber-500/20 text-amber-200"
                  : "border-slate-700 bg-slate-900/80 text-slate-300 hover:border-amber-500/40"
              }`}
            >
              Unverified ({unverifiedCount})
            </button>
            {isSuperadmin && !isMockMode && (
              <Button variant="primary" size="sm" onClick={openCreateAdminModal}>
                <ShieldPlus className="h-4 w-4" />
                Create Admin Account
              </Button>
            )}
          </div>
        </div>

        {/* Filters */}
        <div className="grid gap-3 rounded-2xl border border-slate-800/90 bg-[#0d1326]/90 p-4 sm:grid-cols-5">
          <div className="sm:col-span-2 relative">
            <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-500" />
            <Input
              aria-label="Search IGN, Discord, or SKID"
              placeholder="Search IGN, Discord, or SKID..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-10"
            />
          </div>
          <Select
            aria-label="Filter by region"
            value={regionFilter}
            onChange={(e) => setRegionFilter(e.target.value as TournamentRegion)}
          >
            <option value="all">All Regions</option>
            <option value="reg1">Region 1: Asia, India</option>
            <option value="reg2">Region 2: EU, US</option>
          </Select>
          <Select
            aria-label="Filter by verification"
            value={verifiedFilter}
            onChange={(e) =>
              setVerifiedFilterOverride(
                e.target.value as "all" | "verified" | "unverified"
              )
            }
          >
            <option value="all">All Verification</option>
            <option value="verified">Verified Only</option>
            <option value="unverified">Unverified Only</option>
          </Select>
          <Select
            aria-label="Filter by role"
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value as "all" | UserRole)}
          >
            <option value="all">All Roles</option>
            <option value="player">Players</option>
            <option value="admin">Admins</option>
            <option value="superuser">Superadmins</option>
          </Select>
        </div>

        {/* Table */}
        {loading ? (
          <Skeleton className="h-96 w-full" />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={Search}
            title="No matching players"
            description="Adjust your search or filter criteria."
          />
        ) : (
          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead>IGN</TableHead>
                    <TableHead>Discord</TableHead>
                    <TableHead>SKID</TableHead>
                    <TableHead>Region</TableHead>
                    <TableHead>KDR</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Role</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((player) => {
                    const editable = canEditPlayer(player);
                    const canChangeRole =
                      isSuperadmin &&
                      player.id !== user?.id &&
                      player.role !== "superuser";
                    const canManageAccount =
                      isSuperadmin &&
                      player.id !== user?.id &&
                      player.role !== "superuser";
                    const lockTip = "Only a superadmin can edit this account";

                    return (
                      <TableRow key={player.id}>
                        <TableCell>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-mono font-bold text-white">
                              <PlayerName ign={player.ign} />
                            </span>
                            {user?.id === player.id && (
                              <span className="rounded bg-cyan-500/20 px-1.5 py-0.5 text-[10px] font-sans text-cyan-300">
                                YOU
                              </span>
                            )}
                            {player.is_suspended && <SuspendedBadge />}
                          </div>
                        </TableCell>
                        <TableCell className="font-mono text-xs text-slate-300">
                          {player.discord_username}
                        </TableCell>
                        <TableCell className="font-mono text-xs text-slate-300">
                          {player.skid}
                        </TableCell>
                        <TableCell>
                          <RegionBadge region={player.region} short />
                        </TableCell>
                        <TableCell className="font-mono font-bold text-cyan-300 tabular-nums">
                          {formatKdr(player.kdr)}
                        </TableCell>
                        <TableCell>
                          <VerifiedBadge verified={player.kdr_verified} />
                        </TableCell>
                        <TableCell>
                          {canChangeRole ? (
                            <select
                              aria-label={`Role for ${player.ign}`}
                              value={player.role}
                              onChange={(e) =>
                                handleRoleChange(
                                  player,
                                  e.target.value as UserRole
                                )
                              }
                              className="h-8 rounded-lg border border-slate-700 bg-slate-900 px-2 text-xs font-semibold text-slate-200 focus:outline-none focus:ring-2 focus:ring-cyan-400"
                            >
                              <option value="player">Player</option>
                              <option value="admin">Admin</option>
                            </select>
                          ) : (
                            <div
                              className="inline-flex items-center gap-1.5"
                              title={
                                player.role === "superuser"
                                  ? "Superadmin role is locked"
                                  : user?.id === player.id
                                    ? "You cannot change your own role"
                                    : undefined
                              }
                            >
                              <RoleBadge role={player.role} />
                            </div>
                          )}
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center justify-end gap-1.5 flex-wrap">
                            {!editable && (
                              <span
                                title={lockTip}
                                className="inline-flex items-center gap-1 rounded-md border border-slate-700/80 bg-slate-900 px-2 py-1 text-[11px] text-slate-400"
                              >
                                <Lock className="h-3 w-3 text-slate-500" />
                                Locked
                              </span>
                            )}
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => openScreenshotModal(player)}
                              title="View screenshot"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              <span className="hidden xl:inline">Screenshot</span>
                            </Button>
                            <Button
                              size="sm"
                              variant={
                                player.kdr_verified ? "secondary" : "primary"
                              }
                              disabled={!editable}
                              title={!editable ? lockTip : undefined}
                              onClick={() => handleToggleVerified(player)}
                            >
                              {player.kdr_verified ? (
                                <>
                                  <XCircle className="h-3.5 w-3.5" />
                                  Unverify
                                </>
                              ) : (
                                <>
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  Verify
                                </>
                              )}
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={!editable}
                              title={!editable ? lockTip : "Edit IGN, KDR & Region"}
                              onClick={() => openEditModal(player)}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              Edit
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => openHistoryDrawer(player)}
                              title="KDR History"
                            >
                              <History className="h-3.5 w-3.5" />
                              <span className="hidden xl:inline">History</span>
                            </Button>

                            {canManageAccount && (
                              <>
                                <Button
                                  size="sm"
                                  variant={
                                    player.is_suspended ? "secondary" : "ghost"
                                  }
                                  title={
                                    player.is_suspended
                                      ? "Unsuspend account"
                                      : "Suspend account"
                                  }
                                  onClick={() => setSuspendTarget(player)}
                                >
                                  {player.is_suspended ? (
                                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                                  ) : (
                                    <Ban className="h-3.5 w-3.5 text-amber-400" />
                                  )}
                                </Button>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  title="Reset password"
                                  onClick={() => setResetPwdTarget(player)}
                                >
                                  <KeyRound className="h-3.5 w-3.5 text-cyan-400" />
                                </Button>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  title="Delete account permanently"
                                  onClick={() => {
                                    setDeleteTarget(player);
                                    setDeleteConfirmIgn("");
                                  }}
                                >
                                  <Trash2 className="h-3.5 w-3.5 text-rose-400" />
                                </Button>
                              </>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        )}

        {/* Screenshot Modal */}
        <Modal
          open={Boolean(screenshotPlayer)}
          onClose={() => setScreenshotPlayer(null)}
          title={
            screenshotPlayer
              ? `Stats Screenshot — ${screenshotPlayer.ign}`
              : undefined
          }
          description={
            screenshotPlayer
              ? `SKID: ${screenshotPlayer.skid} • Discord: ${screenshotPlayer.discord_username} • Reported KDR: ${formatKdr(screenshotPlayer.kdr)}`
              : undefined
          }
          size="lg"
        >
          {screenshotPlayer && (
            <div className="space-y-4">
              {loadingScreenshot ? (
                <Skeleton className="h-64 w-full" />
              ) : screenshotSignedUrl ? (
                <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-950">
                  <img
                    src={screenshotSignedUrl}
                    alt={`${screenshotPlayer.ign} screenshot`}
                    className="max-h-[65vh] w-full object-contain"
                  />
                </div>
              ) : (
                <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-8 text-center text-sm text-slate-400">
                  No stats screenshot uploaded for this player.
                </div>
              )}
              <div className="flex justify-end gap-3">
                <Button
                  variant="secondary"
                  onClick={() => setScreenshotPlayer(null)}
                >
                  Close
                </Button>
                <Button
                  variant="primary"
                  disabled={!canEditPlayer(screenshotPlayer)}
                  title={
                    !canEditPlayer(screenshotPlayer)
                      ? "Only a superadmin can edit this account"
                      : undefined
                  }
                  onClick={async () => {
                    await handleToggleVerified(screenshotPlayer);
                    setScreenshotPlayer(null);
                  }}
                >
                  {screenshotPlayer.kdr_verified
                    ? "Mark Unverified"
                    : "Mark Verified"}
                </Button>
              </div>
            </div>
          )}
        </Modal>

        {/* Edit IGN, KDR & Region Modal */}
        <Modal
          open={Boolean(editPlayer)}
          onClose={() => setEditPlayer(null)}
          title={editPlayer ? `Edit Player — ${editPlayer.ign}` : undefined}
          description="Admins can moderate IGN and log KDR or Region updates."
          size="sm"
        >
          {editPlayer && (
            <form onSubmit={handleSaveEdit} className="space-y-4">
              <div className="rounded-xl border border-slate-800 bg-slate-900/70 px-4 py-3 space-y-1 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-400">SKID / Discord</span>
                  <span className="font-mono text-slate-200">
                    {editPlayer.skid} • {editPlayer.discord_username}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Current KDR / Region</span>
                  <span className="font-mono font-bold text-slate-100">
                    {formatKdr(editPlayer.kdr)} •{" "}
                    {getRegionLabel(editPlayer.region, true)}
                  </span>
                </div>
              </div>
              <Input
                label="In-Game Name (IGN)"
                value={newIgnInput}
                onChange={(e) => setNewIgnInput(e.target.value)}
                minLength={2}
                maxLength={32}
                required
              />
              <Input
                label="New KDR (0.00 - 50.00)"
                type="number"
                step="0.01"
                min="0"
                max="50"
                value={newKdrInput}
                onChange={(e) => setNewKdrInput(e.target.value)}
                required
              />
              <Select
                label="Region"
                value={newRegionInput}
                onChange={(e) => setNewRegionInput(e.target.value as Region)}
              >
                <option value="reg1">Region 1: Asia, India</option>
                <option value="reg2">Region 2: EU, US</option>
              </Select>
              <div className="flex justify-end gap-3 pt-2">
                <Button
                  variant="secondary"
                  onClick={() => setEditPlayer(null)}
                >
                  Cancel
                </Button>
                <Button type="submit" loading={savingEdit}>
                  Save Changes
                </Button>
              </div>
            </form>
          )}
        </Modal>

        {/* Suspend / Unsuspend Confirm */}
        <ConfirmDialog
          open={Boolean(suspendTarget)}
          onClose={() => setSuspendTarget(null)}
          onConfirm={handleConfirmSuspend}
          loading={suspending}
          variant={suspendTarget?.is_suspended ? "primary" : "danger"}
          title={
            suspendTarget?.is_suspended
              ? `Unsuspend ${suspendTarget?.ign}?`
              : `Suspend ${suspendTarget?.ign}?`
          }
          description={
            suspendTarget?.is_suspended
              ? "They will immediately regain permission to join tournaments."
              : "Suspended players can still log in and browse, but they cannot join any tournament."
          }
          confirmLabel={
            suspendTarget?.is_suspended ? "Unsuspend Account" : "Suspend Account"
          }
        />

        {/* Reset Password Confirm */}
        <ConfirmDialog
          open={Boolean(resetPwdTarget)}
          onClose={() => setResetPwdTarget(null)}
          onConfirm={handleConfirmResetPassword}
          loading={resettingPwd}
          variant="primary"
          title={`Reset Password for ${resetPwdTarget?.ign}?`}
          description="Generates a strong random temporary password immediately. You will see it once and should send it to the player on Discord."
          confirmLabel="Generate Temporary Password"
        />

        {/* Temporary Password Result Modal */}
        <Modal
          open={Boolean(resetPwdResult)}
          onClose={() => setResetPwdResult(null)}
          title={
            resetPwdResult
              ? `Temporary Password — ${resetPwdResult.ign}`
              : undefined
          }
          size="md"
        >
          {resetPwdResult && (
            <div className="space-y-4">
              <div className="rounded-xl border border-cyan-500/40 bg-cyan-500/10 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2">
                  <span className="font-mono text-sm text-cyan-300 select-all">
                    {resetPwdResult.temporaryPassword}
                  </span>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={async () => {
                      await navigator.clipboard.writeText(
                        resetPwdResult.temporaryPassword
                      );
                      toast({
                        title: "Temporary password copied",
                        type: "info",
                      });
                    }}
                  >
                    <Copy className="h-3.5 w-3.5" />
                    Copy
                  </Button>
                </div>
                <p className="text-xs text-amber-300">
                  Send this to the player on Discord and ask them to change it.
                </p>
              </div>
              <div className="flex justify-end">
                <Button onClick={() => setResetPwdResult(null)}>Done</Button>
              </div>
            </div>
          )}
        </Modal>

        {/* Delete Account Confirm Modal (requires typing IGN) */}
        <Modal
          open={Boolean(deleteTarget)}
          onClose={() => {
            setDeleteTarget(null);
            setDeleteConfirmIgn("");
          }}
          title={
            deleteTarget ? `Delete Account — ${deleteTarget.ign}` : undefined
          }
          description="This action permanently removes the user from Supabase Auth, deletes their profile and stats screenshot, and removes them from finished tournaments' team rosters."
          size="sm"
        >
          {deleteTarget && (
            <form onSubmit={handleConfirmDeleteAccount} className="space-y-4">
              <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200 space-y-1">
                <p className="font-semibold">Warning: Permanent Deletion</p>
                <p>
                  This player will also be removed from finished tournaments&apos; team rosters. Accounts registered in{" "}
                  <code>teams_locked</code> or <code>live</code> tournaments cannot be deleted.
                </p>
              </div>
              <Input
                label={`Type "${deleteTarget.ign}" to confirm`}
                placeholder={deleteTarget.ign}
                value={deleteConfirmIgn}
                onChange={(e) => setDeleteConfirmIgn(e.target.value)}
                required
              />
              <div className="flex justify-end gap-3 pt-2">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => {
                    setDeleteTarget(null);
                    setDeleteConfirmIgn("");
                  }}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="danger"
                  loading={deletingUser}
                  disabled={deleteConfirmIgn.trim() !== deleteTarget.ign}
                >
                  Delete Permanently
                </Button>
              </div>
            </form>
          )}
        </Modal>

        {/* Change History Slide-over Drawer */}
        <AnimatePresence>
          {historyPlayer && (
            <div className="fixed inset-0 z-50 flex justify-end">
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setHistoryPlayer(null)}
                className="fixed inset-0 bg-black/70 backdrop-blur-sm"
              />
              <motion.aside
                initial={{ x: "100%" }}
                animate={{ x: 0 }}
                exit={{ x: "100%" }}
                transition={{ type: "spring", damping: 28, stiffness: 280 }}
                className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-slate-800 bg-[#0b1022] shadow-2xl"
              >
                <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
                  <div>
                    <h2 className="text-lg font-bold text-white">
                      Audit Change History
                    </h2>
                    <p className="text-xs font-mono text-cyan-400">
                      {historyPlayer.ign} ({historyPlayer.skid})
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setHistoryPlayer(null)}
                    aria-label="Close drawer"
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto p-6 space-y-3">
                  {loadingHistory ? (
                    <Skeleton className="h-32 w-full" />
                  ) : historyItems.length === 0 ? (
                    <EmptyState
                      icon={History}
                      title="No changes recorded"
                      description="This player's KDR and region have not been modified since signup."
                    />
                  ) : (
                    historyItems.map((entry) => {
                      const actor = profileMap.get(entry.changed_by);
                      const isRegionChange = entry.change_type === "region";
                      const isIgnChange = entry.change_type === "ign";
                      return (
                        <div
                          key={entry.id}
                          className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 space-y-2"
                        >
                          <div className="flex items-center justify-between">
                            {isIgnChange ? (
                              <span className="font-mono text-xs font-bold text-white">
                                IGN: {entry.old_ign}{" "}
                                <span className="text-slate-500">→</span>{" "}
                                <span className="text-emerald-300">
                                  {entry.new_ign}
                                </span>
                              </span>
                            ) : isRegionChange &&
                              entry.old_region &&
                              entry.new_region ? (
                              <span className="font-mono text-xs font-bold text-white">
                                Region:{" "}
                                {getRegionLabel(entry.old_region, true)}{" "}
                                <span className="text-slate-500">→</span>{" "}
                                <span className="text-violet-300">
                                  {getRegionLabel(entry.new_region, true)}
                                </span>
                              </span>
                            ) : (
                              <span className="font-mono text-sm font-bold text-white">
                                KDR: {formatKdr(entry.old_kdr)}{" "}
                                <span className="text-slate-500">→</span>{" "}
                                <span className="text-cyan-300">
                                  {formatKdr(entry.new_kdr)}
                                </span>
                              </span>
                            )}
                            <span className="text-xs text-slate-500">
                              {formatDateTime(entry.changed_at)}
                            </span>
                          </div>
                          <p className="text-xs text-slate-400">
                            Changed by:{" "}
                            <span className="font-mono text-slate-200">
                              {actor ? actor.ign : entry.changed_by}
                            </span>
                          </p>
                        </div>
                      );
                    })
                  )}
                </div>
              </motion.aside>
            </div>
          )}
        </AnimatePresence>

        {/* Create Admin Account Modal (Superadmin Only) */}
        <Modal
          open={createAdminOpen}
          onClose={() => setCreateAdminOpen(false)}
          title="Create Admin Account"
          description="Provisions a pre-confirmed admin account using the server-side Supabase Admin API."
          size="md"
        >
          {createdAdminCreds ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4 space-y-2">
                <p className="text-sm font-bold text-emerald-300">
                  Admin Account Provisioned ({createdAdminCreds.ign})
                </p>
                <p className="text-xs text-slate-300">
                  Email:{" "}
                  <span className="font-mono text-white">
                    {createdAdminCreds.email}
                  </span>
                </p>
                <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2">
                  <span className="font-mono text-sm text-cyan-300 select-all">
                    {createdAdminCreds.temporaryPassword}
                  </span>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={async () => {
                      await navigator.clipboard.writeText(
                        createdAdminCreds.temporaryPassword
                      );
                      toast({
                        title: "Temporary password copied",
                        type: "info",
                      });
                    }}
                  >
                    <Copy className="h-3.5 w-3.5" />
                    Copy
                  </Button>
                </div>
                <p className="text-xs text-amber-300 pt-1">
                  Save or share this temporary password now — it is only shown
                  once. Instruct the new admin to update their password on first
                  login at <code>/change-password</code>.
                </p>
              </div>
              <div className="flex justify-end">
                <Button onClick={() => setCreateAdminOpen(false)}>Done</Button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleCreateAdminSubmit} className="space-y-4">
              <Input
                label="Email"
                type="email"
                placeholder="newadmin@sktourmapper.gg"
                value={adminEmail}
                onChange={(e) => setAdminEmail(e.target.value)}
                required
              />
              <Input
                label="Temporary Password"
                type="text"
                placeholder="At least 8 characters"
                value={adminPassword}
                onChange={(e) => setAdminPassword(e.target.value)}
                required
              />
              <Input
                label="In-Game Name (IGN)"
                placeholder="e.g. MarshalTwo"
                value={adminIgn}
                onChange={(e) => setAdminIgn(e.target.value)}
                minLength={2}
                maxLength={32}
                required
              />
              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  label="Discord Username"
                  placeholder="e.g. marshal_two"
                  value={adminDiscord}
                  onChange={(e) => setAdminDiscord(e.target.value)}
                  required
                />
                <Input
                  label="Smash Karts ID (SKID)"
                  placeholder="e.g. SK-ADMIN-02"
                  value={adminSkid}
                  onChange={(e) => setAdminSkid(e.target.value)}
                  required
                />
              </div>
              <Select
                label="Region"
                value={adminRegion}
                onChange={(e) => setAdminRegion(e.target.value as Region)}
              >
                <option value="reg1">Region 1: Asia, India</option>
                <option value="reg2">Region 2: EU, US</option>
              </Select>
              <div className="flex justify-end gap-3 pt-2">
                <Button
                  variant="secondary"
                  onClick={() => setCreateAdminOpen(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" loading={creatingAdmin}>
                  Create Admin
                </Button>
              </div>
            </form>
          )}
        </Modal>
      </div>
    </AdminGuard>
  );
}

export default function AdminPlayersPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-8">
          <Skeleton className="h-96 w-full" />
        </div>
      }
    >
      <AdminPlayersContent />
    </Suspense>
  );
}
