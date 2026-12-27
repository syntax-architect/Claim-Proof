import { useMemo } from 'react';
import { Printer, QrCode } from 'lucide-react';
import { COMMAND_BARCODES, renderCode128Svg } from '../../lib/code128';
import { useI18n, type I18nKey } from '../../lib/i18n';
import { Badge, Button, Modal } from '../ui';

export interface CommandBarcodesModalProps {
  open: boolean;
  onClose: () => void;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function CommandBarcodesModal({ open, onClose }: CommandBarcodesModalProps) {
  const { t } = useI18n();

  const items = useMemo(
    () =>
      COMMAND_BARCODES.map((cmd) => ({
        ...cmd,
        svg: renderCode128Svg(cmd.code, 54)
      })),
    []
  );

  const handlePrint = () => {
    const title = escapeHtml(t('commands.sheetTitle'));
    const subtitle = escapeHtml(t('commands.sheetSubtitle'));
    const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${title}</title>
  <style>
    body { font-family: Arial, sans-serif; margin: 20px; color: #15130F; }
    h1 { font-size: 18px; margin: 0 0 4px; }
    p { font-size: 12px; color: #55504A; margin: 0 0 18px; }
    .grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 14px; }
    .card { border: 1.5px solid #15130F; border-radius: 10px; padding: 12px; page-break-inside: avoid; }
    .title { font-size: 14px; font-weight: 700; margin-bottom: 2px; }
    .hint { font-size: 11px; color: #55504A; margin-bottom: 8px; }
    .code { font-family: monospace; font-size: 11px; text-align: center; margin-top: 4px; letter-spacing: 0.08em; }
    svg { display: block; width: 100%; height: 56px; }
  </style>
</head>
<body>
  <h1>${title}</h1>
  <p>${subtitle}</p>
  <div class="grid">
    ${items
      .map(
        (it) => `<div class="card">
          <div class="title">${escapeHtml(t(it.labelKey as I18nKey))}</div>
          <div class="hint">${escapeHtml(t(it.hintKey as I18nKey))}</div>
          ${it.svg}
          <div class="code">${escapeHtml(it.code)}</div>
        </div>`
      )
      .join('')}
  </div>
</body>
</html>`;

    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    // NOTE: with 'noopener,noreferrer', modern browsers always return null even when the tab opens,
    // so never revoke synchronously or trigger window.print() on the main app window.
    window.open(url, '_blank', 'noopener,noreferrer');
    setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 60_000);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('commands.sheetTitle')}
      subtitle={t('commands.sheetSubtitle')}
      icon={QrCode}
      width="lg"
      footer={
        <div className="flex w-full items-center justify-between gap-3">
          <span className="text-xs text-slate-400">{t('commands.printTip')}</span>
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" onClick={onClose}>
              {t('common.close')}
            </Button>
            <Button variant="primary" size="sm" icon={Printer} onClick={handlePrint}>
              {t('commands.printButton')}
            </Button>
          </div>
        </div>
      }
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2" data-testid="command-barcodes-grid">
        {items.map((item) => (
          <div
            key={item.code}
            className="rounded-xl border border-line bg-ink-900/60 p-3 space-y-2"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-100">
                {t(item.labelKey as I18nKey)}
              </span>
              <Badge tone={item.tone}>{item.code.replace('CMD:', '')}</Badge>
            </div>
            <div
              className="overflow-hidden rounded-lg bg-white p-2"
              dangerouslySetInnerHTML={{ __html: item.svg }}
            />
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span>{t(item.hintKey as I18nKey)}</span>
              <span className="font-mono text-slate-300">{item.code}</span>
            </div>
          </div>
        ))}
      </div>
    </Modal>
  );
}
