/* Zero-dependency Code 128B SVG Barcode Generator & Packing Command Catalog.
 * Used for printable laminated Packing Station Command Sheets so packers can
 * switch modes, stop/save, or flag bad returns purely by scanning a barcode —
 * zero mouse or keyboard interaction required.
 */

// Standard ISO/IEC 15417 Code 128 bar/space width patterns (index 0..106).
// Each string has 6 digits (bar, space, bar, space, bar, space); index 106 (Stop) has 7 digits.
const CODE128_PATTERNS: readonly string[] = [
  '212222', '222122', '222221', '121223', '121322', '131222', '122213', '122312', '132212', '221213',
  '221312', '231212', '112232', '122132', '122231', '113222', '123122', '123221', '223211', '221132',
  '221231', '213212', '223112', '312131', '311222', '321122', '321221', '312212', '322112', '322211',
  '212123', '212321', '232121', '111323', '131123', '131321', '112313', '132113', '132311', '211313',
  '231113', '231311', '112133', '112331', '132131', '113123', '113321', '133121', '313121', '211331',
  '231131', '213113', '213311', '213131', '311123', '311321', '331121', '312113', '312311', '332111',
  '314111', '221411', '431111', '111224', '111422', '121124', '121421', '141122', '141221', '112214',
  '112412', '122114', '122411', '142112', '142211', '241211', '221114', '413111', '241112', '134111',
  '111242', '121142', '121241', '114212', '124112', '124211', '411212', '421112', '421211', '212141',
  '214121', '412121', '111143', '111341', '131141', '114113', '114311', '411113', '411311', '113141',
  '114131', '311141', '411131', '211412', '211214', '211232', '2331112'
];

export type CommandBarcodeAction =
  | 'DISPATCH_MODE'
  | 'RETURN_MODE'
  | 'STOP_AND_SAVE'
  | 'FLAG_DAMAGED'
  | 'FLAG_EMPTY'
  | 'FLAG_WRONG'
  | 'FLAG_USED'
  | 'RETAKE';

export interface CommandBarcodeDefinition {
  code: string;
  action: CommandBarcodeAction;
  labelKey: string;
  hintKey: string;
  tone: 'proof' | 'info' | 'warn' | 'danger' | 'neutral';
}

export const COMMAND_BARCODES: readonly CommandBarcodeDefinition[] = [
  {
    code: 'CMD:DISPATCH',
    action: 'DISPATCH_MODE',
    labelKey: 'commands.dispatch.label',
    hintKey: 'commands.dispatch.hint',
    tone: 'proof'
  },
  {
    code: 'CMD:RETURN',
    action: 'RETURN_MODE',
    labelKey: 'commands.return.label',
    hintKey: 'commands.return.hint',
    tone: 'info'
  },
  {
    code: 'CMD:STOP',
    action: 'STOP_AND_SAVE',
    labelKey: 'commands.stop.label',
    hintKey: 'commands.stop.hint',
    tone: 'neutral'
  },
  {
    code: 'CMD:FLAG:DAMAGED',
    action: 'FLAG_DAMAGED',
    labelKey: 'commands.flagDamaged.label',
    hintKey: 'commands.flagDamaged.hint',
    tone: 'danger'
  },
  {
    code: 'CMD:FLAG:EMPTY',
    action: 'FLAG_EMPTY',
    labelKey: 'commands.flagEmpty.label',
    hintKey: 'commands.flagEmpty.hint',
    tone: 'danger'
  },
  {
    code: 'CMD:FLAG:WRONG',
    action: 'FLAG_WRONG',
    labelKey: 'commands.flagWrong.label',
    hintKey: 'commands.flagWrong.hint',
    tone: 'danger'
  },
  {
    code: 'CMD:FLAG:USED',
    action: 'FLAG_USED',
    labelKey: 'commands.flagUsed.label',
    hintKey: 'commands.flagUsed.hint',
    tone: 'warn'
  },
  {
    code: 'CMD:RETAKE',
    action: 'RETAKE',
    labelKey: 'commands.retake.label',
    hintKey: 'commands.retake.hint',
    tone: 'warn'
  }
];

/**
 * Matches a scanned barcode string against the command catalog (case-insensitive).
 * Returns null for ordinary parcel AWBs.
 */
export function parseCommandBarcode(rawCode: string): CommandBarcodeDefinition | null {
  const normalized = rawCode.trim().toUpperCase();
  if (!normalized.startsWith('CMD:')) return null;
  return COMMAND_BARCODES.find((c) => c.code === normalized) ?? null;
}

/**
 * Encodes printable ASCII text (32..126) into Code 128B module bar segments.
 */
export function encodeCode128Bars(
  text: string
): { bars: { x: number; width: number }[]; totalModules: number } {
  const START_B = 104;
  const STOP = 106;
  const values: number[] = [START_B];

  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code < 32 || code > 126) {
      throw new Error(`Unsupported character for Code 128B: ${text[i]}`);
    }
    values.push(code - 32);
  }

  let checksum = values[0];
  for (let i = 1; i < values.length; i++) {
    checksum += values[i] * i;
  }
  values.push(checksum % 103);
  values.push(STOP);

  const quietZone = 10;
  let x = quietZone;
  const bars: { x: number; width: number }[] = [];

  for (const val of values) {
    const pattern = CODE128_PATTERNS[val];
    for (let i = 0; i < pattern.length; i++) {
      const width = Number(pattern[i]);
      if (i % 2 === 0) {
        bars.push({ x, width });
      }
      x += width;
    }
  }

  return { bars, totalModules: x + quietZone };
}

/**
 * Renders a self-contained crisp black-on-white Code 128B SVG string.
 */
export function renderCode128Svg(text: string, height = 56): string {
  const { bars, totalModules } = encodeCode128Bars(text);
  const safeLabel = text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
  const rects = bars
    .map((b) => `<rect x="${b.x}" y="0" width="${b.width}" height="${height}" fill="#15130F"/>`)
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalModules} ${height}" width="100%" height="${height}" role="img" aria-label="${safeLabel}" shape-rendering="crispEdges"><rect width="${totalModules}" height="${height}" fill="#FFFFFF"/>${rects}</svg>`;
}
