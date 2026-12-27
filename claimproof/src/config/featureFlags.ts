/**
 * Feature Flags Configuration for SABOOT Suite.
 *
 * Rules:
 * - Every new capability must be gated behind a feature flag.
 * - Flags can be toggled via settings or localStorage for isolated testing and safe rollout.
 */

export interface FeatureFlags {
  /** 1-click Claim Kit packaging (videos, stills, PDF dossier, dispute text). */
  claimKitBuilder: boolean;
  /** Re-encoding video to fit marketplace target file size limits. */
  claimKitTargetSize: boolean;
  /** Optional blurring of buyer address on shipping label for public/external sharing. */
  claimKitAddressBlur: boolean;
  /** Return unboxing guided checklist overlay. */
  returnChecklist: boolean;
  /** Template-based dispute messages in English and Hindi with missing field preview. */
  disputeTemplates: boolean;
  /** Synthetic demo camera testing for warehouse stations without physical webcams. */
  demoCamera: boolean;
  /** High-speed keyboard-wedge USB scanner detection with Enter/Tab suffix and noise filtering. */
  advancedHidScanner: boolean;
  /** Scanner test page showing raw stream, timing diagnostics, and live barcode verification. */
  scannerTestWorkbench: boolean;
  /** Camera torch and zoom hardware controls for barcode scanning. */
  cameraTorchZoom: boolean;
  /** Money & Claims Ledger tracking disputes, recoveries, and plan ROI. */
  moneyLedger: boolean;
  /** High-visibility urgency alert banner across all app pages at 24h and 6h deadline marks. */
  claimRadarUrgencyBanner: boolean;
  /** RFC 5545 .ics iCalendar file export for dispute deadlines. */
  claimCalendarExport: boolean;
  /** Optional browser notifications 24h and 6h before dispute windows expire. */
  claimNotifications: boolean;
  /** WebRTC phone companion for live video streaming, local phone recording, and chunked transfer. */
  phoneCompanion: boolean;
  /** Per-recording SHA-256 hash, local hash chain, verification.json cert, and offline /verify tool. */
  sha256HashChain: boolean;
  /** Pre-flight evidence audit before Claim Kit export plus SHA-256 & Unicode PDF upgrades. */
  claimPreflightAudit: boolean;
  /** Printable Code 128 laminated command barcodes sheet for hands-free station control. */
  commandBarcodesSheet: boolean;
  /** Simultaneous dual-camera Picture-in-Picture (PiP) recording into 1 uncut video. */
  dualCameraPip: boolean;
  /** SmartLabel Pro Pack: invoice retention, custom mm crop size, direct print, duplicate AWB guard. */
  smartLabelProPack: boolean;
  /** Calm, non-blocking first-time walkthrough banner and anytime re-takeable guided tour. */
  calmWalkthrough: boolean;
  /** Global keyboard shortcuts cheat sheet (? key / Help menu) for faster station control. */
  keyboardShortcutsSheet: boolean;
  /** Idle and hover/focus prefetching of route chunks for instant page transitions. */
  routePrefetch: boolean;
  /** Real browser persistent storage protection & local disk quota health card. */
  storageProtection: boolean;
  /** Web Serial API digital weighing scale integration + manual weight delta fraud check. */
  weighingScale: boolean;
  /** Item-level multi-qty scan-to-verify, IMEI/serial Luhn validation, and security bag seal pairing. */
  itemSerialSealVerify: boolean;
  /** 1-click Side-by-Side Dispatch vs Return comparison image/video exporter. */
  sideBySideComparison: boolean;
  /** Local operator profiles with salted SHA-256 PINs, shift KPIs, and supervisor review queue. */
  operatorProfiles: boolean;
  /** Courier Handover Custody Proof PDF with digital signature pad & pickup agent photo. */
  handoverCustodyPdf: boolean;
  /** Local-only marketplace settlement CSV reconciliation & discrepancy detector. */
  settlementReconciliation: boolean;
  /** Local high-return SKU & courier risk analytics leaderboards. */
  riskAnalytics: boolean;
  /** D2C / Shopify / WooCommerce CSV order import into IndexedDB label memory. */
  csvOrderImport: boolean;
  /** L1 → L2 → L3 Grievance Escalation Templates & WhatsApp proof summary formatter. */
  grievanceEscalation: boolean;
  /** Regional Indian language packing-station overlay packs (GU, MR, TA, TE, BN). */
  regionalLanguages: boolean;
  /** Hands-free spoken TTS voice callouts via Web Speech API (Qty, Size, Cancel/Mismatch alerts). */
  voiceCallouts: boolean;
  /** Post-print cancelled/hold AWB watchlist with instant scan interception & alarm. */
  cancellationInterception: boolean;
  /** Guided 6-angle photo capture (Front/Back/Left/Right/Top/Bottom) stitched into 3×2 PNG sheet. */
  sixAngleCapture: boolean;
  /** Excel-ready UTF-8 BOM daily session audit CSV log export. */
  sessionAuditLog: boolean;
  /** Local SKU COGS, packaging & ads cost sheet + true net profit P&L calculator (integer paise). */
  skuCogsPnl: boolean;
  /** Volumetric weight (L×W×H) overcharge calculator with UNVERIFIED divisor guard. */
  volumetricWeight: boolean;
  /** Safe in-app 1-click portal field copy stepper (zero DOM injection / credentials). */
  portalCopyStepper: boolean;
  /** Draft Section 63 Bharatiya Sakshya Adhiniyam (2023) 2-part electronic evidence PDF. */
  bsaSection63Cert: boolean;
  /** Local SKU rack/bin location & expected weight map for pre-seal mismatch alerts. */
  skuBinLocations: boolean;
  /** 1-click Courier Weight Dispute Evidence Pack PDF (dimensions, volumetric calc, fee gap). */
  weightDisputePack: boolean;
  /** Privacy-clean deterrent Order Packed Card PNG for high-value COD/D2C buyers. */
  orderPackedCard: boolean;
  /** Local High-RTO 6-digit pincode watchlist manager & risk checker. */
  rtoPincodeWatchlist: boolean;
  /** Return condition grading summary (Restock vs Quarantine vs Dispute) + Restock CSV. */
  returnRestockQueue: boolean;
  /** Interactive Free-tier ClaimRadar preview (up to 2 active claims + 1-Click Kit trial + sample dispute). */
  claimRadarFreePreview: boolean;
  /** Silent 24h privacy-preserving license status sync ({ jti, deviceFingerprintHash, appVersion } only). */
  licenseSync: boolean;
  /** Optional Paid Account Login (Supabase Email 6-digit OTP + Google OAuth) & self-serve seat management. */
  paidAccountLogin: boolean;
  /** Strict tier locking, lower-tier graying out, double-payment guard, and upgrade-only CTAs. */
  tierUpgradeGuard: boolean;
  /** Plain-language modal explaining online-only actions when disconnected while local tools stay usable. */
  offlineActionModal: boolean;
  /** Persistent modals for payment/checkout opened, activation success, failure, pending, and return URLs. */
  paymentStatusModals: boolean;
}

export const DEFAULT_FEATURE_FLAGS: FeatureFlags = {
  claimKitBuilder: true,
  claimKitTargetSize: true,
  claimKitAddressBlur: true,
  returnChecklist: true,
  disputeTemplates: true,
  demoCamera: true,
  advancedHidScanner: true,
  scannerTestWorkbench: true,
  cameraTorchZoom: true,
  moneyLedger: true,
  claimRadarUrgencyBanner: true,
  claimCalendarExport: true,
  claimNotifications: true,
  phoneCompanion: true,
  sha256HashChain: true,
  claimPreflightAudit: true,
  commandBarcodesSheet: true,
  dualCameraPip: true,
  smartLabelProPack: true,
  calmWalkthrough: true,
  keyboardShortcutsSheet: true,
  routePrefetch: true,
  storageProtection: true,
  weighingScale: true,
  itemSerialSealVerify: true,
  sideBySideComparison: true,
  operatorProfiles: true,
  handoverCustodyPdf: true,
  settlementReconciliation: true,
  riskAnalytics: true,
  csvOrderImport: true,
  grievanceEscalation: true,
  regionalLanguages: true,
  voiceCallouts: true,
  cancellationInterception: true,
  sixAngleCapture: true,
  sessionAuditLog: true,
  skuCogsPnl: true,
  volumetricWeight: true,
  portalCopyStepper: true,
  bsaSection63Cert: true,
  skuBinLocations: true,
  weightDisputePack: true,
  orderPackedCard: true,
  rtoPincodeWatchlist: true,
  returnRestockQueue: true,
  claimRadarFreePreview: true,
  licenseSync: true,
  paidAccountLogin: true,
  tierUpgradeGuard: true,
  offlineActionModal: true,
  paymentStatusModals: true
};

const STORAGE_PREFIX = 'saboot_flag_';

/**
 * Checks whether a specific feature flag is currently active.
 * Allows localStorage override (e.g. `saboot_flag_claimKitBuilder = "false"`).
 */
export function isFeatureEnabled(flag: keyof FeatureFlags): boolean {
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      const stored = localStorage.getItem(`${STORAGE_PREFIX}${flag}`);
      if (stored !== null) {
        return stored === 'true';
      }
    } catch {
      // Fallback to defaults if localStorage is restricted
    }
  }
  return DEFAULT_FEATURE_FLAGS[flag] ?? false;
}

/**
 * Sets a runtime override for a feature flag.
 */
export function setFeatureFlag(flag: keyof FeatureFlags, enabled: boolean): void {
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      localStorage.setItem(`${STORAGE_PREFIX}${flag}`, String(enabled));
    } catch {
      // Ignore
    }
  }
}

/**
 * Resets all feature flags to their default state.
 */
export function resetFeatureFlags(): void {
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      for (const key of Object.keys(DEFAULT_FEATURE_FLAGS)) {
        localStorage.removeItem(`${STORAGE_PREFIX}${key}`);
      }
    } catch {
      // Ignore
    }
  }
}
