import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(__dirname, '..');
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

const success = read('app/customer/newPaymentSuccess.tsx');
const payment = read('app/customer/payment.tsx');
const printer = read('components/customer/newReceiptPrinter.tsx');
const paper = read('components/customer/newReceiptPaper.tsx');
const service = read('services/newReceiptService.ts');
const viewer = read('app/customer/newOrderReceipt.tsx');
const orders = read('app/customer/orders.tsx');
const detail = read('app/customer/order/[id].tsx');
const sql = read('supabase/new_receipt_01_customer_receipts.sql');

test('the printer starts only from the payment-success screen, which payment.tsx reaches only after backend verification', () => {
  // payment.tsx navigates to the success screen in exactly one place, inside completeVerifiedOrderSuccess,
  // which is called only after verify-payment answered paymentStatus PAID.
  assert.equal((payment.match(/newPaymentSuccess/g) || []).length, 1);
  assert.match(payment, /res\.data\?\.paymentStatus !== 'PAID'[\s\S]{0,200}throw/);
  assert.match(payment, /completeVerifiedOrderSuccess\(payload\.orderId/);
  assert.match(success, /NewReceiptPrinter/);
  assert.match(success, /paymentVerified/);
  assert.match(success, /receiptOffered/);
});

test('failed, pending or cancelled payments never open the printer', () => {
  assert.doesNotMatch(payment, /NewReceiptPrinter/);
  assert.doesNotMatch(read('app/customer/order-confirmation.tsx'), /NewReceiptPrinter/);
  assert.match(printer, /canStartPrinting\(\{ paymentVerified, receipt: r \}\)/);
  assert.match(printer, /A receipt is available only after the payment is verified/);
});

test('receipt data comes only from the backend; no hardcoded sample products or amounts', () => {
  assert.match(service, /supabase\.rpc\(fn, \{ p_order_id: id \}\)/);
  assert.match(service, /new_receipt_get/);
  assert.match(service, /new_receipt_save/);
  for (const src of [printer, paper, viewer]) {
    assert.doesNotMatch(src, /Andhra Avakaya|Gongura Pickle|450\.00|725\.00|774\.00|#001284|128400774026/);
  }
  assert.match(paper, /receipt\.orderNumber/);
  assert.match(paper, /receipt\.transactionId/);
  assert.match(paper, /receiptSummaryRows\(receipt\)/);
  assert.match(paper, /receipt\.items\.map/);
});

test('the printer has a small black slot in the phone screen, paper that emerges from it and a zigzag bottom', () => {
  assert.match(printer, /styles\.slot\b/);
  assert.match(printer, /backgroundColor: '#050505'/);
  assert.match(printer, /printStepSchedule/);
  assert.match(printer, /translateY: paperHeight > 0 \? paperTranslate/);
  assert.match(paper, /ZigZagEdge/);
  assert.match(paper, /borderTopWidth: 8/);
  // No separate desktop printer or table.
  assert.doesNotMatch(printer, /thermal printer body|desk|table/i);
  assert.match(printer, /rgba\(4, 10, 6, 0\.86\)/);
});

test('confirmation: no auto navigation, YES and NO buttons with the requested wording', () => {
  assert.match(printer, /Your receipt is ready!/);
  assert.match(printer, /YES \\u2013 Save Receipt/);
  assert.match(printer, /NO \\u2013 Close/);
  // The only navigation callback after printing is triggered by the fold animation that follows YES.
  const onOpenOrdersCalls = printer.match(/onOpenOrders\(\)/g) || [];
  assert.equal(onOpenOrdersCalls.length, 2); // normal and reduced-motion paths, both inside runFold
  assert.match(printer, /const runFold = useCallback/);
  assert.match(printer, /const saved = await saveReceipt\(orderId\);[\s\S]{0,160}runFold\(\)/);
});

test('YES saves the existing paid order first, then folds, flies to My Orders and opens Orders', () => {
  assert.match(printer, /FOLD_TIMING\.detach/);
  assert.match(printer, /FOLD_TIMING\.foldThirds/);
  assert.match(printer, /FOLD_TIMING\.foldHalf/);
  assert.match(printer, /FOLD_TIMING\.fly/);
  assert.match(printer, /scaleX/);
  assert.match(printer, /scaleY/);
  assert.match(printer, /My Orders/);
  assert.match(printer, /Receipt saved to My Orders/);
  assert.match(success, /router\.replace\('\/customer\/orders'\)/);
});

test('NO closes the animation only: no order, payment or receipt write', () => {
  const handleNo = printer.match(/const handleNo = useCallback\([\s\S]*?\n  \}, \[phase, backdrop, onClose\]\);/);
  assert.ok(handleNo, 'handleNo found');
  assert.doesNotMatch(handleNo![0], /saveReceipt|supabase|cancel|refund|delete/i);
  assert.match(handleNo![0], /onClose\(\)/);
  assert.match(success, /onClose=\{\(\) => setShowPrinter\(false\)\}/);
});

test('saving cannot duplicate an order or touch the payment (database)', () => {
  assert.match(sql, /on conflict \(order_id\) do nothing/);
  assert.doesNotMatch(sql, /insert into public\.customer_orders|update public\.customer_orders|update public\.new_payments|delete from/i);
  assert.match(sql, /where id = p_order_id and user_id = v_uid/);
  assert.match(sql, /o\.payment_status is distinct from 'PAID'/);
  assert.match(sql, /status in \('CAPTURED', 'PARTIALLY_REFUNDED'\)/);
  assert.match(sql, /enable row level security/);
  assert.match(sql, /revoke all on public\.new_order_receipts from public, anon/);
  assert.match(sql, /grant select on public\.new_order_receipts to authenticated/);
  assert.doesNotMatch(sql, /grant (insert|update|delete)[^;]*to authenticated/i);
});

test('the receipt stays reachable from Orders and order details, with download', () => {
  assert.match(orders, /\/customer\/newOrderReceipt/);
  assert.match(orders, /fetchSavedReceiptOrderIds/);
  assert.match(detail, /\/customer\/newOrderReceipt/);
  // The viewer downloads a real PDF (services/newReceiptActions.ts); plain text remains only as a share-sheet fallback.
  assert.match(viewer, /downloadReceiptPdf/);
  assert.match(viewer, /DOWNLOAD RECEIPT/);
  assert.match(read('services/newReceiptActions.ts'), /Platform\.OS === 'web'/);
  assert.match(read('services/newReceiptActions.ts'), /receiptToPlainText/);
});

test('receipt paper keeps its own colours in dark mode and respects reduced motion', () => {
  assert.match(paper, /NewNoTheme/);
  assert.match(printer, /NewNoTheme/);
  assert.match(printer, /isReduceMotionEnabled/);
});

test('supplier and manufacturer modules are not touched by the receipt feature', () => {
  for (const src of [printer, paper, service, viewer, sql]) {
    assert.doesNotMatch(src, /manufacturer\/|supplier\//);
  }
});
