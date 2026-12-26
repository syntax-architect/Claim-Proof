/* SABOOT Suite — Grievance Escalation Ladder Templates (L1 → L2 → L3) & WhatsApp Proof.
 * Strictly polite, factual, zero accusatory words ("fraud", "scam", "cheat", "theft").
 * Any marketplace escalation policy references are explicitly marked UNVERIFIED per Rule 9.
 */

import { formatIST } from '../lib/dateUtils';
import type { ClaimItem, RecordingMeta } from '../types';

export type EscalationLevel = 'L1' | 'L2' | 'L3';
export type EscalationLang = 'en' | 'hi';

export interface EscalationContext {
  claim: ClaimItem;
  dispatchRec?: RecordingMeta | null;
  returnRec?: RecordingMeta | null;
  previousTicketId?: string;
}

export function generateEscalationTemplate(
  level: EscalationLevel,
  lang: EscalationLang,
  ctx: EscalationContext
): string {
  const { claim, dispatchRec, returnRec, previousTicketId = '[MISSING: Previous Ticket ID]' } = ctx;
  const dTime = dispatchRec ? formatIST(dispatchRec.startedAt) : '[MISSING: Dispatch Timestamp]';
  const rTime = returnRec ? formatIST(returnRec.startedAt) : formatIST(claim.returnScanAt);
  const dHash = dispatchRec?.sha256 ? `${dispatchRec.sha256.slice(0, 16)}…` : '[Not recorded]';
  const weightInfo =
    dispatchRec?.weightGrams || returnRec?.weightGrams
      ? `Dispatch: ${dispatchRec?.weightGrams ?? '—'}g | Return: ${returnRec?.weightGrams ?? '—'}g`
      : 'Not logged';

  if (lang === 'hi') {
    if (level === 'L1') {
      return [
        `विषय: रिटर्न विवाद अनुरोध — ऑर्डर ${claim.orderId} / AWB ${claim.awb} (${claim.marketplace})`,
        ``,
        `नमस्ते सहायता टीम,`,
        `हम ऑर्डर ${claim.orderId} (AWB: ${claim.awb}, SKU: ${claim.sku}, मात्रा: ${claim.qty}) के संबंध में सत्यापित डिस्पैच एवं रिटर्न अनबॉक्सिंग साक्ष्य प्रस्तुत कर रहे हैं।`,
        `- दर्ज कारण: ${claim.flagReason}`,
        `- डिस्पैच समय: ${dTime}`,
        `- रिटर्न समय: ${rTime}`,
        `- वजन विवरण: ${weightInfo}`,
        `- SHA-256 फ़िंगरप्रिंट: ${dHash}`,
        ``,
        `कृपया संलग्न अनकट वीडियो और सारांश PDF की समीक्षा कर उचित प्रतिपूर्ति पर विचार करें।`,
        `धन्यवाद।`
      ].join('\n');
    }
    if (level === 'L2') {
      return [
        `विषय: पुनः अपील (L2) — पूर्व टिकट ${previousTicketId} | AWB ${claim.awb}`,
        ``,
        `नमस्ते सीनियर समीक्षा टीम,`,
        `हमारे पिछले टिकट (${previousTicketId}) को पर्याप्त साक्ष्य की कमी बताकर बंद किया गया है। हम अनुरोध करते हैं कि संलग्न अनकट वीडियो की दोबारा जाँच की जाए:`,
        `- ऑर्डर ID: ${claim.orderId} | AWB: ${claim.awb} | SKU: ${claim.sku}`,
        `- डिस्पैच: ${dTime} | रिटर्न अनबॉक्सिंग: ${rTime}`,
        `- वजन तुलना: ${weightInfo}`,
        `- SHA-256 हैश: ${dHash} (ऑफ़लाइन सत्यापन योग्य)`,
        ``,
        `नोट: किसी भी आधिकारिक समय-सीमा/नीति की पुष्टि अपने सेलर पैनल में अवश्य करें (UNVERIFIED)।`,
        `सादर धन्यवाद।`
      ].join('\n');
    }
    return [
      `विषय: शिकायत अधिकारी एस्केलेशन (L3) — टिकट ${previousTicketId} | AWB ${claim.awb}`,
      ``,
      `महोदय/महोदया (Grievance Officer),`,
      `L1 और L2 स्तर पर समाधान न होने के कारण यह केस आपकी स्वतंत्र समीक्षा हेतु प्रस्तुत है।`,
      `- मार्केटप्लेस: ${claim.marketplace} | पूर्व टिकट: ${previousTicketId}`,
      `- ऑर्डर ID: ${claim.orderId} | AWB: ${claim.awb} | SKU: ${claim.sku} (Qty: ${claim.qty})`,
      `- कारण: ${claim.flagReason}`,
      `- डिस्पैच समय: ${dTime} | रिटर्न समय: ${rTime}`,
      `- वजन विवरण: ${weightInfo}`,
      `- SHA-256 प्रमाण: ${dHash}`,
      ``,
      `कृपया संलग्न Claim Kit (वीडियो, की-फ़्रेम, सारांश PDF एवं SHA-256 प्रमाणपत्र) की समीक्षा करें।`,
      `धन्यवाद।`
    ].join('\n');
  }

  // English templates
  if (level === 'L1') {
    return [
      `Subject: Return Discrepancy Review — Order ${claim.orderId} / AWB ${claim.awb} (${claim.marketplace})`,
      ``,
      `Respected Support Team,`,
      `Please review the attached uncut dispatch and return unboxing evidence for Order ${claim.orderId} (AWB: ${claim.awb}, SKU: ${claim.sku}, Qty: ${claim.qty}).`,
      `- Reported Issue: ${claim.flagReason}`,
      `- Dispatch Recorded: ${dTime}`,
      `- Return Recorded: ${rTime}`,
      `- Weight Record: ${weightInfo}`,
      `- SHA-256 Integrity Hash: ${dHash}`,
      ``,
      `Kindly review the attached video evidence and Claim Summary PDF for reimbursement review.`,
      `Thank you.`
    ].join('\n');
  }

  if (level === 'L2') {
    return [
      `Subject: Re-Appeal Request (L2) — Prior Ticket ${previousTicketId} | AWB ${claim.awb}`,
      ``,
      `Respected Senior Review Team,`,
      `Our previous request (${previousTicketId}) was closed without resolution. We politely request a manual re-review of the continuous uncut evidence attached:`,
      `- Order ID: ${claim.orderId} | AWB: ${claim.awb} | SKU: ${claim.sku} (Qty: ${claim.qty})`,
      `- Dispatch Recorded: ${dTime} | Return Unboxing: ${rTime}`,
      `- Weight Comparison: ${weightInfo}`,
      `- SHA-256 Integrity Hash: ${dHash} (verifiable offline)`,
      ``,
      `Note: Escalation timelines and channel contacts must be confirmed inside your live seller panel (UNVERIFIED).`,
      `Thank you for your time.`
    ].join('\n');
  }

  return [
    `Subject: Grievance Officer Escalation (L3) — Ticket ${previousTicketId} | AWB ${claim.awb}`,
    ``,
    `Respected Grievance Officer,`,
    `After unresolved reviews at L1 and L2 support levels, we are submitting this complete evidence dossier for independent verification.`,
    `- Marketplace: ${claim.marketplace} | Prior Ticket: ${previousTicketId}`,
    `- Order ID: ${claim.orderId} | AWB: ${claim.awb} | SKU: ${claim.sku} (Qty: ${claim.qty})`,
    `- Reported Issue: ${claim.flagReason}`,
    `- Dispatch Recorded: ${dTime} | Return Unboxing: ${rTime}`,
    `- Weight Comparison: ${weightInfo}`,
    `- SHA-256 Integrity Hash: ${dHash}`,
    ``,
    `Attached: Full Claim Kit (uncut dispatch/return clips, key-frame stills, Claim Summary PDF, and Verification_Cert JSON).`,
    `Respectfully submitted.`
  ].join('\n');
}

/**
 * Formats a concise WhatsApp-ready packing proof summary for D2C / buyer / courier messages.
 */
export function buildWhatsAppProofText(params: {
  awb: string;
  orderId: string;
  sku: string;
  qty: number;
  recordedAt: number;
  weightGrams?: number;
  sealId?: string;
  sha256?: string;
}): string {
  const lines = [
    `*Packed & Verified Proof — Order ${params.orderId}*`,
    `AWB: ${params.awb}`,
    `SKU: ${params.sku} (Qty: ${params.qty})`,
    `Time: ${formatIST(params.recordedAt)}`
  ];
  if (params.weightGrams) lines.push(`Weight: ${Math.round(params.weightGrams)} g`);
  if (params.sealId) lines.push(`Security Seal: ${params.sealId}`);
  if (params.sha256) lines.push(`SHA-256: ${params.sha256.slice(0, 16)}…`);
  lines.push(`Uncut packing video recorded & archived locally.`);
  return lines.join('\n');
}
