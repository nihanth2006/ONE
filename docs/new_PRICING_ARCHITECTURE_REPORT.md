# Pricing architecture investigation, recommended mapping, and browser test

Date 2026-12-23. **No price in the database was changed by this work.** Everything below marked "proposal" waits for owner approval.

## 1. Authoritative price source (per product and package variant)

| What | Table.column | Role |
|---|---|---|
| Price of each package size (250 g / 500 g / 1 kg) | `customer_products.sizes[]` -> `{label, grams, price}` | **Authoritative.** The server prices carts (`new_catalog_price`, `new_trg_cart_reprice`) and orders (`new_customer_05_order_rpcs.sql`, line `unitPrice = sizes[label].price`) from this. |
| Explore card price | `customer_products.price` | **Derived copy** of `sizes[weight_label].price`. Trigger `new_product_price_sync` (BEFORE INSERT/UPDATE OF price, sizes, weight_label) forces `price := sizes[weight_label].price` whenever any of those columns is written. |
| Price an existing order paid | `order_items.unit_price` + `item_subtotal` (integer snapshot per line) | Never joined back to the catalogue. 18 order lines exist, none for the 16 products. |
| Price history | `new_product_price_history` (append-only) | 0 rows: no price has yet been published through the Cost Simulator. |
| Cost / margin inputs | `new_batch_cost_statements`, `new_raw_material_lots.unit_cost`, `manufacturer_products.selling_price` | Not customer-facing. |

## 2. How Cost Simulator prices are published
`app/manufacturer/tools/cost-simulator.tsx` -> `/manufacturer/newPricePublish` -> RPC `new_mfg_publish_price(product, prices[], reason, batch?)`. It writes every changed size into `customer_products.sizes[]`, sets `price` to the new default-size price, appends `new_product_price_history` rows and a manufacturer audit-log row. Requires a reason, positive prices, and that the manufacturer manages the product. So a published price reaches **both** columns in one statement (and the trigger would enforce it anyway).

## 3. How each customer surface gets its price
| Surface | Price used | Source |
|---|---|---|
| Explore card | `price` · default size label | `customer_products.price` |
| Explore Add to Cart / Buy Now | **before:** `price` (even for another size). **now:** the chosen size's own `sizes[]` price | fixed in this change |
| Product Details | price of the selected size | `sizes[]` |
| Cart | the unit price stored on the cart line **when it was added** | frozen on the client; never refreshed (**before**). **Now** re-priced from live `sizes[]` whenever the cart/checkout screen opens |
| Checkout "Total payable" | sum of cart-line prices x quantity + tax | client-side maths on the cart lines |
| Order / payment amount | server-computed from `sizes[]` (`create-payment-order` charges the DB `order.total`) | `sizes[]` |
| Legacy fallback (only if the order Edge Function is unavailable) | `price x grams / base grams` (proportional) | **different formula, ignores `sizes[]`** (`newCustomerOrderService.ts`) |

## 4. Why the same variant shows different prices
1. **16 products: `price` ≠ `sizes[250 g].price`.** On 2026-12-23 the "revert prices" migration (`new_mfg14_03_...`, at the owner's request) restored `price` to old Explore values while the sync trigger was temporarily off. The trigger is back on, but it only fires when `price`/`sizes`/`weight_label` is next written, so the 16 stay different until someone edits them. All 40 other products agree.
2. Explore sent `price` (not the size's price) to the cart, so cart ≠ product page for those 16.
3. Cart prices were frozen at add time, so any later publish never reached an existing cart.
4. The legacy fallback prices by weight proportion, a third formula.

## 5. What is now synchronised (code, implemented and tested)
- Explore card keeps showing `products.price` (unchanged pending approval) but **adds to cart at the size's `sizes[]` price**.
- Cart and Checkout re-price every non-combo line from live `sizes[]` each time they open (`syncLiveCatalog` + `repriceCart`), tell the customer ("Price updated ... ₹300 -> ₹345") and refresh the stored cart row.
- Per-size jars (`size_stock`) were never loaded into the app, so a size with no jars looked buyable. The catalogue loader now reads `size_stock`; live validation at "Confirm & pay" passes it too.
- Manufacturer-approved prices published with `new_mfg_publish_price` update `sizes[]` and `price` together, so Explore, Product Details, Cart and Checkout all follow `sizes[]`.
- **Existing orders keep their agreed prices:** `order_items` snapshots `unit_price`/`item_subtotal`; no code path rewrites them, and the sync only touches the current cart.

Remaining risk (not changed, needs your decision): the legacy order fallback in `newCustomerOrderService.ts` uses a proportional formula. Proposal: make it use `sizes[label].price` (or remove the fallback, since the Edge Function is the real path).

## 6. Recommended corrected price mapping (PROPOSAL, nothing applied)
Evidence: in the 9 other 250 g-default products the 250 g price is 52-54% of the 500 g price. For the 16, the old Explore value is 81-100% of the 500 g price, i.e. it behaves like a **500 g price carrying a 250 g label**, while the `sizes[]` 250 g price (54-70%) follows the normal ladder. Raising 250 g to the Explore value would make a 250 g jar cost almost the same as a 500 g jar (equal for 5 of them).

**Recommended (Option A): make Explore follow `sizes[]` (what customers are actually charged).** `sizes[]` unchanged; `price` := 250 g price.

| Pickle | Explore now | Proposed Explore (= 250 g price) | 250 g / 500 g (%) | Explore now / 500 g (%) |
|---|---|---|---|---|
| Coriander | 149 | 99 | 59 | 88 |
| Curd Chilli | 169 | 119 | 70 (review) | 100 |
| Curry Leaves | 159 | 109 | 58 | 84 |
| Drumstick | 199 | 129 | 56 | 87 |
| Garlic | 199 | 119 | 54 | 91 |
| Ginger | 179 | 105 | 56 | 95 |
| Gongura Garlic | 169 | 115 | 55 | 81 |
| Gongura Mango | 189 | 129 | 56 | 83 |
| Kakarakaya | 219 | 129 | 59 | 100 |
| Mint | 149 | 99 | 59 | 88 |
| Nalla Karam | 159 | 89 | 56 | 100 |
| Onion | 159 | 95 | 56 | 94 |
| Orange Peel | 229 | 135 | 56 | 96 |
| Pulihora Gongura | 179 | 99 | 55 | 100 |
| Stuffed Chilli | 199 | 135 | 68 (review) | 100 |
| Wood Apple | 199 | 119 | 54 | 91 |

Optional alternative (Option C) for the 5 whose old Explore price equals their 500 g price exactly (Curd Chilli 169, Kakarakaya 219, Nalla Karam 159, Pulihora Gongura 179, Stuffed Chilli 199): set `weight_label` to `500 g`, so Explore shows the same number labelled as 500 g. That also changes which size is the default (and its stock), so decide per product.
"Review" = the 250 g price sits well above the usual ~55% ladder; the 250 g price itself may deserve a second look.

Proposed SQL for Option A (NOT run; the sync trigger performs the `price` assignment):
```sql
update public.customer_products set weight_label = weight_label
 where id in ('prod-coriander','prod-curd-chilli','prod-curry-leaves','prod-drumstick','prod-garlic','prod-ginger','prod-gongura-garlic',
              'prod-gongura-mango','prod-kakarakaya','prod-mint','prod-nalla-karam','prod-onion','prod-orange-peel','prod-pulihora-gongura',
              'prod-stuffed-chilli','prod-wood-apple');
```
Consistency check to run any time (expects 0 rows once approved): `select id, price from customer_products p where is_active and price <> (select (s->>'price')::int from jsonb_array_elements(sizes) s where s->>'label'=weight_label limit 1);`

## 7. Browser verification (real Chromium, current build)
Method: the exported web app served locally and driven with Playwright. **The container cannot reach Supabase, so the network to Supabase was intercepted and answered with the real database rows for Amla and Coriander** (same JSON as the live table) and a fake signed-in session. This tests the app's behaviour, not live Supabase, live auth, or any payment.

| # | Check | Before fix (build 66736cc) | After fix (this change) |
|---|---|---|---|
| 1c | Product page Add to Cart adds the size that has jars (1 kg) | 250 g @ 105 | 1 kg @ 345 |
| 2b/2c | Explore card + Add to Cart for Amla | 500 g @ 185 | 1 kg @ 345 |
| 3a | Cart with the 500 g Amla line is flagged out of stock | no flag | flagged ("Unavailable Item in Cart") |
| 3b/3c | Stale cart price re-priced, customer told | stayed 300 | 300 -> 345 with notice |
| 4 | Customer with the 500 g line reaches payment | **yes** (`/customer/payment`) | **no** (stays on cart) |
| 5 | Clean 1 kg cart: no warning, price/quantity kept | pass | pass |
Result: before 4/11, after 11/11. Screenshots/results were written to the session scratchpad (`after_*.png`, `before_*.png`).

**Not verified:** live Supabase responses in a browser, a real customer login, a real order, and **payment integration (no payment was attempted; Razorpay is NOT verified)**. The earlier server-side message ("Only limited stock is left") is unchanged; the app now stops the order before it gets there.
