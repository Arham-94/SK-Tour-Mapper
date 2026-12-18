"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { dataRepo, isMockMode } from "@/lib/data";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import type { Profile, SignUpInput, UserRole } from "@/lib/types";

interface SessionContextValue {
  user: Profile | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<Profile>;
  signUp: (input: SignUpInput) => Promise<Profile>;
  logout: () => Promise<void>;
  switchRole: (role: UserRole | "guest") => Promise<void>;
  refreshUser: () => Promise<void>;
  verificationBannerDismissed: boolean;
  dismissVerificationBanner: () => void;
}

const SessionContext = createContext<SessionContextValue | null>(null);

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [verificationBannerDismissed, setVerificationBannerDismissed] =
    useState(false);

  const dismissVerificationBanner = useCallback(() => {
    setVerificationBannerDismissed(true);
  }, []);

  const loadCurrentUser = useCallback(async () => {
    try {
      const profile = await dataRepo.getCurrentProfile();
      setUser(profile);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    async function init() {
      try {
        const profile = await dataRepo.getCurrentProfile();
        if (active) setUser(profile);
      } catch {
        if (active) setUser(null);
      } finally {
        if (active) setLoading(false);
      }
    }
    void init();

    if (isMockMode) {
      return () => {
        active = false;
      };
    }

    const supabase = createSupabaseBrowserClient();
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (!active) return;
      if (event === "SIGNED_OUT") {
        setUser(null);
      } else if (
        event === "SIGNED_IN" ||
        event === "TOKEN_REFRESHED" ||
        event === "USER_UPDATED"
      ) {
        void loadCurrentUser();
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [loadCurrentUser]);

  const login = useCallback(async (email: string, password: string) => {
    const profile = await dataRepo.login(email, password);
    if (isMockMode) {
      await dataRepo.setSessionProfileId(profile.id);
    }
    setUser(profile);
    return profile;
  }, []);

  const signUp = useCallback(async (input: SignUpInput) => {
    const profile = await dataRepo.signUp(input);
    if (isMockMode) {
      await dataRepo.setSessionProfileId(profile.id);
    }
    setUser(profile);
    return profile;
  }, []);

  const logout = useCallback(async () => {
    await dataRepo.logout();
    setUser(null);
  }, []);

  const switchRole = useCallback(async (role: UserRole | "guest") => {
    if (!isMockMode) return;
    if (role === "guest") {
      await dataRepo.setSessionProfileId(null);
      setUser(null);
      return;
    }
    const demo = await dataRepo.getDemoAccountByRole(role);
    if (demo) {
      await dataRepo.setSessionProfileId(demo.id);
      setUser(demo);
    }
  }, []);

  const refreshUser = useCallback(async () => {
    const latest = await dataRepo.getCurrentProfile();
    setUser(latest);
  }, []);

  return (
    <SessionContext.Provider
      value={{
        user,
        loading,
        login,
        signUp,
        logout,
        switchRole,
        refreshUser,
        verificationBannerDismissed,
        dismissVerificationBanner,
      }}
    >
      {children}
    </SessionContext.Provider>
  );
}

export function useSession(): SessionContextValue {
  const ctx = useContext(SessionContext);
  if (!ctx) {
    throw new Error("useSession must be used within SessionProvider");
  }
  return ctx;
}
