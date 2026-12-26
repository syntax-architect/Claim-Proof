import { afterEach, describe, expect, it, vi } from 'vitest';
import { getStorageHealth, requestPersistentStorage } from './storageHealth';
import { csvCell, formatBytes } from '../lib/utils';

describe('storageHealth', () => {
  const originalStorage = Object.getOwnPropertyDescriptor(navigator, 'storage');

  afterEach(() => {
    if (originalStorage) {
      Object.defineProperty(navigator, 'storage', originalStorage);
    } else {
      Reflect.deleteProperty(navigator, 'storage');
    }
    vi.restoreAllMocks();
  });

  it('returns quota usage, percentage, and persisted status from navigator.storage', async () => {
    Object.defineProperty(navigator, 'storage', {
      configurable: true,
      value: {
        estimate: vi.fn().mockResolvedValue({ usage: 25 * 1024 * 1024, quota: 100 * 1024 * 1024 }),
        persisted: vi.fn().mockResolvedValue(true)
      }
    });

    const snap = await getStorageHealth();
    expect(snap.supported).toBe(true);
    expect(snap.usageBytes).toBe(25 * 1024 * 1024);
    expect(snap.quotaBytes).toBe(100 * 1024 * 1024);
    expect(snap.usedPercent).toBe(25);
    expect(snap.persisted).toBe(true);
  });

  it('handles missing navigator.storage gracefully', async () => {
    Object.defineProperty(navigator, 'storage', {
      configurable: true,
      value: undefined
    });

    const snap = await getStorageHealth();
    expect(snap.supported).toBe(false);
    expect(snap.usageBytes).toBeNull();
    expect(snap.quotaBytes).toBeNull();
    expect(snap.persisted).toBeNull();

    const outcome = await requestPersistentStorage();
    expect(outcome).toBe('unsupported');
  });

  it('returns granted/denied outcomes from requestPersistentStorage', async () => {
    const persist = vi.fn().mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    Object.defineProperty(navigator, 'storage', {
      configurable: true,
      value: { persist }
    });

    expect(await requestPersistentStorage()).toBe('granted');
    expect(await requestPersistentStorage()).toBe('denied');
  });
});

describe('csvCell & formatBytes', () => {
  it('escapes quotes/commas/newlines and neutralizes spreadsheet formula injection', () => {
    expect(csvCell('AWB123')).toBe('AWB123');
    expect(csvCell('Red, XL')).toBe('"Red, XL"');
    expect(csvCell('He said "ok"')).toBe('"He said ""ok"""');
    expect(csvCell('=SUM(A1:A2)')).toBe("'=SUM(A1:A2)");
    expect(csvCell('+cmd|calc')).toBe("'+cmd|calc");
    expect(csvCell('-5')).toBe("'-5");
    expect(csvCell('@alert')).toBe("'@alert");
    expect(csvCell(null)).toBe('');
  });

  it('formats GB sizes accurately', () => {
    expect(formatBytes(2.5 * 1024 * 1024 * 1024)).toBe('2.50 GB');
    expect(formatBytes(512)).toBe('512 B');
  });
});
