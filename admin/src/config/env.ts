/* Strict public env reader — ONLY allows the 3 approved VITE_ keys.
 * Zero service-role keys, zero private signing keys, zero hardcoded secrets.
 */

export interface AdminEnv {
  supabaseUrl: string;
  supabaseAnonKey: string;
  adminApiUrl: string;
  isConfigured: boolean;
}

function readEnv(key: 'VITE_SUPABASE_URL' | 'VITE_SUPABASE_ANON_KEY' | 'VITE_ADMIN_API_URL'): string {
  const raw = import.meta.env[key];
  return typeof raw === 'string' ? raw.trim() : '';
}

export const ADMIN_ENV: AdminEnv = (() => {
  const supabaseUrl = readEnv('VITE_SUPABASE_URL');
  const supabaseAnonKey = readEnv('VITE_SUPABASE_ANON_KEY');
  const adminApiUrl = readEnv('VITE_ADMIN_API_URL').replace(/\/+$/, '');
  return {
    supabaseUrl,
    supabaseAnonKey,
    adminApiUrl,
    isConfigured: Boolean(supabaseUrl && supabaseAnonKey && adminApiUrl)
  };
})();

export const IDLE_TIMEOUT_MS = 15 * 60 * 1000; // 15 minutes
export const IDLE_WARNING_MS = 60 * 1000; // 60-second pre-lock warning countdown

/**
 * Preview/mock mode is strictly DEV-only.
 * Production builds must NEVER fall back to simulated data.
 */
export function canUsePreviewMode(isDev: boolean = Boolean(import.meta.env?.DEV)): boolean {
  return isDev;
}
