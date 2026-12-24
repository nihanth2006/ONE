# NEW_MANUFACTURER_AUTH_SECURITY_AUDIT — Manufacturer Role Technical Audit (Section 9)

**Evidence tags used in every claim:**
* **CODE** — read in the repository working tree at the time of the audit (file and line or function named).
* **LIVE-DB** — read-only SQL / MCP query against Supabase project `evinazsokefuaxxgrmob` on 2026-12-24 (policies, grants, function bodies, row counts, advisors). No row, policy, function or setting was changed.
* **UNIT** — Node unit tests re-run today with `npx tsx --test` (results in the testing audit).
* **DOCUMENTED** — a result written in a repository report or a test script's recorded outcome (for example the rolled-back live SQL suites). **I did not re-run these in this audit.**
* **NOT VERIFIED** — could not be inspected or executed from this environment (no authenticated manufacturer/supplier browser or device session, no credentials, no native build, Supabase Auth dashboard, Razorpay dashboard).

## 1. Summary

* **Critical issues found: 0.** This means none was found by reading code, policies, grants, function sources and advisors; it is not a penetration test.
* Authorization is enforced in the database (RLS + SECURITY DEFINER checks) and Edge Functions; the client guard is a convenience.
* Real weaknesses are hygiene-level: excess privileges (L-01), non-guarded admin screens in the manufacturer folder (L-02), unproven role gate in two RPCs (L-03), leaked-password protection off (L-06).
* Unproven: B2B failure paths (H-01), webhook (M-04), any authenticated live session (M-03).

## 2. Authentication
Supabase Auth with email/password (see customer audit for registration/login details, shared). The session is restored by `lib/supabase.ts` and `services/newAuthSessionHelper`. Leaked-password protection is **disabled** (advisor). Email-confirmation and rate-limit settings in the Auth dashboard are NOT VERIFIED.

## 3. Role assignment and escalation
* A manufacturer role is registered by RPC `register_manufacturer_role` (SECURITY DEFINER, no anon EXECUTE) and approved by an admin (`admin_review_manufacturer_application`).
* Trigger `new_guard_manufacturer_profiles` (source read) blocks non-admin changes to status/review fields and locks business details after submission; trigger `new_guard_supplier_profiles` does the same for suppliers and blocks direct supplier INSERT ("Use supplier registration").
* `manufacturer_profiles` column UPDATE grants include `status`, but the trigger prevents a non-admin change; I did not execute a self-approval attempt (no safe way to do so read-only).
* `platform_user_roles`: manufacturer 2 active, supplier 3 active, super_admin 2, verification_admin 3 active + 1 revoked (LIVE-DB).

## 4. Protected routes (UI)
See `NEW_MANUFACTURER_ROUTE_MAPPING.md` §2. Unapproved manufacturers are redirected to `/manufacturer/onboarding-status`. Only two admin routes are in `ADMIN_ROUTES` (L-02). A user without the manufacturer role cannot enter the section.

## 5. Row Level Security and isolation (LIVE-DB)
* 109/109 public tables have RLS; 138 policies; 4 tables intentionally have none (service role only).
* Owner/party read policies on all manufacturer operational tables (database mapping §2, §7).
* The manufacturer cannot insert into `new_purchase_orders`, `new_material_receipts`, `new_raw_material_lots`, `new_raw_material_ledger`, `new_production_batches`, `new_finished_batch_stock`, `new_batch_packing`, `new_batch_publications` (SELECT-only policies; writes through RPC).
* Cross-manufacturer isolation: reads use `manufacturer_user_id = auth.uid()` (or party) predicates; the customer-order Edge Function strips other manufacturers' items (CODE comment and mapping).
* Marketplace exception: any approved manufacturer can read all active supplier listings and godown records (O-01).
* RLS equivalence tests exist (`new_stage5_02_rls_equivalence_tests.sql`, `new_phase1_rls_tests.sql`); not re-run.

## 6. SECURITY DEFINER functions
For the 52 manufacturer-related RPCs queried (51 exist): all existing ones are SECURITY DEFINER, `anon` EXECUTE false on all, `authenticated` EXECUTE true. Admin RPCs check `is_admin()`/`is_super_admin()` (read for `new_admin_assign_product`, `new_admin_unassign_product`, `new_admin_mapping_overview`, `new_admin_mapping_history`, `new_admin_manufacturer_options`, `new_cost_calculate`, `new_recall_batch`, `new_recipe_set_evidence`). Ownership examples read: `new_complete_production`, `new_quotation_request_revision`, `new_supplier_set_min_order`. Not proven: L-03.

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
Policy source for each bucket was read in the earlier segment (own-uid folder scoping, participant scoping for chat, approved-supplier/manufacturer scoping for uploads). A direct negative test (cross-user read) was not run.

## 8. Payment security (manufacturer side)
* Amount comes from the PO in the database; the client cannot choose it.
* `verify` re-computes the HMAC with the server-held secret, fetches the payment from Razorpay and accepts only `captured` with matching order and amount (CODE).
* Razorpay credentials exist only as Edge Function secrets; no secret value appears in app code (search of `app`, `components`, `services`, `lib`, `data`, `store`, `constants`; the only hit is `services/newRazorpayHelpers.ts`, which reads the variable *name* `RAZORPAY_KEY_SECRET` from `process.env` and is imported only by test files). Their values were not read or displayed.
* Test Mode only (`razorpay_mode` = test on all rows). Switching to Live was not done and needs owner authorization.
* Unproven: failure/cancel/duplicate paths and webhook (H-01, M-04).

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
Found: H-01, M-01, M-02, M-04, M-05 (hard-coded/mock content, no security impact), L-01, L-02, L-03, L-06. Not verified: see the final section of `NEW_MANUFACTURER_BUGS_AND_FINDINGS.md`.
