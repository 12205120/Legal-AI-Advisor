function cleanEnvValue(raw: string | undefined): string {
  if (!raw) return "";
  return raw.trim().replace(/^(['"])(.*)\1$/, "$2").trim();
}

export function getSupabasePublicConfig(): {
  url: string;
  anonKey: string;
  configured: boolean;
  configError: string | null;
} {
  const url = cleanEnvValue(process.env.NEXT_PUBLIC_SUPABASE_URL).replace(/\/+$/, "");
  const anonKey =
    cleanEnvValue(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) ||
    cleanEnvValue(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);

  if (!url || !anonKey) {
    return {
      url,
      anonKey,
      configured: false,
      configError: "NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY is missing.",
    };
  }

  if (
    url.includes("your-project-ref") ||
    anonKey.includes("your-supabase-anon-key") ||
    anonKey.includes("your-supabase-publishable-key")
  ) {
    return {
      url,
      anonKey,
      configured: false,
      configError: "Placeholder Supabase credentials are still set in environment variables.",
    };
  }

  if (anonKey.startsWith("sb_secret_")) {
    return {
      url,
      anonKey: "",
      configured: false,
      configError:
        "Invalid key type in NEXT_PUBLIC_SUPABASE_ANON_KEY: never place a secret/service-role key in public variables.",
    };
  }

  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return {
        url,
        anonKey,
        configured: false,
        configError: "NEXT_PUBLIC_SUPABASE_URL must be an http:// or https:// URL.",
      };
    }
  } catch {
    return {
      url,
      anonKey,
      configured: false,
      configError: "NEXT_PUBLIC_SUPABASE_URL is not a valid URL.",
    };
  }

  return { url, anonKey, configured: true, configError: null };
}

export function isSupabaseConfigured(): boolean {
  return getSupabasePublicConfig().configured;
}

export function getSupabaseServiceRoleKey(): string {
  // Server-only environment variable (never expose with NEXT_PUBLIC_)
  return cleanEnvValue(process.env.SUPABASE_SERVICE_ROLE_KEY);
}

export function isSupabaseAdminConfigured(): boolean {
  const key = getSupabaseServiceRoleKey();
  return isSupabaseConfigured() && Boolean(key) && !key.includes("your-supabase-service-role-key");
}
