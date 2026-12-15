import { mockRepository } from "./mock/mockRepository";
import { supabaseRepository } from "./supabase/supabaseRepository";
import type { DataRepository } from "./repository";

const useMock = process.env.NEXT_PUBLIC_USE_MOCK === "true";

/**
 * Single entry point for all data access across the app.
 * Uses Supabase by default; set NEXT_PUBLIC_USE_MOCK=true to use localStorage mock data.
 */
export const dataRepo: DataRepository = useMock
  ? mockRepository
  : supabaseRepository;

export const isMockMode = useMock;
export type { DataRepository };
