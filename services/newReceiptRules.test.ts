import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FOLD_TIMING,
  canStartPrinting,
  foldTotalMs,
  formatReceiptDateTime,
  formatReceiptMoney,
  paperFitScale,
  parseReceipt,
  printDurationMs,
  printStepSchedule,
  receiptBarcodeBars,
  receiptFileName,
  receiptPaymentMethodLabel,
  receiptReconciles,
  receiptSummaryRows,
  receiptToPlainText,
} from './newReceiptRules';

// Shape returned by the database function new_receipt_get (verified against the live rolled-back run).
const live = {
  orderId: 'PP-C-300016',
  orderNumber: 'PP-300016',
  invoiceNumber: 'INV-PP-300016',
  orderDate: '2026-12-18T18:12:55.985653+00:00',
  paidAt: '2026-12-23T16:53:46.765171+00:00',
  items: [{ name: 'Andhra Avakaya', quantity: 1, lineTotal: 249, sizeLabel: '500 g', unitPrice: 249 }],
  subtotal: 249,
  deliveryCharge: 0,
  discount: 0,
  tax: 21,
  total: 270,
  promoCode: null,
  paymentMethod: 'upi',
  paymentStatus: 'PAID',
  transactionId: 'pay_TESTRECEIPT0001',
  saved: false,
  savedAt: null,
};

test('parseReceipt keeps the real order values and does not invent any', () => {
  const r = parseReceipt(live);
  assert.equal(r.orderNumber, 'PP-300016');
  assert.equal(r.total, 270);
  assert.equal(r.items[0].name, 'Andhra Avakaya');
  assert.equal(r.transactionId, 'pay_TESTRECEIPT0001');
  assert.equal(r.saved, false);
});

test('parseReceipt refuses a receipt that is missing real data', () => {
  assert.throws(() => parseReceipt(null), /could not be loaded/);
  assert.throws(() => parseReceipt({ ...live, items: [] }), /no items/);
  assert.throws(() => parseReceipt({ ...live, transactionId: '' }), /verified payment reference/);
  assert.throws(() => parseReceipt({ ...live, total: null }), /amounts are missing/);
  assert.throws(() => parseReceipt({ ...live, paymentStatus: 'UNPAID' }), /only after the payment is verified/);
  assert.throws(() => parseReceipt({ ...live, items: [{ name: '', quantity: 1, unitPrice: 1, lineTotal: 1 }] }), /missing details/);
});

test('printing starts only for a verified payment with a real receipt', () => {
  const r = parseReceipt(live);
  assert.equal(canStartPrinting({ paymentVerified: true, receipt: r }), true);
  assert.equal(canStartPrinting({ paymentVerified: false, receipt: r }), false);
  assert.equal(canStartPrinting({ paymentVerified: true, receipt: null }), false);
});

test('money uses rupees with two decimals and Indian grouping', () => {
  assert.equal(formatReceiptMoney(450), '\u20B9450.00');
  assert.equal(formatReceiptMoney(0), '\u20B90.00');
  assert.equal(formatReceiptMoney(12345.5), '\u20B912,345.50');
  assert.equal(formatReceiptMoney(1234567), '\u20B912,34,567.00');
  assert.equal(formatReceiptMoney(-49), '-\u20B949.00');
});

test('date is shown in India Standard Time and is never invented', () => {
  assert.equal(formatReceiptDateTime('2026-12-23T04:42:00Z'), '23 DEC 2026 10:12 AM');
  assert.equal(formatReceiptDateTime('2026-12-23T18:35:00Z'), '24 DEC 2026 12:05 AM');
  assert.equal(formatReceiptDateTime(''), '');
  assert.equal(formatReceiptDateTime('not a date'), '');
});

test('payment method labels', () => {
  assert.equal(receiptPaymentMethodLabel('upi'), 'UPI');
  assert.equal(receiptPaymentMethodLabel('netbanking'), 'Net Banking');
  assert.equal(receiptPaymentMethodLabel('card'), 'Card');
  assert.equal(receiptPaymentMethodLabel(''), '');
});

test('summary rows show subtotal, delivery, discount and only real tax, and add up to the total', () => {
  const r = parseReceipt(live);
  const rows = receiptSummaryRows(r);
  assert.deepEqual(rows.map((x) => x.key), ['subtotal', 'delivery', 'discount', 'tax']);
  assert.equal(receiptReconciles(r), true);
  const noTax = parseReceipt({ ...live, tax: 0, total: 249 });
  assert.deepEqual(receiptSummaryRows(noTax).map((x) => x.key), ['subtotal', 'delivery', 'discount']);
  const discounted = parseReceipt({ ...live, discount: 20, promoCode: 'WELCOME', total: 250 });
  const d = receiptSummaryRows(discounted).find((x) => x.key === 'discount')!;
  assert.equal(d.value, '-\u20B920.00');
  assert.match(d.label, /WELCOME/);
  assert.equal(receiptReconciles(discounted), true);
  assert.equal(receiptReconciles(parseReceipt({ ...live, total: 999 })), false);
});

test('plain text receipt carries the real order, items, totals, method, status and transaction id', () => {
  const text = receiptToPlainText(parseReceipt(live));
  for (const expected of [
    'MA INTI PACHALLU',
    'Homemade Pickles',
    'Order ID: PP-300016',
    'Andhra Avakaya (500 g)',
    '\u20B9249.00',
    'TOTAL',
    '\u20B9270.00',
    'Payment Method: UPI',
    'Payment Status: PAID',
    'Transaction ID: pay_TESTRECEIPT0001',
    'Thank You for Ordering!',
  ]) {
    assert.ok(text.includes(expected), `missing: ${expected}`);
  }
  assert.equal(receiptFileName(parseReceipt(live)), 'MA-INTI-PACHALLU-receipt-PP-300016.txt');
});

test('barcode pattern is stable for an order and differs between orders', () => {
  assert.deepEqual(receiptBarcodeBars('PP-300016'), receiptBarcodeBars('PP-300016'));
  assert.notDeepEqual(receiptBarcodeBars('PP-300016'), receiptBarcodeBars('PP-300017'));
  assert.ok(receiptBarcodeBars('x').every((w) => w >= 1 && w <= 3));
});

test('print schedule feeds the paper line by line and ends fully printed', () => {
  const steps = printStepSchedule(640);
  assert.ok(steps.length >= 20);
  assert.equal(steps[steps.length - 1].to, 1);
  for (let i = 1; i < steps.length; i++) assert.ok(steps[i].to > steps[i - 1].to);
  const total = printDurationMs(steps);
  assert.ok(total > 1500 && total < 6000, `print time ${total}`);
});

test('fold-and-fly is visible: every phase has a real duration', () => {
  for (const key of ['detach', 'foldThirds', 'foldHalf', 'fly', 'tick'] as const) assert.ok(FOLD_TIMING[key] >= 250);
  assert.ok(foldTotalMs() > 2000);
});

test('tall paper is scaled down to fit above the confirmation panel, short paper is not scaled', () => {
  assert.equal(paperFitScale(500, 600), 1);
  assert.equal(paperFitScale(800, 400), 0.5);
  assert.equal(paperFitScale(0, 400), 1);
});
