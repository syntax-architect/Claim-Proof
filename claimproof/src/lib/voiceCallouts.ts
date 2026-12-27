/* SABOOT Suite — Hands-Free Spoken Voice Callouts (Zero-Dependency Web Speech API).
 * Reads out multi-qty counts, SKU sizes, return mode notices, and urgent stop
 * alerts (cancelled order, weight/seal mismatch) so packers never have to take
 * their eyes off the taping table. Falls back silently when unavailable.
 */

export interface VoiceCalloutOptions {
  enabled: boolean;
  lang?: 'en-IN' | 'hi-IN';
  rate?: number;
  urgent?: boolean;
}

export function isSpeechSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined'
  );
}

/**
 * Formats a short, clear spoken announcement when a parcel AWB is scanned.
 */
export function formatParcelCallout(
  params: {
    qty: number;
    sku?: string;
    size?: string;
    isReturn?: boolean;
    duplicateCount?: number;
    matched?: boolean;
  },
  lang: 'en' | 'hi' = 'en'
): string {
  const parts: string[] = [];

  if (params.isReturn) {
    parts.push(lang === 'hi' ? 'रिटर्न अनबॉक्सिंग' : 'Return unboxing');
  }
  if (params.duplicateCount && params.duplicateCount > 0) {
    parts.push(lang === 'hi' ? 'सावधान, डुप्लीकेट AWB' : 'Warning, duplicate AWB');
  }
  if (params.matched === false) {
    parts.push(
      lang === 'hi' ? 'अनमैच्ड पार्सल, रिकॉर्डिंग शुरू' : 'Unmatched parcel, recording started'
    );
    return parts.join(', ');
  }
  if (params.qty > 1) {
    parts.push(lang === 'hi' ? `ध्यान दें, ${params.qty} पीस` : `Multi quantity, ${params.qty} units`);
  } else {
    parts.push(lang === 'hi' ? '1 पीस' : '1 unit');
  }
  if (params.size?.trim()) {
    parts.push(lang === 'hi' ? `साइज ${params.size.trim()}` : `size ${params.size.trim()}`);
  }
  if (params.sku?.trim() && params.sku.trim().toUpperCase() !== 'UNMATCHED') {
    parts.push(params.sku.trim().slice(0, 18));
  }

  return parts.join(', ');
}

export function speakVoiceCallout(text: string, opts: VoiceCalloutOptions): boolean {
  if (!opts.enabled || !text.trim() || !isSpeechSupported()) return false;
  try {
    const synth = window.speechSynthesis;
    if (opts.urgent) {
      synth.cancel();
    }
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = opts.lang ?? 'en-IN';
    utter.rate = opts.rate ?? (opts.urgent ? 1.1 : 1.02);
    utter.pitch = opts.urgent ? 1.15 : 1.0;
    utter.volume = 1;
    synth.speak(utter);
    return true;
  } catch {
    return false;
  }
}
