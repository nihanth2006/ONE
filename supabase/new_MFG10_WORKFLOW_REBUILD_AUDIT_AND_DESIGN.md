# PicklePro · Manufacturer workflow rebuild — Phase 1 audit and Phase 2 design (new_mfg10)

Status: audit + design only. **Nothing has been changed for this request yet.** Facts below were read from the live Supabase project and the repository.

## 1. Phase 1 — what exists today

### Already built and reusable (≈ 70 % of the requested flow)
| Requested stage | What exists | Evidence |
|---|---|---|
| Supplier adds raw material | `new_supplier_ingredients`, screens `app/supplier/newAddIngredient.tsx`, `publish-raw-material.tsx` | table has image_urls, price, stock, godown |
| Manufacturer browses / requests | `newSupplierHub.tsx`, `newSupplierIngredientDetails.tsx`, `new_manufacturer_requirements` (realtime) | |
| Existing business chat | `new_business_conversations / messages / chat_quotations` (all realtime), `services/newBusinessChatService.ts`, edge fn `new-business-chat` | reused, not replaced |
| ATM-card payment request → Razorpay | `new_supplier_payment_requests`, `new_b2b_payment_register/mark_paid/mark_failed`, edge fn `new-b2b-payments` (v5, actions create/verify/pay_now/status…) | 6 PAID test payments exist; secrets configured; supplier Request-Payment path still not exercised live |
| Supplier prep → dispatch → delivery | `new_shipments`, `new_ship_create`, `new_ship_advance`, stage history, proof upload | 8 stages |
| Material receiving + stock ledger | `new_receive_material`, `new_material_receipts`, `new_raw_material_lots`, `new_raw_material_ledger`, `new_inventory_movements` | transaction-safe, duplicate-safe (suites 89/89) |
| Recipe library + verification | `new_recipe_templates` (56), `new_recipe_template_ingredients` (338), `new_recipe_snapshots`, `new_recipe_use_verified_template` | |
| Production | `new_start_production` (consumes lots, snapshot, unique batch code), `new_complete_production` | |
| Manual preservation | `new_preservation_verify_complete` (done in new_mfg9) | no calendar, no admin |
| QC + finished stock | `new_qc_inspect` (APPROVED creates `new_finished_batch_stock` + `new_product_inventory`) | |
| Customer stock | `customer_products.available_jars/size_stock/is_available`, `new_recompute_product_availability`, edge fns `new-customer-orders`, `new-stock-availability` | |
| Reports | `newManufacturerReports.tsx` (489 lines), `newManufacturerAnalyticsService.ts`, history service | |

### Old seven-step workflow (to be replaced)
`services/newManufacturerWorkflowRules.ts` (≈650 lines), `newManufacturerWorkflowService.ts`, `components/manufacturer/newWorkflowStepChrome.tsx` (`NewWorkflowStepFooter`), `app/manufacturer/(tabs)/newWorkflow.tsx` (the Workflow tab), plus step footers used inside `newQualityFinishedStock.tsx`, `newMaterialReceiving.tsx`, `newRawMaterialInventory.tsx`, `newSupplierHub.tsx`, and the dashboard counters in `new_manufacturer_dashboard()` (SQL).

### Gaps and defects found
1. **Live delivery tracking bug — root cause.** `new_shipments` and `new_purchase_orders` are in the Realtime publication and RLS lets both parties read, but `app/manufacturer/newDeliveries.tsx` and `newDeliveryDetails.tsx` have **no Realtime subscription** — they reload only on screen focus. Only `newPurchaseOrderDetails.tsx` subscribes. In addition `new_ship_advance` writes a notification but **never posts into the business chat**, and the chat therefore never shows dispatch/delivery changes.
2. **Delivered quantity missing.** `new_shipments` has `quantity` and `prepared_quantity` only; there is no "supplier-reported delivered quantity" at DELIVERED.
3. **Stage list differs.** Existing stages: PREPARING, ORDER_PREPARED, PACKAGING_COMPLETED, READY_FOR_DISPATCH, DISPATCHED, IN_TRANSIT, REACHED_DESTINATION, DELIVERED. The request lists "Out for delivery"; today that is `REACHED_DESTINATION`.
4. **Supplier marketplace is kg-only and has no minimum order quantity.** `new_supplier_ingredients` has `*_quantity_kg`, `price_per_kg`, no unit column, no `min_order_quantity`. (`getIngredientUnitMeta` shows a unit label per category in the UI only.)
5. **Recipe count: 56, not 53.** `new_recipe_templates` holds 56 rows, 56 distinct products, 56 distinct names, no duplicates; all 56 are still DRAFT (0 VERIFIED, no lab validation entered). I will not delete anything to force 53.
6. **100 g jars are not sellable today.** `customer_products.sizes` for Amla is 250 g / 500 g / 1 kg only. Packing 100 g needs a 100 g size (with a price) defined on the product, otherwise customers cannot buy it.
7. **QC approval currently publishes stock immediately** (`new_qc_inspect` APPROVED inserts finished stock and increments customer inventory). The new flow needs publication to be a separate, manufacturer-controlled action.
8. **No packing record.** Jar counts exist only inside `new_quality_inspections.jar_counts`; there is no packing table, no remaining-unallocated quantity, no exact-decimal packing validation.
9. **Production inputs.** Raw-material lot consumption is automatic from the recipe (FIFO); the manufacturer cannot choose lots or record production notes/start date beyond what exists.
10. **Live batch.** One legacy batch (PB-261221-1017, Amla) with no recipe and no shelf life; no finished stock yet.

## 2. Phase 2 — design

### New flow (stage → implementation)
```
Supplier listing ─ new_supplier_ingredients (+unit, +min_order_quantity)        [extend]
 → Material request ─ new_manufacturer_requirements → linked chat card          [reuse + chat card]
 → Existing chat ─ price agreed (chat_quotations)                               [reuse]
 → ATM icon → payment request ─ new_b2b_payment_register                        [reuse]
 → Razorpay test → server verify ─ new-b2b-payments (+ webhook route kept)      [reuse]
 → Supplier prep/dispatch/delivery ─ new_ship_advance (+delivered qty, +chat message, +OUT_FOR_DELIVERY label) [fix]
 → Realtime to manufacturer deliveries / dashboard / receiving                  [NEW subscriptions]
 → Material receiving ─ new_receive_material                                    [reuse]
 → Recipe validation (all templates) → production → manual preservation         [reuse + select UI]
 → Quality & quantity recording ─ new_qc_inspect records result only            [change]
 → Jar packing ─ NEW new_batch_packing + new_batch_packing_save()               [NEW]
 → History & reports ─ real tables                                              [extend]
 → MAKE AVAILABLE ─ NEW new_batch_publish() (server validation, stock, audit)   [NEW]
 → Customer app ─ customer_products / new_product_inventory via existing fns    [reuse]
```

### Database (all new objects start with `new`)
- `new_supplier_ingredients`: add `unit text`, `min_order_quantity numeric` (nullable, backfilled from kg semantics — no invented values).
- `new_shipments`: add `delivered_quantity numeric`; stage list gains label `OUT_FOR_DELIVERY` only if you want a separate stage (see question).
- `new_batch_packing` (batch_id PK-unique, finished_kg, jars jsonb, packed_kg numeric(12,3), remaining_kg, packed_by, packed_at) + audit rows; constraint packed_kg ≤ finished_kg; whole-number jars; computed server-side with `numeric` arithmetic only.
- `new_batch_publications` (batch_id, size_label, jars, published_by, published_at) as the record of what was made available.
- `new_batch_packing_save(batch, finished_kg, jar_counts)` and `new_batch_publish(batch)` SECURITY DEFINER RPCs; `new_qc_inspect` stops creating finished stock; publish does it (reusing `new_finished_batch_stock`, `new_fs_adjust_inventory`, `new_recompute_product_availability`).
- Publish validation: batch owner, recipe + snapshot linked, preservation COMPLETED (manual), QC result APPROVED recorded, packing saved and valid, remaining ≥ 0, quantity > 0, validated shelf life present, no hold/recall. Each failure returns a specific message.
- Realtime: add `new_finished_batch_stock`/`new_batch_packing` to publication where customer or manufacturer screens subscribe; RLS unchanged (owner-only), customers only see `customer_products` aggregates.
- Dashboard SQL `new_manufacturer_dashboard()` replaced with the 12-section counters.
- Historical records are never deleted; the legacy statuses stay valid.

### Frontend
- Replace `(tabs)/newWorkflow.tsx` + `newWorkflowStepChrome.tsx` + the rules/service pair with a 12-section hub (`newManufacturerHub…`), keeping existing detail screens as the section targets.
- New: `newJarPackaging.tsx`, `newMakeAvailable.tsx` (or sections of QC screen), `newRecipeLibrary.tsx` (selection + ingredient availability), realtime hook `newDeliveryRealtime.ts`, preservation overview (old/new, sortable).
- Fix: realtime on `newDeliveries.tsx`, `newDeliveryDetails.tsx`, `newMaterialReceiving.tsx`, dashboard; chat message on every stage change.
- Remove: old step footers and step-progress logic from five screens; delete the old rules/service/tests once nothing imports them.

### Migration plan for existing data
Existing rows keep their statuses. The only live batch (PB-261221-1017) stays QC_PENDING/COMPLETED preservation; it has no recipe, so it remains unpublishable until linked to a verified recipe (unchanged).

## 3. Decisions needed (they change behaviour)
1. 56 vs 53 recipes. 2. Whether "Out for delivery" is a new stage. 3. Whether to add a real 100 g size to products so 100 g jars can be sold. Defaults assumed if unanswered are listed in the chat reply.

## 4. Implementation stages (each tested before the next)
S1 delivery Realtime + chat sync + delivered quantity · S2 marketplace unit/MOQ + request card · S3 packing table/RPC/screen · S4 QC/publish split + customer sync · S5 recipe library screen · S6 12-section hub + old workflow removal · S7 reports · S8 end-to-end tests (TEST 1–16) · S9 report + ZIP.
