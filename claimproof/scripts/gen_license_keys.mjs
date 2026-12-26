/* Generates an ES256 (P-256) keypair used for offline-verifiable license JWTs.
 * - Public JWK  -> add to LICENSE_PUBLIC_KEYS in src/lib/licenseKeys.ts (shipped in the app).
 * - Private JWK -> scripts/.license-dev-keys.json (LOCAL DEV ONLY — never ship or commit;
 *   in production the private key lives only in the Supabase Edge Function secret store).
 *
 * Usage:
 *   node scripts/gen_license_keys.mjs
 *   node scripts/gen_license_keys.mjs --kid saboot-prod-1 */
import { generateKeyPairSync } from 'node:crypto';
import { writeFileSync } from 'node:fs';

function parseKid(argv) {
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--kid' && argv[i + 1]) {
      return argv[i + 1].trim();
    }
    if (arg.startsWith('--kid=')) {
      return arg.slice('--kid='.length).trim();
    }
  }
  return 'cp-dev-1';
}

const kid = parseKid(process.argv.slice(2));
if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]{1,63}$/.test(kid)) {
  console.error(
    `Error: Invalid --kid "${kid}". Use 2–64 characters matching [a-zA-Z0-9][a-zA-Z0-9._-].`
  );
  process.exit(1);
}

const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
const pub = publicKey.export({ format: 'jwk' });
const priv = privateKey.export({ format: 'jwk' });

writeFileSync(
  new URL('./.license-dev-keys.json', import.meta.url),
  JSON.stringify({ kid, alg: 'ES256', pub, priv }, null, 2)
);

const publicJwkSnippet = JSON.stringify(
  {
    kty: pub.kty,
    crv: pub.crv,
    x: pub.x,
    y: pub.y
  },
  null,
  2
);

const privB64 = Buffer.from(JSON.stringify(priv), 'utf8').toString('base64');

console.log(`
Generated ES256 (P-256) keypair for kid "${kid}"!
Local dev key file written: claimproof/scripts/.license-dev-keys.json (gitignored — NEVER commit).

── Step 1: Add the PUBLIC JWK to claimproof/src/lib/licenseKeys.ts ──
KEEP existing KIDs in LICENSE_PUBLIC_KEYS during the transition window so already-issued
customer licenses continue verifying offline without downtime:

  export const ACTIVE_LICENSE_JWT_KID = '${kid}';

  export const LICENSE_PUBLIC_KEYS: Readonly<Record<string, JsonWebKey>> = Object.freeze({
    // ...keep previous KIDs here until all old tokens expire...
    '${kid}': Object.freeze(${publicJwkSnippet.replace(/\n/g, '\n    ')})
  });

── Step 2: Configure Supabase Edge Function secrets (NEVER put private key in frontend) ──
  LICENSE_JWT_KID=${kid}
  LICENSE_SIGNING_KEY_JWK_B64=<base64 of priv in .license-dev-keys.json (length: ${privB64.length})>

── Step 3: Deploy Edge Functions & PWA ──
  1. Ship the updated PWA with both old & new public KIDs in LICENSE_PUBLIC_KEYS.
  2. Rotate Edge Function secrets and redeploy razorpay-webhook / admin-api.
  3. Only remove retired KIDs after all older licenses have expired or been reissued.
`);
