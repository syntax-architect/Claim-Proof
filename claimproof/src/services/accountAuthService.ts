/* Optional Paid Account Auth Service (Email 6-digit OTP + Google OAuth).
 *
 * Privacy Contract (Rule 4):
 *   - Uses already-installed @supabase/supabase-js (zero new dependencies).
 *   - Syncs ONLY account email, ES256 license JWT, and hashed device seats.
 *   - NEVER uploads videos, labels, AWBs, orders, claims, or buyer PII.
 *   - Free tier works completely WITHOUT signing in.
 *   - Signing out NEVER touches local Vault videos (Rule 11).
 */

import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js';
import { isFeatureEnabled } from '../config/featureFlags';
import { getDeviceFingerprint, verifyAndActivateToken } from './licenseService';
import type { LicensePlan } from '../types';

export interface AccountDeviceDto {
  id: string;
  fingerprintPrefix: string;
  label: string;
  lastSeenAt: string | null;
  createdAt: string | null;
}

export interface AccountLicenseSummary {
  email: string;
  plan: LicensePlan | string;
  status: string;
  expiresAt: string | null;
  seatsUsed: number;
  seatsTotal: number;
}

export interface AccountLicenseApiResponse {
  ok: boolean;
  status?: 'valid' | 'no_license' | 'seat_limit_exceeded';
  maxSeats?: number;
  account?: AccountLicenseSummary;
  token?: string | null;
  devices?: AccountDeviceDto[];
  error?: string;
}

export interface AccountClaimResult {
  ok: boolean;
  status: 'valid' | 'no_license' | 'seat_limit_exceeded' | 'error';
  account?: AccountLicenseSummary;
  devices: AccountDeviceDto[];
  maxSeats?: number;
  activated?: boolean;
  error?: string;
}

let cachedClient: SupabaseClient | null = null;

function getSupabaseEnv(): { url: string; anonKey: string } {
  const url = ((import.meta.env.VITE_SUPABASE_URL as string | undefined) ?? '').trim().replace(/\/+$/, '');
  const anonKey = ((import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) ?? '').trim();
  return { url, anonKey };
}

const REQUEST_TIMEOUT_MS = 12_000;

export function isAccountAuthConfigured(): boolean {
  if (!isFeatureEnabled('paidAccountLogin')) return false;
  const { url, anonKey } = getSupabaseEnv();
  const lowerKey = anonKey.toLowerCase();
  return Boolean(
    url &&
      anonKey &&
      /^https?:\/\//i.test(url) &&
      !url.includes('your-project-id') &&
      !lowerKey.includes('placeholder') &&
      !lowerKey.includes('your-anon-key')
  );
}

function getClient(): SupabaseClient | null {
  if (!isAccountAuthConfigured()) return null;
  if (cachedClient) return cachedClient;
  const { url, anonKey } = getSupabaseEnv();
  cachedClient = createClient(url, anonKey, {
    auth: {
      flowType: 'pkce',
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true
    }
  });
  return cachedClient;
}

export async function getAccountSession(): Promise<Session | null> {
  const client = getClient();
  if (!client) return null;
  try {
    const { data, error } = await client.auth.getSession();
    if (error) return null;
    return data.session ?? null;
  } catch {
    return null;
  }
}

export function onAccountAuthStateChange(
  callback: (session: Session | null) => void
): () => void {
  const client = getClient();
  if (!client) return () => undefined;
  const { data } = client.auth.onAuthStateChange((_event, session) => {
    callback(session ?? null);
  });
  return () => data.subscription.unsubscribe();
}

export async function sendEmailOtp(email: string): Promise<{ ok: boolean; error?: string }> {
  const cleanEmail = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return { ok: false, error: 'Please enter a valid email address.' };
  }
  const client = getClient();
  if (!client) {
    return { ok: false, error: 'Account sign-in is not configured in this build.' };
  }
  try {
    const { error } = await client.auth.signInWithOtp({
      email: cleanEmail,
      options: { shouldCreateUser: true }
    });
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Unable to send OTP code.' };
  }
}

export async function verifyEmailOtp(
  email: string,
  code: string
): Promise<{ ok: boolean; session?: Session; error?: string }> {
  const cleanEmail = email.trim().toLowerCase();
  const cleanCode = code.replace(/\D/g, '').trim();
  if (!/^\d{6}$/.test(cleanCode)) {
    return { ok: false, error: 'Enter the 6-digit code sent to your email.' };
  }
  const client = getClient();
  if (!client) {
    return { ok: false, error: 'Account sign-in is not configured in this build.' };
  }
  try {
    const { data, error } = await client.auth.verifyOtp({
      email: cleanEmail,
      token: cleanCode,
      type: 'email'
    });
    if (error || !data.session) {
      return { ok: false, error: error?.message ?? 'Invalid or expired 6-digit code.' };
    }
    return { ok: true, session: data.session };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'OTP verification failed.' };
  }
}

export async function completeOAuthCallbackIfPresent(): Promise<{
  session: Session | null;
  error?: string;
}> {
  if (typeof window === 'undefined') return { session: null };
  const params = new URLSearchParams(window.location.search);
  const hasOAuthParams =
    params.has('code') || params.has('error') || params.has('error_description');
  if (!hasOAuthParams) return { session: null };

  const oauthError = (params.get('error_description') || params.get('error') || '').trim();

  const client = getClient();
  let session: Session | null = null;
  if (client && !oauthError) {
    try {
      const { data } = await client.auth.getSession();
      session = data.session ?? null;
    } catch {
      session = null;
    }
  }

  for (const key of ['code', 'state', 'error', 'error_code', 'error_description']) {
    params.delete(key);
  }
  const remaining = params.toString();
  const cleanUrl = `${window.location.pathname}${remaining ? `?${remaining}` : ''}${window.location.hash}`;
  window.history.replaceState(null, '', cleanUrl);
  return oauthError ? { session, error: oauthError } : { session };
}

export async function signInWithGoogle(): Promise<{ ok: boolean; error?: string }> {
  const client = getClient();
  if (!client) {
    return { ok: false, error: 'Account sign-in is not configured in this build.' };
  }
  try {
    const redirectTo =
      typeof window !== 'undefined'
        ? `${window.location.origin}/${window.location.hash || '#/pricing'}`
        : undefined;
    const { error } = await client.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo }
    });
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Google sign-in failed.' };
  }
}

/**
 * Signs out of the optional paid account session.
 * Local IndexedDB data and Vault videos remain completely untouched (Rule 11).
 */
export async function signOutAccount(): Promise<void> {
  const client = getClient();
  if (!client) return;
  await client.auth.signOut().catch(() => undefined);
}

function getDefaultDeviceLabel(): string {
  if (typeof navigator === 'undefined') return 'Packing PC';
  const ua = navigator.userAgent;
  if (/Windows/i.test(ua)) return 'Windows Packing PC';
  if (/Macintosh|Mac OS/i.test(ua)) return 'Mac Packing PC';
  if (/Linux/i.test(ua)) return 'Linux Packing PC';
  return 'Packing PC';
}

export async function fetchAccountLicense(options?: {
  claimDevice?: boolean;
  deviceLabel?: string;
  fetchImpl?: typeof fetch;
}): Promise<AccountLicenseApiResponse> {
  const session = await getAccountSession();
  if (!session?.access_token) {
    return { ok: false, error: 'Please sign in first.' };
  }
  const { url, anonKey } = getSupabaseEnv();
  const fetchFn = options?.fetchImpl ?? globalThis.fetch;
  const endpoint = `${url}/functions/v1/account-license/${options?.claimDevice ? 'claim' : 'me'}`;

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : undefined;
  const timer = controller ? setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS) : undefined;
  try {
    let body: string | undefined;
    if (options?.claimDevice) {
      const fingerprintHash = await getDeviceFingerprint();
      body = JSON.stringify({
        deviceFingerprintHash: fingerprintHash,
        deviceLabel: options?.deviceLabel ?? getDefaultDeviceLabel()
      });
    }

    const res = await fetchFn(endpoint, {
      method: options?.claimDevice ? 'POST' : 'GET',
      headers: {
        Authorization: `Bearer ${session.access_token}`,
        ...(anonKey ? { apikey: anonKey } : {}),
        'Content-Type': 'application/json'
      },
      body,
      signal: controller?.signal
    });

    const data = (await res.json().catch(() => ({}))) as AccountLicenseApiResponse;
    if (!res.ok) {
      return {
        ok: false,
        error:
          data.error ||
          `Account sync failed (HTTP ${res.status}). Check your internet connection and try again.`
      };
    }
    return { ...data, ok: true };
  } catch (err) {
    const isTimeout = err instanceof Error && err.name === 'AbortError';
    return {
      ok: false,
      error: isTimeout
        ? 'Account server took too long to respond. Check your internet connection and try again.'
        : err instanceof Error
          ? `${err.message} Check your internet connection and try again.`
          : 'Unable to reach account server. Check your internet connection and try again.'
    };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function unbindOwnDevice(
  deviceId: string,
  options?: { fetchImpl?: typeof fetch }
): Promise<{ ok: boolean; error?: string }> {
  const session = await getAccountSession();
  if (!session?.access_token) {
    return { ok: false, error: 'Please sign in first.' };
  }
  const { url, anonKey } = getSupabaseEnv();
  const fetchFn = options?.fetchImpl ?? globalThis.fetch;
  const endpoint = `${url}/functions/v1/account-license/devices/${encodeURIComponent(deviceId)}`;

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : undefined;
  const timer = controller ? setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS) : undefined;
  try {
    const res = await fetchFn(endpoint, {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${session.access_token}`,
        ...(anonKey ? { apikey: anonKey } : {})
      },
      signal: controller?.signal
    });
    const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
    if (!res.ok) {
      return {
        ok: false,
        error: data.error || `Could not remove PC (HTTP ${res.status}). Please try again.`
      };
    }
    return { ok: true };
  } catch (err) {
    const isTimeout = err instanceof Error && err.name === 'AbortError';
    return {
      ok: false,
      error: isTimeout
        ? 'Request timed out while removing PC. Check your internet connection and try again.'
        : err instanceof Error
          ? `${err.message} Please try again.`
          : 'Unable to remove PC right now. Check your internet connection and try again.'
    };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Fetches and claims the signed-in user's active license for this PC, then
 * verifies & activates the ES256 JWT locally for full offline use.
 */
export async function claimAndActivateAccountLicense(
  deviceLabel?: string
): Promise<AccountClaimResult> {
  const res = await fetchAccountLicense({ claimDevice: true, deviceLabel });
  if (!res.ok) {
    return { ok: false, status: 'error', devices: [], error: res.error };
  }
  if (res.status === 'seat_limit_exceeded') {
    return {
      ok: false,
      status: 'seat_limit_exceeded',
      maxSeats: res.maxSeats,
      account: res.account,
      devices: res.devices ?? [],
      error: `All ${res.maxSeats ?? 1} workstation seats are in use. Remove an old PC below and try again.`
    };
  }
  if (res.status === 'no_license') {
    return {
      ok: true,
      status: 'no_license',
      account: res.account,
      devices: res.devices ?? []
    };
  }
  if (!res.token) {
    return {
      ok: false,
      status: 'error',
      account: res.account,
      devices: res.devices ?? [],
      error:
        'Your plan is active, but no offline license key is ready yet. Please contact support to re-issue your key.'
    };
  }

  const activated = await verifyAndActivateToken(res.token);
  if (!activated.ok) {
    return {
      ok: false,
      status: 'error',
      account: res.account,
      devices: res.devices ?? [],
      error: activated.error ?? 'Could not activate the account license on this PC.'
    };
  }
  return {
    ok: true,
    status: 'valid',
    account: res.account,
    devices: res.devices ?? [],
    activated: true
  };
}
