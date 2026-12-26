import { describe, expect, it } from 'vitest';
import { sanitizeAwb } from '../lib/vaultPaths';
import { ZipBuilder } from '../lib/zipBuilder';
import { exportClaimsToCSV } from '../services/ledgerService';
import { generatePairingToken, newRoomCode } from '../services/phonePairing';
import type { ClaimItem } from '../types';

describe('Security Hardening Regression Suite', () => {
  it('blocks path traversal and Windows reserved names in sanitizeAwb', () => {
    expect(sanitizeAwb('../../Windows/System32')).toBe('WindowsSystem32');
    expect(sanitizeAwb('CON')).toBe('AWB_CON');
    expect(sanitizeAwb('nul')).toBe('AWB_nul');
    expect(sanitizeAwb('COM1')).toBe('AWB_COM1');
    expect(sanitizeAwb('LPT9')).toBe('AWB_LPT9');
    expect(sanitizeAwb('///')).toBe('UNKNOWN_AWB');
    expect(sanitizeAwb('MSH-987654')).toBe('MSH-987654');
  });

  it('prevents Zip Slip path traversal and rejects empty paths in ZipBuilder', async () => {
    const zip = new ZipBuilder();
    zip.addFile('../../evil/payload.txt', 'safe');
    zip.addFile('C:\\Users\\admin\\file.txt', 'safe');
    const bytes = await zip.build();
    const text = new TextDecoder().decode(bytes);
    expect(text).not.toContain('../');
    expect(text).not.toContain('C:');
    expect(text).toContain('evil/payload.txt');
    expect(text).toContain('Users/admin/file.txt');

    expect(() => zip.addFile('../../', 'bad')).toThrow();
    expect(() => zip.addFile('...', 'bad')).not.toThrow();
  });

  it('uses 128-bit cryptographic tokens and 6-digit room codes', () => {
    const code = newRoomCode();
    expect(code).toMatch(/^[1-9]\d{5}$/);
    const t1 = generatePairingToken();
    const t2 = generatePairingToken();
    expect(t1).toMatch(/^[0-9a-f]{32}$/);
    expect(t2).toMatch(/^[0-9a-f]{32}$/);
    expect(t1).not.toBe(t2);
  });

  it('neutralizes spreadsheet formula injection in claims ledger CSV export', () => {
    const claims: ClaimItem[] = [
      {
        awb: 'AWB100',
        orderId: 'ORD100',
        marketplace: 'Meesho',
        courier: 'Valmo',
        sku: '=SUM(1,2)',
        qty: 1,
        flagReason: 'Damaged',
        notes: '+cmd|"calc"!A0',
        returnScanAt: Date.now(),
        deadlineAt: Date.now() + 72 * 3600_000,
        status: 'not_filed',
        amountClaimedPaise: 50000,
        amountRecoveredPaise: 0
      }
    ];
    const csv = exportClaimsToCSV(claims);
    expect(csv).toContain('"\'=SUM(1,2)"');
    expect(csv).toContain('"\'+cmd|""calc""!A0"');
  });
});
