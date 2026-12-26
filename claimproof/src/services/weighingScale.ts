/* SABOOT Suite — Web Serial Digital Weighing Scale Service (Zero-Dependency).
 * Reads live weight frames directly from USB/RS232 digital bench scales via
 * Chromium's Web Serial API (`navigator.serial`), parses common ASCII scale
 * protocols into integer grams, and flags dispatch-vs-return weight deltas
 * (empty-box / partial-return fraud detection).
 *
 * Strictly local-only: zero drivers, zero cloud calls.
 */

import { assertPlanFeature } from './licenseService';

export interface ScaleReading {
  grams: number;
  raw: string;
  stable: boolean;
  timestamp: number;
}

export interface WeightComparisonResult {
  status: 'match' | 'mismatch' | 'missing';
  dispatchGrams: number | null;
  returnGrams: number | null;
  deltaGrams: number | null;
  toleranceGrams: number;
  message: string;
}

export const DEFAULT_WEIGHT_TOLERANCE_GRAMS = 15;

export function isWebSerialSupported(): boolean {
  return typeof navigator !== 'undefined' && 'serial' in navigator;
}

/**
 * Parses common RS232/USB bench scale ASCII lines into integer grams.
 * Examples handled:
 * - "ST,GS,+ 0.420kg" -> { grams: 420, stable: true }
 * - "US,NT,+ 1.250 kg" -> { grams: 1250, stable: false }
 * - "WT:420g" -> { grams: 420, stable: true }
 * - "0.420 kg" -> { grams: 420, stable: true }
 * - "420" (assumed grams) -> { grams: 420, stable: true }
 */
export function parseScaleWeightLine(rawLine: string): ScaleReading | null {
  const cleaned = rawLine.trim();
  if (!cleaned) return null;

  const upper = cleaned.toUpperCase();
  const unstable = upper.startsWith('US,') || upper.includes('UNSTABLE');

  const match = upper.match(/([+-]?\s*\d+(?:\.\d+)?)\s*(KG|G|GM|GMS|GRAMS?|LB|OZ)?/);
  if (!match) return null;

  const num = Number(match[1].replace(/\s+/g, ''));
  if (!Number.isFinite(num) || num < 0 || num > 500_000) return null;

  const unit = match[2] || 'G';
  let grams: number;
  if (unit === 'KG') {
    grams = Math.round(num * 1000);
  } else if (unit === 'LB') {
    grams = Math.round(num * 453.592);
  } else if (unit === 'OZ') {
    grams = Math.round(num * 28.3495);
  } else {
    grams = Math.round(num);
  }

  return {
    grams,
    raw: cleaned,
    stable: !unstable,
    timestamp: Date.now()
  };
}

/**
 * Compares outbound dispatch parcel weight vs inbound return parcel weight.
 * Flags empty boxes or missing items when the absolute difference exceeds tolerance.
 */
export function compareParcelWeights(
  dispatchGrams?: number | null,
  returnGrams?: number | null,
  toleranceGrams: number = DEFAULT_WEIGHT_TOLERANCE_GRAMS
): WeightComparisonResult {
  const dValid = typeof dispatchGrams === 'number' && Number.isFinite(dispatchGrams) && dispatchGrams > 0;
  const rValid = typeof returnGrams === 'number' && Number.isFinite(returnGrams) && returnGrams > 0;

  if (!dValid || !rValid) {
    return {
      status: 'missing',
      dispatchGrams: dValid ? Math.round(dispatchGrams!) : null,
      returnGrams: rValid ? Math.round(returnGrams!) : null,
      deltaGrams: null,
      toleranceGrams,
      message: 'Weight missing on dispatch or return clip.'
    };
  }

  const d = Math.round(dispatchGrams!);
  const r = Math.round(returnGrams!);
  const delta = r - d;
  const absDelta = Math.abs(delta);

  if (absDelta <= toleranceGrams) {
    return {
      status: 'match',
      dispatchGrams: d,
      returnGrams: r,
      deltaGrams: delta,
      toleranceGrams,
      message: `Weight matches within ±${toleranceGrams}g (${d}g sent → ${r}g returned).`
    };
  }

  const sign = delta > 0 ? '+' : '';
  return {
    status: 'mismatch',
    dispatchGrams: d,
    returnGrams: r,
    deltaGrams: delta,
    toleranceGrams,
    message: `Weight mismatch: ${d}g sent → ${r}g returned (${sign}${delta}g).`
  };
}

export interface ScaleConnectionHandle {
  disconnect: () => Promise<void>;
}

/**
 * Opens a user-selected USB/RS232 serial scale port (default 9600 baud)
 * and streams parsed integer-gram readings to the provided callback.
 */
export async function connectSerialScale(
  onReading: (reading: ScaleReading) => void,
  onError?: (errMessage: string) => void,
  baudRate = 9600
): Promise<ScaleConnectionHandle | null> {
  await assertPlanFeature('weighingScale');
  if (!isWebSerialSupported()) {
    onError?.('Web Serial API is not supported in this browser. Use Chrome/Edge or enter grams manually.');
    return null;
  }

  try {
    const serial = (navigator as unknown as {
      serial: {
        requestPort: () => Promise<{
          open: (opts: { baudRate: number }) => Promise<void>;
          close: () => Promise<void>;
          readable: ReadableStream<Uint8Array> | null;
        }>;
      };
    }).serial;

    const port = await serial.requestPort();
    await port.open({ baudRate });

    let active = true;
    const decoder = new TextDecoder();
    let buffer = '';
    const reader = port.readable?.getReader();

    if (reader) {
      void (async () => {
        try {
          while (active) {
            const { value, done } = await reader.read();
            if (done) break;
            if (!value) continue;
            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split(/\r?\n/);
            buffer = lines.pop() ?? '';
            for (const line of lines) {
              const parsed = parseScaleWeightLine(line);
              if (parsed) onReading(parsed);
            }
          }
        } catch (err) {
          if (active) {
            onError?.(err instanceof Error ? err.message : 'Scale connection lost.');
          }
        } finally {
          try {
            reader.releaseLock();
          } catch {
            /* ignore */
          }
        }
      })();
    }

    return {
      disconnect: async () => {
        active = false;
        try {
          await reader?.cancel();
        } catch {
          /* ignore */
        }
        try {
          await port.close();
        } catch {
          /* ignore */
        }
      }
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (!msg.toLowerCase().includes('no port selected') && !msg.toLowerCase().includes('cancel')) {
      onError?.(`Could not connect weighing scale: ${msg}`);
    }
    return null;
  }
}
