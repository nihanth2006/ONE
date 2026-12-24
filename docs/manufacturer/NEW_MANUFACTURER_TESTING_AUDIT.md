# NEW_MANUFACTURER_TESTING_AUDIT — Manufacturer Role Technical Audit (Section 11)

## 0. How results are classified (read this first)

| Type | Meaning | Where it touches Supabase |
|---|---|---|
| **UNIT** | Pure-logic test of a `services/*.test.ts` file run with `npx -y tsx --test` | Never |
| **STATIC CONTRACT** | A `*.test.ts` that reads SQL/source files with `readFileSync` and asserts text | Never (does not execute SQL) |
| **ROLLED-BACK SQL** | SQL script executed against the live DB inside a transaction that is rolled back | Real DB, data not kept |
| **LIVE-API / LIVE-BROWSER** | Real HTTP/Auth/Edge calls or a browser against the deployed project, data kept | Real |
| **USER-PAYMENT** | A real Razorpay Test Mode payment performed by the project owner | Real |
| **DOCUMENTED** | Result written in a repo report; the script exists but **was not re-run by me** | – |
| **NOT TESTED / NOT VERIFIED** | No evidence | – |

**What I personally ran (2026-12-24):**
1. `npx -y tsx --test services/*.test.ts` — whole repo: **629 tests, 628 pass, 1 fail** (74 suites). The failure is `services/newTasteMatcher.test.ts` (imports `bun:test`; customer module; pre-existing).
2. `npx tsc --noEmit -p .` with the project filter — **0 type errors** in app code.
3. Per-file runs of the manufacturer- and supplier-relevant test files (below).
4. Read-only SQL inspections (policies, grants, function sources, counts, advisors). These are inspections, not functional tests.

**What I did not run:** any authenticated browser/device session as a manufacturer; the SQL/Node suites in `supabase/tests/`; native builds; any payment.

## 1. Unit tests mapped to this role (UNIT)
Manufacturer-named test files: **25 files, 183 tests, 183 pass, 0 fail.**

| Test file | Tests | Pass | Fail |
|---|---|---|---|
| `services/newCostSimulatorBatch.test.ts` | 4 | 4 | 0 |
| `services/newFifoBatchAllocationRules.test.ts` | 9 | 9 | 0 |
| `services/newJarChunkLayout.test.ts` | 2 | 2 | 0 |
| `services/newJarPackSize.test.ts` | 11 | 11 | 0 |
| `services/newJarPackagingRules.test.ts` | 8 | 8 | 0 |
| `services/newManualPreservation.test.ts` | 8 | 8 | 0 |
| `services/newManufacturerAnalyticsEngine.test.ts` | 8 | 8 | 0 |
| `services/newManufacturerForecastAdapters.test.ts` | 7 | 7 | 0 |
| `services/newManufacturerHistory.test.ts` | 5 | 5 | 0 |
| `services/newManufacturerPoLifecycleContracts.test.ts` | 7 | 7 | 0 |
| `services/newManufacturerProductionContracts.test.ts` | 8 | 8 | 0 |
| `services/newManufacturerSectionsRules.test.ts` | 6 | 6 | 0 |
| `services/newManufacturerThemeRules.test.ts` | 4 | 4 | 0 |
| `services/newMfg12DirectProduction.test.ts` | 6 | 6 | 0 |
| `services/newMfg13SimpleWorkflow.test.ts` | 10 | 10 | 0 |
| `services/newMfgRedesign.test.ts` | 21 | 21 | 0 |
| `services/newNotebookPdfRules.test.ts` | 4 | 4 | 0 |
| `services/newPhase7ProductionReadiness.test.ts` | 4 | 4 | 0 |
| `services/newPreservationContracts.test.ts` | 6 | 6 | 0 |
| `services/newProcurementChainRules.test.ts` | 7 | 7 | 0 |
| `services/newProcurementRules.test.ts` | 12 | 12 | 0 |
| `services/newProductionStartRules.test.ts` | 6 | 6 | 0 |
| `services/newReadinessModel.test.ts` | 7 | 7 | 0 |
| `services/newSimpleProduction.test.ts` | 9 | 9 | 0 |
| `services/notebookOcrParser.test.ts` | 4 | 4 | 0 |

Shared files that also cover manufacturer behaviour: **6 files, 46 tests, 46 pass.**

| Test file | Tests | Pass | Fail |
|---|---|---|---|
| `services/newBusinessChatRules.test.ts` | 5 | 5 | 0 |
| `services/newChatEdgeRules.test.ts` | 12 | 12 | 0 |
| `services/newRoleNavigationRules.test.ts` | 5 | 5 | 0 |
| `services/newVerificationStatusRules.test.ts` | 9 | 9 | 0 |
| `services/newEdgeFunctionAudit.test.ts` | 7 | 7 | 0 |
| `services/procurementWorkflow.test.ts` | 8 | 8 | 0 |

**Important limit:** 8 of the manufacturer files read SQL or source text rather than executing the logic that matters: `newPreservationContracts`, `newPhase7ProductionReadiness`, `newManufacturerPoLifecycleContracts`, `newManufacturerProductionContracts`, `newManufacturerSectionsRules`, `newMfg12DirectProduction`, `newMfg13SimpleWorkflow`, `newManualPreservation` (STATIC CONTRACT). They prove that the repository SQL and code still contain expected statements, not that the live database behaves that way.

## 2. Recorded database/E2E suites (DOCUMENTED — not re-run)
| Suite / report | Recorded result | Type |
|---|---|---|
| `supabase/tests/new_mfg7_*`, `new_mfg8_*`, `new_mfg9_preservation_e2e_tests.sql` | passes recorded in `supabase/new_MFG7/8/9_*REPORT.md` | ROLLED-BACK SQL |
| `new_mfg10a/b/c_*` (delivery sync, packing + publish, marketplace) | 21/21, 56/56, 11/11 (+ 6/6 + 1/1), 59/59; unit 495/496 at that time (`supabase/new_MFG10_FINAL_REPORT.md`) | ROLLED-BACK SQL |
| `new_mfg12_direct_production_e2e_tests.sql`, `new_mfg13_*` | recorded in `docs/new_DIRECT_PRODUCTION_REPORT.md`, `docs/new_SIMPLIFIED_MANUFACTURER_WORKFLOW_REPORT.md` | ROLLED-BACK SQL |
| `new_mfg14_e2e_supplier_to_receipt_tests.sql`, `new_mfg14_e2e_recipe_to_customer_tests.sql` | MFG-001 … 029+ all PASS (`docs/new_MFG14_E2E_TEST_REPORT.md`); Edge Function layer, browser UI and real Razorpay were BLOCKED then | ROLLED-BACK SQL |
| `new_mfg15_confirmation_authority_tests.sql`, `new_mfg15_publish_without_recipe_tests.sql` | 15/15 + 1 (`docs/new_MFG15_CONFIRMATION_AUTHORITY_REPORT.md`) | ROLLED-BACK SQL |
| `new_mfg16_recipe_link_tests.sql` | recipe-link migration test; result in the session history, not re-run | ROLLED-BACK SQL |
| `new_mfg_01..04_*_tests.sql` (procurement, receiving, production, insights) | recorded in `supabase/NEW_MANUFACTURER_FINAL_REPORT.md` (many items "NOT TESTED"/"PARTIALLY WORKING" at that time) | ROLLED-BACK SQL |
| `new_razorpay_b2b_payment_test.cjs` | produced the Test Mode payments now in the DB (consistent with 10 PAID rows); cleanup not run | LIVE-API |
| `new_po_detail_browser_test.cjs` | PO detail screen browser check; result not re-run | LIVE-BROWSER |
| `new_phase1_rls_tests.sql`, `new_stage5_*_tests.sql` | RLS / privilege checks; not re-run | ROLLED-BACK SQL |

## 3. Testing audit table
| Feature | Test type(s) available | Result | Remaining issues |
|---|---|---|---|
| Route guard / approval gating | UNIT (`newVerificationStatusRules`, `newRoleNavigationRules`) | pass | no live redirect test |
| Onboarding & documents | none for the wizard UI; storage policies read | **Not tested** | upload path not exercised |
| Requirement → PO | ROLLED-BACK SQL (MFG13/14); live rows | documented pass; 7 requirements, 12 POs in DB | not re-run |
| Chat / quotations | UNIT (`newBusinessChat*`, `newChatEdgeRules`); `new_business_chat_edge_test.mjs` | UNIT pass; Edge test not re-run | device Realtime not verified |
| Pay Now (B2B) | LIVE-API script; 10 PAID rows | happy path evidenced | failure paths: none (H-01) |
| Delivery / receipt | ROLLED-BACK SQL (MFG10a, MFG14) | documented pass; 15 receipts in DB | not re-run |
| FIFO / inventory | UNIT (`newFifoBatchAllocationRules`) + DB rows | pass | opening-stock live row not identified |
| Recipes | UNIT; `new_recipe_*_tests.sql` | pass / documented | admin review flow not seen live |
| Production, preservation, QC | UNIT (static + logic); ROLLED-BACK SQL MFG9/12/15 | pass / documented | UI not driven |
| Packaging, publish | UNIT (`newJar*`); ROLLED-BACK SQL MFG10b/15 | pass / documented | |
| Cost / price | UNIT (`newCostSimulatorBatch`); no live rows | unit pass only | 0 statements, 0 price history |
| Customer orders (manufacturer side) | none specific found for the manufacturer actions | **Not tested** by me | data exists (16 fulfilments) |
| Shop owner / outlets | none | **Not tested** | 0 rows |
| Analytics / forecasting | UNIT (engine, adapters, history) | pass | screens not run |
| Notebook OCR | UNIT (parser, PDF rules) | pass | real-image accuracy unknown |
| Taste submissions | none | **Not tested; backend object missing** (M-01) | |
| Native Android/iOS | none | **Not verified** | |

## 4. Evidence gaps (what would make this audit stronger)
1. A scripted browser pass with a manufacturer fixture account (screenshots per screen).
2. Re-run of `supabase/tests/new_mfg*` and `new_stage5_*` suites and record fresh results.
3. B2B Razorpay failure/cancel matrix and webhook test.
4. Negative tests that call each manufacturer RPC as an unrelated customer/supplier user.
5. A device run (Android/iOS) for file pickers, camera and push.
