import type { Page } from '@playwright/test';

interface EphemeralKeyState {
  kid: string;
  priv: CryptoKey;
  pubJwk: JsonWebKey;
}

const EPHEMERAL_KID = 'ephemeral-e2e-1';
let cachedKeyState: Promise<EphemeralKeyState> | null = null;

async function getEphemeralKeyState(): Promise<EphemeralKeyState> {
  if (!cachedKeyState) {
    cachedKeyState = (async () => {
      const pair = await crypto.subtle.generateKey(
        { name: 'ECDSA', namedCurve: 'P-256' },
        true,
        ['sign', 'verify']
      );
      const pubJwk = await crypto.subtle.exportKey('jwk', pair.publicKey);
      return { kid: EPHEMERAL_KID, priv: pair.privateKey, pubJwk };
    })();
  }
  return cachedKeyState;
}

function b64url(bytes: Uint8Array | string): string {
  const bin = typeof bytes === 'string' ? bytes : Buffer.from(bytes).toString('binary');
  return Buffer.from(bin, 'binary')
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

/**
 * Intercepts `src/lib/licenseKeys.ts` in the Vite dev server so Playwright tests
 * verify ES256 tokens against an ephemeral in-memory P-256 keypair generated
 * inside the test run (zero dependency on `scripts/.license-dev-keys.json`).
 */
export async function setupEphemeralLicenseKey(page: Page): Promise<void> {
  const { kid, pubJwk } = await getEphemeralKeyState();
  await page.route('**/src/lib/licenseKeys.ts*', async (route) => {
    const body = `
export const ACTIVE_LICENSE_JWT_KID = ${JSON.stringify(kid)};
export const LICENSE_PUBLIC_KEYS = Object.freeze({
  ${JSON.stringify(kid)}: Object.freeze(${JSON.stringify(pubJwk)})
});
export const LICENSE_JWT_KID = ACTIVE_LICENSE_JWT_KID;
export const LICENSE_JWT_PUBLIC_JWK = LICENSE_PUBLIC_KEYS[ACTIVE_LICENSE_JWT_KID];
export const LICENSE_ISSUER = 'https://saboot.in';
export function getLicensePublicKey(k, keyring = LICENSE_PUBLIC_KEYS) {
  if (typeof k !== 'string' || !k) return null;
  if (!Object.prototype.hasOwnProperty.call(keyring, k)) return null;
  return keyring[k] ?? null;
}
`;
    await route.fulfill({
      status: 200,
      contentType: 'application/javascript; charset=utf-8',
      body
    });
  });
}

/**
 * Mint a genuine offline ES256 license key signed with the ephemeral test-only
 * P-256 keypair. Call `await setupEphemeralLicenseKey(page)` before `page.goto`.
 */
export async function mintTestLicense(plan = 'claimradar', days = 365): Promise<string> {
  const { kid, priv } = await getEphemeralKeyState();
  const header = { alg: 'ES256', typ: 'JWT', kid };
  const now = Math.floor(Date.now() / 1000);
  const payload = {
    iss: 'https://saboot.in',
    sub: 'cust_playwright_e2e',
    cid: 'cust_playwright_e2e',
    plan,
    seats: plan === 'warehouse' ? 3 : 1,
    iat: now,
    exp: now + days * 86400,
    jti: `cp_e2e_${Date.now()}_${crypto.randomUUID().slice(0, 8)}`
  };

  const signingInput = `${b64url(JSON.stringify(header))}.${b64url(JSON.stringify(payload))}`;
  const sig = await crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    priv,
    new TextEncoder().encode(signingInput)
  );

  return `${signingInput}.${b64url(new Uint8Array(sig))}`;
}

/**
 * Convenience helper: registers the ephemeral key route, opens `#pricing`,
 * activates a valid ES256 test license for `plan`, and waits for activation toast.
 */
export async function activateTestLicense(
  page: Page,
  plan: 'starter' | 'claimradar' | 'warehouse' = 'claimradar',
  days = 365
): Promise<string> {
  await setupEphemeralLicenseKey(page);
  const token = await mintTestLicense(plan, days);
  await page.goto('/#pricing');
  await skipOnboardingIfOpen(page);
  const input = page.getByPlaceholder('eyJhbGciOiJFUzI1NiIs…');
  await input.fill(token);
  await page.getByRole('button', { name: /Activate License/i }).click();
  await page.getByText(/License activated/i).waitFor({ state: 'visible', timeout: 10000 });
  return token;
}

export const INVALID_TEST_LICENSE =
  'eyJhbGciOiJFUzI1NiIsInR5cCI6IkpXVCJ9.eyJwbGFuIjoiY2xhaW1yYWRhciIsInN1YiI6InRlc3QifQ.invalidsignaturethatwillfailverification1234567890';

/**
 * Helper to skip the onboarding modal if present.
 */
export async function skipOnboardingIfOpen(page: Page): Promise<void> {
  const modal = page.locator('[data-testid="onboarding-modal"]');
  const skipBtn = page.locator('[data-testid="onboarding-bottom-skip-button"]');

  try {
    await modal.waitFor({ state: 'visible', timeout: 1200 });
    await skipBtn.click({ timeout: 2000 });
    await modal.waitFor({ state: 'hidden', timeout: 5000 });
  } catch {
    /* Modal not present or already dismissed */
  }
}

/**
 * Simulates a USB / Bluetooth HID laser barcode scanner gun burst (<80ms gap + Enter).
 */
export async function simulateBarcodeScan(page: Page, code: string): Promise<void> {
  await page.evaluate((barcode) => {
    for (const char of barcode) {
      window.dispatchEvent(
        new KeyboardEvent('keydown', {
          key: char,
          bubbles: true,
          cancelable: true
        })
      );
    }
    window.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Enter',
        bubbles: true,
        cancelable: true
      })
    );
  }, code);
}
