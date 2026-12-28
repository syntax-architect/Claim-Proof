import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { Camera, Eraser, FileSignature, FileDown } from 'lucide-react';
import { useI18n } from '../../lib/i18n';
import { downloadBlob } from '../../lib/utils';
import { istDateKey } from '../../lib/dateUtils';
import { generateHandoverCustodyPdf } from '../../services/handoverCustodyPdf';
import { Button, Modal, useToast } from '../ui';
import type { ExtractedLabel } from '../../types';

export interface HandoverCustodyModalProps {
  open: boolean;
  onClose: () => void;
  labels: ExtractedLabel[];
}

export function HandoverCustodyModal({ open, onClose, labels }: HandoverCustodyModalProps) {
  const { t } = useI18n();
  const toast = useToast();

  const couriers = useMemo(
    () => Array.from(new Set(labels.map((l) => l.courier))).sort(),
    [labels]
  );
  const [courier, setCourier] = useState<string>(couriers[0] || 'All');

  useEffect(() => {
    if (!open) return;
    if (courier !== 'All' && !couriers.includes(courier as ExtractedLabel['courier'])) {
      setCourier(couriers[0] || 'All');
    }
  }, [open, couriers, courier]);
  const [agentName, setAgentName] = useState('');
  const [agentPhone, setAgentPhone] = useState('');
  const [agentIdCode, setAgentIdCode] = useState('');
  const [notes, setNotes] = useState('');
  const [hasSig, setHasSig] = useState(false);
  const [photoBytes, setPhotoBytes] = useState<Uint8Array | null>(null);
  const [photoName, setPhotoName] = useState('');
  const [busy, setBusy] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawingRef = useRef(false);

  const startDraw = (e: PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const rect = canvas.getBoundingClientRect();
    ctx.strokeStyle = '#15130F';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(e.clientX - rect.left, e.clientY - rect.top);
    drawingRef.current = true;
    setHasSig(true);
  };

  const moveDraw = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const rect = canvas.getBoundingClientRect();
    ctx.lineTo(e.clientX - rect.left, e.clientY - rect.top);
    ctx.stroke();
  };

  const endDraw = () => {
    drawingRef.current = false;
  };

  const clearSignature = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx?.clearRect(0, 0, canvas.width, canvas.height);
    setHasSig(false);
  };

  const handlePhotoUpload = async (file: File) => {
    try {
      const ab = await file.arrayBuffer();
      setPhotoBytes(new Uint8Array(ab));
      setPhotoName(file.name);
    } catch {
      toast.error(t('custody.error.photoFailed'));
    }
  };

  const handleGenerate = async () => {
    const filtered =
      courier === 'All' ? labels : labels.filter((l) => l.courier === courier);
    if (filtered.length === 0) {
      toast.warn(t('custody.error.noLabels'));
      return;
    }

    setBusy(true);
    try {
      let signaturePng: Uint8Array | null = null;
      if (hasSig && canvasRef.current) {
        const blob = await new Promise<Blob | null>((resolve) =>
          canvasRef.current?.toBlob(resolve, 'image/png')
        );
        if (blob) {
          signaturePng = new Uint8Array(await blob.arrayBuffer());
        }
      }

      const bytes = await generateHandoverCustodyPdf({
        courier: courier === 'All' ? 'All Couriers' : courier,
        agentName: agentName.trim(),
        agentPhone: agentPhone.trim(),
        agentIdCode: agentIdCode.trim(),
        labels: filtered,
        signaturePng,
        agentPhotoPng: photoBytes,
        notes
      });

      const fileName = `Handover_Custody_${courier.replace(/\s+/g, '_')}_${istDateKey()}.pdf`;
      downloadBlob(new Blob([bytes as BlobPart], { type: 'application/pdf' }), fileName);
      toast.success(t('custody.status.generated'), fileName);
      onClose();
    } catch (err) {
      toast.error(
        t('custody.error.generateFailed'),
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('custody.title')}
      subtitle={t('custody.subtitle')}
      icon={FileSignature}
      width="lg"
      footer={
        <div className="flex w-full items-center justify-end gap-2">
          <Button variant="secondary" size="sm" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button
            variant="primary"
            size="sm"
            icon={FileDown}
            disabled={busy}
            onClick={() => void handleGenerate()}
            data-testid="custody-generate-btn"
          >
            {busy ? t('common.loading') : t('custody.generateButton')}
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="space-y-1 text-xs text-slate-300">
            <span className="font-semibold">{t('custody.courier')}</span>
            <select
              value={courier}
              onChange={(e) => setCourier(e.target.value)}
              className="w-full rounded-lg border border-line bg-ink-900 px-3 py-2 text-xs text-slate-100"
            >
              <option value="All">All Couriers ({labels.length})</option>
              {couriers.map((c) => (
                <option key={c} value={c}>
                  {c} ({labels.filter((l) => l.courier === c).length})
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1 text-xs text-slate-300">
            <span className="font-semibold">{t('custody.agentName')}</span>
            <input
              type="text"
              value={agentName}
              onChange={(e) => setAgentName(e.target.value)}
              placeholder="e.g. Rajesh Kumar"
              className="w-full rounded-lg border border-line bg-ink-900 px-3 py-2 text-xs text-slate-100"
            />
          </label>
          <label className="space-y-1 text-xs text-slate-300">
            <span className="font-semibold">{t('custody.agentPhone')}</span>
            <input
              type="tel"
              value={agentPhone}
              onChange={(e) => setAgentPhone(e.target.value)}
              placeholder="10-digit mobile"
              className="w-full rounded-lg border border-line bg-ink-900 px-3 py-2 text-xs text-slate-100"
            />
          </label>
          <label className="space-y-1 text-xs text-slate-300">
            <span className="font-semibold">{t('custody.agentId')}</span>
            <input
              type="text"
              value={agentIdCode}
              onChange={(e) => setAgentIdCode(e.target.value)}
              placeholder="Courier badge / ID"
              className="w-full rounded-lg border border-line bg-ink-900 px-3 py-2 text-xs text-slate-100"
            />
          </label>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs text-slate-300">
            <span className="font-semibold">{t('custody.signatureLabel')}</span>
            <button
              type="button"
              onClick={clearSignature}
              className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-slate-200"
            >
              <Eraser className="h-3.5 w-3.5" />
              {t('common.clear')}
            </button>
          </div>
          <canvas
            ref={canvasRef}
            width={520}
            height={120}
            onPointerDown={startDraw}
            onPointerMove={moveDraw}
            onPointerUp={endDraw}
            onPointerLeave={endDraw}
            className="w-full touch-none rounded-xl border border-line bg-white"
            data-testid="custody-signature-pad"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="cursor-pointer rounded-xl border border-line bg-ink-850 px-3 py-2 text-xs font-medium text-slate-200 hover:border-proof-400/50">
            <span className="inline-flex items-center gap-2">
              <Camera className="h-4 w-4 text-proof-400" />
              {photoName || t('custody.photoButton')}
            </span>
            <input
              type="file"
              accept="image/png"
              className="sr-only"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handlePhotoUpload(f);
              }}
            />
          </label>

          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={t('custody.notesPlaceholder')}
            className="flex-1 min-w-[200px] rounded-lg border border-line bg-ink-900 px-3 py-2 text-xs text-slate-100"
          />
        </div>
      </div>
    </Modal>
  );
}
