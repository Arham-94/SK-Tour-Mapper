/**
 * Normalizes NEXT_PUBLIC_SUPABASE_URL to the base project origin
 * (e.g. strips accidental `/rest/v1/` or trailing slashes).
 */
export function normalizeSupabaseUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  try {
    const parsed = new URL(trimmed);
    return parsed.origin;
  } catch {
    return trimmed.replace(/\/+(rest\/v1|auth\/v1|storage\/v1)?\/?$/i, "");
  }
}
