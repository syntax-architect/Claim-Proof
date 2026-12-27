/**
 * Marketing site runtime URL config.
 * Override PUBLIC_APP_URL in Cloudflare build env (e.g. https://saboot-app.agnighosh207.workers.dev)
 * before switching to https://app.saboot.in with a 1-line env change.
 */
export const APP_URL = (import.meta.env.PUBLIC_APP_URL || 'https://app.saboot.in').replace(/\/+$/, '');
