# Manufacturer role redesign: final report

Scope: the whole Manufacturer role (frontend and Supabase backend), plus the Customer, Supplier and Shop Owner touch points. Backend is Supabase only. No new server, no secrets in the app.

## 1. Navigation (exactly five sections)
Home · Workflow · Inventory · Business Chat · More. Every feature has one home; nothing is duplicated.

| Section | What it contains |
|---|---|
| Home | Live dashboard from `new_mfg_home_overview` (orders by status, month sales and revenue, raw and finished stock, active batches, low stock, pending procurement and shop requests), realtime refresh, shortcuts to Customer Home management and orders |
| Workflow | Four stages: Procurement, Production, QC & Packaging, Finished Goods / Customer Stock. Each stage is an expandable card whose steps open the existing screens. Final action is **Push to Customer Stock** (with confirmation) |
| Inventory | Exactly three sections: Raw Stock, Finished Stock, Ledgers (Raw Material, Production & Batch, Finished Goods, Customer Sales, Outlet Sales, Stock Adjustment) |
| Business Chat | Existing supplier chat with quotations; now shows charges, validity, version history and a revision request |
| More | CUSTOMER (Demand Forecasting, Taste Feedback & Complaints, Pricing & History, Customer Home management) · SUPPLIER (Notebook Digitization, Procurement Records, Supplier Payments) · SHOP OWNER (Outlet Stock, Shop Requests, Packet Calculator, Outlet Sales History) · MY BUSINESS & ACCOUNT |

## 2. Database migrations (all additive, applied to the live project)
| File | Purpose |
|---|---|
| `supabase/new_mfg11_01_procurement_quotation_receipt.sql` | Quotation delivery/other charges, validity, revision note; append-only `new_quotation_versions`; `new_quotation_request_revision`; PO totals with charges; one live payment per PO (unique partial index); `new_receive_material_v2` with accepted/rejected/damaged |
| `new_mfg11_02_pricing_listing_finished_stock.sql` | Product listing fields, `new_mfg_set_product_listing`, product-image storage policy, append-only `new_product_price_history`, `new_mfg_publish_price`, `new_mfg_finished_stock` |
| `new_mfg11_03_shop_owner_ledgers_home.sql` | Shop owner profiles/requests/items, outlet listings and append-only outlet ledger, shop RPCs, `new_mfg_ledger`, `new_mfg_home_overview` |
| `new_mfg11_04_fix_listing_finished_stock.sql` | Type fixes found in testing |
| `new_mfg11_05_receipt_balance.sql` | Receipt balance constraint includes damaged quantity |
| `new_mfg11_06_combo_management.sql` | Manufacturer-owned combos, price computed server side |
| `new_mfg11_e2e_tests.sql` | Rolled-back security/isolation tests (13 checks) |

RLS was never weakened. New tables have RLS enabled; ledgers, price history and quotation versions are append-only. All new RPCs are `security definer` with an empty `search_path` and check the caller's role.

## 3. Edge Functions
None changed or deleted. The existing Razorpay functions (`create-payment-order`, `verify-payment`, `new-b2b-payments`, webhook) are used as they are. The only edit under `supabase/functions` is a type-only sync of `new-business-chat/newBusinessChatRules.ts` (required by an existing byte-identity test); it has not been redeployed and runtime behaviour is unchanged.

## 4. New and changed app files
New: `services/newMfgRedesignService.ts`, `newPacketConversion.ts`, `newPricingMath.ts`, `newMfgStages.ts`, `newMfgRedesign.test.ts`, `components/manufacturer/newMfgUi.tsx`, and screens `newCustomerHomeManagement`, `newPricePublish`, `newShopOutletStock`, `newShopRequests`, `newPacketCalculator`, `newOutletSalesHistory`, `newSupplierPayments`, `newProcurementRecords`.
Rewritten: manufacturer Home, Workflow, Inventory and More tabs; the six Shop Owner screens (now backed by Supabase, own-data only).
Edited: quotation modal/card and chat workspace (charges, validity, version history, revision request); material receiving (damaged quantity, receipt date, no invented defaults for lot, expiry or godown); taste complaint product tab (real aggregation instead of hardcoded rows); wording "Push to Customer Stock".

## 5. Integrations
- Customer app: publish/feature/order/price/combo changes written by the manufacturer are read by the customer catalogue; orders already placed keep their original price.
- Supplier: quotes carry delivery and other charges and validity; manufacturer can request a revision with a mandatory note; every version is kept.
- Shop owner: registers, browses listed outlet stock, requests packets (10 g to 1 kg), tracks approval, preparation, dispatch and delivery, sees purchase bills. Shop owners only ever read their own rows.

## 6. Test results
- Unit tests: 547 of 548 pass. The one failure is `services/newTasteMatcher.test.ts`, which imports `bun:test` and was already failing before this work. New `newMfgRedesign.test.ts`: 21/21.
- Type-check: no errors in app code.
- Live database tests (each run inside a transaction that was rolled back, so no data changed): packet counts, home overview, six ledgers, finished stock before/after listing, listing validation, price publish and history immutability, shop owner registration and isolation, over-request rejection, approve/adjust/reject, state-skipping rejection, dispatch needs courier, outlet ledger append-only, notifications and audit rows, quotation charges/versions/revision/accept, receipt v2 (90 accepted, 5 rejected, 5 damaged, only 90 enter stock), combo rules, and the 13 security checks in `new_mfg11_e2e_tests.sql` (all passed).
- Security advisor: no findings on the new tables. Warnings on the new RPCs are the intended `authenticated` grants; each checks the caller's role.

## 7. Not tested / remaining issues
- A browser in the build container cannot reach Supabase, so the app screens were checked by type-check and the database by direct calls, not by clicking through the app on a device.
- Razorpay end-to-end payment and Gemini notebook digitization depend on your accounts and secrets and were not run here. The duplicate-payment unique index exists but a live duplicate insert was not demonstrated.
- `new_product_manufacturer_map` is empty, so flows that depend on product-to-manufacturer assignment need an admin to set it up.
- Product image upload relies on the new storage policy and was not tried in a browser.
- The database has no real finished-stock rows yet; stock tests used a synthetic lot inside a rolled-back transaction.
- Sellable shelf life is never defaulted; batches without a verified shelf life stay blocked from being pushed to customer stock.

## 8. Credentials and external setup still required
`RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` (already set as Edge Function secrets, Test Mode). Nothing else is new. No secret is stored in the app or repository.

## 9. Running and previewing
`npm install --legacy-peer-deps`, set `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, then `npx expo start`. For a web preview: `npx expo export --platform web`, add a `_redirects` file with `/*  /index.html  200`, and drop the folder on Netlify Drop.
