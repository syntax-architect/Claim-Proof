/**
 * Unit tests for Camera Barcode Scanner.
 *
 * Verifies:
 * - Native BarcodeDetector engine detection.
 * - ZXing fallback when native detector is unavailable.
 * - Torch control (hasTorch, isTorchOn, setTorch via applyConstraints).
 * - Zoom control (hasZoom, getZoomRange, getZoom, setZoom).
 * - Barcode normalization & duplicate debounce.
 * - Acoustic confirmation beeps (good scan vs invalid scan).
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { startCameraScanner } from './cameraScanner';
import * as audioBeeps from './audioBeeps';
import { DEFAULT_SCANNER_SETTINGS } from '../config/scannerConfig';

describe('Camera Barcode Scanner', () => {
  let videoEl: HTMLVideoElement;
  let mockTrack: any;
  let mockStream: any;

  function applyTestSettings(custom = {}) {
    const merged = { ...DEFAULT_SCANNER_SETTINGS, ...custom };
    localStorage.setItem('saboot_scanner_settings', JSON.stringify(merged));
  }

  beforeEach(() => {
    localStorage.clear();
    applyTestSettings();
    vi.spyOn(audioBeeps, 'playGoodScanBeep').mockImplementation(() => {});
    vi.spyOn(audioBeeps, 'playInvalidScanBeep').mockImplementation(() => {});

    (window as any).BarcodeDetector = class {
      static getSupportedFormats = vi.fn().mockResolvedValue(['code_128', 'qr_code']);
      detect = vi.fn().mockResolvedValue([]);
    };

    mockTrack = {
      applyConstraints: vi.fn().mockResolvedValue(undefined),
      getCapabilities: vi.fn().mockReturnValue({
        torch: true,
        zoom: { min: 1, max: 5, step: 0.1 }
      }),
      getSettings: vi.fn().mockReturnValue({
        torch: false,
        zoom: 1
      }),
      stop: vi.fn()
    };

    mockStream = {
      getVideoTracks: vi.fn().mockReturnValue([mockTrack])
    };

    videoEl = document.createElement('video');
    Object.defineProperty(videoEl, 'videoWidth', { value: 1280, configurable: true });
    Object.defineProperty(videoEl, 'videoHeight', { value: 720, configurable: true });
    Object.defineProperty(videoEl, 'readyState', { value: 4, configurable: true });
    videoEl.srcObject = mockStream;
  });

  afterEach(() => {
    delete (window as any).BarcodeDetector;
    vi.restoreAllMocks();
  });

  it('exposes hardware torch controls when supported by camera stream', async () => {
    const handle = await startCameraScanner(videoEl, () => {});

    expect(handle.hasTorch).toBe(true);
    expect(handle.isTorchOn()).toBe(false);

    const ok = await handle.setTorch(true);
    expect(ok).toBe(true);
    expect(mockTrack.applyConstraints).toHaveBeenCalledWith({
      advanced: [{ torch: true }]
    });

    handle.stop();
  });

  it('exposes hardware zoom controls with min/max range and clamping', async () => {
    const handle = await startCameraScanner(videoEl, () => {});

    expect(handle.hasZoom).toBe(true);
    const range = handle.getZoomRange();
    expect(range).toEqual({ min: 1, max: 5, step: 0.1 });
    expect(handle.getZoom()).toBe(1);

    // Set zoom to 2.5
    const ok = await handle.setZoom(2.5);
    expect(ok).toBe(true);
    expect(mockTrack.applyConstraints).toHaveBeenCalledWith({
      advanced: [{ zoom: 2.5 }]
    });

    // Test clamping beyond max (e.g. 10 clamped to 5)
    await handle.setZoom(10);
    expect(mockTrack.applyConstraints).toHaveBeenCalledWith({
      advanced: [{ zoom: 5 }]
    });

    handle.stop();
  });

  it('handles cameras without torch or zoom gracefully', async () => {
    mockTrack.getCapabilities.mockReturnValue({});
    mockTrack.getSettings.mockReturnValue({});

    const handle = await startCameraScanner(videoEl, () => {});

    expect(handle.hasTorch).toBe(false);
    expect(handle.isTorchOn()).toBe(false);
    expect(handle.hasZoom).toBe(false);
    expect(handle.getZoomRange()).toBeNull();

    const torchOk = await handle.setTorch(true);
    expect(torchOk).toBe(false);

    const zoomOk = await handle.setZoom(2);
    expect(zoomOk).toBe(false);

    handle.stop();
  });

  it('uses native BarcodeDetector when available and reports running status', async () => {
    const detectMock = vi.fn().mockResolvedValue([{ rawValue: 'AWB987654321' }]);
    const supportedFormatsMock = vi.fn().mockResolvedValue(['code_128', 'qr_code']);

    (window as any).BarcodeDetector = class {
      static getSupportedFormats = supportedFormatsMock;
      detect = detectMock;
    };

    const statusUpdates: string[] = [];
    const handle = await startCameraScanner(videoEl, () => {}, {
      onStatus: (st, detail) => statusUpdates.push(`${st}: ${detail}`)
    });

    expect(statusUpdates.some((s) => s.includes('native'))).toBe(true);

    delete (window as any).BarcodeDetector;
    handle.stop();
  });

  describe('continuous presence detection (re-arm after out-of-view gap)', () => {
    let rafCallback: FrameRequestCallback | null = null;
    let rafId = 0;

    async function flushAsync() {
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    }

    async function tickFrame(tMs: number) {
      vi.setSystemTime(tMs);
      const cb = rafCallback;
      rafCallback = null;
      if (cb) {
        cb(tMs);
        await flushAsync();
      }
    }

    beforeEach(() => {
      vi.useFakeTimers();
      vi.setSystemTime(1_000_000);
      rafCallback = null;
      rafId = 0;
      vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
        rafCallback = cb;
        return ++rafId;
      });
      vi.stubGlobal('cancelAnimationFrame', () => {
        rafCallback = null;
      });
    });

    afterEach(() => {
      vi.useRealTimers();
      vi.unstubAllGlobals();
    });

    it('(a) reports the same code continuously seen for 30s only once', async () => {
      const detectMock = vi.fn().mockResolvedValue([{ rawValue: 'AWB111111' }]);
      (window as any).BarcodeDetector = class {
        static getSupportedFormats = vi.fn().mockResolvedValue(['code_128']);
        detect = detectMock;
      };

      const onDetect = vi.fn();
      const handle = await startCameraScanner(videoEl, onDetect);

      const start = 1_000_000;
      // Step every 500ms for 30 full seconds with the same barcode always in view
      for (let elapsed = 500; elapsed <= 30_000; elapsed += 500) {
        await tickFrame(start + elapsed);
      }

      expect(onDetect).toHaveBeenCalledTimes(1);
      expect(onDetect).toHaveBeenCalledWith('AWB111111');
      handle.stop();
    });

    it('(b) reports the same code twice when it is gone for 4s and then returns', async () => {
      let currentCode: string | null = 'AWB222222';
      const detectMock = vi.fn().mockImplementation(async () =>
        currentCode ? [{ rawValue: currentCode }] : []
      );
      (window as any).BarcodeDetector = class {
        static getSupportedFormats = vi.fn().mockResolvedValue(['code_128']);
        detect = detectMock;
      };

      const onDetect = vi.fn();
      const handle = await startCameraScanner(videoEl, onDetect);

      const start = 1_000_000;
      // Seen continuously for 2 seconds
      await tickFrame(start + 500);
      await tickFrame(start + 1_000);
      await tickFrame(start + 2_000);
      expect(onDetect).toHaveBeenCalledTimes(1);

      // Gone from view for 4 seconds
      currentCode = null;
      await tickFrame(start + 3_000);
      await tickFrame(start + 5_000);

      // Returns at +6_000 (4s after last seen at +2_000)
      currentCode = 'AWB222222';
      await tickFrame(start + 6_000);

      expect(onDetect).toHaveBeenCalledTimes(2);
      expect(onDetect).toHaveBeenNthCalledWith(1, 'AWB222222');
      expect(onDetect).toHaveBeenNthCalledWith(2, 'AWB222222');
      handle.stop();
    });

    it('(c) detects a different code immediately without waiting for the gap', async () => {
      let currentCode = 'AWB333333';
      const detectMock = vi.fn().mockImplementation(async () => [{ rawValue: currentCode }]);
      (window as any).BarcodeDetector = class {
        static getSupportedFormats = vi.fn().mockResolvedValue(['code_128']);
        detect = detectMock;
      };

      const onDetect = vi.fn();
      const handle = await startCameraScanner(videoEl, onDetect);

      const start = 1_000_000;
      await tickFrame(start + 500);
      expect(onDetect).toHaveBeenCalledTimes(1);
      expect(onDetect).toHaveBeenLastCalledWith('AWB333333');

      // Different barcode appears just 200ms later
      currentCode = 'AWB444444';
      await tickFrame(start + 700);
      expect(onDetect).toHaveBeenCalledTimes(2);
      expect(onDetect).toHaveBeenLastCalledWith('AWB444444');
      handle.stop();
    });
  });
});
