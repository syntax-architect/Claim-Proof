/* Keyboard shortcuts cheat sheet modal (? key / Help menu). */

import { useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Keyboard, X } from 'lucide-react';
import { isFeatureEnabled } from '../../config/featureFlags';
import { useI18n, type I18nKey } from '../../lib/i18n';
import { backdropVariants, modalVariants } from '../../lib/motion';
import { Kbd } from '../ui';

interface ShortcutRow {
  keys: string[];
  labelKey: I18nKey;
}

const GLOBAL_SHORTCUTS: ShortcutRow[] = [
  { keys: ['Ctrl', 'K'], labelKey: 'shortcuts.searchEvidence' },
  { keys: ['Ctrl', 'Shift', 'P'], labelKey: 'shortcuts.commandPalette' },
  { keys: ['?'], labelKey: 'shortcuts.openShortcuts' },
  { keys: ['Esc'], labelKey: 'shortcuts.closeModal' }
];

const NAV_SHORTCUTS: ShortcutRow[] = [
  { keys: ['G', 'O'], labelKey: 'shortcuts.goOverview' },
  { keys: ['G', 'L'], labelKey: 'shortcuts.goLabels' },
  { keys: ['G', 'R'], labelKey: 'shortcuts.goRecorder' },
  { keys: ['G', 'C'], labelKey: 'shortcuts.goClaims' },
  { keys: ['G', 'V'], labelKey: 'shortcuts.goVault' },
  { keys: ['G', 'S'], labelKey: 'shortcuts.goSettings' }
];

const RECORDER_SHORTCUTS: ShortcutRow[] = [
  { keys: ['F2'], labelKey: 'shortcuts.flagReturn' },
  { keys: ['1–6'], labelKey: 'shortcuts.checklistSteps' }
];

function ShortcutGroup({ title, rows }: { title: string; rows: ShortcutRow[] }) {
  const { t } = useI18n();
  return (
    <div>
      <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">
        {title}
      </h3>
      <div className="divide-y divide-line rounded-xl border border-line bg-ink-900/50">
        {rows.map((row) => (
          <div key={row.labelKey} className="flex items-center justify-between gap-4 px-3.5 py-2.5">
            <span className="text-xs text-slate-300">{t(row.labelKey)}</span>
            <div className="flex shrink-0 items-center gap-1">
              {row.keys.map((k, idx) => (
                <span key={k} className="flex items-center gap-1">
                  {idx > 0 && <span className="text-[10px] text-slate-500">+</span>}
                  <Kbd>{k}</Kbd>
                </span>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function KeyboardShortcutsModal({
  open,
  onClose
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const triggerRef = useRef<HTMLElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (open) {
      triggerRef.current = document.activeElement as HTMLElement | null;
      const timer = setTimeout(() => closeBtnRef.current?.focus(), 30);
      const onKey = (e: KeyboardEvent) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          onClose();
        }
      };
      window.addEventListener('keydown', onKey);
      return () => {
        clearTimeout(timer);
        window.removeEventListener('keydown', onKey);
      };
    } else if (triggerRef.current) {
      triggerRef.current.focus();
      triggerRef.current = null;
    }
  }, [open, onClose]);

  if (!isFeatureEnabled('keyboardShortcutsSheet')) return null;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[85] flex items-center justify-center p-4"
          variants={backdropVariants}
          initial="hidden"
          animate="visible"
          exit="exit"
        >
          <button
            type="button"
            tabIndex={-1}
            aria-label={t('common.close')}
            className="absolute inset-0 bg-black/60 backdrop-blur-sm"
            onClick={onClose}
          />
          <motion.div
            data-testid="keyboard-shortcuts-modal"
            role="dialog"
            aria-modal="true"
            aria-label={t('shortcuts.title')}
            variants={modalVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="glass border-line-bright relative flex max-h-[88vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-ink-950 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-line px-5 py-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-proof-500/25 bg-proof-500/10 text-proof-300">
                  <Keyboard className="h-4.5 w-4.5" />
                </div>
                <div>
                  <h2 className="font-display text-sm font-bold text-white">
                    {t('shortcuts.title')}
                  </h2>
                  <p className="text-[11px] text-slate-400">{t('shortcuts.subtitle')}</p>
                </div>
              </div>
              <button
                ref={closeBtnRef}
                type="button"
                onClick={onClose}
                aria-label={t('common.close')}
                className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-ink-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4 overflow-y-auto p-5">
              <ShortcutGroup title={t('shortcuts.groupGlobal')} rows={GLOBAL_SHORTCUTS} />
              <ShortcutGroup title={t('shortcuts.groupNavigate')} rows={NAV_SHORTCUTS} />
              <ShortcutGroup title={t('shortcuts.groupRecorder')} rows={RECORDER_SHORTCUTS} />
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
