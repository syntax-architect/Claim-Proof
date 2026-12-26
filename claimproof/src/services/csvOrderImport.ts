/* SABOOT Suite — D2C / Shopify / WooCommerce / Shiprocket CSV Order Importer.
 * Lets non-marketplace and D2C sellers load orders straight into local IndexedDB
 * memory so the AWB Recorder auto-matches barcodes without marketplace PDFs.
 */

import { parseCsvRows } from './settlementReconciliation';
import type { CourierPartner, Marketplace, StoredOrder } from '../types';

export interface CsvOrderImportResult {
  orders: StoredOrder[];
  skippedCount: number;
  warnings: string[];
}

function findHeader(headers: string[], candidates: string[]): number {
  const norm = headers.map((h) => h.toLowerCase().replace(/[^a-z0-9]/g, ''));
  for (const cand of candidates) {
    const idx = norm.findIndex((h) => h === cand || h.includes(cand));
    if (idx !== -1) return idx;
  }
  return -1;
}

function normalizeCourier(raw: string): CourierPartner {
  const s = raw.toLowerCase();
  if (s.includes('valmoplus')) return 'ValmoPlus';
  if (s.includes('valmo')) return 'Valmo';
  if (s.includes('delhivery')) return 'Delhivery';
  if (s.includes('shadowfax')) return 'Shadowfax';
  if (s.includes('xpress')) return 'Xpressbees';
  if (s.includes('ecom')) return 'Ecom Express';
  if (s.includes('dtdc')) return 'DTDC';
  if (s.includes('ekart')) return 'Ekart';
  return 'Unknown';
}

function normalizeMarketplace(raw: string): Marketplace {
  const s = raw.toLowerCase();
  if (s.includes('meesho')) return 'Meesho';
  if (s.includes('flipkart')) return 'Flipkart';
  if (s.includes('amazon')) return 'Amazon';
  if (s.includes('myntra')) return 'Myntra';
  if (s.includes('ajio')) return 'AJIO';
  if (s.includes('snapdeal')) return 'Snapdeal';
  if (s.includes('glowroad')) return 'GlowRoad';
  return 'Unknown';
}

export function parseD2cOrderCsv(
  csvText: string,
  sourceName = 'd2c_orders.csv',
  now: number = Date.now()
): CsvOrderImportResult {
  const rows = parseCsvRows(csvText);
  if (rows.length < 2) {
    return {
      orders: [],
      skippedCount: 0,
      warnings: ['CSV file has no order rows. Include a header row and at least one order.']
    };
  }

  const headers = rows[0];
  const awbIdx = findHeader(headers, ['awb', 'tracking', 'waybill', 'trackingnumber']);
  const orderIdx = findHeader(headers, ['orderid', 'ordername', 'name', 'orderno', 'order']);
  const skuIdx = findHeader(headers, ['lineitemsku', 'sku', 'productsku', 'itemcode']);
  const qtyIdx = findHeader(headers, ['lineitemquantity', 'qty', 'quantity', 'units']);
  const totalIdx = findHeader(headers, ['total', 'invoicetotal', 'ordertotal', 'amount', 'price']);
  const courierIdx = findHeader(headers, ['courier', 'carrier', 'shippingcompany', 'logistics']);
  const channelIdx = findHeader(headers, ['marketplace', 'channel', 'source']);

  if (awbIdx === -1 && orderIdx === -1) {
    return {
      orders: [],
      skippedCount: rows.length - 1,
      warnings: ['Could not find an AWB/Tracking or Order ID column in this CSV.']
    };
  }

  const batchId = `csv-${now}`;
  const orders: StoredOrder[] = [];
  const warnings: string[] = [];
  let skippedCount = 0;

  for (let i = 1; i < rows.length; i++) {
    const cols = rows[i];
    const awb = (awbIdx >= 0 ? cols[awbIdx] : '')?.trim().toUpperCase() || '';
    const orderId = (orderIdx >= 0 ? cols[orderIdx] : '')?.trim().toUpperCase() || '';
    const effectiveAwb = awb || orderId;
    if (!effectiveAwb) {
      skippedCount++;
      warnings.push(`Row ${i + 1}: missing both AWB and Order ID.`);
      continue;
    }

    const sku = (skuIdx >= 0 ? cols[skuIdx] : '')?.trim().toUpperCase() || 'D2C-ITEM';
    const qtyRaw = Number(qtyIdx >= 0 ? cols[qtyIdx] : 1);
    const qty = Number.isFinite(qtyRaw) && qtyRaw >= 1 ? Math.round(qtyRaw) : 1;
    const totalClean = (totalIdx >= 0 ? cols[totalIdx] : '')?.replace(/[₹,\s]/g, '').replace(/^rs\.?/i, '');
    const totalNum = totalClean ? Number(totalClean) : NaN;
    const invoiceTotal = Number.isFinite(totalNum) && totalNum >= 0 ? totalNum : null;

    orders.push({
      sourceFile: sourceName,
      page: i,
      marketplace: normalizeMarketplace(channelIdx >= 0 ? cols[channelIdx] : ''),
      awb: effectiveAwb,
      orderId: orderId || effectiveAwb,
      courier: normalizeCourier(courierIdx >= 0 ? cols[courierIdx] : ''),
      sku,
      size: '',
      color: '',
      qty,
      invoiceTotal,
      contentBox: { x: 0, y: 0, w: 0, h: 0 },
      batchId,
      createdAt: now
    });
  }

  return { orders, skippedCount, warnings };
}
