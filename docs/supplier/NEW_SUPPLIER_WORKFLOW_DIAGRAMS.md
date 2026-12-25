# NEW_SUPPLIER_WORKFLOW_DIAGRAMS — Supplier Role Technical Audit (Section 10)

Diagrams are Mermaid and show what the code/database enforces (CODE / LIVE-DB), not runtime observation.

**Evidence tags used in every claim:**
* **CODE** — read in the repository working tree at the time of the audit (file and line or function named).
* **LIVE-DB** — read-only SQL / MCP query against Supabase project `evinazsokefuaxxgrmob` on 2026-12-24 (policies, grants, function bodies, row counts, advisors). No row, policy, function or setting was changed.
* **UNIT** — Node unit tests re-run today with `npx tsx --test` (results in the testing audit).
* **DOCUMENTED** — a result written in a repository report or a test script's recorded outcome (for example the rolled-back live SQL suites). **I did not re-run these in this audit.**
* **NOT VERIFIED** — could not be inspected or executed from this environment (no authenticated manufacturer/supplier browser or device session, no credentials, no native build, Supabase Auth dashboard, Razorpay dashboard).

## 1. Verification and approval
```mermaid
flowchart TD
  A[register_supplier_onboarding] --> B[newVerificationStatus<br/>upload to bucket supplier-documents]
  B --> C[submit_supplier_application]
  C --> D{Admin review<br/>admin_review_supplier_application}
  D -->|APPROVED| E[All supplier routes open]
  D -->|REJECTED / RESUBMISSION_REQUIRED| B
  B -.->|until approved| F[Only verification and profile routes]
```

## 2. Listing, requirement and quotation
```mermaid
sequenceDiagram
  participant S as Supplier app
  participant H as Edge new-supplier-hub
  participant M as Manufacturer app
  participant C as Edge new-business-chat
  S->>H: create_ingredient (approved supplier only)
  M->>H: marketplace / submit_requirement
  H-->>S: new_manufacturer_requirements (Realtime)
  S->>H: respond_requirement (confirm / reject / fulfil)
  S->>C: send_message, create_quotation
  M->>C: respond_quotation (Accepted / Rejected)
```

## 3. Open request and offer
```mermaid
flowchart TD
  A[Manufacturer open request: open] --> B{Approved suppliers can read<br/>open / offers_received}
  B --> C[Supplier submits offer<br/>status submitted]
  C --> D[Supplier may withdraw -> withdrawn]
  C --> E[Manufacturer accepts<br/>new_accept_open_request_offer]
```
Live: 1 offer `submitted`; no acceptance in live data.

## 4. Purchase order and payment
```mermaid
sequenceDiagram
  participant S as Supplier
  participant P as Edge new-b2b-payments
  participant R as Razorpay
  participant M as Manufacturer
  M->>M: new_po_from_requirement
  S->>P: create (amount from PO)
  M->>P: pay_now / verify
  P->>R: fetch payment, HMAC check
  P-->>S: PAID; PO CONFIRMED (new_po_auto_accept)
  Note over S,P: cancel / failure / webhook not exercised (H-01, M-04)
```
Order buckets in the app (`newSupplierOpsRules`): NEW (awaiting payment) → CONFIRMED → PREPARING → COMPLETED / CANCELLED.

## 5. Shipment stages
```mermaid
stateDiagram-v2
  [*] --> PREPARING
  PREPARING --> ORDER_PREPARED
  ORDER_PREPARED --> PACKAGING_COMPLETED
  PACKAGING_COMPLETED --> READY_FOR_DISPATCH
  READY_FOR_DISPATCH --> DISPATCHED
  DISPATCHED --> IN_TRANSIT
  IN_TRANSIT --> OUT_FOR_DELIVERY
  OUT_FOR_DELIVERY --> REACHED_DESTINATION
  REACHED_DESTINATION --> DELIVERED: proof file required
  PREPARING --> CANCELLED
```
Stages are the live CHECK constraint `new_shipments_stage_check`; the order follows `SHIPMENT_STAGES` in `services/newSupplierOpsRules.ts`; the DELIVERED proof rule is in the same file. Live: 10 shipments, all DELIVERED.

## 6. Invoice and receivable
```mermaid
flowchart LR
  A[PO delivered / received] --> B[new_supplier_generate_invoice<br/>ISSUED]
  B --> C[new_supplier_receivables view]
  C --> D[new_supplier_record_receipt]
  D --> E[Paid / partially paid]
```
Live: 11 invoices ISSUED, 0 receipts.

## 7. Godown stock transfer
```mermaid
flowchart LR
  A[Godown A inventory] --> B[new_transfer_stock]
  B --> C[Godown B inventory]
  B --> D[(new_godown_stock_ledger)]
```
Not exercised (1 godown live).
