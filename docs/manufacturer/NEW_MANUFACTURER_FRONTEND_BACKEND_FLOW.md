# NEW_MANUFACTURER_FRONTEND_BACKEND_FLOW — Manufacturer Role Technical Audit (Sections 7 and 8)

**Evidence tags used in every claim:**
* **CODE** — read in the repository working tree at the time of the audit (file and line or function named).
* **LIVE-DB** — read-only SQL / MCP query against Supabase project `evinazsokefuaxxgrmob` on 2026-12-24 (policies, grants, function bodies, row counts, advisors). No row, policy, function or setting was changed.
* **UNIT** — Node unit tests re-run today with `npx tsx --test` (results in the testing audit).
* **DOCUMENTED** — a result written in a repository report or a test script's recorded outcome (for example the rolled-back live SQL suites). **I did not re-run these in this audit.**
* **NOT VERIFIED** — could not be inspected or executed from this environment (no authenticated manufacturer/supplier browser or device session, no credentials, no native build, Supabase Auth dashboard, Razorpay dashboard).

## 1. The layers

| Layer | What it is | Examples |
|---|---|---|
| Screen | expo-router file in `app/manufacturer` | `newStartProduction.tsx`, `newPurchaseOrderDetails.tsx` |
| Service | Pure rules (`*Rules.ts`) and API wrappers in `services/` | `newProductionStartRules`, `newSupplierPaymentService`, `newBusinessChatService` |
| Repository | `data/repositories/manufacturerSupabaseRepository.ts` (840 lines) for profile/onboarding/taste | |
| Client | `lib/supabase.ts` (anon key + user session; no service-role key in app code) | |
| Backend | Postgres tables with RLS, SECURITY DEFINER RPCs, Edge Functions, Storage, Realtime | see database mapping |

Rule observed in code: screens read through RLS (`.from().select`) or call RPC/Edge Function; money, stock and state transitions are server-side. The only direct table writes by the manufacturer are listed in the database mapping §1.

## 2. End-to-end flows (CODE unless tagged)

### 2.1 Requirement → quotation → purchase order
1. `newSupplierHub` → `newSupplierHubService` → Edge `new-supplier-hub` `marketplace` / `get_listing` (approved manufacturer or admin).
2. "Request" → Edge `new-supplier-hub` `submit_requirement` → row in `new_manufacturer_requirements` (Realtime to supplier).
3. Chat: `newBusinessChatService` → Edge `new-business-chat` (`open_conversation`, `send_message`, `create_quotation` by supplier, `respond_quotation`/`update_quotation_status`); revision request → RPC `new_quotation_request_revision`.
4. Accepted/fulfilled requirement → RPC `new_po_from_requirement` (idempotent) → `new_purchase_orders`.
LIVE-DB evidence: 7 requirements fulfilled, 12 POs, 12 chat quotations (11 Accepted).

### 2.2 Payment (B2B, Razorpay Test Mode)
Supplier creates the payment request (Edge `new-b2b-payments` `create`; amount taken from the PO in the DB, paise). Manufacturer presses **Pay Now** → `pay_now`/`checkout_config` → Razorpay checkout → `verify` (HMAC check with the server-held secret, Razorpay payment fetch, only `captured`, amount/order/currency must match) → `new_supplier_payment_requests` PAID + history row. Keys are held only in Edge Function secrets (not read or shown). Evidence: 10 PAID rows; failure paths unverified (H-01).

### 2.3 Delivery and receipt
Supplier advances shipments (RPC `new_ship_advance`; proof photos to bucket `new-shipment-proofs`) → manufacturer sees stages via Realtime (`new_shipments`, `new_shipment_stage_history`) → `newMaterialReceiving` → RPC `new_receive_goods` (accepted + rejected + damaged = received; idempotency key; photos to `material-receipt-photos`) → `new_material_receipts`, `new_raw_material_lots`, `new_raw_material_ledger`, PO status PARTIALLY_RECEIVED/RECEIVED. LIVE-DB: 10 shipments DELIVERED, 15 receipts, 16 lots.

### 2.4 Production to customer stock
`newStartProduction` → draft in `new_production_drafts` → RPC `new_start_production_from_draft` (checks approved manufacturer; lot consumption recorded in `new_batch_lot_consumption` and `new_batch_allocations`) → `newPreservationManagement` (`new_batch_preservation`) → `newQualityFinishedStock` → RPC `new_complete_production` (owner, IN_PRODUCTION, produced ≤ 125 % of plan) → `newJarPackaging` (`new_batch_packing`) → `newMakeAvailable` → RPC `new_batch_publish` → `new_finished_batch_stock` / `new_batch_publications` (Realtime to customer stock). LIVE-DB: 2 batches (1 QC_APPROVED), 1 packing, 1 publication.

### 2.5 Customer orders
`newCustomerOrders` → `newCustomerOrderService` → Edge `new-customer-orders` `manufacturer_orders` (approved manufacturer only; other manufacturers' items, customer e-mail and payment references stripped) → `assign_batches`, `update_status` → fulfilment rows (`new_manufacturer_order_fulfillments`, Realtime). LIVE-DB: 16 fulfilments (DELIVERED 3, NEW_ORDER 1, REJECTED 3, CANCELLED 9).

### 2.6 Notebook digitization
Photo/PDF → bucket `new-notebook-uploads` → Edge `new-notebook-tools` `notebook_ocr` (approved manufacturer) → parsed rows (`notebookOcrParser`) → review → Excel export → `newSalesVerification`. Accuracy NOT VERIFIED.

## 3. Manufacturer ↔ Supplier ↔ Customer connections (Section 8)

| From → To | Mechanism | Data object |
|---|---|---|
| Manufacturer → Supplier | requirement, chat, quotation response, PO, Pay Now | `new_manufacturer_requirements`, `new_business_*`, `new_purchase_orders`, `new_supplier_payment_requests` |
| Supplier → Manufacturer | listing, quotation, shipment, invoice | `new_supplier_ingredients`, `new_business_chat_quotations`, `new_shipments`, `new_supplier_invoices` |
| Manufacturer → Customer | publish packed batch; set availability; price publish; home content | `new_finished_batch_stock`, `new_batch_publications`, `customer_products`, `new_combo_offers` |
| Customer → Manufacturer | order routed to the mapped manufacturer | `new_product_manufacturer_map`, `new_manufacturer_order_fulfillments` |
| Shop owner ↔ Manufacturer | shop requests, outlet dispatch | `new_shop_requests`, `new_outlet_orders` (0 rows live) |
| Admin → Manufacturer | approval, product mapping, recipe review | `admin_review_manufacturer_application`, `new_admin_assign_product`, `new_recipe_review` |

## 4. Security properties of the flow (CODE + LIVE-DB)

* No service-role key or Razorpay secret value appears in app code (search; see security audit §8).
* Every manufacturer RPC inspected is SECURITY DEFINER, has no `anon` EXECUTE, and scopes by `auth.uid()` or a role helper (database mapping §3).
* The manufacturer cannot write finished stock, packing, publications, lots or ledger directly (SELECT-only policies); they can only act through RPCs.
* Realtime respects the same RLS policies as `SELECT`.
