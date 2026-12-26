/* SABOOT Suite — Graceful IndexedDB recovery classifier & event bus.
 * Surfaces plain-language recovery dialogs (Rule 12) for QuotaExceededError
 * and corrupt/unreadable IndexedDB states while NEVER deleting user Vault videos (Rule 11). */

export type DbRecoveryKind = 'quota_exceeded' | 'corrupt_db';

export const DB_RECOVERY_EVENT = 'cp-db-recovery';

const CORRUPT_DB_NAMES = new Set([
  'InvalidStateError',
  'VersionError',
  'OpenFailedError',
  'DatabaseClosedError',
  'DataError'
]);

export function classifyDbError(error: unknown): DbRecoveryKind | null {
  if (!error) return null;
  const name =
    error instanceof Error
      ? error.name
      : typeof error === 'object' && 'name' in error
        ? String((error as { name?: unknown }).name ?? '')
        : '';
  const message =
    typeof error === 'string'
      ? error
      : error instanceof Error
        ? error.message
        : typeof error === 'object' && 'message' in error
          ? String((error as { message?: unknown }).message ?? '')
          : '';

  if (name === 'QuotaExceededError' || /quota\s*exceeded|out of space|disk full/i.test(message)) {
    return 'quota_exceeded';
  }
  if (
    CORRUPT_DB_NAMES.has(name) ||
    /indexeddb.*(corrupt|failed|backing store|internal error)|unable to open database/i.test(message)
  ) {
    return 'corrupt_db';
  }
  return null;
}

export function emitDbRecoveryIfNeeded(error: unknown): DbRecoveryKind | null {
  const kind = classifyDbError(error);
  if (!kind) return null;
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(new CustomEvent<DbRecoveryKind>(DB_RECOVERY_EVENT, { detail: kind }));
  }
  return kind;
}
