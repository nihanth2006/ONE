# NEW_MANUFACTURER_MODULE_OVERVIEW — Manufacturer Role Technical Audit (Section 1)

**Evidence tags used in every claim:**
* **CODE** — read in the repository working tree at the time of the audit (file and line or function named).
* **LIVE-DB** — read-only SQL / MCP query against Supabase project `evinazsokefuaxxgrmob` on 2026-12-24 (policies, grants, function bodies, row counts, advisors). No row, policy, function or setting was changed.
* **UNIT** — Node unit tests re-run today with `npx tsx --test` (results in the testing audit).
* **DOCUMENTED** — a result written in a repository report or a test script's recorded outcome (for example the rolled-back live SQL suites). **I did not re-run these in this audit.**
* **NOT VERIFIED** — could not be inspected or executed from this environment (no authenticated manufacturer/supplier browser or device session, no credentials, no native build, Supabase Auth dashboard, Razorpay dashboard).

## 1. Purpose of the module

The manufacturer role runs the production side of the PicklePro / "MA INTI PACHALLU" business: buy raw material from suppliers, receive and store it, make pickle batches from recipes, record preservation, quality and packaging, publish packed jars to customer stock, fulfil customer and shop orders, and read analytics. All data lives in Supabase (project `evinazsokefuaxxgrmob`); the app is React Native Expo (TypeScript, expo-router). There is no other backend.

## 2. Who can use it

| Rule | Source |
|---|---|
| User must be signed in and hold the active role `manufacturer` (admins also pass) | CODE `services/newVerificationStatusRules.ts:resolveSectionAccess`, `services/newAuthSecurityGuard.ts` |
| Until the manufacturer profile status is `APPROVED` only `/manufacturer/onboarding-status` and `/manufacturer/profile` are open | CODE (layout guard + second redirect effect) |
| Approval is set only by an admin (`admin_review_manufacturer_application`); a guard trigger blocks self-approval by direct UPDATE | LIVE-DB function/trigger source read |
| Live data: 2 manufacturer profiles (both APPROVED), 2 active `manufacturer` roles | LIVE-DB |

## 3. Size of the module (counted from files)

| Item | Count |
|---|---|
| Route files in `app/manufacturer` | **80** (78 screens + 2 layouts); tab screens 6 |
| `onPress` handlers extracted | **407** in 70 files |
| Manufacturer UI components | 12 files in `components/manufacturer` + 5 shared (`components/common`) + 4 navigation + analytics dashboard + order invoice modal |
| Service modules imported by these screens (incl. store, data, lib) | 90 |
| Tables / views referenced | 69 (1 missing live) |
| RPCs referenced | 45 (1 missing live) |
| Edge Functions called | 7 (+ `new-admin-verification` for admin screens) |
| Storage buckets used | `manufacturer-documents`, `material-receipt-photos`, `business-chat-attachments`, `new-notebook-uploads`, `product-images`, `new-shipment-proofs` (supplier side) |

## 4. Functional areas (13 sections in the screen document)

A onboarding/profile · B home and More menu · C four-stage workflow hub · D procurement (supplier hub, open requests, requirements, POs, supplier payments, chat) · E receiving and raw inventory · F recipes · G production → preservation → quality → packaging → make available · H cost and pricing · I customer orders and storefront · J shop owners and outlets · K analytics, forecasting, reports · L notebook digitization and sales verification · M taste/complaints plus admin screens that live in the folder.

## 5. The core business flow (one line per stage)

Supplier listing → manufacturer requirement → chat quotation → purchase order → payment (Razorpay Test Mode) → shipment → goods receipt → raw lots → recipe → production batch → preservation/maturation → quality quantity → packaging → publish to customer stock → customer order → fulfilment. Each arrow is a Supabase RPC or Edge Function call, never a client-side table write (see the flow and diagram documents).

## 6. How well it is evidenced

14 of 47 features are *Implemented and verified* (real rows in the live database in states produced by the flow, plus recorded rolled-back tests); 23 are *Implemented but not live-tested*; 5 partial; 2 unknown. No authenticated manufacturer browser/device session was run in this audit. Full table: `NEW_MANUFACTURER_TECHNICAL_AUDIT_REPORT.md`.

## 7. Related documents

`NEW_MANUFACTURER_FOLDER_STRUCTURE`, `…_ROUTE_MAPPING`, `…_SCREEN_FUNCTIONALITY`, `…_BUTTON_CLICK_MAPPING`, `…_SUPABASE_DATABASE_MAPPING`, `…_FRONTEND_BACKEND_FLOW`, `…_AUTH_SECURITY_AUDIT`, `…_WORKFLOW_DIAGRAMS`, `…_TESTING_AUDIT`, `…_BUGS_AND_FINDINGS`, `…_TECHNICAL_AUDIT_REPORT`, `…_EXECUTIVE_SUMMARY`.
