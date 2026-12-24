# NEW_SUPPLIER_FRONTEND_BACKEND_FLOW — Supplier Role Technical Audit (Sections 7 and 8)

**Evidence tags used in every claim:**
* **CODE** — read in the repository working tree at the time of the audit (file and line or function named).
* **LIVE-DB** — read-only SQL / MCP query against Supabase project `evinazsokefuaxxgrmob` on 2026-12-24 (policies, grants, function bodies, row counts, advisors). No row, policy, function or setting was changed.
* **UNIT** — Node unit tests re-run today with `npx tsx --test` (results in the testing audit).
* **DOCUMENTED** — a result written in a repository report or a test script's recorded outcome (for example the rolled-back live SQL suites). **I did not re-run these in this audit.**
* **NOT VERIFIED** — could not be inspected or executed from this environment (no authenticated manufacturer/supplier browser or device session, no credentials, no native build, Supabase Auth dashboard, Razorpay dashboard).

## 1. The layers

| Layer | What it is | Examples |
|---|---|---|
| Screen | expo-router file in `app/supplier` | `newSupplierOrderDetail.tsx`, `newManageDelivery.tsx` |
| Service | API wrappers and pure rules in `services/` | `newSupplierOpsService`, `newSupplierHubService`, `newSupplierOpsRules`, `newSupplierPaymentService` |
| Repository | `data/repositories/newSupplierVerificationRepository.ts` (verification/documents) | |
| Client | `lib/supabase.ts` (anon key + user session; no service-role key in app code) | |
| Backend | Postgres tables with RLS, SECURITY DEFINER RPCs, triggers, Edge Functions, Storage, Realtime | see database mapping |

## 2. End-to-end flows (CODE unless tagged)

### 2.1 Verification
`newVerificationStatus` → `newSupplierVerificationRepository` → documents to bucket `supplier-documents` + rows in `supplier_documents` (trigger `new_guard_supplier_documents`, `new_after_supplier_document_insert`) → RPC `submit_supplier_application` → admin `admin_review_supplier_application` → `supplier_profiles.status` APPROVED. LIVE-DB: 2 APPROVED, 1 DRAFT, 12 documents.

### 2.2 Listing and stock
`newAddIngredient` → photos to `fpo-marketplace-media` → Edge `new-supplier-hub` `create_ingredient` / `update_ingredient` → `new_supplier_ingredients` (trigger requires approved supplier, locks reserved/sold) → MOQ via RPC `new_supplier_set_min_order` → visible to approved manufacturers in the marketplace (`marketplace` action). LIVE-DB: 7 listings.

### 2.3 Requirement / open request → quotation → purchase order
Manufacturer `submit_requirement` creates `new_manufacturer_requirements` (Realtime to supplier) → supplier `respond_requirement` (confirm/reject/fulfil) or, for open requests, `newOpenRequestService.submitResponse` (offer row, guard trigger) → quotation in chat (`create_quotation`, manufacturer `respond_quotation`) → RPC `new_po_from_requirement` by the manufacturer creates the PO. LIVE-DB: 7 requirements fulfilled, 12 quotations (11 Accepted), 12 POs.

### 2.4 Payment (B2B, Razorpay Test Mode)
Supplier opens the payment-request modal in the chat workspace → Edge `new-b2b-payments` `create` (amount from the PO in the DB, in paise) → manufacturer pays (`pay_now`) → `verify` (HMAC, Razorpay fetch, only `captured`, amount/order match) → PO moves to CONFIRMED (trigger `new_po_auto_accept` stamps `supplier_confirmed_at`). Supplier may `cancel` an unpaid request. Evidence: 10 PAID rows; cancel/failure/duplicate/webhook unproven (H-01).

### 2.5 Fulfilment
`newSupplierOrderDetail` "Start preparing" → RPC `new_ship_create(p_purchase_order_id, p_quantity, p_godown_id, p_ingredient_id)` (partial shipments allowed, per the header comment of `newSupplierOrderDetail.tsx`; how stock is deducted was not traced) → `newManageDelivery` → RPC `new_ship_advance(p_shipment_id, p_to_stage, p_details)` per stage; DELIVERED needs a proof file (rule `newSupplierOpsRules`; upload to `new-shipment-proofs`) → manufacturer records receipt (`new_receive_goods`) → PO PARTIALLY_RECEIVED/RECEIVED. LIVE-DB: 10 shipments DELIVERED, 82 stage rows, 15 receipts.

### 2.6 Invoice and receivables
"Generate invoice" → RPC `new_supplier_generate_invoice(po, tax rate, due date, notes)` → `new_supplier_invoices` (billing guard trigger) → view `new_supplier_receivables` → "Record receipt" → RPC `new_supplier_record_receipt` → `new_supplier_invoice_receipts` (0 rows today). LIVE-DB: 11 invoices ISSUED.

### 2.7 Godown stock transfer
`newGodownDetail` "Transfer stock" → RPC `new_transfer_stock(p_ingredient_id, p_to_godown_id, p_quantity_kg, p_note)` → ledger view. Never exercised (1 godown).

## 3. Supplier ↔ Manufacturer ↔ Customer connections (Section 8)

| From → To | Mechanism | Data object |
|---|---|---|
| Supplier → Manufacturer | listings, offers, quotations, shipments, invoices | `new_supplier_ingredients`, `new_open_request_offers`, `new_business_chat_quotations`, `new_shipments`, `new_supplier_invoices` |
| Manufacturer → Supplier | requirements, quotation responses, POs, Pay Now | `new_manufacturer_requirements`, `new_purchase_orders`, `new_supplier_payment_requests` |
| Supplier → Customer | none directly; customers see only the manufacturer's published products | — |
| Admin → Supplier | approval and document review | `admin_review_supplier_application`, `admin_set_supplier_document_status` |

## 4. Security properties of the flow (CODE + LIVE-DB)

* No service-role key or Razorpay secret value appears in app code (search; see security audit).
* Every supplier RPC read is SECURITY DEFINER, no `anon` EXECUTE, and checks approval or ownership.
* A supplier cannot write purchase orders, shipments, invoices or payment rows directly (SELECT-only grants); changes go through RPCs.
* A supplier cannot change `reserved_quantity_kg` or `sold_quantity_kg` of a listing (trigger).
