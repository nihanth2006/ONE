# NEW_MANUFACTURER_TECHNICAL_AUDIT_REPORT — PicklePro Manufacturer Role (Sections 13 and 14, consolidated)

| | |
|---|---|
| **Audit date** | 2026-12-24 |
| **Scope** | Manufacturer role only. Admin screens that live in `app/manufacturer` are listed but not audited. Customer (separate audit), Supplier (separate audit) and Shop Owner were not changed. |
| **Nature** | Inspection and documentation. **No application code, Supabase table, policy, function, Edge Function or record was changed.** No payment, order or data was created. |
| **Method** | Source reading with scripted extraction; read-only SQL on project `evinazsokefuaxxgrmob`; re-run of the unit suite and type-check; reading of repo test reports. |
| **Not done** | Any authenticated live browser/device session as a manufacturer; re-execution of `supabase/tests/*` suites; native builds; any new payment. |
| **Companion documents** | `NEW_MANUFACTURER_MODULE_OVERVIEW`, `…_FOLDER_STRUCTURE`, `…_ROUTE_MAPPING`, `…_SCREEN_FUNCTIONALITY`, `…_BUTTON_CLICK_MAPPING`, `…_SUPABASE_DATABASE_MAPPING`, `…_FRONTEND_BACKEND_FLOW`, `…_AUTH_SECURITY_AUDIT`, `…_WORKFLOW_DIAGRAMS`, `…_TESTING_AUDIT`, `…_BUGS_AND_FINDINGS`, `…_EXECUTIVE_SUMMARY` |

## 1. Feature implementation status (Section 13)

Only these statuses are used: **Implemented and verified**, **Implemented but not live-tested**, **Partially implemented**, **Mocked**, **Not implemented**, **Blocked**, **Unknown**.

"Implemented and verified" is used only where real rows exist in the live database in a state that only the feature's own RPC/Edge Function produces, and a recorded test agrees. It does **not** mean I ran the screen: where the evidence is a result written in an earlier report that I did not re-run, the note says DOCUMENTED. The producer of the live rows (UI, script or service role) is not recorded.

| # | Feature | Status | Evidence / reason |
|---|---|---|---|
| 1 | Role guard and approval gating of manufacturer routes | Implemented but not live-tested | UNIT `newVerificationStatusRules`, `newRoleNavigationRules`, `newAuthSecurityGuard` pass; layout guard read; no authenticated browser session run |
| 2 | Onboarding application and document upload | Implemented but not live-tested | CODE wizard + RPC `submit_manufacturer_application`; LIVE-DB 2 profiles (both APPROVED), 9 documents; wizard not driven in this audit |
| 3 | Business profile (view, edit, guard trigger) | Partially implemented | CODE; guard trigger source read; but credential rows fall back to hard-coded sample values when a field is empty (M-05); screen not run |
| 4 | Settings screen: team permissions, tolerances, audit log | Mocked | `settings.tsx` shows a hard-coded team, local-only toggles and the audit trail from local mock store data; has a "Reset all prototype demo data" button |
| 5 | Home dashboard (`new_mfg_home_overview`) | Implemented but not live-tested | CODE; RPC exists with `auth.uid()` + approval check; not run |
| 6 | Four-stage Workflow hub | Implemented but not live-tested | CODE `services/newMfgStages.ts`; UNIT `newManufacturerSectionsRules` |
| 7 | Supplier marketplace browse and listing detail | Implemented but not live-tested | Edge Function `new-supplier-hub` deployed (verify_jwt true); 7 live listings; DOCUMENTED rolled-back + visual tests; screens not run here |
| 8 | Requirement submission and tracking per procurement ID | Implemented and verified | LIVE-DB 7 requirements, all fulfilled; DOCUMENTED MFG10c/MFG14 |
| 9 | Open requests (publish, offers, cancel) | Implemented but not live-tested | LIVE-DB open 1 / cancelled 1; 1 offer `submitted`; RPC `new_accept_open_request_offer` exists; **no accepted offer exists in live data** |
| 10 | Business chat: messages, attachments, quotations | Implemented and verified | LIVE-DB 14 conversations, 88 messages, 12 quotations (Accepted 11, Rejected 1); UNIT chat rules; device Realtime delivery not verified |
| 11 | Quotation revision request (`new_quotation_request_revision`) | Implemented but not live-tested | CODE + function source (owner check, status guard); no live revision recorded |
| 12 | Purchase order creation from requirement (idempotent) | Implemented and verified | LIVE-DB 12 purchase orders; `new_po_from_requirement` exists; DOCUMENTED MFG13/14 |
| 13 | PO lifecycle and credit terms | Implemented and verified | LIVE-DB PO states CONFIRMED, DISPATCHED, PARTIALLY_RECEIVED ×6, RECEIVED ×3 (1 on CREDIT); UNIT `newManufacturerPoLifecycleContracts` |
| 14 | B2B payment — successful Razorpay capture (Pay Now) | Implemented and verified | LIVE-DB 10 `new_supplier_payment_requests` all PAID, `razorpay_mode` test, `signature_verified` true, method netbanking, source `checkout_verify`; Edge Function source verifies HMAC + Razorpay fetch + amount/order; who made the payments is not recorded |
| 15 | B2B payment — failure, cancel, abandon, duplicate, webhook | Implemented but not live-tested | No FAILED/CANCELLED row exists; `new_razorpay_webhook_events` 0 rows; webhook source not in repo |
| 16 | Delivery tracking (shipment stages, Realtime) | Implemented and verified | LIVE-DB 10 shipments all DELIVERED, 82 stage-history rows; DOCUMENTED `new_mfg10a` rolled-back test |
| 17 | Goods receipt (accepted / rejected / damaged, idempotent) | Implemented and verified | LIVE-DB 15 receipts, 6 POs PARTIALLY_RECEIVED; DOCUMENTED `new_mfg_02_receiving_tests` |
| 18 | Raw-material inventory (lots, ledger, FIFO allocation) | Implemented and verified | LIVE-DB 16 lots, 20 ledger rows; UNIT `newFifoBatchAllocationRules` |
| 19 | Opening stock with mandatory evidence | Implemented but not live-tested | RPC `new_raw_opening_stock` source read (approved-manufacturer gate); live ledger has no confirmed opening-stock row identified |
| 20 | Material requirement planner (MRP) | Implemented but not live-tested | UNIT `newProcurementChainRules`, `newProcurementRules`; screen not run |
| 21 | Recipe library (56 templates) | Implemented and verified | LIVE-DB 56 templates, all VERIFIED |
| 22 | Own recipe create / edit / use template | Implemented but not live-tested | LIVE-DB 3 recipes, all DRAFT; UNIT; admin review flow not exercised in live data |
| 23 | Start production from draft | Implemented and verified | LIVE-DB 2 batches, 1 draft; RPC gate read; DOCUMENTED MFG12 rolled-back suite |
| 24 | Preservation and maturation record | Implemented and verified | LIVE-DB 2 preservation rows; DOCUMENTED `new_mfg9_preservation_e2e_tests`; UNIT `newPreservationContracts` |
| 25 | Batch recall (`new_recall_batch`) | Implemented but not live-tested | CODE + source (owner or admin, reason ≥ 3 chars); no recalled batch in live data |
| 26 | Production quantity confirmation / QC | Implemented and verified | LIVE-DB 1 batch QC_APPROVED, 1 inspection; DOCUMENTED MFG15 15/15 |
| 27 | Jar packaging calculator and save | Implemented and verified | LIVE-DB 1 packing row; UNIT `newJarPackagingRules`, `newJarChunkLayout` |
| 28 | Push packed batch to customer stock | Implemented and verified | LIVE-DB 1 publication, 1 finished-stock row; DOCUMENTED `new_mfg10b`, `new_mfg15_publish_without_recipe` |
| 29 | Batch cost simulator | Implemented but not live-tested | UNIT `newCostSimulatorBatch`; `new_batch_cost_statements` 0 rows |
| 30 | Product cost inputs with evidence | Implemented but not live-tested | RPC `new_cost_input_save` / `new_cost_input_review`; `new_product_cost_inputs` 0 rows |
| 31 | Price publishing to Customer Explore | Partially implemented | Screen exists; `new_product_price_history` 0 rows; pricing source decision pending with the owner (16 products differ) |
| 32 | Customer order handling (list, assign batch, status, invoice) | Implemented but not live-tested | Edge Function `new-customer-orders`; LIVE-DB 16 fulfilments (DELIVERED 3, NEW_ORDER 1, REJECTED 3, CANCELLED 9); manufacturer-side actions not driven here |
| 33 | Out-of-stock management and manual availability | Implemented but not live-tested | RPC `new_manufacturer_set_manual_availability` source read; UNIT `newOutOfStockRules` |
| 34 | Customer home management (combos, featured, promo line) | Implemented but not live-tested | CODE; LIVE-DB 2 combo offers; not run |
| 35 | Shop-owner requests, outlet stock list, packet calculator, outlet sales history (Supabase-backed) | Implemented but not live-tested | `newShopRequests`, `newShopOutletStock`, `newOutletSalesHistory`, `newPacketCalculator`; `new_shop_requests` 0, `new_outlet_stock_listings` 0 rows; never exercised on live data |
| 36 | Registered outlets and outlet orders (Supabase-backed) | Partially implemented | `newRegisteredShops` (`new_outlets` 2 rows) and `newOutletOrders` (0 rows) exist but are reachable only through the unlinked hub `newPickleOutletSales` (M-06) |
| 37 | Legacy outlet requests, offers, dispatch, invoices, analytics; leftover stock entry | Mocked | Run on local device state (Zustand) and toasts only; nothing is written to Supabase (M-06) |
| 38 | Analytics, demand forecasting, reports | Implemented but not live-tested | UNIT `newManufacturerAnalyticsEngine`, `newManufacturerForecastAdapters`, `newManufacturerHistory`; `new_sales_records` 56 rows; screens not run |
| 39 | Monthly sales planner; pickle outlet sales | Partially implemented | Screens exist but have no navigation entry (orphans) |
| 40 | Notebook digitization (OCR, review, Excel export) | Implemented but not live-tested | Edge Function `new-notebook-tools` deployed; UNIT `notebookOcrParser`, `newNotebookPdfRules`; OCR accuracy on real notebooks not verified |
| 41 | Sales verification | Implemented but not live-tested | CODE; not run |
| 42 | Taste feedback and complaint classification | Implemented but not live-tested | RPC `new_manufacturer_taste_feedback`; LIVE-DB 2 feedback rows; not run |
| 43 | Taste attribute submissions and approvals | Partially implemented | Table `manufacturer_taste_attribute_submissions` and RPC `review_taste_attribute_submission` do not exist in the live database; screens would fail |
| 44 | Manufacturer complaints screen and More-menu complaint count | Mocked | Seeded mock array `INITIAL_MANUFACTURER_COMPLAINTS`; screen has no navigation entry but the count appears in the More menu (M-05) |
| 45 | Notifications (in-app inbox) | Implemented but not live-tested | `notifications` 503 rows (platform-wide); not run for this role |
| 46 | Android / iOS native behaviour | Unknown | No native build or device run |
| 47 | Webhook handling of B2B payment events | Unknown | Webhook source not in repo; B2B handling not verifiable |

## 2. Counts (Section 14)

Exact tally of the table in §1 (computed from the rows):

| Status | Rows | Count |
|---|---|---|
| Implemented and verified | 8, 10, 12, 13, 14, 16, 17, 18, 21, 23, 24, 26, 27, 28 | **14** |
| Implemented but not live-tested | 1, 2, 5, 6, 7, 9, 11, 15, 19, 20, 22, 25, 29, 30, 32, 33, 34, 35, 38, 40, 41, 42, 45 | **23** |
| Partially implemented | 3, 31, 36, 39, 43 | **5** |
| Mocked | 4, 37, 44 | **3** |
| Not implemented | – | **0** |
| Blocked | – | **0** |
| Unknown | 46, 47 | **2** |
| **Total** | | **47** |

| Metric | Count | How counted |
|---|---|---|
| Manufacturer route files (`app/manufacturer`) | **80** (78 screens + 2 layouts) | file listing |
| Tab screens / dynamic routes / alias files | **6 / 0 / 1** | file listing |
| Screens not reachable from any menu | **14** (7 with no inbound link + 7 linked only from an unlinked hub; 2 are admin screens) | route reachability |
| Admin screens inside the folder (out of scope) | **8** | file inspection |
| `onPress` handlers | **407** in 70 files | script extraction |
| Tables/views referenced / missing live | **69 / 1** | static search + `pg_class` |
| RPCs referenced / missing live | **45 / 1** | static search + `pg_proc` |
| Edge Functions deployed (project) | **13** (all `verify_jwt` true except the webhook) | `list_edge_functions` |
| Edge Functions the manufacturer app calls | **7** (+1 admin) | code |
| Storage buckets used | **6** | code + LIVE-DB |
| RLS | **109/109** public tables; **138** policies; 4 tables with 0 policies (intentional); 7 views `security_invoker` | LIVE-DB |
| Unit tests: manufacturer-named files | **183** tests in 25 files, 183 pass | `tsx --test` |
| Unit tests: whole repo | **629 run, 628 pass, 1 fail** (customer-only `bun:test` import) | `tsx --test` |
| Type errors (app code, project filter) | **0** | `tsc --noEmit` |
| Findings | **19**: Critical 0 · High 1 · Medium 6 · Low 6 · Observation 6 | `NEW_MANUFACTURER_BUGS_AND_FINDINGS.md` |

## 3. Conclusion

**What is solid.** Manufacturer logic is server-authoritative: stock lots, ledger, production batches, packing and publication can only be changed through SECURITY DEFINER RPCs that check the caller; payment amounts come from the PO in the database; RLS is on for every table. The main business chain (requirement → PO → payment → shipment → receipt → batch → quality → packing → publication) has real rows in the live database and recorded rolled-back test results.

**What is not proven.** No authenticated manufacturer session was run in this audit, so every "works in the app" statement rests on code reading, unit tests, earlier reports and the data left behind by earlier runs. B2B payment failure paths and the webhook are unproven. Shop-owner, costing and price-history features have no live rows.

**What should be fixed first (recommendations, none applied):**
1. H-01 — run the B2B Razorpay failure/cancel matrix before calling payments verified.
2. M-01 — add or remove the missing taste-attribute table/RPC and screens.
3. M-04 — decide the fate of the deployed webhook function (restore the source or remove it).
4. M-02 — decide whether the Test Mode B2B fixture data stays; mark or remove it before Live mode.
5. M-03 — scripted browser/device pass for the manufacturer role.
6. M-05 and M-06 — replace sample credentials, mock audit/complaint data and the device-only outlet screens with real data or remove them.
7. L-01…L-06 — least-privilege grants, admin route guard, unreachable screens, mock remnants, Auth leaked-password protection.

**Overall assessment:** structurally sound and secure by design; **not yet fully verified in live operation**. Suitable for continued Test Mode use; before taking real money, close H-01, M-04 and the unverified areas.
