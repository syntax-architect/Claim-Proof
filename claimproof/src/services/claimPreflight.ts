/* SABOOT Suite — Claim Pre-Flight Evidence Quality Audit.
 * Checks preventable dispute rejection pitfalls BEFORE the seller exports or
 * submits a Claim Kit: uncut footage, SHA-256 integrity seal, file size vs
 * marketplace limit, deadline status (IST), checklist ticks, and missing
 * placeholders inside the dispute letter.
 */

import {
  getMarketplaceVideoLimitConfig,
  isMarketplaceVideoLimitVerified
} from '../config/marketplaceLimits';
import { formatIST } from '../lib/dateUtils';
import { formatBytes } from '../lib/utils';
import { compareParcelWeights } from './weighingScale';
import { compareSealIds } from './packingVerification';
import type { ChecklistResultRow, ClaimItem, RecordingMeta } from '../types';

export type PreflightStatus = 'pass' | 'warn' | 'fail';

export interface PreflightCheck {
  id: string;
  label: string;
  status: PreflightStatus;
  detail: string;
  nextStep?: string;
}

export interface ClaimPreflightReport {
  score: number; // 0-100
  level: 'ready' | 'review' | 'blocked';
  passCount: number;
  warnCount: number;
  failCount: number;
  totalChecks: number;
  checks: PreflightCheck[];
}

export interface ClaimPreflightInput {
  claim: ClaimItem;
  dispatchRec?: RecordingMeta | null;
  returnRec?: RecordingMeta | null;
  checklistRows?: ChecklistResultRow[];
  disputeText?: string;
  now?: number;
}

export function runClaimPreflightAudit(input: ClaimPreflightInput): ClaimPreflightReport {
  const { claim, dispatchRec, returnRec, checklistRows = [], disputeText = '', now = Date.now() } =
    input;
  const checks: PreflightCheck[] = [];

  // 1. Dispatch video linked
  if (dispatchRec) {
    checks.push({
      id: 'dispatch_video',
      label: 'Outbound dispatch video linked',
      status: 'pass',
      detail: `Recorded ${formatIST(dispatchRec.startedAt)} (${dispatchRec.durationSec}s, ${formatBytes(dispatchRec.videoBytes)}).`
    });
  } else {
    checks.push({
      id: 'dispatch_video',
      label: 'Outbound dispatch video linked',
      status: 'fail',
      detail: `No outbound packing clip found for AWB ${claim.awb}.`,
      nextStep: 'Record dispatch clips by scanning AWBs at the packing station before sealing.'
    });
  }

  // 2. Return unboxing video linked
  if (returnRec) {
    checks.push({
      id: 'return_video',
      label: 'Return unboxing video linked',
      status: 'pass',
      detail: `Recorded ${formatIST(returnRec.startedAt)} (${returnRec.durationSec}s).`
    });
  } else {
    checks.push({
      id: 'return_video',
      label: 'Return unboxing video linked',
      status: 'warn',
      detail: 'No return unboxing clip attached — marketplaces often reject disputes without it.',
      nextStep: 'Switch the recorder to Return Unboxing mode and scan the returned flyer before opening.'
    });
  }

  // 3. SHA-256 tamper-evidence hash present
  const hasDispatchHash = Boolean(dispatchRec?.sha256 && /^[a-f0-9]{64}$/i.test(dispatchRec.sha256));
  const hasReturnHash = Boolean(returnRec?.sha256 && /^[a-f0-9]{64}$/i.test(returnRec.sha256));
  if ((dispatchRec && hasDispatchHash) || (returnRec && hasReturnHash)) {
    const bothMissingOne = (dispatchRec && !hasDispatchHash) || (returnRec && !hasReturnHash);
    checks.push({
      id: 'sha256_integrity',
      label: 'SHA-256 tamper-evidence seal',
      status: bothMissingOne ? 'warn' : 'pass',
      detail: bothMissingOne
        ? 'Only one clip has a stored SHA-256 digest; Claim Kit will seal missing hashes on export.'
        : 'All attached recordings carry 64-character SHA-256 fingerprints.'
    });
  } else if (dispatchRec || returnRec) {
    checks.push({
      id: 'sha256_integrity',
      label: 'SHA-256 tamper-evidence seal',
      status: 'warn',
      detail: 'Legacy clip does not yet have a stored SHA-256 hash.',
      nextStep: 'Exporting a Claim Kit will compute and attach a fresh Verification_Cert JSON.'
    });
  } else {
    checks.push({
      id: 'sha256_integrity',
      label: 'SHA-256 tamper-evidence seal',
      status: 'fail',
      detail: 'No video available to fingerprint.'
    });
  }

  // 4. File size vs marketplace limit (honors Rule 9 UNVERIFIED disclosure)
  const mpLimit = getMarketplaceVideoLimitConfig(claim.marketplace);
  const maxBytes = mpLimit.maxVideoMB * 1024 * 1024;
  const largestClipBytes = Math.max(dispatchRec?.videoBytes ?? 0, returnRec?.videoBytes ?? 0);
  const isVerified = isMarketplaceVideoLimitVerified(claim.marketplace);
  const unverifiedSuffix = !isVerified
    ? ' (UNVERIFIED limit — check your seller panel)'
    : '';

  if (largestClipBytes === 0) {
    checks.push({
      id: 'file_size',
      label: 'Video file size limit',
      status: 'warn',
      detail: `No video size recorded yet. Reference limit for ${claim.marketplace}: ${mpLimit.maxVideoMB} MB${unverifiedSuffix}.`
    });
  } else if (largestClipBytes <= maxBytes) {
    checks.push({
      id: 'file_size',
      label: 'Video file size limit',
      status: 'pass',
      detail: `Largest clip is ${formatBytes(largestClipBytes)} (within ${mpLimit.maxVideoMB} MB${unverifiedSuffix}).`
    });
  } else {
    checks.push({
      id: 'file_size',
      label: 'Video file size limit',
      status: 'warn',
      detail: `Largest clip is ${formatBytes(largestClipBytes)}, exceeding ${mpLimit.maxVideoMB} MB${unverifiedSuffix}.`,
      nextStep: `Select the ${claim.marketplace} preset below to export a smaller copy (keeps full length and timestamp; original stays untouched).`
    });
  }

  // 5. Return checklist completion
  if (checklistRows.length > 0) {
    const done = checklistRows.filter((r) => r.completed).length;
    checks.push({
      id: 'checklist',
      label: 'Return unboxing checklist',
      status: done === checklistRows.length ? 'pass' : 'warn',
      detail: `${done}/${checklistRows.length} guided unboxing steps ticked.`,
      ...(done < checklistRows.length
        ? { nextStep: 'Review unticked steps (AWB close-up, 6-sides, uncut opening) before filing.' }
        : {})
    });
  }

  // 6. Claim deadline window (IST)
  if (claim.deadlineAt && claim.deadlineAt > 0) {
    const remainingMs = claim.deadlineAt - now;
    if (remainingMs < 0) {
      checks.push({
        id: 'deadline',
        label: 'Marketplace claim window (IST)',
        status: 'fail',
        detail: `Window expired on ${formatIST(claim.deadlineAt)}.`,
        nextStep: 'Verify actual deadline inside your seller panel and escalate with proof of delay if needed.'
      });
    } else if (remainingMs <= 24 * 60 * 60 * 1000) {
      const hrs = Math.max(1, Math.round(remainingMs / (60 * 60 * 1000)));
      checks.push({
        id: 'deadline',
        label: 'Marketplace claim window (IST)',
        status: 'warn',
        detail: `Urgent: ~${hrs}h left until ${formatIST(claim.deadlineAt)}.`,
        nextStep: 'Submit the Claim Kit immediately before the window closes.'
      });
    } else {
      checks.push({
        id: 'deadline',
        label: 'Marketplace claim window (IST)',
        status: 'pass',
        detail: `Open until ${formatIST(claim.deadlineAt)}.`
      });
    }
  }

  // 7. Dispute text completeness
  if (disputeText.includes('[MISSING:')) {
    checks.push({
      id: 'dispute_text',
      label: 'Dispute message completeness',
      status: 'warn',
      detail: 'Your dispute message still contains [MISSING: ...] placeholders.',
      nextStep: 'Fill in the highlighted fields in Dispute Message Studio before submitting.'
    });
  } else if (disputeText.trim().length >= 40) {
    checks.push({
      id: 'dispute_text',
      label: 'Dispute message completeness',
      status: 'pass',
      detail: 'Dispute letter populated with no missing placeholders.'
    });
  } else {
    checks.push({
      id: 'dispute_text',
      label: 'Dispute message completeness',
      status: 'warn',
      detail: 'Dispute letter is very short or empty.',
      nextStep: 'Generate a polite template in Dispute Message Studio.'
    });
  }

  // 8. Weight delta check (when weight recorded)
  const weightCmp = compareParcelWeights(dispatchRec?.weightGrams, returnRec?.weightGrams);
  if (weightCmp.status === 'mismatch') {
    checks.push({
      id: 'weight_delta',
      label: 'Dispatch vs return weight check',
      status: 'pass',
      detail: `${weightCmp.message} Strong evidence for empty/partial return dispute.`
    });
  } else if (weightCmp.status === 'match') {
    checks.push({
      id: 'weight_delta',
      label: 'Dispatch vs return weight check',
      status: 'pass',
      detail: weightCmp.message
    });
  }

  // 9. Security bag / tagloop seal match check (when seal IDs recorded)
  const sealStatus = compareSealIds(dispatchRec?.sealId, returnRec?.sealId);
  if (sealStatus === 'mismatch') {
    checks.push({
      id: 'seal_match',
      label: 'Security bag seal ID check',
      status: 'pass',
      detail: `Seal mismatch detected (${dispatchRec?.sealId} sent → ${returnRec?.sealId} returned).`
    });
  } else if (sealStatus === 'match') {
    checks.push({
      id: 'seal_match',
      label: 'Security bag seal ID check',
      status: 'pass',
      detail: `Original seal matched (${dispatchRec?.sealId}).`
    });
  }

  const passCount = checks.filter((c) => c.status === 'pass').length;
  const warnCount = checks.filter((c) => c.status === 'warn').length;
  const failCount = checks.filter((c) => c.status === 'fail').length;
  const totalChecks = checks.length;
  const score =
    totalChecks === 0 ? 0 : Math.round(((passCount + warnCount * 0.5) / totalChecks) * 100);
  const level: 'ready' | 'review' | 'blocked' =
    failCount > 0 ? 'blocked' : warnCount > 0 ? 'review' : 'ready';

  return { score, level, passCount, warnCount, failCount, totalChecks, checks };
}
