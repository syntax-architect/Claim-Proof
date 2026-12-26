import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { ADMIN_ENV } from '../config/env';

let cachedClient: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient | null {
  if (!ADMIN_ENV.supabaseUrl || !ADMIN_ENV.supabaseAnonKey) {
    return null;
  }
  if (!cachedClient) {
    cachedClient = createClient(ADMIN_ENV.supabaseUrl, ADMIN_ENV.supabaseAnonKey, {
      auth: {
        autoRefreshToken: true,
        persistSession: false, // Safer for high-privilege admin plane behind Cloudflare Access
        detectSessionInUrl: false
      }
    });
  }
  return cachedClient;
}
