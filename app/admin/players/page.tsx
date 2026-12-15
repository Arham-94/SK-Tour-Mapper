"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  CheckCircle2,
  Copy,
  Eye,
  History,
  Pencil,
  Search,
  ShieldPlus,
  X,
  XCircle,
} from "lucide-react";
import { dataRepo, isMockMode } from "@/lib/data";
import {
  createAdminAccountAction,
  updateUserRoleAction,
} from "./actions";
import type { KdrChange, Profile, Region, TournamentRegion, UserRole } from "@/lib/types";
import {
  Button,
  Card,
  CardContent,
  EmptyState,
  Input,
  Modal,
  RegionBadge,
  RoleBadge,
  Select,
  Skeleton,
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
import { formatDateTime, formatKdr, getRegionLabel } from "@/lib/utils";

export default function AdminPlayersPage() {
  const { user, refreshUser } = useSession();
  const { toast } = useToast();

  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [verifiedFilter, setVerifiedFilter] = useState<
    "all" | "verified" | "unverified"
  >("all");
  const [roleFilter, setRoleFilter] = useState<"all" | UserRole>("all");
  const [regionFilter, setRegionFilter] = useState<TournamentRegion>("all");

  // Modals & Drawers
  const [screenshotPlayer, setScreenshotPlayer] = useState<Profile | null>(null);
  const [screenshotSignedUrl, setScreenshotSignedUrl] = useState<string>("");
  const [loadingScreenshot, setLoadingScreenshot] = useState(false);

  const [editKdrPlayer, setEditKdrPlayer] = useState<Profile | null>(null);
  const [newKdrInput, setNewKdrInput] = useState("");
  const [newRegionInput, setNewRegionInput] = useState<Region>("reg1");
  const [savingKdr, setSavingKdr] = useState(false);

  const [historyPlayer, setHistoryPlayer] = useState<Profile | null>(null);
  const [historyItems, setHistoryItems] = useState<KdrChange[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  // Create Admin Modal (superuser only)
  const [createAdminOpen, setCreateAdminOpen] = useState(false);
  const [adminEmail, setAdminEmail] = useState("");
  const [adminPassword, setAdminPassword] = useState("");
  const [adminDiscord, setAdminDiscord] = useState("");
  const [adminSkid, setAdminSkid] = useState("");
  const [adminRegion, setAdminRegion] = useState<Region>("reg1");
  const [creatingAdmin, setCreatingAdmin] = useState(false);
  const [createdAdminCreds, setCreatedAdminCreds] = useState<{
    email: string;
    temporaryPassword: string;
    skid: string;
  } | null>(null);

  const isSuperuser = user?.role === "superuser";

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
    try {
      const updated = await dataRepo.verifyProfileKdr(
        player.id,
        !player.kdr_verified
      );
      toast({
        title: updated.kdr_verified
          ? `${updated.skid} marked Verified`
          : `${updated.skid} marked Unverified`,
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

  const openEditKdrModal = (player: Profile) => {
    setEditKdrPlayer(player);
    setNewKdrInput(player.kdr.toFixed(2));
    setNewRegionInput(player.region);
  };

  const handleSaveKdr = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editKdrPlayer || !user) return;
    const parsed = Number.parseFloat(newKdrInput);
    if (Number.isNaN(parsed) || parsed < 0 || parsed > 50) {
      toast({ title: "KDR must be between 0 and 50.", type: "error" });
      return;
    }
    setSavingKdr(true);
    try {
      const res = await dataRepo.updateProfileByAdmin(
        editKdrPlayer.id,
        { kdr: parsed, region: newRegionInput },
        user.id
      );
      toast({
        title: `Updated ${editKdrPlayer.skid}`,
        description:
          res.changes.length > 0
            ? `${res.changes.length} change(s) written to audit history`
            : "No changes detected",
        type: "success",
      });
      setEditKdrPlayer(null);
      await loadProfiles();
      if (user.id === editKdrPlayer.id) await refreshUser();
    } catch (err) {
      toast({
        title: err instanceof Error ? err.message : "Failed to update player",
        type: "error",
      });
    } finally {
      setSavingKdr(false);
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
    if (!isSuperuser) return;
    if (user?.id === player.id && role !== "superuser") {
      toast({
        title: "You cannot demote your own superuser account.",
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
        title: `Updated ${player.skid} role to ${role}`,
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
      });
      toast({
        title: `Admin account created for ${res.skid}`,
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
              Review stats screenshots, verify KDRs, adjust ratings with full
              audit history{isSuperuser ? ", and manage user roles." : "."}
            </p>
          </div>
          {isSuperuser && !isMockMode && (
            <Button variant="primary" size="sm" onClick={openCreateAdminModal}>
              <ShieldPlus className="h-4 w-4" />
              Create Admin Account
            </Button>
          )}
        </div>

        {/* Filters */}
        <div className="grid gap-3 rounded-2xl border border-slate-800/90 bg-[#0d1326]/90 p-4 sm:grid-cols-5">
          <div className="sm:col-span-2 relative">
            <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-500" />
            <Input
              aria-label="Search Discord or SKID"
              placeholder="Search Discord username or SKID..."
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
              setVerifiedFilter(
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
            <option value="superuser">Superusers</option>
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
                    <TableHead>Discord</TableHead>
                    <TableHead>SKID</TableHead>
                    <TableHead>Region</TableHead>
                    <TableHead>KDR</TableHead>
                    <TableHead>Verified</TableHead>
                    <TableHead>Role</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((player) => (
                    <TableRow key={player.id}>
                      <TableCell className="font-mono text-xs text-slate-300">
                        {player.discord_username}
                      </TableCell>
                      <TableCell className="font-mono font-bold text-white">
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
                        {isSuperuser ? (
                          <select
                            aria-label={`Role for ${player.skid}`}
                            value={player.role}
                            onChange={(e) =>
                              handleRoleChange(player, e.target.value as UserRole)
                            }
                            className="h-8 rounded-lg border border-slate-700 bg-slate-900 px-2 text-xs font-semibold text-slate-200 focus:outline-none focus:ring-2 focus:ring-cyan-400"
                          >
                            <option value="player">Player</option>
                            <option value="admin">Admin</option>
                            <option value="superuser">Superuser</option>
                          </select>
                        ) : (
                          <RoleBadge role={player.role} />
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center justify-end gap-1.5 flex-wrap">
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => openScreenshotModal(player)}
                            title="View screenshot"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            <span className="hidden sm:inline">Screenshot</span>
                          </Button>
                          <Button
                            size="sm"
                            variant={
                              player.kdr_verified ? "secondary" : "primary"
                            }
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
                            onClick={() => openEditKdrModal(player)}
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
                            History
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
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
              ? `Stats Screenshot — ${screenshotPlayer.skid}`
              : undefined
          }
          description={
            screenshotPlayer
              ? `Discord: ${screenshotPlayer.discord_username} • Reported KDR: ${formatKdr(screenshotPlayer.kdr)}`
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
                    alt={`${screenshotPlayer.skid} screenshot`}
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

        {/* Edit KDR & Region Modal */}
        <Modal
          open={Boolean(editKdrPlayer)}
          onClose={() => setEditKdrPlayer(null)}
          title={
            editKdrPlayer ? `Edit Player — ${editKdrPlayer.skid}` : undefined
          }
          description="Changes to KDR or Region are logged to the player's audit history."
          size="sm"
        >
          {editKdrPlayer && (
            <form onSubmit={handleSaveKdr} className="space-y-4">
              <div className="rounded-xl border border-slate-800 bg-slate-900/70 px-4 py-3 flex items-center justify-between text-sm">
                <span className="text-slate-400">Current KDR / Region</span>
                <span className="font-mono font-bold text-slate-100">
                  {formatKdr(editKdrPlayer.kdr)} •{" "}
                  {getRegionLabel(editKdrPlayer.region, true)}
                </span>
              </div>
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
                  onClick={() => setEditKdrPlayer(null)}
                >
                  Cancel
                </Button>
                <Button type="submit" loading={savingKdr}>
                  Save Changes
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
                      {historyPlayer.skid}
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
                      return (
                        <div
                          key={entry.id}
                          className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 space-y-2"
                        >
                          <div className="flex items-center justify-between">
                            {isRegionChange &&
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
                              {actor ? actor.skid : entry.changed_by}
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
        {/* Create Admin Account Modal (Superuser Only) */}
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
                  Admin Account Provisioned ({createdAdminCreds.skid})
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
                placeholder="At least 6 characters"
                value={adminPassword}
                onChange={(e) => setAdminPassword(e.target.value)}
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
