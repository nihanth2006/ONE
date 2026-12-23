// MA INTI PACHALLU - receipt viewer rules (pure: no React Native, no Supabase, so they run under Node tests).
// Everything printed comes from the ReceiptData object returned by the database function new_receipt_get.
import {
  formatReceiptDateTime,
  formatReceiptMoney,
  receiptBarcodeBars,
  receiptItemLabel,
  receiptPaymentMethodLabel,
  receiptSummaryRows,
  type ReceiptData,
} from './newReceiptRules';

/** The animation plays the first time a receipt is opened in a session; later visits show the finished receipt. */
export function shouldPlayPrintAnimation(input: { alreadyPlayed: boolean; reduceMotion: boolean; replayRequested?: boolean }): boolean {
  if (input.reduceMotion) return false;
  if (input.replayRequested) return true;
  return !input.alreadyPlayed;
}

export interface FeedStep {
  /** Paper length fed out after this step, in pixels. */
  to: number;
  /** Time the paper takes to move one line. */
  duration: number;
  /** Rest before the next line (a thermal head stops between lines). */
  pause: number;
}

/**
 * Line-by-line paper feed. The paper advances one printed line at a time, eases into each stop and rests briefly;
 * every fifth line rests a little longer. Deterministic so it can be tested. Total time grows with the paper length.
 */
export function thermalFeedSchedule(paperHeight: number, lineHeight = 16): FeedStep[] {
  if (!(paperHeight > 0)) return [];
  const lines = Math.max(4, Math.ceil(paperHeight / lineHeight));
  const steps: FeedStep[] = [];
  for (let i = 1; i <= lines; i++) {
    const last = i === lines;
    steps.push({
      to: last ? paperHeight : Math.round((paperHeight * i) / lines),
      duration: 82 + (i % 3) * 10,
      pause: last ? 0 : i % 5 === 0 ? 120 : 46 + (i % 4) * 8,
    });
  }
  return steps;
}

export function feedDurationMs(steps: FeedStep[]): number {
  return steps.reduce((sum, s) => sum + s.duration + s.pause, 0);
}

export function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Height of the printed page in millimetres for an 80 mm roll, from the number of item rows. */
export function receiptPageHeightMm(itemCount: number): number {
  return Math.round(118 + Math.max(1, itemCount) * 9);
}

/**
 * The receipt as a self-contained HTML page for the system print dialog (80 mm paper, monospace, black on white).
 * Every value is HTML-escaped because product names and references are data from the database.
 */
export function receiptToHtml(data: ReceiptData): string {
  const when = formatReceiptDateTime(data.orderDate);
  const method = receiptPaymentMethodLabel(data.paymentMethod);
  const bars = receiptBarcodeBars(data.orderNumber);
  const barcode = bars
    .map((w, i) => `<i style="width:${(w * 0.55).toFixed(2)}mm;margin-right:${i % 2 === 0 ? '0.45' : '0.3'}mm"></i>`)
    .join('');
  const items = data.items
    .map(
      (item) =>
        `<tr><td class="it">${escapeHtml(receiptItemLabel(item))}</td><td class="q">${escapeHtml(item.quantity)}</td><td class="p">${escapeHtml(
          formatReceiptMoney(item.lineTotal)
        )}</td></tr>`
    )
    .join('');
  const summary = receiptSummaryRows(data)
    .map((row) => `<div class="row"><span>${escapeHtml(row.label)}</span><span>${escapeHtml(row.value)}</span></div>`)
    .join('');
  const height = receiptPageHeightMm(data.items.length);

  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>Receipt ${escapeHtml(data.orderNumber)}</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>
@page { size: 80mm ${height}mm; margin: 0; }
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; background: #fff; }
body { width: 80mm; padding: 5mm 5mm 6mm; color: #111; font-family: "Courier New", Courier, ui-monospace, Menlo, Consolas, monospace; font-size: 3.35mm; line-height: 1.35; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.brand { text-align: center; font-weight: 800; font-size: 4.6mm; letter-spacing: 0.2mm; }
.sub { text-align: center; font-size: 3.4mm; margin-top: 0.6mm; }
.rule { border-top: 0.35mm dashed #444; margin: 2.2mm 0; }
.row { display: flex; justify-content: space-between; gap: 2mm; padding: 0.4mm 0; }
table { width: 100%; border-collapse: collapse; }
th { text-align: left; font-weight: 800; font-size: 3.2mm; }
th.q, td.q { text-align: center; width: 9mm; }
th.p, td.p { text-align: right; width: 22mm; white-space: nowrap; }
td { vertical-align: top; padding: 0.6mm 0; }
td.it { padding-right: 1.5mm; }
.total { display: flex; justify-content: space-between; align-items: baseline; font-weight: 900; font-size: 5.4mm; padding: 0.6mm 0; }
.paid { border: 0.4mm solid #111; border-radius: 1.2mm; padding: 0.2mm 3mm; font-weight: 800; }
.txn { font-size: 2.9mm; word-break: break-all; margin-top: 0.8mm; }
.bars { display: flex; align-items: flex-end; justify-content: center; height: 11mm; margin-top: 3.5mm; overflow: hidden; }
.bars i { display: block; height: 11mm; background: #111; }
.num { text-align: center; letter-spacing: 0.6mm; font-size: 3.2mm; margin-top: 1mm; }
.thanks { text-align: center; margin-top: 3.2mm; font-size: 3.5mm; }
.thanks b { display: block; font-weight: 400; font-size: 3.2mm; letter-spacing: 0.3mm; margin-top: 0.8mm; }
</style></head>
<body>
<div class="brand">MA INTI PACHALLU</div>
<div class="sub">Homemade Pickles</div>
<div class="rule"></div>
<div class="row"><span>ORDER ID: ${escapeHtml(data.orderNumber)}</span></div>
${when ? `<div class="row"><span>DATE: ${escapeHtml(when)}</span></div>` : ''}
<div class="rule"></div>
<table><thead><tr><th class="it">ITEM</th><th class="q">QTY</th><th class="p">PRICE</th></tr></thead></table>
<div class="rule"></div>
<table><tbody>${items}</tbody></table>
<div class="rule"></div>
${summary}
<div class="rule"></div>
<div class="total"><span>TOTAL</span><span>${escapeHtml(formatReceiptMoney(data.total))}</span></div>
<div class="rule"></div>
${method ? `<div class="row"><span>PAID VIA: ${escapeHtml(method.toUpperCase())}</span></div>` : ''}
<div class="row"><span>STATUS:</span><span class="paid">PAID</span></div>
<div class="txn">TRANSACTION ID: ${escapeHtml(data.transactionId)}</div>
<div class="bars">${barcode}</div>
<div class="num">${escapeHtml(data.orderNumber)}</div>
<div class="thanks">Thank You for Ordering!<b>MA INTI PACHALLU</b></div>
</body></html>`;
}

export function receiptPdfFileName(data: ReceiptData): string {
  const safe = data.orderNumber.replace(/[^A-Za-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '') || 'order';
  return `MA-INTI-PACHALLU-receipt-${safe}.pdf`;
}
