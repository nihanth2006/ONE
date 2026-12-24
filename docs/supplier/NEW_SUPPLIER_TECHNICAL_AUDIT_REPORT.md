# NEW_SUPPLIER_TECHNICAL_AUDIT_REPORT — PicklePro Supplier Role (Sections 13 and 14, consolidated)

| | |
|---|---|
| **Audit date** | 2026-12-24 |
| **Scope** | Supplier role only (registration → verification → listings → orders → shipments → invoices). Customer and Manufacturer have separate audits; Admin was not audited. |
| **Nature** | Inspection and documentation. **No application code, Supabase table, policy, function, Edge Function or record was changed.** No payment, order or data was created. |
| **Method** | Source reading with scripted extraction; read-only SQL on project `evinazsokefuaxxgrmob`; re-run of the unit suite and type-check; reading of repo test reports. |
| **Not done** | Any authenticated live browser/device session as a supplier; re-execution of `supabase/tests/*`; native builds; any new payment. |
| **Companion documents** | `NEW_SUPPLIER_MODULE_OVERVIEW`, `…_FOLDER_STRUCTURE`, `…_ROUTE_MAPPING`, `…_SCREEN_FUNCTIONALITY`, `…_BUTTON_CLICK_MAPPING`, `…_SUPABASE_DATABASE_MAPPING`, `…_FRONTEND_BACKEND_FLOW`, `…_AUTH_SECURITY_AUDIT`, `…_WORKFLOW_DIAGRAMS`, `…_TESTING_AUDIT`, `…_BUGS_AND_FINDINGS`, `…_EXECUTIVE_SUMMARY` |

## 1. Feature implementation status (Section 13)

Only these statuses are used: **Implemented and verified**, **Implemented but not live-tested**, **Partially implemented**, **Mocked**, **Not implemented**, **Blocked**, **Unknown**.

"Implemented and verified" is used only where real rows exist in the live database in a state that only the feature's own RPC/trigger produces, and a recorded test agrees. It does **not** mean I ran the screen: results that come from earlier reports that I did not re-run are marked DOCUMENTED. The producer of the live rows (UI, script or service role) is not recorded.

| # | Feature | Status | Evidence / reason |
|---|---|---|---|
| 1 | Route guard and approval gating of supplier routes | Implemented but not live-tested | UNIT `newVerificationStatusRules`, `newRoleNavigationRules`, `newAuthSecurityGuard`; layout guard read; no authenticated browser run |
| 2 | Supplier registration (`register_supplier_onboarding`) | Implemented but not live-tested | RPC exists, SECURITY DEFINER, no anon EXECUTE; direct INSERT into `supplier_profiles` is blocked by trigger; LIVE-DB 3 profiles; UI not run |
| 3 | Verification: document upload and application submit | Implemented but not live-tested | CODE `newVerificationStatus` + `newSupplierVerificationRepository`; LIVE-DB 12 documents; 2 profiles APPROVED, 1 DRAFT; DOCUMENTED supplier tests |
| 4 | Self-approval protection (guard triggers) | Implemented but not live-tested | Trigger `new_guard_supplier_profiles` / `new_guard_supplier_documents` source read; DOCUMENTED rolled-back tests (`new_supplier_01_tests` 78/78); no direct bypass attempt run |
| 5 | Home and Supplier Hub dashboard | Implemented but not live-tested | CODE; Edge `new-supplier-hub` `supplier_dashboard`; screens not run |
| 6 | Ingredient listing create / edit / delete (15-field form, photos, MOQ) | Implemented and verified | LIVE-DB 7 listings; trigger `new_supplier_ingredient_guard` requires approved supplier and locks reserved/sold quantities; DOCUMENTED 78/78 + 47/47 shadow tests |
| 7 | Stock adjust and mark sold out | Implemented but not live-tested | Edge action `adjust_stock`; `stock_status` Available/Reserved/Sold Out; not run on live data |
| 8 | Godown create / update with ingredient sync | Implemented and verified | LIVE-DB 1 godown; RPC `new_update_godown_and_sync_ingredients`; RLS with-check requires approved supplier; DOCUMENTED tests |
| 9 | Godown ledger and stock transfer between godowns | Implemented but not live-tested | Views `new_godown_inventory` (1 row), `new_godown_stock_ledger` (21 rows); RPC `new_transfer_stock`; only one godown exists, so a real transfer cannot have occurred |
| 10 | Incoming manufacturer requirements (confirm / reject / fulfil / cancel / in discussion) | Implemented and verified | LIVE-DB 7 requirements, all fulfilled; Edge `new-supplier-hub` `respond_requirement`; DOCUMENTED MFG10c |
| 11 | Open requests: browse and submit / withdraw offer | Implemented but not live-tested | LIVE-DB 2 requests visible (open 1, cancelled 1), 1 offer `submitted`; trigger `new_open_request_offer_guard` source read; no accepted offer in live data |
| 12 | Business chat inbox and messages | Implemented and verified | LIVE-DB 14 conversations, 88 messages; UNIT chat rules; device Realtime not verified |
| 13 | Quotations (create, negotiate, accept) | Implemented and verified | LIVE-DB 12 quotations (Accepted 11, Rejected 1), 14 versions; Edge `new-business-chat` quotation actions |
| 14 | Purchase orders: list, detail, credit terms, decline | Implemented and verified | LIVE-DB 12 purchase orders (1 on CREDIT); RPCs `new_po_update_status`, `new_po_grant_credit`; "Decline order" not exercised in live data |
| 15 | Automatic confirmation after payment (no separate accept step) | Implemented and verified | Trigger `new_po_auto_accept` sets `supplier_confirmed_at` when status becomes CONFIRMED; LIVE-DB POs in CONFIRMED/DISPATCHED/PARTIALLY_RECEIVED/RECEIVED |
| 16 | B2B payment request and successful capture (supplier side) | Implemented and verified | LIVE-DB 10 `new_supplier_payment_requests` all PAID (Test Mode, signature verified); Edge `new-b2b-payments` `create` derives amount from the PO |
| 17 | B2B payment failure, cancel, abandon, duplicate, webhook | Implemented but not live-tested | No FAILED/CANCELLED rows; `new_razorpay_webhook_events` 0 rows; webhook source not in repo |
| 18 | Shipment creation and stage advance with proof upload | Implemented and verified | LIVE-DB 10 shipments all DELIVERED, 82 stage-history rows; RPCs `new_ship_create`, `new_ship_advance`; bucket `new-shipment-proofs` policy read |
| 19 | Deliveries list and delivery details with Realtime | Implemented but not live-tested | CODE `newSupplierRealtimeService`, `newDeliveryRealtime`; scripts `new_supplier_realtime_test.mjs` documented; not re-run |
| 20 | Invoice generation from a purchase order | Implemented and verified | LIVE-DB 11 invoices, all ISSUED; RPC `new_supplier_generate_invoice`; billing guard trigger |
| 21 | Recording a payment receipt against an invoice | Implemented but not live-tested | RPC `new_supplier_record_receipt`; `new_supplier_invoice_receipts` 0 rows (never exercised live) |
| 22 | Receivables view | Implemented but not live-tested | View `new_supplier_receivables` (11 rows, `security_invoker`); screen part of `newSupplierInvoices`; not run |
| 23 | Invoice print / save as PDF (web) | Implemented but not live-tested | CODE `newSupplierInvoices` builds a print page from the real invoice row; web only; native not verified |
| 24 | Quality and compliance documents screen | Partially implemented | Shows documents held in `supplier_documents`; the earlier inspection-record feature was removed (invented sample data); no inspection records exist for suppliers |
| 25 | Supplier profile (bank/tax masked) | Implemented but not live-tested | CODE; masking logic read; screen not run |
| 26 | FPO / organisation profile and document history | Implemented but not live-tested | CODE; 12 documents; not run |
| 27 | Supplier analytics (`new_supplier_analytics`) | Implemented but not live-tested | RPC exists with approval check; UNIT analytics view-model tests; screen not run |
| 28 | Audit log screen | Implemented but not live-tested | LIVE-DB `supplier_audit_logs` 126 rows (RLS own rows); screen not run |
| 29 | Notifications (shared inbox) | Implemented but not live-tested | `notifications` table 503 rows platform-wide; not run for this role |
| 30 | Settings and sign out | Implemented but not live-tested | CODE `newSupplierSettings` (identity + `clearLocalAuthSession`); not run |
| 31 | Legacy alias routes (10 files) | Implemented but not live-tested | Thin re-exports; kept for old links |
| 32 | Listing privacy: restrict listing/godown visibility to relevant manufacturers | Not implemented | Migration `new_supplier_02_listing_privacy_policy.sql` was not applied (DOCUMENTED); live policies `ingredients_market_read` / `godowns_mfg_read` still allow every approved manufacturer to read all active rows |
| 33 | Android / iOS native behaviour (file pickers, camera, push) | Unknown | No native build or device run |
| 34 | Webhook handling of B2B payment events | Unknown | Webhook source not in repo; B2B handling not verifiable |

## 2. Counts (Section 14)

Exact tally of the table in §1 (computed from the rows):

| Status | Rows | Count |
|---|---|---|
| Implemented and verified | 6, 8, 10, 12, 13, 14, 15, 16, 18, 20 | **10** |
| Implemented but not live-tested | 1, 2, 3, 4, 5, 7, 9, 11, 17, 19, 21, 22, 23, 25, 26, 27, 28, 29, 30, 31 | **20** |
| Partially implemented | 24 | **1** |
| Mocked | – | **0** |
| Not implemented | 32 | **1** |
| Blocked | – | **0** |
| Unknown | 33, 34 | **2** |
| **Total** | | **34** |

| Metric | Count | How counted |
|---|---|---|
| Supplier route files (`app/supplier`) | **36** (34 screens + 2 layouts) | file listing |
| Tab screens / dynamic routes / alias files | **4 / 4 / 10** | file listing |
| Screens not reachable from any menu | **5** (4 legacy aliases + `newIncomingRequestDetails`) | route reachability |
| `onPress` handlers | **94** in 21 files | script extraction |
| Tables/views referenced / missing live | **25 / 0** | static search + `pg_class` |
| RPCs referenced / missing live | **16 / 0** | static search + `pg_proc` |
| Edge Functions deployed (project) | **13**; the supplier app calls **3** | `list_edge_functions` + code |
| Storage buckets used | **4** | code + LIVE-DB |
| RLS | **109/109** public tables; **138** policies; 4 deny-all tables; 3 supplier views `security_invoker` | LIVE-DB |
| Unit tests: supplier-named files | **77** tests in 8 files, 77 pass | `tsx --test` |
| Unit tests: shared files covering supplier behaviour | **73** tests in 12 files, 73 pass | `tsx --test` |
| Unit tests: whole repo | **629 run, 628 pass, 1 fail** (customer-only `bun:test` import) | `tsx --test` |
| Type errors (app code, project filter) | **0** | `tsc --noEmit` |
| Findings | **14**: Critical 0 · High 1 · Medium 4 · Low 4 · Observation 5 | `NEW_SUPPLIER_BUGS_AND_FINDINGS.md` |

## 3. Conclusion

**What is solid.** Supplier writes are guarded server-side: listings need an approved supplier (trigger), stock reservation fields cannot be edited by the supplier, purchase orders, shipments, invoices and payments are read-only from the client and change only through checked RPCs, and payment amounts come from the PO. The whole supplier chain (listing → requirement → quotation → PO → payment → shipment → receipt → invoice) has real rows in the live database, recorded shadow/rolled-back tests (78/78, 47/47, MFG14) and 77/77 supplier-named unit tests. The supplier module has no mock data in its screens.

**What is not proven.** No authenticated supplier session was run in this audit, so "works in the app" rests on code reading, unit tests, earlier reports and the data left by earlier runs. B2B failure paths and the webhook are unproven. Receipt recording, multi-godown transfers and offer acceptance have never run on live data. The listing-privacy migration was never applied.

**What should be fixed first (recommendations, none applied):**
1. H-01 — run the B2B Razorpay cancel/failure matrix and record results.
2. M-01 — owner decision on listing/godown contact visibility to all manufacturers (apply the privacy migration or confirm).
3. M-04 — decide the fate of the deployed webhook function.
4. M-03 — decide what to do with Test Mode fixture data before Live.
5. M-02 — scripted browser/phone pass for the supplier role.
6. L-01…L-04 — least-privilege grant, legacy aliases, unused mock state, Auth leaked-password protection.

**Overall assessment:** structurally sound and secure by design; **not yet fully verified in live operation**. Suitable for continued Test Mode use; before taking real money, close H-01, M-04 and the unverified areas.
