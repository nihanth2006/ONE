# NEW_SUPPLIER_AUTH_SECURITY_AUDIT — Supplier Role Technical Audit (Section 9)

**Evidence tags used in every claim:**
* **CODE** — read in the repository working tree at the time of the audit (file and line or function named).
* **LIVE-DB** — read-only SQL / MCP query against Supabase project `evinazsokefuaxxgrmob` on 2026-12-24 (policies, grants, function bodies, row counts, advisors). No row, policy, function or setting was changed.
* **UNIT** — Node unit tests re-run today with `npx tsx --test` (results in the testing audit).
* **DOCUMENTED** — a result written in a repository report or a test script's recorded outcome (for example the rolled-back live SQL suites). **I did not re-run these in this audit.**
* **NOT VERIFIED** — could not be inspected or executed from this environment (no authenticated manufacturer/supplier browser or device session, no credentials, no native build, Supabase Auth dashboard, Razorpay dashboard).

## 1. Summary

* **Critical issues found: 0** (none found by reading code, policies, grants, function sources and advisors; not a penetration test).
* Authorization is enforced in the database (RLS + guard triggers + SECURITY DEFINER checks) and Edge Functions; the client guard is a convenience.
* Real weaknesses: supplier contact/address visible to every approved manufacturer (M-01), leaked-password protection disabled (L-04), one shared table with extra privileges (L-01).
* Unproven: B2B failure paths (H-01), webhook (M-04), any authenticated live session (M-02).

## 2. Authentication
Supabase Auth with email/password (shared with the other roles; see the customer audit). Session restore through `lib/supabase.ts` and `services/newAuthSessionHelper`. Leaked-password protection is disabled (advisor). Email-confirmation and rate-limit settings in the Auth dashboard are NOT VERIFIED.

## 3. Role assignment and escalation
* A supplier profile is created only by RPC `register_supplier_onboarding` (SECURITY DEFINER, no anon EXECUTE); a trigger blocks direct INSERT into `supplier_profiles` with the message "Use supplier registration".
* `new_guard_supplier_profiles` blocks non-admin changes to status/review fields and locks business details once the application is not DRAFT/REJECTED/RESUBMISSION_REQUIRED (source read). `supplier_profiles` UPDATE is own-row only; INSERT has no policy.
* `new_guard_supplier_documents` guards document changes; `admin_set_supplier_document_status` is admin-checked (source scan).
* I did not execute a self-approval attempt; DOCUMENTED rolled-back tests (`new_supplier_01_tests` 78/78) cover the guards.

## 4. Protected routes (UI)
See `NEW_SUPPLIER_ROUTE_MAPPING.md` §2. Unapproved suppliers are limited to verification and profile. All supplier routes sit behind one layout guard; there are no admin screens in `app/supplier`.

## 5. Row Level Security and isolation (LIVE-DB)
* 109/109 public tables have RLS; 138 policies.
* Supplier-owned data: `new_supplier_ingredients`, `new_supplier_godowns`, `supplier_documents`, `supplier_profiles`, `supplier_audit_logs` (own rows).
* Party data: purchase orders, shipments, receipts, requirements, chat, invoices, payments are readable by the two parties and admins only.
* Open requests: readable by approved suppliers only while `open`/`offers_received`; offers are own-row only and guard-triggered.
* Supplier cannot insert/update purchase orders, shipments, invoices or payments directly (SELECT-only grants verified).
* RLS suites exist (`new_supplier_03_listing_privacy_tests.sql`, `new_supplier_privacy_*`, `new_phase1_rls_tests.sql`); not re-run.

## 6. SECURITY DEFINER functions
The 16 supplier-module RPCs were read: all SECURITY DEFINER, `anon` EXECUTE false, `authenticated` EXECUTE true; 12 call an approval helper, others are admin-checked or ownership-scoped (database mapping §3). `new_supplier_directory` is restricted to approved manufacturers/admin.

## 7. Storage
| Bucket | Public | Limit | Policies relevant to these roles (LIVE-DB) |
|---|---|---|---|
| `manufacturer-documents` | no | 10 MB, pdf/jpeg/png/webp | insert own folder while `manufacturer_application_editable`; select own folder or admin |
| `supplier-documents` | no | 10 MB | insert own folder while `supplier_application_editable`; quality-certificates sub-folder insert for approved suppliers; select own or admin |
| `new-shipment-proofs` | no | 10 MB | insert own folder for approved suppliers; read by uploader or a party of the shipment |
| `material-receipt-photos` | no | 10 MB | insert own folder; read own or admin |
| `business-chat-attachments` | no | 25 MB | insert/read only for conversation participants (`new_chat_is_participant`), folders `images`/`documents` |
| `new-notebook-uploads` | no | 25 MB | insert/read own folder |
| `fpo-marketplace-media` | **yes** | 10 MB | insert own folder `product-photos` for approved suppliers; delete own or admin; select any authenticated |
| `product-images` | **yes** | 5 MB | insert for approved manufacturer in `manufacturer/<uid>/`; admin full access |
Supplier uploads are scoped to the own-uid folder; the shipment-proof bucket also requires an approved supplier. A direct cross-user negative test was not run.

## 8. Payment security (supplier side)
* The supplier can request a payment only for a PO of theirs; the amount is read from the PO in the database, not from the client.
* Verification, HMAC and Razorpay fetch happen in `new-b2b-payments` with server-held credentials; none appears in app code (search; the only hit is `services/newRazorpayHelpers.ts`, which reads the variable *name* from `process.env` and is imported only by tests). Values were not read or displayed.
* Test Mode only on all rows; switching to Live was not done and needs owner authorization.
* Unproven: failure/cancel/duplicate/webhook (H-01, M-04).

## 9. Edge Function authentication
| Edge Function (deployed, version) | `verify_jwt` | Actions / purpose | Caller check inside the function (CODE) |
|---|---|---|---|
| `new-supplier-hub` (v1) | true | Supplier: `supplier_dashboard`, `list_godowns`, `create_godown`, `update_godown`, `create_ingredient`, `update_ingredient`, `adjust_stock`, `delete_ingredient`, `respond_requirement`. Manufacturer: `marketplace`, `get_listing`, `manufacturer_requirements`, `submit_requirement` | `requireUser`; supplier actions need an approved supplier (`new_mfg_supplier_info`) or verification/super admin; manufacturer actions need `manufacturer_profiles.status='APPROVED'` or admin; unknown action → 400 |
| `new-business-chat` (v1) | true | `suppliers_directory`, `resolve_manufacturers`, `list_conversations`, `open_conversation`, `archive_conversation`, `list_messages`, `send_message`, `signed_url`, `list_quotations`, `create_quotation`, `respond_quotation`, `update_quotation_status`, `upload_attachment` | `requireUser`; all reads/writes run through the caller's own client (RLS) |
| `new-b2b-payments` (v5) | true | `data`, `create` (supplier), `cancel` (supplier), `checkout_config`, `verify`, `mark_failed`, `status`, `pay_now` (manufacturer) | `requireUser`; amount always from the purchase order in the DB; `verify` needs buyer = caller, HMAC signature, Razorpay `captured`, amount/order/currency match |
| `new-customer-orders` (v4) | true | Customer: `place`, `my_orders`, `get_order`, `cancel`. Manufacturer: `manufacturer_orders`, `manufacturer_batches`, `assign_batches`, `update_status`, `get_invoice`, `invoice_pdf`, `notifications_inbox`, `notification_read`. Admin: `admin_unmapped_orders`, `admin_assign_fulfillment_manufacturer`, `upsert_product_mapping`, `admin_retry_refunds` | `requireUser`; `requireManufacturer` = approved manufacturer; `requireAdmin` = verification/super admin |
| `new-procurement` (v3) | true | `receiving_queue`, `po_from_requirement`, `list_inventory`, `create_production_batch` (manufacturer set) and `supplier_requests`, `supplier_inbox`, `respond_request` (supplier set) | role gate from server records (`new_mfg_manufacturer_info`, `new_mfg_supplier_info`); **the app calls only `receiving_queue`** |
| `new-notebook-tools` (v6) | true | `create_pdf_session`, `update_pdf_session`, `notebook_ocr` | `notebook_ocr` requires an approved manufacturer |
| `new-stock-availability` (v4) | true | `customer_subscriptions`, `notify_me_subscribe`, `notify_me_unsubscribe`, `validate_cart` (customer); manufacturer availability via RPC `new_manufacturer_set_manual_availability` | `requireUser` |
| `new-admin-verification` (v4) | true | admin application review | admin only (not audited here) |
| `create-payment-order`, `verify-payment`, `check-payment-status`, `new-customer-returns` | true | customer payments / returns | customer module (see `docs/customer`) |
| `new-razorpay-webhook` (v4) | **false** | provider webhook | HMAC-gated; **source not in the repository**; whether it handles B2B (`new_supplier_payment_requests`) events is NOT VERIFIED |

## 10. Real issues found vs. not verified
Found: H-01, M-01, M-03, M-04, L-01, L-04. Not verified: see the final section of `NEW_SUPPLIER_BUGS_AND_FINDINGS.md`.
