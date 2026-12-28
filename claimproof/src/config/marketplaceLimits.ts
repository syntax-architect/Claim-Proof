/**
 * Marketplace attachment and video size limits configuration.
 *
 * Rules:
 * - Do not invent marketplace rules, deadlines, or file size limits.
 * - Store all rules in centralized config with official source URL and lastVerified date.
 * - Items awaiting seller confirmation must be marked 'UNVERIFIED'.
 */

import type { Marketplace } from '../types';

export interface MarketplaceLimitConfig {
  marketplace: Marketplace;
  displayName: string;
  maxVideoMB: number;
  maxTotalMB: number;
  recommendedFormat: 'mp4' | 'webm';
  sourceUrl: string;
  lastVerified: string; // 'UNVERIFIED' or ISO date string
  verified: boolean;
  notes: string;
}

export const UNVERIFIED_LIMIT_STATUS = 'UNVERIFIED';

export const MARKETPLACE_LIMITS: Record<Marketplace, MarketplaceLimitConfig> = {
  Meesho: {
    marketplace: 'Meesho',
    displayName: 'Meesho SAFE-P',
    maxVideoMB: 50,
    maxTotalMB: 100,
    recommendedFormat: 'mp4',
    sourceUrl: 'https://supplier.meesho.com/support',
    lastVerified: UNVERIFIED_LIMIT_STATUS,
    verified: false,
    notes: 'Placeholder reference — confirm actual video upload limit inside Meesho Supplier Panel.'
  },
  Flipkart: {
    marketplace: 'Flipkart',
    displayName: 'Flipkart SPF',
    maxVideoMB: 100,
    maxTotalMB: 200,
    recommendedFormat: 'mp4',
    sourceUrl: 'https://seller.flipkart.com/help/protection-fund',
    lastVerified: UNVERIFIED_LIMIT_STATUS,
    verified: false,
    notes: 'Placeholder reference — confirm actual video upload limit inside Flipkart Seller Hub.'
  },
  Amazon: {
    marketplace: 'Amazon',
    displayName: 'Amazon SAFE-T',
    maxVideoMB: 25,
    maxTotalMB: 50,
    recommendedFormat: 'mp4',
    sourceUrl: 'https://sellercentral.amazon.in/help/hub/reference/G202103440',
    lastVerified: UNVERIFIED_LIMIT_STATUS,
    verified: false,
    notes: 'Placeholder reference — confirm actual SAFE-T attachment limit inside Seller Central.'
  },
  AJIO: {
    marketplace: 'AJIO',
    displayName: 'AJIO Supplier Portal',
    maxVideoMB: 50,
    maxTotalMB: 100,
    recommendedFormat: 'mp4',
    sourceUrl: 'https://supplier.ajio.com/',
    lastVerified: UNVERIFIED_LIMIT_STATUS,
    verified: false,
    notes: 'Placeholder reference — confirm actual video upload limit inside AJIO Supplier Portal.'
  },
  Snapdeal: {
    marketplace: 'Snapdeal',
    displayName: 'Snapdeal Seller Zone',
    maxVideoMB: 50,
    maxTotalMB: 100,
    recommendedFormat: 'mp4',
    sourceUrl: 'https://sellers.snapdeal.com/',
    lastVerified: UNVERIFIED_LIMIT_STATUS,
    verified: false,
    notes: 'Placeholder reference — confirm actual video upload limit inside Snapdeal Seller Zone.'
  },
  Myntra: {
    marketplace: 'Myntra',
    displayName: 'Myntra Partner Portal',
    maxVideoMB: 50,
    maxTotalMB: 100,
    recommendedFormat: 'mp4',
    sourceUrl: 'https://partner.myntra.com/',
    lastVerified: UNVERIFIED_LIMIT_STATUS,
    verified: false,
    notes: 'Placeholder reference — confirm actual video upload limit inside Myntra Partner Portal.'
  },
  GlowRoad: {
    marketplace: 'GlowRoad',
    displayName: 'GlowRoad Supplier Portal',
    maxVideoMB: 50,
    maxTotalMB: 100,
    recommendedFormat: 'mp4',
    sourceUrl: 'https://glowroad.com/',
    lastVerified: UNVERIFIED_LIMIT_STATUS,
    verified: false,
    notes: 'Placeholder reference — confirm actual video upload limit inside GlowRoad Supplier Portal.'
  },
  Unknown: {
    marketplace: 'Unknown',
    displayName: 'Standard E-commerce',
    maxVideoMB: 50,
    maxTotalMB: 100,
    recommendedFormat: 'mp4',
    sourceUrl: '',
    lastVerified: UNVERIFIED_LIMIT_STATUS,
    verified: false,
    notes: 'Default operational limit when marketplace is unidentified. Confirm in your seller panel.'
  }
};

/**
 * Returns the full video size limit config for a marketplace.
 */
export function getMarketplaceVideoLimitConfig(marketplace: Marketplace): MarketplaceLimitConfig {
  return MARKETPLACE_LIMITS[marketplace] ?? MARKETPLACE_LIMITS.Unknown;
}

/**
 * Returns true only when a marketplace's video upload limit has been officially verified.
 */
export function isMarketplaceVideoLimitVerified(marketplace: Marketplace): boolean {
  const cfg = getMarketplaceVideoLimitConfig(marketplace);
  return Boolean(cfg.verified && cfg.lastVerified && cfg.lastVerified !== UNVERIFIED_LIMIT_STATUS);
}

/**
 * Returns the recommended target size (in MB) for a marketplace.
 */
export function getMarketplaceTargetSizeMB(marketplace: Marketplace): number {
  return getMarketplaceVideoLimitConfig(marketplace).maxVideoMB;
}
