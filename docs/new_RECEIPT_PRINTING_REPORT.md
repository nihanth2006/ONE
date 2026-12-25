# Receipt printing and fold-to-Orders animation

## Flow
Razorpay payment, then `verify-payment` (existing) answers PAID, then `payment.tsx` opens the success screen (existing), then a small black printer slot appears at the top of the phone screen over a dark translucent overlay, the real receipt prints out of the slot, "Your receipt is ready!" appears with YES and NO.
- YES: the receipt is saved against the existing paid order (no new order), the paper detaches, folds in thirds, folds in half, shrinks and flies to a "My Orders" chip with a tick, then the Orders screen opens.
- NO: the overlay closes and the success screen stays. Order and payment are untouched. The order remains in Order History and the receipt can still be opened from it.

## Where the data comes from
Only from existing Supabase records, through two database functions: `new_receipt_get(order_id)` and `new_receipt_save(order_id)`.
- Order number, date, totals, promo, payment method: `customer_orders`.
- Items, sizes, quantities, prices: `order_items`.
- Payment method and transaction id: the captured row in `new_payments`.
- Refused unless the order belongs to the caller, `payment_status = PAID` and a `CAPTURED` (or partially refunded) Razorpay payment with a payment id exists.
- Nothing on screen is hardcoded. A tax row appears only when the order has tax, so the rows add up to the total.

## Database (applied live, file `supabase/new_receipt_01_customer_receipts.sql`)
- New table `new_order_receipts` (one row per order, primary key = order id, snapshot jsonb). RLS on; customers can only read their own; no direct insert/update/delete for customers.
- `new_receipt_build` (internal), `new_receipt_get`, `new_receipt_save` (idempotent: a second save returns the first snapshot). No order or payment row is created or changed.

## Files
Created: `components/customer/newReceiptPrinter.tsx`, `components/customer/newReceiptPaper.tsx`, `app/customer/newOrderReceipt.tsx`, `services/newReceiptRules.ts`, `services/newReceiptService.ts`, tests `services/newReceiptRules.test.ts` (12) and `services/newReceiptWorkflow.test.ts` (11), `supabase/new_receipt_01_customer_receipts.sql`, `supabase/tests/new_receipt_e2e_tests.sql`.
Edited: `app/customer/newPaymentSuccess.tsx` (starts the printer), `app/customer/orders.tsx` (View Receipt / Receipt saved), `app/customer/order/[id].tsx` (View and download payment receipt).
Not touched: supplier and manufacturer modules, payment functions, Razorpay code.

## Tests actually run
- Live database test, rolled back: unpaid order refused; another customer's order refused ("Order not found"); owner gets the real receipt; save twice gives one row and the same saved time; direct customer insert refused; order count 15 before and after.
- Unit tests: 604 total, 603 pass; the one failure is the old `newTasteMatcher.test.ts` (imports `bun:test`). `tsc` clean.
- Browser (Chromium, web build, 390x844 and 360x640, light and dark): printer slot, printing, ready panel, YES (saves, folds, flies, tick, opens Orders, card shows "Receipt saved"), NO (overlay closes, no save call), viewer, download file content.

## Limits
- The browser runs used a mocked Supabase (this container cannot reach it); the receipt shape in the mock is the one the live database returned. The live database has no paid Razorpay order yet, so nothing was run against a real payment. Test it once with a Razorpay test payment.
- Native iOS/Android were not run; animations use the React Native Animated API with the native driver. Download on a phone opens the share sheet with the receipt text; on web it saves a .txt file.
- "Previous customer screen" after NO is the payment success screen the animation was shown on.
