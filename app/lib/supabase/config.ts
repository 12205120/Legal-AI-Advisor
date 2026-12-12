export function getSupabasePublicConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || "";
  const anonKey =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ||
    "";
  const configured =
    Boolean(url && anonKey) &&
    !url.includes("your-project-ref") &&
    !anonKey.includes("your-supabase-anon-key") &&
    !anonKey.includes("your-supabase-publishable-key");

  return { url, anonKey, configured };
}

export function isSupabaseConfigured(): boolean {
  return getSupabasePublicConfig().configured;
}

export function getSupabaseServiceRoleKey(): string {
  // Server-only environment variable (never expose with NEXT_PUBLIC_)
  return process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || "";
}

export function isSupabaseAdminConfigured(): boolean {
  const key = getSupabaseServiceRoleKey();
  return isSupabaseConfigured() && Boolean(key) && !key.includes("your-supabase-service-role-key");
}
