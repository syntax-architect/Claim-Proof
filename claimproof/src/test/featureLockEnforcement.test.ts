// @vitest-environment jsdom
import { describe, expect, it, beforeEach } from 'vitest';
import { db, setSetting } from '../db/schema';
import { FeatureLockedError } from '../services/licenseService';
import { addCancelledAwbs } from '../services/cancellationWatchlist';
import { createOperatorProfile, updateSupervisorReview } from '../services/operatorService';
import { generateHandoverCustodyPdf } from '../services/handoverCustodyPdf';
import { generateBsaSection63DraftPdf } from '../services/bsaSection63Pdf';
import { generateWeightDisputePdf } from '../services/weightDisputePdf';
import { stitchSixAngleSheet } from '../services/sixAngleCapture';
import { generateSideBySideComparisonPng } from '../services/sideBySideExporter';
import { generateOrderPackedCardPng } from '../services/orderPackedCard';
import { connectSerialScale } from '../services/weighingScale';
import { startPhonePairing } from '../services/phonePairing';
import { processLabelFiles } from '../services/pdfLabelProcessor';
import { createClaimKit } from '../services/claimKitBuilder';
import type { RecordingMeta } from '../types';

const sampleRecording: RecordingMeta = {
  awb: 'TESTAWB001',
  orderId: 'ORD001',
  sku: 'SKU-1',
  size: 'M',
  qty: 1,
  courier: 'Delhivery',
  marketplace: 'Meesho',
  type: 'dispatch',
  startedAt: Date.now() - 10_000,
  endedAt: Date.now(),
  durationSec: 10,
  videoMime: 'video/mp4',
  videoBytes: 1024,
  photoBytes: 0,
  photoCollage: false,
  vaultPath: '2026-12-26/Dispatch/TESTAWB001',
  demo: false,
  flagged: false
};

describe('Dual-layer paid service license enforcement (Free tier must fail closed)', () => {
  beforeEach(async () => {
    await db.license_state.clear();
    await db.settings.clear();
    localStorage.clear();
  });

  it('blocks Starter+ service mutations on Free tier with FeatureLockedError', async () => {
    await expect(
      addCancelledAwbs([{ awb: 'CAN1234', reason: 'Cancelled', addedAt: Date.now() }])
    ).rejects.toBeInstanceOf(FeatureLockedError);

    await expect(
      processLabelFiles(
        [new File([new Uint8Array([1, 2, 3])], 'test.pdf', { type: 'application/pdf' })],
        {
          preset: '4x6',
          invoiceMode: 'keep_after',
          stampSku: true,
          multiQtyGuard: true,
          valmoPlusAsValmo: false,
          withManifest: false
        }
      )
    ).rejects.toBeInstanceOf(FeatureLockedError);
  });

  it('blocks ClaimRadar Pro+ services on Free tier with FeatureLockedError', async () => {
    await expect(
      generateBsaSection63DraftPdf({
        awb: 'AWB1',
        orderId: 'ORD1',
        fileName: 'a.mp4',
        fileBytes: 100,
        recordedAt: Date.now(),
        sha256: 'a'.repeat(64)
      })
    ).rejects.toBeInstanceOf(FeatureLockedError);

    await expect(
      generateWeightDisputePdf({
        awb: 'AWB1',
        lengthCm: 10,
        widthCm: 10,
        heightCm: 10,
        actualGrams: 500,
        billedGrams: 1000,
        divisor: 5000,
        billingSlabGrams: 500,
        ratePerSlabPaise: 4000
      })
    ).rejects.toBeInstanceOf(FeatureLockedError);

    await expect(stitchSixAngleSheet('AWB1', {})).rejects.toBeInstanceOf(FeatureLockedError);
    await expect(
      generateSideBySideComparisonPng({
        awb: 'AWB1',
        orderId: 'ORD1',
        marketplace: 'Meesho'
      })
    ).rejects.toBeInstanceOf(FeatureLockedError);
    await expect(
      generateOrderPackedCardPng({ recording: sampleRecording })
    ).rejects.toBeInstanceOf(FeatureLockedError);

    // Exhaust 1 free trial Claim Kit -> second attempt MUST throw FeatureLockedError
    await setSetting('claim_kit_trial_used', 1);
    await expect(createClaimKit({ awb: 'AWB1', destination: 'zip' })).rejects.toBeInstanceOf(
      FeatureLockedError
    );
  });

  it('blocks Warehouse+ services on Free tier with FeatureLockedError', async () => {
    await expect(
      createOperatorProfile({ name: 'Raju', role: 'operator', pin: '1234' })
    ).rejects.toBeInstanceOf(FeatureLockedError);
    await expect(updateSupervisorReview(1, 'approved')).rejects.toBeInstanceOf(FeatureLockedError);
    await expect(
      generateHandoverCustodyPdf({
        courier: 'Delhivery',
        agentName: 'Agent',
        labels: []
      })
    ).rejects.toBeInstanceOf(FeatureLockedError);
    await expect(connectSerialScale(() => {})).rejects.toBeInstanceOf(FeatureLockedError);
    await expect(startPhonePairing(() => {})).rejects.toBeInstanceOf(FeatureLockedError);
  });
});
