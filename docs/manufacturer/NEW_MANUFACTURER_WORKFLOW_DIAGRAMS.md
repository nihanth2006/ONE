# NEW_MANUFACTURER_WORKFLOW_DIAGRAMS — Manufacturer Role Technical Audit (Section 10)

Diagrams are Mermaid. Each shows what the code/database enforces (CODE / LIVE-DB), not what was observed at runtime. Status names are the ones used by RPCs and tables.

**Evidence tags used in every claim:**
* **CODE** — read in the repository working tree at the time of the audit (file and line or function named).
* **LIVE-DB** — read-only SQL / MCP query against Supabase project `evinazsokefuaxxgrmob` on 2026-12-24 (policies, grants, function bodies, row counts, advisors). No row, policy, function or setting was changed.
* **UNIT** — Node unit tests re-run today with `npx tsx --test` (results in the testing audit).
* **DOCUMENTED** — a result written in a repository report or a test script's recorded outcome (for example the rolled-back live SQL suites). **I did not re-run these in this audit.**
* **NOT VERIFIED** — could not be inspected or executed from this environment (no authenticated manufacturer/supplier browser or device session, no credentials, no native build, Supabase Auth dashboard, Razorpay dashboard).

## 1. Onboarding and approval
```mermaid
flowchart TD
  A[Register + role manufacturer<br/>register_manufacturer_role] --> B[onboarding-status wizard<br/>documents -> bucket manufacturer-documents]
  B --> C[submit_manufacturer_application]
  C --> D{Admin review<br/>admin_review_manufacturer_application}
  D -->|APPROVED| E[All manufacturer routes open]
  D -->|REJECTED / RESUBMISSION_REQUIRED| B
  B -.->|until approved| F[Only onboarding-status and profile routes]
```

## 2. Requirement to purchase order
```mermaid
sequenceDiagram
  participant M as Manufacturer app
  participant H as Edge new-supplier-hub
  participant C as Edge new-business-chat
  participant DB as Supabase DB
  M->>H: marketplace / get_listing
  M->>H: submit_requirement
  H->>DB: insert new_manufacturer_requirements
  M->>C: open_conversation, send_message
  C->>DB: chat rows (RLS: participants)
  Note over C,DB: supplier create_quotation, manufacturer respond_quotation
  M->>DB: RPC new_po_from_requirement (idempotent)
  DB-->>M: new_purchase_orders row
```

## 3. B2B payment (Razorpay Test Mode)
```mermaid
sequenceDiagram
  participant S as Supplier
  participant P as Edge new-b2b-payments
  participant R as Razorpay
  participant M as Manufacturer
  S->>P: create (amount from PO, paise)
  P->>R: create order
  M->>P: pay_now / checkout_config
  M->>R: Checkout (netbanking / UPI / card)
  M->>P: verify (order, payment, signature)
  P->>R: fetch payment
  P->>P: HMAC check, status captured, amount/order match
  P-->>M: PAID + history row
  Note over P,R: failure / cancel / webhook paths: not run (H-01, M-04)
```

## 4. Delivery and goods receipt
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
  REACHED_DESTINATION --> DELIVERED
  PREPARING --> CANCELLED
```
Shipment stages are the values of the live CHECK constraint `new_shipments_stage_check` (LIVE-DB). After delivery the manufacturer records a receipt with `new_receive_goods` (accepted + rejected + damaged = received, idempotency key); the purchase order becomes PARTIALLY_RECEIVED while a balance remains and RECEIVED when complete (statuses seen live: CONFIRMED, DISPATCHED, PARTIALLY_RECEIVED, RECEIVED).

## 5. Production batch lifecycle
```mermaid
stateDiagram-v2
  [*] --> DRAFT_ROW: select pickle (new_production_drafts row, not a batch status)
  DRAFT_ROW --> IN_PRODUCTION: new_start_production_from_draft
  IN_PRODUCTION --> MATURING: new_complete_production, maturation days > 0
  IN_PRODUCTION --> QC_PENDING: new_complete_production, no maturation
  MATURING --> QC_PENDING: preservation completed
  QC_PENDING --> QC_APPROVED: quantity confirmed
  QC_PENDING --> NEEDS_REVIEW
  QC_PENDING --> QC_REJECTED
  QC_APPROVED --> PACKING: new_batch_packing row (separate table)
  PACKING --> PUBLICATION: new_batch_publish (separate tables)
```
Batch statuses are the values of the live CHECK constraint `new_production_batches_status_check`: IN_PRODUCTION, MATURING, QC_PENDING, NEEDS_REVIEW, QC_APPROVED, QC_REJECTED. Packing and publication are recorded in `new_batch_packing` and `new_batch_publications` / `new_finished_batch_stock`, not as batch statuses. `new_recall_batch` (reason required, owner or admin) acts on the batch, its stock and open orders; the status values it writes were not mapped in this audit. The exact transitions drawn between statuses follow function source and documented tests; I did not execute them. Live batches: IN_PRODUCTION 1, QC_APPROVED 1.

## 6. Customer order fulfilment (manufacturer view)
```mermaid
flowchart LR
  O[Customer order] --> RT[Routing by new_product_manufacturer_map]
  RT --> F[new_manufacturer_order_fulfillments NEW_ORDER]
  F -->|accept + assign batches| P[Preparing]
  F -->|reject| X[REJECTED]
  P --> D[Dispatched] --> V[DELIVERED]
  F -->|customer/system cancel| C[CANCELLED]
```
Live distribution: NEW_ORDER 1, REJECTED 3, DELIVERED 3, CANCELLED 9.

## 7. Open request and offers
```mermaid
flowchart TD
  A[Manufacturer publishes open request] --> B{Approved suppliers see it<br/>status open / offers_received}
  B --> C[Supplier submits offer]
  C --> D[Manufacturer: Accept Offer<br/>new_accept_open_request_offer]
  D --> E[Requirement + chat created]
  A --> F[Close / Cancel request]
```
Live: 2 requests (open 1, cancelled 1), 1 offer submitted; no accepted offer in live data.

## 8. Cost and price publication
```mermaid
flowchart LR
  A[Batch completed: produced kg] --> B[new_cost_calculate<br/>material + expenses -> statement]
  C[Packaging / labour inputs<br/>new_cost_input_save] --> D[Admin/owner review<br/>new_cost_input_review]
  B --> E[newPricePublish]
  D --> E
  E --> F[Approve and publish to Explore<br/>history in new_product_price_history]
```
Owner decision on the pricing source is pending (O-06).

## 9. Shop-owner request (no live data)
```mermaid
flowchart LR
  S[Shop owner request] --> R[new_shop_requests]
  R --> A[Manufacturer: approve / adjust / reject]
  A --> P[Prepare + dispatch from outlet stock]
  P --> D[Delivered + invoice]
```

## 10. Notebook digitization
```mermaid
flowchart LR
  U[Photo or PDF] --> B[bucket new-notebook-uploads]
  B --> O[Edge new-notebook-tools notebook_ocr<br/>approved manufacturer]
  O --> R[Parsed rows]
  R --> E[Review and edit]
  E --> X[Excel export] 
  E --> V[newSalesVerification]
```
