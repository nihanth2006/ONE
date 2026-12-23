// MA INTI PACHALLU - receipt printing: pure rules (no React Native, no Supabase) so they can be unit-tested under Node.
// Every value shown on a receipt comes from the receipt object returned by the database function new_receipt_get,
// which is built from the real customer_orders, order_items and captured new_payments rows.

export interface ReceiptItem {
  name: string;
  sizeLabel: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

export interface ReceiptData {
  orderId: string;
  orderNumber: string;
  invoiceNumber: string;
  orderDate: string;
  paidAt: string;
  items: ReceiptItem[];
  subtotal: number;
  deliveryCharge: number;
  discount: number;
  tax: number;
  total: number;
  promoCode: string | null;
  paymentMethod: string;
  paymentStatus: 'PAID';
  transactionId: string;
  saved: boolean;
  savedAt: string | null;
}

function asNumber(value: unknown): number | null {
  const n = typeof value === 'number' ? value : typeof value === 'string' && value.trim() ? Number(value) : NaN;
  return Number.isFinite(n) ? n : null;
}

function asText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

/**
 * Validates the receipt returned by the backend. Throws a readable error instead of printing a receipt that is
 * missing real data. Nothing is defaulted: a receipt without items, a total or a transaction id is not printable.
 */
export function parseReceipt(raw: unknown): ReceiptData {
  const r = (raw && typeof raw === 'object' ? raw : null) as Record<string, unknown> | null;
  if (!r) throw new Error('The receipt could not be loaded.');

  const items = Array.isArray(r.items) ? r.items : [];
  if (items.length === 0) throw new Error('This order has no items to print.');

  const parsedItems: ReceiptItem[] = items.map((entry) => {
    const it = (entry && typeof entry === 'object' ? entry : {}) as Record<string, unknown>;
    const quantity = asNumber(it.quantity);
    const unitPrice = asNumber(it.unitPrice);
    const lineTotal = asNumber(it.lineTotal);
    const name = asText(it.name);
    if (!name || quantity === null || quantity <= 0 || unitPrice === null || lineTotal === null) {
      throw new Error('An item on this order is missing details, so the receipt cannot be printed.');
    }
    return { name, sizeLabel: asText(it.sizeLabel), quantity, unitPrice, lineTotal };
  });

  const subtotal = asNumber(r.subtotal);
  const total = asNumber(r.total);
  if (subtotal === null || total === null) throw new Error('The order amounts are missing, so the receipt cannot be printed.');

  const transactionId = asText(r.transactionId);
  if (!transactionId) throw new Error('No verified payment reference was found for this order.');
  if (asText(r.paymentStatus).toUpperCase() !== 'PAID') {
    throw new Error('A receipt is available only after the payment is verified.');
  }

  const orderNumber = asText(r.orderNumber) || asText(r.orderId);
  if (!orderNumber) throw new Error('The order number is missing.');

  return {
    orderId: asText(r.orderId) || orderNumber,
    orderNumber,
    invoiceNumber: asText(r.invoiceNumber),
    orderDate: asText(r.orderDate),
    paidAt: asText(r.paidAt),
    items: parsedItems,
    subtotal,
    deliveryCharge: asNumber(r.deliveryCharge) ?? 0,
    discount: asNumber(r.discount) ?? 0,
    tax: asNumber(r.tax) ?? 0,
    total,
    promoCode: asText(r.promoCode) || null,
    paymentMethod: asText(r.paymentMethod),
    paymentStatus: 'PAID',
    transactionId,
    saved: r.saved === true,
    savedAt: asText(r.savedAt) || null,
  };
}

/** Animation may start only for a verified, captured payment that returned a real receipt. */
export function canStartPrinting(input: { paymentVerified: boolean; receipt: ReceiptData | null }): boolean {
  return input.paymentVerified === true && !!input.receipt && input.receipt.paymentStatus === 'PAID';
}

export function formatReceiptMoney(amount: number): string {
  const sign = amount < 0 ? '-' : '';
  const abs = Math.abs(amount);
  const fixed = abs.toFixed(2);
  const [whole, frac] = fixed.split('.');
  // Indian digit grouping: last three digits, then groups of two.
  let grouped = whole;
  if (whole.length > 3) {
    const lastThree = whole.slice(-3);
    const rest = whole.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
    grouped = `${rest},${lastThree}`;
  }
  return `${sign}\u20B9${grouped}.${frac}`;
}

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

/** '23 DEC 2026 10:12 AM' in India Standard Time. Returns '' for a missing or invalid timestamp (never invents one). */
export function formatReceiptDateTime(iso: string): string {
  if (!iso) return '';
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return '';
  const d = new Date(ms + IST_OFFSET_MS);
  const hours24 = d.getUTCHours();
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  const minutes = String(d.getUTCMinutes()).padStart(2, '0');
  const suffix = hours24 >= 12 ? 'PM' : 'AM';
  return `${String(d.getUTCDate()).padStart(2, '0')} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()} ${String(hours12).padStart(2, '0')}:${minutes} ${suffix}`;
}

export function receiptPaymentMethodLabel(method: string): string {
  const m = (method || '').trim().toLowerCase();
  if (!m) return '';
  const known: Record<string, string> = {
    upi: 'UPI',
    card: 'Card',
    netbanking: 'Net Banking',
    wallet: 'Wallet',
    emi: 'EMI',
    paylater: 'Pay Later',
  };
  if (known[m]) return known[m];
  return m.replace(/(^|[\s_-])([a-z])/g, (_all, sep: string, ch: string) => `${sep === '' ? '' : ' '}${ch.toUpperCase()}`);
}

export type ReceiptSummaryRow = { key: string; label: string; value: string; emphasis?: boolean };

/** Rows below the item table. Tax appears only when the order actually has tax, so the rows add up to the total. */
export function receiptSummaryRows(data: ReceiptData): ReceiptSummaryRow[] {
  const rows: ReceiptSummaryRow[] = [
    { key: 'subtotal', label: 'SUBTOTAL', value: formatReceiptMoney(data.subtotal) },
    { key: 'delivery', label: 'DELIVERY', value: formatReceiptMoney(data.deliveryCharge) },
    {
      key: 'discount',
      label: data.promoCode ? `DISCOUNT (${data.promoCode})` : 'DISCOUNT',
      value: data.discount > 0 ? `-${formatReceiptMoney(data.discount)}` : formatReceiptMoney(0),
    },
  ];
  if (data.tax > 0) rows.push({ key: 'tax', label: 'TAX', value: formatReceiptMoney(data.tax) });
  return rows;
}

/** True when subtotal + delivery + tax - discount equals the total that was actually paid. */
export function receiptReconciles(data: ReceiptData): boolean {
  const computed = data.subtotal + data.deliveryCharge + data.tax - data.discount;
  return Math.abs(computed - data.total) < 0.005;
}

export function receiptItemLabel(item: ReceiptItem): string {
  return item.sizeLabel ? `${item.name} (${item.sizeLabel})` : item.name;
}

/** Plain-text thermal receipt, used for Download / Share. 34 characters wide. */
export function receiptToPlainText(data: ReceiptData, width = 34): string {
  const dash = '-'.repeat(width);
  const center = (text: string) => {
    const pad = Math.max(0, Math.floor((width - text.length) / 2));
    return ' '.repeat(pad) + text;
  };
  const pair = (left: string, right: string) => {
    const space = Math.max(1, width - left.length - right.length);
    return left + ' '.repeat(space) + right;
  };

  const lines: string[] = [];
  lines.push(center('MA INTI PACHALLU'));
  lines.push(center('Homemade Pickles'));
  lines.push(dash);
  lines.push(`Order ID: ${data.orderNumber}`);
  const when = formatReceiptDateTime(data.orderDate);
  if (when) lines.push(`Date: ${when}`);
  lines.push(dash);
  lines.push(pair('ITEM', 'QTY    PRICE'));
  lines.push(dash);
  for (const item of data.items) {
    const label = receiptItemLabel(item);
    const price = formatReceiptMoney(item.lineTotal);
    const qty = String(item.quantity);
    const right = `${qty.padStart(3)} ${price.padStart(10)}`;
    const room = width - right.length - 1;
    if (label.length <= room) {
      lines.push(pair(label, right));
    } else {
      lines.push(label);
      lines.push(pair('', right));
    }
  }
  lines.push(dash);
  for (const row of receiptSummaryRows(data)) lines.push(pair(row.label, row.value));
  lines.push(dash);
  lines.push(pair('TOTAL', formatReceiptMoney(data.total)));
  lines.push(dash);
  const method = receiptPaymentMethodLabel(data.paymentMethod);
  if (method) lines.push(`Payment Method: ${method}`);
  lines.push('Payment Status: PAID');
  lines.push(`Transaction ID: ${data.transactionId}`);
  lines.push(dash);
  lines.push(center('Thank You for Ordering!'));
  lines.push(center('MA INTI PACHALLU'));
  return lines.join('\n');
}

export function receiptFileName(data: ReceiptData): string {
  const safe = data.orderNumber.replace(/[^A-Za-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '') || 'order';
  return `MA-INTI-PACHALLU-receipt-${safe}.txt`;
}

/**
 * Decorative barcode bar widths (1 to 3) derived from the order number, so every receipt has its own pattern.
 * The number printed under the barcode is the real order number.
 */
export function receiptBarcodeBars(seed: string, count = 44): number[] {
  let h = 2166136261;
  const text = seed || 'ORDER';
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  const bars: number[] = [];
  let state = h || 1;
  for (let i = 0; i < count; i++) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    bars.push(1 + (state >>> 24) % 3);
  }
  return bars;
}

export interface PrintStep {
  /** Fraction of the paper that has been fed out after this step (0..1). */
  to: number;
  /** Time the feed movement takes. */
  duration: number;
  /** Pause before the next line (thermal heads stop between lines). */
  pause: number;
}

/**
 * Thermal-printer rhythm: the paper is fed one line at a time with a short stop between lines and an occasional
 * longer stop. Deterministic, so it can be tested. Total time scales with the paper height.
 */
export function printStepSchedule(paperHeight: number, lineHeight = 30): PrintStep[] {
  const lines = Math.max(4, Math.ceil(paperHeight / lineHeight));
  const steps: PrintStep[] = [];
  for (let i = 1; i <= lines; i++) {
    const isLast = i === lines;
    steps.push({
      to: isLast ? 1 : i / lines,
      duration: 70 + (i % 3) * 14,
      pause: isLast ? 0 : i % 5 === 0 ? 120 : 28 + (i % 4) * 8,
    });
  }
  return steps;
}

export function printDurationMs(steps: PrintStep[]): number {
  return steps.reduce((sum, s) => sum + s.duration + s.pause, 0);
}

/** Fold-and-fly timing (milliseconds). */
export const FOLD_TIMING = {
  detach: 260,
  foldThirds: 480,
  foldHalf: 380,
  fly: 900,
  tick: 650,
} as const;

export function foldTotalMs(): number {
  return FOLD_TIMING.detach + FOLD_TIMING.foldThirds + FOLD_TIMING.foldHalf + FOLD_TIMING.fly + FOLD_TIMING.tick;
}

/** Scale that keeps the whole printed paper inside the space between the slot and the confirmation panel. */
export function paperFitScale(paperHeight: number, availableHeight: number): number {
  if (paperHeight <= 0 || availableHeight <= 0) return 1;
  return Math.min(1, availableHeight / paperHeight);
}
