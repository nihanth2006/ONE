# Shop Owner: Test Cases and Results

Only what was actually executed is listed.

## A. Database workflow tests: executed against the live project, rolled back
Script: `supabase/tests/new_shop_01_workflow_tests.sql` (one transaction, ends in a deliberate exception so nothing is kept). Result: **every check reported `pass`; no line reported `FAIL`.** After the run, shop tables had 0 rows and the finished-stock lot was back to 43 jars.
Plus `new_shop_03_manufacturer_name_test.sql`: pass.

| Area | Checked |
|---|---|
| Registration | Shop Owner ID generated; role granted on the server; duplicate shop number (case/space-insensitive) blocked; duplicate mobile blocked; bad PIN blocked |
| 20 kg example | Manufacturer lists 20 kg (20 jars leave customer stock); shop sees it with price and packet options; 5 kg request (10 x 500 g, Rs 1000) does not reduce stock; approve reserves 20 -> 15; dispatch; receipt 3.5 kg; dispatched/received stored separately; manufacturer remaining updated |
| Insufficient stock | 21 kg of 20 blocked; split lines summed and blocked; unoffered and unsupported sizes blocked; zero packets blocked |
| Duplicates | same idempotency key returns the same request, one row; repeat cancel and repeat receipt harmless, no double stock |
| Competing shops | A approved 5 kg and 15 kg; B's approval fails at 0 kg; stock never negative |
| Revision / cancel / reject | revision needs reason, shop accepts (5 packets, Rs 1000); pending cancel; cancel of approved releases 15 kg with a RELEASED row; reject needs reason; manufacturer cancel while preparing releases stock |
| Partial fulfilment | 8 of 10 dispatched, bill Rs 800, remainder returned to listing; manufacturer cannot mark Delivered; dispatch needs courier; cannot dispatch more than approved |
| Discrepancy | received more than dispatched blocked; shortage needs note; Fulfilled with discrepancy flag; manufacturer notified; receipt before dispatch blocked |
| Shop stock | sold/oversold/write-off rules; 7 received = 3 + 3 + 1 with 3 ledger rows |
| Security / RLS | other shop cannot read or act on requests, stock, ledger, history; unregistered user and manufacturer cannot browse; other manufacturer cannot review; shop owner cannot approve or publish stock; direct writes to stock/requests/ledger denied; ledgers immutable even for the table owner |
| Integrity | listed = remaining + allocated - released; no negative stock constraint; customer stock untouched by requests; history SUBMITTED > APPROVED > PREPARING > DISPATCHED > FULFILLED; notifications for both sides; dashboard overview from live rows |

## B. Unit tests: `npx tsx --test services/*.test.ts`
641 run, 640 pass, 1 fail. The one failure is the pre-existing `services/newTasteMatcher.test.ts` (imports `bun:test`), unrelated. New: `newShopOwnerRules.test.ts` (9) and `newAuthorizedRolesRules.test.ts` (3) cover validation, packet/mix/price calculator (all 7 sizes, over-limit, offered sizes), status rules, receipt validation, idempotency keys, role access, back navigation, login redirect, role resolution.
Type-check (`tsc`, excluding the known baseline files): 0 errors.

## C. Browser checks (Chromium, Expo web)
- Registration form renders and shows field errors (real, no backend call). Role screen shows the Shop Owner link. Logged-out visit to `/shop-owner` goes to login.
- **Mocked** Supabase responses (layout only, not data proof): all 11 shop screens at 390 px light, 1100 px light and 390 px dark, no page errors. Calculator: 10 x 500 g gives 5 kg, 10 packets, Rs 1000; 21 kg disables Send; the request payload carries listing, size, packets and an idempotency key. Guards: customer redirected from `/shop-owner`; shop owner redirected from manufacturer, supplier and admin pages; manufacturer redirected from `/shop-owner`. Manufacturer Pickle Outlet Sales and Outlet Stock screens render.

## D. Not tested
Real sign-up/sign-in with email confirmation; Realtime push to a second live device; native iOS/Android builds; load testing; Razorpay/payments (not part of this feature).
