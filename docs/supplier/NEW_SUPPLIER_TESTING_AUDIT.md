# NEW_SUPPLIER_TESTING_AUDIT — Supplier Role Technical Audit (Section 11)

## 0. How results are classified (read this first)

| Type | Meaning | Where it touches Supabase |
|---|---|---|
| **UNIT** | Pure-logic test of a `services/*.test.ts` file run with `npx -y tsx --test` | Never |
| **STATIC CONTRACT** | A `*.test.ts` that reads SQL/source files and asserts text | Never |
| **ROLLED-BACK SQL** | SQL script run against the live DB inside a transaction that is rolled back | Real DB, data not kept |
| **LIVE-API / LIVE-BROWSER** | Real HTTP/Edge calls or a browser against the deployed project | Real |
| **MOCKED-BROWSER** | Real browser, faked network | Fake |
| **DOCUMENTED** | Result written in a repo report; script exists; **not re-run by me** | – |
| **NOT TESTED / NOT VERIFIED** | No evidence | – |

**What I personally ran (2026-12-24):** whole unit suite `npx -y tsx --test services/*.test.ts` — **629 tests, 628 pass, 1 fail** (`newTasteMatcher.test.ts`, customer-only `bun:test` import); `tsc --noEmit` with the project filter — **0 type errors**; per-file runs of the files below; read-only SQL inspections (not functional tests).

**What I did not run:** any authenticated browser/device session as a supplier; the SQL/Node/Playwright suites in `supabase/tests/`; native builds; any payment.

## 1. Unit tests mapped to this role (UNIT)
Supplier-named files: **8 files, 77 tests, 77 pass, 0 fail.**

| Test file | Tests | Pass | Fail |
|---|---|---|---|
| `services/newSupplierCompletionRules.test.ts` | 16 | 16 | 0 |
| `services/newSupplierHubRules.test.ts` | 10 | 10 | 0 |
| `services/newSupplierManufacturerIntegrationContracts.test.ts` | 8 | 8 | 0 |
| `services/newSupplierModuleContracts.test.ts` | 12 | 12 | 0 |
| `services/newSupplierOpsRules.test.ts` | 17 | 17 | 0 |
| `services/newSupplierPaymentRules.test.ts` | 4 | 4 | 0 |
| `services/newSupplierRealtimeRules.test.ts` | 6 | 6 | 0 |
| `services/newSupplierThemeRules.test.ts` | 4 | 4 | 0 |

Shared files that also cover supplier behaviour: **12 files, 73 tests, 73 pass.**

| Test file | Tests | Pass | Fail |
|---|---|---|---|
| `services/newMarketplaceMoqRules.test.ts` | 2 | 2 | 0 |
| `services/newPaymentApiClient.test.ts` | 3 | 3 | 0 |
| `services/newRazorpayCheckoutContract.test.ts` | 4 | 4 | 0 |
| `services/newBusinessChatIdentity.test.ts` | 8 | 8 | 0 |
| `services/newBusinessChatRules.test.ts` | 5 | 5 | 0 |
| `services/newChatEdgeRules.test.ts` | 12 | 12 | 0 |
| `services/newDeliveryRealtime.test.ts` | 6 | 6 | 0 |
| `services/newDeliveryTrackingRules.test.ts` | 6 | 6 | 0 |
| `services/newAnalyticsViewModels.test.ts` | 6 | 6 | 0 |
| `services/newRoleNavigationRules.test.ts` | 5 | 5 | 0 |
| `services/newVerificationStatusRules.test.ts` | 9 | 9 | 0 |
| `services/newEdgeFunctionAudit.test.ts` | 7 | 7 | 0 |

**Limit:** 3 supplier files are static contract tests that read SQL/source text (`newSupplierModuleContracts`, `newSupplierManufacturerIntegrationContracts`, `newSupplierCompletionRules`); they show the repository still contains the expected statements, not that the live database behaves that way.

## 2. Recorded database/E2E suites (DOCUMENTED — not re-run)
| Suite / report | Recorded result | Type |
|---|---|---|
| `supabase/tests/new_supplier_01_tests.sql`, `new_supplier_02_e2e_tests.sql` (`docs/new_SUPPLIER_MODULE_AUDIT.md`) | shadow-database results 78/78 and 47/47; migration `new_supplier_01_shipments_invoices_ledger.sql` applied 2026-12-19 | ROLLED-BACK / shadow SQL |
| `new_supplier_03_listing_privacy_tests.sql`, `new_supplier_privacy_*` (shadow folder) | privacy migration `new_supplier_02_listing_privacy_policy.sql` **not applied**; privacy not enforced live (M-01) | shadow SQL |
| `new_supplier_e2e_rollback.sql`, `new_supplier_full_flow_rollback.sql`, `new_supplier_inventory_rollback.sql` | rolled-back supplier flows; results in repo reports | ROLLED-BACK SQL |
| `new_mfg14_e2e_supplier_to_receipt_tests.sql` | MFG-001 … 029+ all PASS (`docs/new_MFG14_E2E_TEST_REPORT.md`) | ROLLED-BACK SQL |
| `new_supplier_hub_edge_tests.mjs`, `new_business_chat_edge_test.mjs` | Edge Function tests; not re-run | LIVE-API |
| `new_supplier_realtime_test.mjs`, `new_supplier_open_request_realtime_test.mjs` | Realtime scripts; not re-run | LIVE-API |
| `new_supplier_certificate_storage_test.mjs`, `new_supplier_media_storage_test.sql` | storage policy checks; not re-run | LIVE-API / SQL |
| `new_razorpay_b2b_payment_test.cjs` | produced the Test Mode payments now in the DB (10 PAID rows); cleanup not run | LIVE-API |
| `docs/new_SUPPLIER_VISUAL_TEST_REPORT.md` | Playwright against live Supabase read-only with a supplier test account (2026-12-19): screens render; populated detail screens blocked by business data then; Android not tested; payments postponed | LIVE-BROWSER (documented) |

## 3. Testing audit table
| Feature | Test type(s) available | Result | Remaining issues |
|---|---|---|---|
| Route guard / approval gating | UNIT (`newVerificationStatusRules`, `newRoleNavigationRules`) | pass | no live redirect test |
| Registration & verification | shadow SQL 78/78 (documented); live rows | documented | UI upload path not exercised by me |
| Listings & stock | shadow SQL, UNIT (`newSupplierHubRules`, `newMarketplaceMoqRules`) | pass / documented; 7 live listings | not re-run |
| Godowns & transfer | shadow SQL; no multi-godown live data | documented | transfer never run live |
| Requirements & open requests | ROLLED-BACK (MFG10c); UNIT; Realtime script | documented; 7 requirements live | offer acceptance not evidenced |
| Chat & quotations | UNIT; Edge test script | UNIT pass; Edge not re-run | device Realtime not verified |
| Orders / credit / decline | UNIT (`newSupplierOpsRules` 17); live rows | pass; 12 POs live | "Decline" not evidenced |
| B2B payment (supplier side) | UNIT (`newSupplierPaymentRules`, `newPaymentApiClient`, `newRazorpayCheckoutContract`); LIVE-API script | happy path evidenced (10 PAID) | failure paths none (H-01) |
| Shipments & proofs | shadow/rolled-back SQL; live rows | documented; 10 shipments DELIVERED | not re-run |
| Invoices & receipts | shadow SQL; live invoices | 11 ISSUED; receipts 0 | receipt recording never live |
| Quality documents | storage script | documented | no inspection records feature |
| Analytics | UNIT view models | pass | screen not run |
| Native Android/iOS | none | **Not verified** | |

## 4. Evidence gaps
1. A scripted browser pass with a supplier fixture account on the now data-bearing database.
2. Re-run of `supabase/tests/new_supplier_*` suites and the Edge/Realtime scripts with fresh results recorded.
3. B2B Razorpay cancel/failure matrix and webhook test.
4. Negative tests calling each supplier RPC as an unrelated customer/manufacturer user.
5. A phone run for camera, file pickers and push.
