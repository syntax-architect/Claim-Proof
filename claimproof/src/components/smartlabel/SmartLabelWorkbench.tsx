import { useCallback, useMemo, useRef, useState, type DragEvent, type ReactNode } from 'react';
import { BRAND } from '../../config/brand';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Crop,
  FileDown,
  FileText,
  Grid2x2,
  Layers,
  ListChecks,
  Lock,
  Printer,
  RefreshCw,
  Ruler,
  Search,
  ScanBarcode,
  Square,
  Upload,
  Video,
  X
} from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/schema';
import {
  findDuplicateAwbs,
  processLabelFiles,
  type CropOptions,
  type ProgressFn
} from '../../services/pdfLabelProcessor';
import { isFeatureEnabled } from '../../config/featureFlags';
import { FEATURE_LABELS, PLAN_DISPLAY_NAMES } from '../../config/plans';
import { useI18n } from '../../lib/i18n';
import { HandoverCustodyModal } from './HandoverCustodyModal';
import { saveLabelBatch } from '../../services/labelDataStore';
import {
  addLabelsCropped,
  checkLabelQuota,
  getTodayUsage,
  FREE_LABELS_PER_DAY
} from '../../lib/quota';
import { downloadBlob, formatRupees, truncate, cn } from '../../lib/utils';
import { navigateTo } from '../../lib/router';
import { trackFirstLabelExport } from '../../services/telemetry';
import { usePaywall } from '../../providers/PaywallProvider';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Kbd,
  PageHeader,
  ProgressBar,
  Spinner,
  Stagger,
  StaggerItem,
  Toggle,
  useToast
} from '../ui';
import type { CourierPartner, CropPreset, ExtractedLabel, InvoiceMode } from '../../types';
import {
  FeatureLockedError,
  assertPlanFeature,
  planHasFeature,
  useLicense
} from '../../services/licenseService';

type Stage = 'drop' | 'parsing' | 'review' | 'exporting' | 'done' | 'error';

const PRESETS: {
  value: CropPreset;
  title: string;
  sub: string;
  icon: typeof Ruler;
  art: ReactNode;
}[] = [
  {
    value: '4x6',
    title: '4×6 inch',
    sub: '100×150 mm thermal · standard',
    icon: Ruler,
    art: (
      <div className="flex h-12 w-10 flex-col justify-between rounded-sm border-2 border-proof-400/70 bg-proof-500/5 p-1">
        <div className="h-3 rounded-sm bg-proof-500/25" />
        <div className="space-y-0.5">
          <div className="h-1 rounded-sm bg-proof-500/40" />
          <div className="h-1 rounded-sm bg-proof-500/40" />
        </div>
      </div>
    )
  },
  {
    value: '4x4',
    title: '4×4 inch',
    sub: 'Square courier stickers',
    icon: Square,
    art: (
      <div className="flex h-10 w-10 flex-col justify-between rounded-sm border-2 border-proof-400/70 bg-proof-500/5 p-1">
        <div className="h-2.5 rounded-sm bg-proof-500/25" />
        <div className="h-1 rounded-sm bg-proof-500/40" />
      </div>
    )
  },
  {
    value: 'grid4',
    title: '4-per-A4',
    sub: 'Cut grid from A4 sheets',
    icon: Grid2x2,
    art: (
      <div className="grid h-11 w-11 grid-cols-2 gap-0.5">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="rounded-sm border border-proof-400/60 bg-proof-500/10" />
        ))}
      </div>
    )
  }
];

const COURIER_TONE: Partial<
  Record<CourierPartner, 'proof' | 'info' | 'warn' | 'neutral' | 'danger'>
> = {
  Valmo: 'proof',
  ValmoPlus: 'proof',
  Delhivery: 'info',
  Shadowfax: 'warn',
  Xpressbees: 'info',
  'Ecom Express': 'warn',
  DTDC: 'neutral',
  Ekart: 'info'
};

export function SmartLabelWorkbench() {
  const { t } = useI18n();
  const { openPaywall } = usePaywall();
  const proPackEnabled = isFeatureEnabled('smartLabelProPack');
  const custodyEnabled = isFeatureEnabled('handoverCustodyPdf');
  const [custodyOpen, setCustodyOpen] = useState(false);
  const toast = useToast();
  const license = useLicense();
  const canUseProPack = proPackEnabled && planHasFeature(license.plan, 'smartLabelProPack');
  const openProPackPaywall = useCallback(() => {
    openPaywall({
      plan: 'starter',
      reason: t('tier.lockedFeatureReason', {
        feature: FEATURE_LABELS.smartLabelProPack,
        plan: PLAN_DISPLAY_NAMES.starter
      }),
      scope: 'labels'
    });
  }, [openPaywall, t]);
  const normalizeOptions = useCallback(
    (opts: CropOptions): CropOptions =>
      canUseProPack
        ? opts
        : {
            ...opts,
            preset: opts.preset === 'custom' ? '4x6' : opts.preset,
            invoiceMode: 'remove'
          },
    [canUseProPack]
  );
  const usage = useLiveQuery(() => getTodayUsage(), []);
  const memoryCount = useLiveQuery(() => db.orders.count(), []);

  const [stage, setStage] = useState<Stage>('drop');
  const [files, setFiles] = useState<File[]>([]);
  const [labels, setLabels] = useState<ExtractedLabel[]>([]);
  const [error, setError] = useState<string>('');
  const [progress, setProgress] = useState({ done: 0, total: 0, stage: '' });
  const [search, setSearch] = useState('');
  const [sortKey, setSortKey] = useState<'courier' | 'sku' | 'qty' | 'awb'>('courier');
  const [sortDir, setSortDir] = useState<1 | -1>(1);
  const [dragOver, setDragOver] = useState(false);
  const [doneInfo, setDoneInfo] = useState<{
    count: number;
    fileName: string;
    bytes: Uint8Array;
  } | null>(null);

  const [options, setOptions] = useState<CropOptions>({
    preset: '4x6',
    stampSku: true,
    multiQtyGuard: true,
    valmoPlusAsValmo: false,
    withManifest: true,
    invoiceMode: 'remove',
    customSizeMm: { widthMm: 76, heightMm: 102 }
  });

  const inputRef = useRef<HTMLInputElement>(null);

  const beginParse = useCallback(
    async (incoming: File[]) => {
      const candidates = incoming.filter(
        (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
      );
      if (candidates.length === 0) {
        toast.error('No PDFs found', 'Only shipping-label PDFs can be processed.');
        return;
      }
      const MAX_PDF_BYTES = 50 * 1024 * 1024;
      const pdfs: File[] = [];
      for (const f of candidates) {
        if (f.size > MAX_PDF_BYTES) {
          toast.error('File too large', `${f.name} is over 50 MB. Split the PDF and try again.`);
          continue;
        }
        try {
          const head = new Uint8Array(await f.slice(0, 5).arrayBuffer());
          const sig = String.fromCharCode(...head);
          if (!sig.startsWith('%PDF-')) {
            toast.error('Invalid PDF file', `${f.name} is not a real PDF document.`);
            continue;
          }
        } catch {
          toast.error('Could not read file', `Try selecting ${f.name} again.`);
          continue;
        }
        pdfs.push(f);
      }
      if (pdfs.length === 0) {
        return;
      }
      if (pdfs.length > 15) {
        toast.warn('Max 15 PDFs per batch', `Using the first 15 of ${pdfs.length} files.`);
      }
      const batch = pdfs.slice(0, 15);
      setFiles(batch);
      setStage('parsing');
      setProgress({ done: 0, total: batch.length, stage: 'Opening PDFs…' });
      setError('');
      try {
        const onProgress: ProgressFn = (done, total, stageText) =>
          setProgress({ done, total, stage: stageText });
        const isFree = license.plan === 'free';
        const result = await processLabelFiles(
          batch,
          { ...normalizeOptions(options), valmoPlusAsValmo: false, isFree },
          onProgress
        );
        setLabels(result.labels);
        setStage('review');
        toast.success(
          `${result.labels.length} labels parsed`,
          `${new Set(result.labels.map((l) => l.courier)).size} couriers · ${batch.length} file${batch.length > 1 ? 's' : ''}`
        );
      } catch (e) {
        if (e instanceof FeatureLockedError) {
          openPaywall({ plan: e.requiredPlan, reason: e.message, scope: 'labels' });
          setStage('drop');
          return;
        }
        setError(e instanceof Error ? e.message : String(e));
        setStage('error');
      }
    },
    [options, toast, license.plan, normalizeOptions, openPaywall]
  );

  const onDrop = useCallback(
    (e: DragEvent) => {
      e.preventDefault();
      setDragOver(false);
      if (stage === 'parsing' || stage === 'exporting') return;
      void beginParse(Array.from(e.dataTransfer.files));
    },
    [beginParse, stage]
  );

  const trySampleLabels = useCallback(async () => {
    try {
      setStage('parsing');
      setProgress({ done: 0, total: 1, stage: 'Loading sample labels…' });
      let blob: Blob;
      try {
        const res = await fetch('/samples/sample_labels_meesho.pdf');
        if (!res.ok) throw new Error('sample fetch status: ' + res.status);
        blob = await res.blob();
      } catch {
        // In-memory fallback if samples/ is not reachable over HTTP
        const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib');
        const doc = await PDFDocument.create();
        const font = await doc.embedFont(StandardFonts.HelveticaBold);
        const page = doc.addPage([595.28, 841.89]);
        page.drawText('Meesho Shipping Label', {
          x: 50,
          y: 780,
          size: 14,
          font,
          color: rgb(0, 0, 0)
        });
        page.drawText('AWB: 5894372819', { x: 50, y: 750, size: 12, font, color: rgb(0, 0, 0) });
        page.drawText('Order ID: 6283749213', {
          x: 50,
          y: 730,
          size: 11,
          font,
          color: rgb(0, 0, 0)
        });
        page.drawText('SKU: MSH-KRT-BLU-XL', {
          x: 50,
          y: 710,
          size: 11,
          font,
          color: rgb(0, 0, 0)
        });
        page.drawText('Qty: 1', { x: 50, y: 690, size: 11, font, color: rgb(0, 0, 0) });
        page.drawText('Valmo Courier', { x: 50, y: 670, size: 11, font, color: rgb(0, 0, 0) });
        page.drawText('Rs. 899.00', { x: 50, y: 650, size: 11, font, color: rgb(0, 0, 0) });
        const bytes = await doc.save();
        blob = new Blob([bytes as BlobPart], { type: 'application/pdf' });
      }
      const sampleFile = new File([blob], 'sample_labels_meesho.pdf', {
        type: 'application/pdf'
      });
      await beginParse([sampleFile]);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load sample label PDF');
      setStage('error');
    }
  }, [beginParse]);

  const handleReportPdf = useCallback(() => {
    const meta = {
      reportType: `${BRAND.name} Zero-Row PDF Diagnostics`,
      timestamp: new Date().toISOString(),
      fileCount: files.length,
      files: files.map((f) => ({
        name: f.name,
        sizeBytes: f.size,
        type: f.type || 'application/pdf',
        lastModified: f.lastModified
      })),
      browser: typeof navigator !== 'undefined' ? navigator.userAgent : 'Unknown',
      platform: typeof navigator !== 'undefined' ? navigator.platform : 'Unknown',
      note: 'Zero shipping labels extracted. No customer or order data included.'
    };
    const reportText = JSON.stringify(meta, null, 2);
    if (!navigator.clipboard?.writeText) {
      toast.warn('Unable to auto-copy', 'Please try again in a secure browser tab.');
      return;
    }
    void navigator.clipboard
      .writeText(reportText)
      .then(() => {
        toast.success(
          'Diagnostic info copied to clipboard',
          'Only non-sensitive file names and sizes were copied. No customer or order data included.'
        );
      })
      .catch(() => {
        toast.warn('Unable to auto-copy', 'Clipboard permission was blocked by the browser.');
      });
  }, [files, toast]);

  const displayLabels = useMemo(() => {
    let list = labels.map((l) => ({
      ...l,
      courier: (options.valmoPlusAsValmo && l.courier === 'ValmoPlus'
        ? 'Valmo'
        : l.courier) as CourierPartner
    }));
    if (search.trim()) {
      const q = search.trim().toUpperCase();
      list = list.filter((l) =>
        [l.awb, l.orderId, l.sku, l.courier, l.marketplace].some((v) => v.toUpperCase().includes(q))
      );
    }
    const dir = sortDir;
    list.sort((a, b) => {
      switch (sortKey) {
        case 'sku':
          return a.sku.localeCompare(b.sku) * dir;
        case 'qty':
          return (a.qty - b.qty) * dir;
        case 'awb':
          return a.awb.localeCompare(b.awb) * dir;
        default:
          return (a.courier + a.sku).localeCompare(b.courier + b.sku) * dir;
      }
    });
    return list;
  }, [labels, options.valmoPlusAsValmo, search, sortKey, sortDir]);

  const courierCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const l of displayLabels) map.set(l.courier, (map.get(l.courier) ?? 0) + 1);
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [displayLabels]);

  const multiQtyCount = useMemo(() => labels.filter((l) => l.qty > 1).length, [labels]);
  const duplicateAwbs = useMemo(
    () => (canUseProPack ? findDuplicateAwbs(labels) : []),
    [labels, canUseProPack]
  );

  const handleDirectPrint = useCallback(() => {
    if (!doneInfo) return;
    try {
      const blob = new Blob([doneInfo.bytes as BlobPart], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const iframe = document.createElement('iframe');
      iframe.style.position = 'fixed';
      iframe.style.width = '0';
      iframe.style.height = '0';
      iframe.style.border = '0';
      iframe.src = url;
      let cleaned = false;
      const cleanup = () => {
        if (cleaned) return;
        cleaned = true;
        URL.revokeObjectURL(url);
        iframe.remove();
      };
      const fallbackTimer = setTimeout(cleanup, 60_000);
      iframe.onload = () => {
        try {
          iframe.contentWindow?.focus();
          iframe.contentWindow?.print();
        } catch {
          downloadBlob(blob, doneInfo.fileName);
        }
        clearTimeout(fallbackTimer);
        setTimeout(cleanup, 60_000);
      };
      document.body.appendChild(iframe);
    } catch {
      downloadBlob(
        new Blob([doneInfo.bytes as BlobPart], { type: 'application/pdf' }),
        doneInfo.fileName
      );
    }
  }, [doneInfo]);

  async function runExport() {
    if (labels.length === 0) return;
    const quota = await checkLabelQuota(labels.length);
    if (!quota.allowed) {
      toast.error(
        'Daily free label limit reached',
        FREE_LABELS_PER_DAY !== null
          ? `${FREE_LABELS_PER_DAY} labels/day on Free. Upgrade for unlimited cropping.`
          : 'Upgrade to unlock Pro Pack cropping options.'
      );
      openPaywall({ scope: 'labels', reason: 'Unlock SmartLabel Pro Pack options' });
      return;
    }
    setStage('exporting');
    setProgress({ done: 0, total: files.length, stage: 'Re-reading PDFs…' });
    try {
      const isFree = license.plan === 'free';
      const effectiveOpts = normalizeOptions(options);
      const result = await processLabelFiles(
        files,
        { ...effectiveOpts, isFree },
        (done, total, stageText) => setProgress({ done, total, stage: stageText })
      );
      downloadBlob(
        new Blob([result.pdfBytes as BlobPart], { type: 'application/pdf' }),
        result.fileName
      );
      await addLabelsCropped(result.labels.length);
      await saveLabelBatch(
        result.labels,
        files.map((f) => f.name),
        effectiveOpts.preset,
        effectiveOpts.valmoPlusAsValmo
      );
      setDoneInfo({
        count: result.labels.length,
        fileName: result.fileName,
        bytes: result.pdfBytes
      });
      setStage('done');
      void trackFirstLabelExport();
      toast.success('Cropped PDF downloaded', `${result.labels.length} labels loaded into memory.`);
    } catch (e) {
      if (e instanceof FeatureLockedError) {
        openPaywall({ plan: e.requiredPlan, reason: e.message, scope: 'labels' });
        setStage('review');
        return;
      }
      setError(e instanceof Error ? e.message : String(e));
      setStage('error');
    }
  }

  function reset() {
    setStage('drop');
    setFiles([]);
    setLabels([]);
    setDoneInfo(null);
    setError('');
    setSearch('');
  }

  const sortButton = (key: typeof sortKey, label: string) => (
    <button
      type="button"
      onClick={() => {
        if (sortKey === key) setSortDir((d) => (d === 1 ? -1 : 1));
        else {
          setSortKey(key);
          setSortDir(1);
        }
      }}
      className={cn(
        'inline-flex items-center gap-1 text-[11px] font-semibold tracking-normal transition-colors',
        sortKey === key ? 'text-proof-300' : 'text-slate-500 hover:text-slate-300'
      )}
    >
      {label}
      {sortKey === key && <span className="font-mono">{sortDir === 1 ? '↑' : '↓'}</span>}
    </button>
  );

  return (
    <div className="space-y-6">
      <PageHeader
        icon={ScanBarcode}
        kicker="MODULE A"
        title="SmartLabel SKU+ Studio"
        subtitle="Vector PDF label cropper, SKU stamper & courier sorter"
        actions={
          <>
            {memoryCount !== undefined && memoryCount > 0 && (
              <Badge tone="proof">{memoryCount} AWBs in memory</Badge>
            )}
            <Badge tone="outline">
              Today {usage?.labelsCropped ?? 0}
              {license.plan === 'free' && FREE_LABELS_PER_DAY !== null
                ? `/${FREE_LABELS_PER_DAY}`
                : ' · unlimited'}
            </Badge>
          </>
        }
      />

      {/* ── Drop / parse stages ──────────────────────────────────── */}
      {(stage === 'drop' || stage === 'parsing' || stage === 'error') && (
        <Card
          className={cn(
            'relative overflow-hidden transition-colors',
            dragOver && 'border-proof-500/60'
          )}
        >
          <div className="grid-bg absolute inset-0 opacity-40" />
          <div
            role="region"
            aria-label="Shipping label drop zone"
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={onDrop}
            className="relative flex flex-col items-center justify-center px-6 py-16 text-center"
          >
            {stage === 'parsing' ? (
              <>
                <div className="relative flex h-16 w-16 items-center justify-center">
                  <span className="absolute inset-0 animate-ping-slow rounded-full border border-proof-500/40" />
                  <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-proof-500/30 bg-proof-500/10">
                    <Spinner className="h-6 w-6" />
                  </div>
                </div>
                <div className="mt-5 font-display text-lg font-bold text-white">
                  Parsing labels…
                </div>
                <div className="mt-1 font-mono text-xs text-slate-400">{progress.stage}</div>
                <div className="mt-5 w-full max-w-sm">
                  <ProgressBar
                    value={progress.total ? progress.done : 0}
                    max={Math.max(1, progress.total)}
                  />
                </div>
              </>
            ) : stage === 'error' ? (
              <ErrorState
                title="Could not parse these PDFs"
                message={error || 'An error occurred while reading the PDF documents.'}
                onRetry={reset}
                retryLabel="Try another batch"
              />
            ) : (
              <>
                <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-dashed border-proof-500/40 bg-proof-500/8 text-proof-300">
                  <Upload className="h-7 w-7" aria-hidden="true" />
                </div>
                <div className="mt-5 font-display text-xl font-bold text-white">
                  {t('labels.dropTitle')}
                </div>
                <div className="mt-1.5 max-w-md text-sm text-slate-400">
                  Accepts PDF files (.pdf) from Meesho, Flipkart, Amazon India, Myntra, and AJIO. We
                  extract AWB, Order ID, SKU, Size, Qty &amp; courier — then crop losslessly to
                  thermal size.
                </div>
                <div className="mt-4 flex flex-wrap items-center justify-center gap-2 text-xs text-slate-500">
                  <Badge tone="proof">PDF FORMAT ONLY</Badge>
                  <Badge tone="outline">up to 15 files</Badge>
                  <Badge tone="outline">Offline &amp; private</Badge>
                </div>
                <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                  <Button
                    variant="primary"
                    size="md"
                    icon={Upload}
                    onClick={(e) => {
                      e.stopPropagation();
                      inputRef.current?.click();
                    }}
                  >
                    {t('labels.selectPdfs')}
                  </Button>
                  <Button
                    variant="secondary"
                    size="md"
                    icon={FileText}
                    onClick={(e) => {
                      e.stopPropagation();
                      void trySampleLabels();
                    }}
                  >
                    {t('labels.trySamples')}
                  </Button>
                </div>
              </>
            )}
            <input
              ref={inputRef}
              type="file"
              aria-label="Upload shipping label PDF files"
              accept="application/pdf,.pdf"
              multiple
              className="hidden"
              onChange={(e) => {
                void beginParse(Array.from(e.target.files ?? []));
                e.target.value = '';
              }}
            />
          </div>
        </Card>
      )}

      {/* ── Review stage ─────────────────────────────────────────── */}
      {stage === 'review' && labels.length === 0 && (
        <Card className="p-8">
          <EmptyState
            icon={FileText}
            title="No shipping labels detected in this PDF"
            description="Our offline parser could not extract any recognizable AWB, order ID, or SKU data from the uploaded file(s). This usually happens due to one of the following reasons:"
            primaryAction={{
              label: 'Report this PDF',
              icon: FileText,
              onClick: handleReportPdf
            }}
            secondaryLink={{
              label: 'Try another PDF batch',
              onClick: reset
            }}
          >
            <div className="mt-4 rounded-xl border border-line bg-ink-900/60 p-4 text-left text-xs text-slate-300">
              <div className="font-semibold text-white">Likely causes:</div>
              <ul className="mt-2 list-disc space-y-1.5 pl-4 text-slate-400">
                <li>
                  <strong className="text-slate-200">Scanned image PDF:</strong> The PDF contains
                  photos or scanned bitmap images instead of digital vector text layers.
                </li>
                <li>
                  <strong className="text-slate-200">Unsupported marketplace layout:</strong> The
                  label uses a custom, non-standard, or newly updated courier layout.
                </li>
                <li>
                  <strong className="text-slate-200">Protected PDF:</strong> The PDF text is
                  encrypted or restricted from extraction.
                </li>
              </ul>
              <div className="mt-3 text-[11px] text-slate-500">
                Clicking &quot;Report this PDF&quot; copies only nonsensitive file metadata
                (filename, byte size) to your clipboard for debugging. No buyer or seller personal
                information is ever extracted or shared.
              </div>
            </div>
          </EmptyState>
        </Card>
      )}

      {stage === 'review' && labels.length > 0 && (
        <div className="space-y-5">
          {duplicateAwbs.length > 0 && (
            <div
              className="glass-soft flex flex-wrap items-center gap-2.5 border-warn-500/40 bg-warn-500/10 px-4 py-3 text-xs text-warn-200"
              data-testid="duplicate-awb-warning"
            >
              <AlertTriangle className="h-4 w-4 shrink-0 text-warn-400" />
              <span>
                <strong>
                  {t('smartLabel.duplicates.title', { count: String(duplicateAwbs.length) })}
                </strong>{' '}
                {duplicateAwbs
                  .slice(0, 5)
                  .map((d) => `${d.awb} (${d.count}x)`)
                  .join(', ')}
                {duplicateAwbs.length > 5 ? '…' : ''} — {t('smartLabel.duplicates.hint')}
              </span>
            </div>
          )}
          <Stagger className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { label: 'Labels found', value: labels.length, icon: Layers },
              { label: 'Couriers', value: courierCounts.length, icon: Crop },
              { label: 'Multi-qty parcels', value: multiQtyCount, icon: ListChecks },
              { label: 'PDFs', value: files.length, icon: FileText }
            ].map((s) => (
              <StaggerItem key={s.label}>
                <Card className="flex items-center gap-3 p-4">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-proof-500/25 bg-proof-500/10 text-proof-300">
                    <s.icon className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="font-display text-xl font-bold text-white mono-tabular">
                      {s.value}
                    </div>
                    <div className="text-[11px] tracking-normal text-slate-500">
                      {s.label}
                    </div>
                  </div>
                </Card>
              </StaggerItem>
            ))}
          </Stagger>

          <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
            {/* Options */}
            <Card className="space-y-5 p-5 xl:col-span-1">
              <div className="font-display text-base font-bold text-white">
                Crop &amp; stamp options
              </div>
              <div className="grid grid-cols-3 gap-2">
                {PRESETS.map((p) => (
                  <button
                    key={p.value}
                    type="button"
                    onClick={() => setOptions((o) => ({ ...o, preset: p.value }))}
                    className={cn(
                      'flex flex-col items-center gap-2 rounded-xl border p-3 transition-colors',
                      options.preset === p.value
                        ? 'border-proof-500/60 bg-proof-500/10 shadow-[0_10px_28px_-16px_color-mix(in_srgb,var(--cp-accentsolid)_45%,transparent)]'
                        : 'border-line bg-ink-850/60 hover:border-line-bright'
                    )}
                  >
                    {p.art}
                    <div className="text-center">
                      <div className="text-xs font-semibold text-white">{p.title}</div>
                      <div className="mt-0.5 text-[11px] leading-tight text-slate-500">{p.sub}</div>
                    </div>
                  </button>
                ))}
              </div>
              <div className="space-y-3.5 border-t border-line pt-4">
                <Toggle
                  checked={options.stampSku}
                  onChange={(v) => setOptions((o) => ({ ...o, stampSku: v }))}
                  label="Stamp SKU strip"
                  hint="Bold 11pt SKU · Size · Qty · date on every label"
                />
                <Toggle
                  checked={options.multiQtyGuard}
                  onChange={(v) => setOptions((o) => ({ ...o, multiQtyGuard: v }))}
                  label="Multi-quantity guard"
                  hint="Red border + badge when Qty > 1"
                />
                <Toggle
                  checked={options.withManifest}
                  onChange={(v) => setOptions((o) => ({ ...o, withManifest: v }))}
                  label="Picklist manifest page"
                  hint={
                    license.plan === 'free'
                      ? `Courier handover summary with ${BRAND.name} verified seal`
                      : 'Clean white-label courier handover summary'
                  }
                />
                <Toggle
                  checked={options.valmoPlusAsValmo}
                  onChange={(v) => setOptions((o) => ({ ...o, valmoPlusAsValmo: v }))}
                  label="Treat ValmoPlus as Valmo"
                  hint="Group both under one courier handover"
                />

                {proPackEnabled && (
                  <div className="space-y-3 border-t border-line pt-3">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor="invoice-mode-select"
                          className="block text-xs font-semibold text-slate-200"
                        >
                          {t('smartLabel.invoiceMode.label')}
                        </label>
                        {!canUseProPack && (
                          <button
                            type="button"
                            onClick={openProPackPaywall}
                            className="inline-flex items-center gap-1 rounded-md border border-warn-500/40 bg-warn-500/10 px-1.5 py-0.5 text-[11px] font-semibold text-warn-300 hover:bg-warn-500/20"
                            data-testid="smartlabel-invoice-lock-badge"
                          >
                            <Lock className="h-2.5 w-2.5" aria-hidden="true" />
                            {t('tier.lockedBadge', { plan: PLAN_DISPLAY_NAMES.starter })}
                          </button>
                        )}
                      </div>
                      <select
                        id="invoice-mode-select"
                        value={canUseProPack ? (options.invoiceMode ?? 'remove') : 'remove'}
                        onChange={(e) => {
                          const nextMode = e.target.value as InvoiceMode;
                          if (nextMode !== 'remove' && !canUseProPack) {
                            openProPackPaywall();
                            return;
                          }
                          setOptions((o) => ({
                            ...o,
                            invoiceMode: nextMode
                          }));
                        }}
                        className="w-full rounded-lg border border-line bg-ink-900 px-2.5 py-2 text-xs text-slate-200 focus:border-proof-400 focus:outline-none"
                      >
                        <option value="remove">{t('smartLabel.invoiceMode.remove')}</option>
                        <option value="keep_after">
                          {t('smartLabel.invoiceMode.keepAfter')}
                          {!canUseProPack ? ` (${PLAN_DISPLAY_NAMES.starter})` : ''}
                        </option>
                        <option value="group_end">
                          {t('smartLabel.invoiceMode.groupEnd')}
                          {!canUseProPack ? ` (${PLAN_DISPLAY_NAMES.starter})` : ''}
                        </option>
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-200">
                          {t('smartLabel.customCrop.label')}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            if (!canUseProPack) {
                              openProPackPaywall();
                              return;
                            }
                            setOptions((o) => ({
                              ...o,
                              preset: o.preset === 'custom' ? '4x6' : 'custom'
                            }));
                          }}
                          className={cn(
                            'inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold transition-colors',
                            canUseProPack && options.preset === 'custom'
                              ? 'border-proof-400 bg-proof-500/20 text-proof-300'
                              : 'border-line bg-ink-850 text-slate-400 hover:text-slate-200'
                          )}
                          data-testid="smartlabel-custom-crop-btn"
                        >
                          {!canUseProPack && <Lock className="h-2.5 w-2.5" aria-hidden="true" />}
                          {canUseProPack && options.preset === 'custom'
                            ? t('common.active')
                            : t('smartLabel.customCrop.enable')}
                        </button>
                      </div>
                      {canUseProPack && options.preset === 'custom' && (
                        <div className="grid grid-cols-2 gap-2">
                          <label className="text-[11px] text-slate-400">
                            {t('smartLabel.customCrop.widthMm')}
                            <input
                              type="number"
                              min={50}
                              max={297}
                              value={options.customSizeMm?.widthMm ?? 76}
                              onChange={(e) =>
                                setOptions((o) => ({
                                  ...o,
                                  customSizeMm: {
                                    widthMm: Number(e.target.value) || 76,
                                    heightMm: o.customSizeMm?.heightMm ?? 102
                                  }
                                }))
                              }
                              className="mt-1 w-full rounded-lg border border-line bg-ink-900 px-2 py-1 text-xs text-slate-100"
                            />
                          </label>
                          <label className="text-[11px] text-slate-400">
                            {t('smartLabel.customCrop.heightMm')}
                            <input
                              type="number"
                              min={50}
                              max={420}
                              value={options.customSizeMm?.heightMm ?? 102}
                              onChange={(e) =>
                                setOptions((o) => ({
                                  ...o,
                                  customSizeMm: {
                                    widthMm: o.customSizeMm?.widthMm ?? 76,
                                    heightMm: Number(e.target.value) || 102
                                  }
                                }))
                              }
                              className="mt-1 w-full rounded-lg border border-line bg-ink-900 px-2 py-1 text-xs text-slate-100"
                            />
                          </label>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
              <Button
                variant="primary"
                size="lg"
                icon={FileDown}
                className="w-full"
                onClick={() => void runExport()}
              >
                Crop &amp; export {labels.length} labels
              </Button>
              {custodyEnabled && (
                <Button
                  variant="secondary"
                  size="sm"
                  icon={FileText}
                  className="w-full"
                  onClick={() => {
                  void assertPlanFeature('handoverCustodyPdf', {
                    onLocked: (err) => openPaywall({ plan: err.requiredPlan, reason: err.message })
                  })
                    .then(() => setCustodyOpen(true))
                    .catch(() => undefined);
                }}
                  data-testid="open-custody-modal-btn"
                >
                  {t('custody.openButton')}
                </Button>
              )}
              <button
                type="button"
                onClick={reset}
                className="w-full text-center text-xs text-slate-500 transition-colors hover:text-slate-300"
              >
                Start over with different PDFs
              </button>
            </Card>

            {/* Table */}
            <Card className="overflow-hidden xl:col-span-2">
              <div className="flex flex-wrap items-center gap-3 border-b border-line p-4">
                <div className="glass-soft flex min-w-0 flex-1 items-center gap-2 px-3 py-2">
                  <Search className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    aria-label="Filter labels"
                    placeholder="Filter AWB / Order / SKU / courier…"
                    className="min-w-0 flex-1 bg-transparent font-mono text-xs text-slate-200 placeholder:text-slate-600 focus:outline-none"
                  />
                  {search && (
                    <button
                      type="button"
                      onClick={() => setSearch('')}
                      className="text-slate-500 hover:text-slate-300"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {courierCounts.slice(0, 4).map(([courier, count]) => (
                    <Badge
                      key={courier}
                      tone={COURIER_TONE[courier as CourierPartner] ?? 'neutral'}
                    >
                      {courier} · {count}
                    </Badge>
                  ))}
                </div>
              </div>
              <div className="max-h-[26rem] overflow-auto">
                <table className="w-full min-w-[560px] text-left text-sm">
                  <thead className="sticky top-0 z-10 bg-ink-900/95 backdrop-blur">
                    <tr className="border-b border-line text-slate-500">
                      <th className="px-4 py-2.5">{sortButton('awb', 'AWB')}</th>
                      <th className="px-4 py-2.5">Order</th>
                      <th className="px-4 py-2.5">{sortButton('sku', 'SKU')}</th>
                      <th className="px-4 py-2.5">Size</th>
                      <th className="px-4 py-2.5">{sortButton('qty', 'Qty')}</th>
                      <th className="px-4 py-2.5">{sortButton('courier', 'Courier')}</th>
                      <th className="px-4 py-2.5 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line/60">
                    {displayLabels.map((l, i) => (
                      <tr key={`${l.awb}-${i}`} className="transition-colors hover:bg-ink-850/60">
                        <td className="px-4 py-2.5 font-mono text-[13px] font-semibold text-white">
                          {l.awb}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-[11px] text-slate-400">
                          {truncate(l.orderId, 14)}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-[11px] text-proof-300">
                          {l.sku}
                        </td>
                        <td className="px-4 py-2.5 text-xs text-slate-400">{l.size || '—'}</td>
                        <td className="px-4 py-2.5">
                          {l.qty > 1 ? (
                            <Badge tone="warn">×{l.qty}</Badge>
                          ) : (
                            <span className="font-mono text-xs text-slate-400">1</span>
                          )}
                        </td>
                        <td className="px-4 py-2.5">
                          <Badge tone={COURIER_TONE[l.courier] ?? 'neutral'}>{l.courier}</Badge>
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono text-xs text-slate-300">
                          {formatRupees(l.invoiceTotal)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {displayLabels.length === 0 && (
                  <EmptyState
                    icon={Search}
                    title="No labels match your filter"
                    description={`No shipping labels match "${search}". Try searching by AWB, order ID, SKU, or courier name.`}
                    primaryAction={{
                      label: 'Clear search filter',
                      onClick: () => setSearch('')
                    }}
                    className="py-10"
                  />
                )}
              </div>
            </Card>
          </div>
        </div>
      )}

      {/* ── Exporting ────────────────────────────────────────────── */}
      {stage === 'exporting' && (
        <Card className="flex flex-col items-center px-6 py-16 text-center">
          <div className="relative flex h-16 w-16 items-center justify-center">
            <span className="absolute inset-0 animate-ping-slow rounded-full border border-proof-500/40" />
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-proof-500/30 bg-proof-500/10">
              <Spinner className="h-6 w-6" />
            </div>
          </div>
          <div className="mt-5 font-display text-lg font-bold text-white">
            Cropping, stamping &amp; sorting…
          </div>
          <div className="mt-1 font-mono text-xs text-slate-400">{progress.stage}</div>
          <div className="mt-5 w-full max-w-sm">
            <ProgressBar value={progress.done} max={Math.max(1, progress.total)} />
          </div>
          <div className="mt-4 text-xs text-slate-500">
            Vector output — barcode stays laser-sharp on thermal printers.
          </div>
        </Card>
      )}

      {/* ── Done + upsell ────────────────────────────────────────── */}
      {stage === 'done' && doneInfo && (
        <Card glow className="relative overflow-hidden">
          <div className="flex flex-col items-center px-6 py-12 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-proof-500/40 bg-proof-500/12 text-proof-300">
              <CheckCircle2 className="h-8 w-8" />
            </div>
            <div className="mt-5 font-display text-2xl font-bold text-white">
              {doneInfo.count} Labels Cropped &amp; Loaded into Memory!
            </div>
            <div className="mt-2 font-mono text-xs text-slate-400">
              {doneInfo.fileName} · downloaded
            </div>
            <div className="mt-1 text-sm text-slate-400">
              Every AWB is now indexed in IndexedDB — the Recorder will auto-match SKU, Order ID and
              courier the instant you scan.
            </div>
            <Button
              variant="primary"
              size="xl"
              icon={Video}
              iconRight={ArrowRight}
              className="mt-7 w-full sm:w-auto"
              onClick={() => navigateTo('recorder')}
            >
              Open the AWB Recorder
            </Button>
            <div className="mt-2 text-sm text-slate-400">
              It will auto-match these {doneInfo.count} AWBs during packing.
            </div>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
              {proPackEnabled && (
                <Button
                  variant="secondary"
                  size="sm"
                  icon={Printer}
                  onClick={handleDirectPrint}
                  data-testid="smartlabel-direct-print-btn"
                >
                  {t('smartLabel.directPrint')}
                </Button>
              )}
              <Button
                variant="secondary"
                size="sm"
                icon={FileDown}
                onClick={() =>
                  downloadBlob(
                    new Blob([doneInfo.bytes as BlobPart], { type: 'application/pdf' }),
                    doneInfo.fileName
                  )
                }
              >
                Download PDF again
              </Button>
              <Button variant="ghost" size="sm" icon={RefreshCw} onClick={reset}>
                Start a new batch
              </Button>
            </div>
            <div className="mt-6 flex items-center gap-1.5 text-[11px] text-slate-600">
              Next: scan the first parcel barcode in the Recorder. <Kbd>Enter</Kbd> confirms manual
              entry.
            </div>
          </div>
        </Card>
      )}
      <HandoverCustodyModal
        open={custodyOpen}
        onClose={() => setCustodyOpen(false)}
        labels={labels}
      />
    </div>
  );
}

export default SmartLabelWorkbench;
