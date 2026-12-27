import { BRAND } from '../config/brand';

/* ES256 public keyring for zero-downtime multi-KID offline license JWT verification.
 * The matching PRIVATE keys never ship in the app — they live only in the Supabase
 * Edge Function secret store (production) or scripts/.license-dev-keys.json (local dev).
 *
 * Key rotation workflow:
 *   1. Run `node scripts/gen_license_keys.mjs --kid saboot-prod-1` (from the app directory)
 *   2. Add the new public JWK to LICENSE_PUBLIC_KEYS below (KEEP the old KID during transition).
 *   3. Update ACTIVE_LICENSE_JWT_KID to the new KID and update Edge Function secrets.
 *   4. Only remove retired KIDs after all tokens signed with them have expired or been reissued. */

export const ACTIVE_LICENSE_JWT_KID = 'saboot-prod-1';

export const LICENSE_PUBLIC_KEYS: Readonly<Record<string, JsonWebKey>> = Object.freeze({
  'cp-dev-1': Object.freeze({
    kty: 'EC',
    crv: 'P-256',
    x: '-QTAa8SSqlW7XKMzlBBnXtFNWWIFvL98LO9rcUqocCU',
    y: 'xMz_FMuwRLHBZG9rF3VuNvH2XUPSf6EbgTPz4L9tA3Q'
  }),
  'saboot-prod-1': Object.freeze({
    kty: 'EC',
    crv: 'P-256',
    x: 'aFh69HYAlulDzyePwSFRfAUMlSZ-6FmOpvFtKaex2Yg',
    y: 'L-lvcl7yueCTS8jhDzyEPJHSDRo-k2Kn2WdZc9w-ZhU'
  })
});

/** Backwards-compatible aliases pointing to the active key. */
export const LICENSE_JWT_KID = ACTIVE_LICENSE_JWT_KID;
export const LICENSE_JWT_PUBLIC_JWK: JsonWebKey = LICENSE_PUBLIC_KEYS[ACTIVE_LICENSE_JWT_KID];

export const LICENSE_ISSUER = BRAND.licenseIssuer;

/**
 * Looks up a public verification JWK strictly by own-property match on `kid`.
 * Returns `null` for unknown, retired, or prototype-chain key names.
 */
export function getLicensePublicKey(
  kid: unknown,
  keyring: Readonly<Record<string, JsonWebKey>> = LICENSE_PUBLIC_KEYS
): JsonWebKey | null {
  if (typeof kid !== 'string' || !kid) return null;
  if (!Object.prototype.hasOwnProperty.call(keyring, kid)) return null;
  return keyring[kid] ?? null;
}
