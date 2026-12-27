/* SABOOT Suite — shared domain types.
 * This file is the CONTRACT between every module. Keep it stable. */

export type Marketplace =
  'Meesho' | 'Flipkart' | 'Amazon' | 'Myntra' | 'AJIO' | 'Snapdeal' | 'GlowRoad' | 'Unknown';

export type CourierPartner =
  | 'Valmo'
  | 'ValmoPlus'
  | 'Delhivery'
  | 'Shadowfax'
  | 'Xpressbees'
  | 'Ecom Express'
  | 'DTDC'
  | 'Ekart'
  | 'Unknown';

export type CropPreset = '4x6' | '4x4' | 'grid4' | 'custom';

export type InvoiceMode = 'remove' | 'keep_after' | 'group_end';

/** Confidence score (0.0 to 1.0) for individual extracted label fields. */
export interface FieldConfidence {
  awb: number;
  orderId: number;
  courier: number;
  marketplace: number;
  sku: number;
  qty: number;
  size: number;
  color: number;
  invoiceTotal: number;
}

/** One physical shipping label = one page of a source PDF, parsed by SmartLabel SKU+. */
export interface ExtractedLabel {
  sourceFile: string;
  /** 1-based page number inside its source PDF. */
  page: number;
  marketplace: Marketplace;
  /** AWB / tracking number. */
  awb: string;
  orderId: string;
  courier: CourierPartner;
  sku: string;
  size: string;
  color: string;
  qty: number;
  /** Rupees, when found. */
  invoiceTotal: number | null;
  /** Content bounding box in PDF user-space points (origin bottom-left) — anchors the crop. */
  contentBox: { x: number; y: number; w: number; h: number };
  /** Confidence score (0.0 to 1.0) per extracted field. */
  confidence?: FieldConfidence;
  /** Flagged when critical fields (AWB or SKU) are missing or require manual review. */
  needsManualEdit?: boolean;
  /** Missing fields list when flagged. */
  missingFields?: ('awb' | 'sku' | 'orderId' | 'courier')[];
  /** Warning or error message explaining issues (e.g. scanned image-only). */
  warning?: string;
  /** True when the page contains no digital text layer (scanned or photo PDF). */
  isImageOnly?: boolean;
}

/** A label persisted to IndexedDB — pre-loaded into memory so the recorder can auto-match AWBs. */
export interface StoredOrder extends ExtractedLabel {
  id?: number;
  batchId: string;
  createdAt: number;
}

export interface LabelBatchSummary {
  id: string;
  createdAt: number;
  files: string[];
  labelCount: number;
  cropPreset: CropPreset;
  valmoPlusAsValmo: boolean;
}

export type SealMatchStatus = 'match' | 'mismatch' | 'missing';

export type SupervisorReviewStatus = 'pending' | 'approved' | 'flagged';

export interface ItemScanEntry {
  code: string;
  kind: 'sku' | 'imei' | 'serial';
  scannedAt: number;
}

export interface OperatorProfile {
  id?: number;
  name: string;
  role: 'operator' | 'supervisor';
  /** Salted SHA-256 hash of 4–6 digit PIN (never plaintext). */
  pinHash: string;
  pinSalt: string;
  active: boolean;
  createdAt: number;
}

export interface CancelledAwbEntry {
  awb: string;
  reason: string;
  addedAt: number;
}

export interface SkuCostEntry {
  sku: string;
  /** Cost of goods sold per unit in integer paise. */
  cogsPaise: number;
  /** Packaging material cost per unit in integer paise. */
  packagingPaise: number;
  /** Estimated ad/marketing cost per unit in integer paise. */
  adsPaise: number;
  updatedAt: number;
}

export interface SkuLocationEntry {
  sku: string;
  /** Warehouse rack / shelf / bin location code (e.g. B-04). */
  rackBin: string;
  /** Expected single-unit dead weight in integer grams. */
  expectedGrams: number;
  updatedAt: number;
}

export interface RtoPincodeEntry {
  pincode: string;
  note: string;
  addedAt: number;
}

export type RecordingType = 'dispatch' | 'return';

export interface RecordingMeta {
  id?: number;
  awb: string;
  orderId: string;
  sku: string;
  size: string;
  qty: number;
  courier: CourierPartner;
  marketplace: Marketplace;
  type: RecordingType;
  startedAt: number;
  endedAt: number;
  durationSec: number;
  videoMime: string;
  videoBytes: number;
  photoBytes: number;
  photoCollage: boolean;
  /** e.g. `2026-10-31/Dispatch/5894372819` (relative to the vault root). */
  vaultPath: string;
  /** 1-based take index for return unboxing clips (defaults to 1). */
  takeIndex?: number;
  /** Recorded with the synthetic demo camera (no physical webcam). */
  demo: boolean;
  flagged: boolean;
  /** Hexadecimal SHA-256 tamper-evidence hash computed immediately on stop. */
  sha256?: string;
  /** Previous recording's SHA-256 digest in the local evidence hash chain ('GENESIS' for first). */
  prevHash?: string;
  /** Epoch ms when the cryptographic digest was computed. */
  hashChainedAt?: number;
  /** True when recorded with dual-camera Picture-in-Picture compositing. */
  dualCamera?: boolean;
  /** Measured parcel weight in integer grams (from USB scale or manual input). */
  weightGrams?: number;
  /** Unique tamper-evident security bag / tagloop seal ID scanned during packing or return. */
  sealId?: string;
  /** Per-item SKU / EAN / IMEI / Serial scans captured during packing. */
  itemScans?: ItemScanEntry[];
  /** Local operator who recorded this parcel. */
  operatorId?: number;
  operatorName?: string;
  /** Supervisor audit status for quality review queues. */
  supervisorStatus?: SupervisorReviewStatus;
  supervisorNote?: string;
}

export type FlagReason =
  'Damaged' | 'Used/Worn' | 'Wrong/Swapped item' | 'Missing item' | 'Empty package' | 'Other';

export type ClaimStatus =
  'not_filed' | 'filed' | 'won' | 'partly_won' | 'lost' | 'pending' | 'prepared' | 'submitted';

export interface ClaimAuditEntry {
  timestamp: number;
  changedAt: string;
  fromStatus?: ClaimStatus;
  toStatus?: ClaimStatus;
  fromClaimedPaise?: number;
  toClaimedPaise?: number;
  fromRecoveredPaise?: number;
  toRecoveredPaise?: number;
  notes?: string;
  reason?: string;
  source?: 'user_edit' | 'csv_import' | 'system';
}

export interface ClaimItem {
  id?: number;
  awb: string;
  orderId: string;
  marketplace: Marketplace;
  courier: CourierPartner;
  sku: string;
  qty: number;
  flagReason: FlagReason;
  notes: string;
  returnScanAt: number;
  deadlineAt: number;
  status: ClaimStatus;
  disputeText?: string;
  dispatchRecordingId?: number;
  returnRecordingId?: number;
  /** Monetary amount claimed in integer paise (e.g. ₹500 is 50000 paise). */
  amountClaimedPaise?: number;
  /** Monetary amount recovered in integer paise. */
  amountRecoveredPaise?: number;
  /** Epoch timestamp in ms when the claim was filed. */
  filedAt?: number;
  /** Epoch timestamp in ms when the claim was resolved (won, partly won, or lost). */
  resolvedAt?: number;
  /** Audit log of edits and status changes. */
  auditTrail?: ClaimAuditEntry[];
  /** Epoch timestamp in ms when the 1-click claim kit was generated. */
  claimKitGeneratedAt?: number;
  /** Local folder name or relative path where the claim kit was saved. */
  claimKitPath?: string;
}

export type ReturnCondition = 'good' | 'wrong_item' | 'empty' | 'damaged' | 'used_worn';

export interface ReturnVideoMeta {
  id?: number;
  awb: string;
  orderId: string;
  sku: string;
  size: string;
  qty: number;
  courier: CourierPartner;
  marketplace: Marketplace;
  condition: ReturnCondition;
  startedAt: number;
  endedAt: number;
  durationSec: number;
  videoMime: string;
  videoBytes: number;
  vaultPath: string;
  linkedDispatchRecordingId?: number;
  partial: boolean;
  checklistCompletedCount: number;
  checklistTotalCount: number;
  demo: boolean;
  /** Hexadecimal SHA-256 tamper-evidence hash computed immediately on stop. */
  sha256?: string;
  /** Previous recording's SHA-256 digest in the local evidence hash chain. */
  prevHash?: string;
  /** Measured returned parcel weight in integer grams. */
  weightGrams?: number;
  /** Security bag / tagloop seal ID scanned on the returned flyer. */
  returnSealId?: string;
  /** Automated comparison against original dispatch sealId. */
  sealMatchStatus?: SealMatchStatus;
}

export interface ChecklistResultRow {
  id?: number;
  returnVideoId?: number;
  awb: string;
  stepId: string;
  stepOrder: number;
  title: string;
  completed: boolean;
  completedAtOffsetSec?: number;
  timestamp: number;
}

export type PlanId = 'starter' | 'claimradar' | 'warehouse';

export type BillingInterval = 'monthly' | 'annual';

export type LicensePlan = 'free' | PlanId;

export type ProFeature =
  | 'unlimitedLabels'
  | 'unlimitedRecording'
  | 'smartLabelProPack'
  | 'whiteLabelManifests'
  | 'commandBarcodes'
  | 'voiceCallouts'
  | 'cancellationWatchlist'
  | 'returnChecklist'
  | 'collage'
  | 'claimRadar'
  | 'matcher'
  | 'claimKitUnlimited'
  | 'sideBySideComparison'
  | 'sha256HashChain'
  | 'bsaSection63Cert'
  | 'sixAngleCapture'
  | 'moneyLedger'
  | 'settlementReconciliation'
  | 'riskAnalytics'
  | 'skuCogsPnl'
  | 'volumetricWeight'
  | 'grievanceEscalation'
  | 'orderPackedCard'
  | 'dualCameraPip'
  | 'weighingScale'
  | 'itemSerialSealVerify'
  | 'operatorProfiles'
  | 'handoverCustodyPdf'
  | 'skuBinLocations'
  | 'rtoPincodeWatchlist'
  | 'returnRestockQueue'
  | 'sessionAuditLog'
  | 'phoneCompanion';

export type PlanFeature = ProFeature;

export type SubscriptionStatus =
  'active' | 'authenticated' | 'payment_failed' | 'halted' | 'cancelled' | 'expired' | 'revoked';

export interface LicenseState {
  plan: LicensePlan;
  billingInterval?: BillingInterval;
  seats: number;
  deviceFingerprint: string;
  boundDevices?: string[];
  customerId?: string;
  subscriptionId?: string;
  subscriptionStatus?: SubscriptionStatus;
  renewsAt?: number | null;
  graceExpiresAt?: number | null;
  activatedAt?: number;
  expiresAt?: number | null;
  /** Raw ES256 license JWT (offline-verifiable). */
  token?: string;
  /** JWT ID claim extracted from the verified license token. */
  jti?: string;
  /** Timestamp (ms) of the last successful license sync response. */
  lastSyncedAt?: number;
  /** Timestamp (ms) of the last license sync attempt (24h throttle). */
  lastSyncAttemptAt?: number;
  /** Plain-language reason if the license was remotely revoked. */
  revocationReason?: string;
  /** True when activated via the in-app demo path instead of a signed token. */
  demo?: boolean;
  licenseeName?: string;
  /** Monotonic high-water mark (epoch ms) for clock-rollback detection. */
  lastSeenAt?: number;
  /** True when system clock was rolled backward below lastSeenAt. */
  clockRollbackDetected?: boolean;
}

export type ActivationErrorCode =
  | 'INVALID_TOKEN'
  | 'EXPIRED'
  | 'INVALID_SIGNATURE'
  | 'WRONG_ISSUER'
  | 'WRONG_PLAN'
  | 'MISSING_CUSTOMER_ID'
  | 'DEVICE_MISMATCH';

export interface ActivationResult {
  ok: boolean;
  error?: string;
  code?: ActivationErrorCode;
  canMove?: boolean;
}

export interface DailyUsage {
  /** YYYY-MM-DD in IST. */
  date: string;
  labelsCropped: number;
  awbsRecorded: number;
  /** Monotonic high-water mark (epoch ms) preventing quota reset via clock rollback. */
  lastSeenAt?: number;
}
