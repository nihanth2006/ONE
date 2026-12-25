# NEW_SUPPLIER_MODULE_OVERVIEW — Supplier Role Technical Audit (Section 1)

**Evidence tags used in every claim:**
* **CODE** — read in the repository working tree at the time of the audit (file and line or function named).
* **LIVE-DB** — read-only SQL / MCP query against Supabase project `evinazsokefuaxxgrmob` on 2026-12-24 (policies, grants, function bodies, row counts, advisors). No row, policy, function or setting was changed.
* **UNIT** — Node unit tests re-run today with `npx tsx --test` (results in the testing audit).
* **DOCUMENTED** — a result written in a repository report or a test script's recorded outcome (for example the rolled-back live SQL suites). **I did not re-run these in this audit.**
* **NOT VERIFIED** — could not be inspected or executed from this environment (no authenticated manufacturer/supplier browser or device session, no credentials, no native build, Supabase Auth dashboard, Razorpay dashboard).

## 1. Purpose of the module

The supplier role (farmer-producer organisations, FPOs and other raw-material sellers) sells ingredients to manufacturers on the PicklePro / "MA INTI PACHALLU" platform: publish ingredient listings with stock and price, manage godowns, answer manufacturer requirements and open requests, negotiate quotations in chat, receive paid purchase orders, ship with proof of dispatch and delivery, issue invoices and record receipts. All data lives in Supabase (project `evinazsokefuaxxgrmob`); the app is React Native Expo (TypeScript, expo-router). The supplier module reads Supabase only: the earlier mock fallback was removed (CODE header of `services/newSupplierOpsService.ts`).

## 2. Who can use it

| Rule | Source |
|---|---|
| Signed in and holding the active role `supplier` | CODE `resolveSectionAccess` (`services/newVerificationStatusRules.ts`), `useProtectedRoleGuard('supplier')` |
| Until the supplier is approved only `/supplier/newVerificationStatus` and `/supplier/profile` open | CODE |
| Approval is set only by an admin (`admin_review_supplier_application`); trigger `new_guard_supplier_profiles` blocks non-admin changes to status/review fields and direct INSERT | LIVE-DB source read |
| Live data: 3 supplier profiles (APPROVED 2, DRAFT 1); 3 active `supplier` roles | LIVE-DB |

## 3. Size of the module (counted from files)

| Item | Count |
|---|---|
| Route files in `app/supplier` | **36** (34 screens + 2 layouts); tab screens 4; dynamic `[id]` files 4; thin alias files 10 |
| `onPress` handlers extracted | **94** in 21 files |
| Supplier-specific components | `newSupplierOpsUi`, `newSupplierThemeCanvas`, `newSupplierPaymentRequestModal` + shared chat workspace and navigation |
| Service modules imported (incl. store, data, lib) | 37 |
| Tables / views referenced | 25 (all exist live) |
| RPCs referenced | 16 (all exist live) |
| Edge Functions called | 3 (`new-supplier-hub`, `new-business-chat`, `new-b2b-payments`) |
| Storage buckets used | `supplier-documents`, `new-shipment-proofs`, `fpo-marketplace-media`, `business-chat-attachments` |

## 4. Functional areas (11 sections in the screen document)

A verification and profile · B home, hub dashboard and menu · C ingredient listings · D godowns and transfers · E incoming requests · F chat and quotations · G purchase orders · H deliveries and shipments · I invoices and receivables · J quality documents · K analytics and audit.

## 5. The core business flow

Listing → manufacturer requirement or open-request offer → chat quotation → purchase order (confirmed when payment is verified) → shipment with proofs → manufacturer goods receipt → invoice → receipt record. Every arrow is an RPC or Edge Function call.

## 6. How well it is evidenced

10 of 34 features are *Implemented and verified* (real live rows in states produced by the feature's own RPC/trigger plus recorded rolled-back tests); 20 are *Implemented but not live-tested*; 1 partial; 1 not implemented; 2 unknown. No authenticated supplier browser/device session was run in this audit. Full table: `NEW_SUPPLIER_TECHNICAL_AUDIT_REPORT.md`.

## 7. Related documents

`NEW_SUPPLIER_FOLDER_STRUCTURE`, `…_ROUTE_MAPPING`, `…_SCREEN_FUNCTIONALITY`, `…_BUTTON_CLICK_MAPPING`, `…_SUPABASE_DATABASE_MAPPING`, `…_FRONTEND_BACKEND_FLOW`, `…_AUTH_SECURITY_AUDIT`, `…_WORKFLOW_DIAGRAMS`, `…_TESTING_AUDIT`, `…_BUGS_AND_FINDINGS`, `…_TECHNICAL_AUDIT_REPORT`, `…_EXECUTIVE_SUMMARY`.
