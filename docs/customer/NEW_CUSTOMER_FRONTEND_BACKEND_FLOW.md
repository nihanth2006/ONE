# NEW_CUSTOMER_FRONTEND_BACKEND_FLOW — Customer Role Technical Audit (Sections 7 and 8)

Evidence tags as in `NEW_CUSTOMER_MODULE_OVERVIEW.md`. Diagrams in Mermaid; a longer set is in `NEW_CUSTOMER_WORKFLOW_DIAGRAMS.md`.

## 1. The layers

```mermaid
flowchart LR
  S[Screens app/customer/**] --> ST[Zustand store useAppStore]
  S --> SV[services/*]
  ST --> R[customerSupabaseRepository]
  R --> SB[(Supabase Data API: tables under RLS)]
  SV --> EF[Edge Functions via supabase.functions.invoke + JWT]
  SV --> RPC[SECURITY DEFINER RPCs]
  SV --> SB
  EF --> ADMIN[service-role client inside the function]
  EF --> RPC
  EF --> RZP[Razorpay API server-side only]
  RPC --> DB[(Postgres)]
  SB --> DB
  DB -- postgres_changes --> RT[Realtime] --> S
```

| Layer | Customer files | Rule observed in code |
|---|---|---|
| Presentation | `app/customer/**`, `components/**` | no direct Supabase calls except auth listener, `auth.getSession`, reset-password |
| State | `store/useAppStore.ts` (persisted, key `picklepro-demo-storage-v1`) | optimistic update first, then repository write with errors swallowed (finding M-02) |
| Data access (tables) | `data/repositories/customerSupabaseRepository.ts` | only operations the client has grants for (LIVE-DB grants) |
| Data access (functions) | `services/newCustomerOrderService.ts`, `newPaymentApiClient.ts`, `newOutOfStockService.ts`, `newReturnTicketService.ts`, `newSupportTicketService.ts`, `newTasteFeedbackService.ts`, `newReceiptService.ts` | JWT forwarded; server decides |
| Backend | `supabase/functions/*`, SQL functions | caller authenticated inside every function (`requireUser`, `supabase/functions/_shared/newEdgeCommon.ts`); user-scoped client (RLS applies) for customer reads; service-role client only after authorisation |
| Money/stock authority | Postgres `new_place_order`, `new_mark_order_paid` | prices, tax, stock, slot, totals computed in SQL; client totals are display-only |

## 2. Key end-to-end data flows

### 2.1 Catalogue → Explore (read)
`customer_products` (+ `product_images`, `categories`) ← `newOutOfStockService.fetchLiveProducts` / `fetchLiveSizesAndStock` / `fetchPublicProducts` → store `syncLiveCatalog(rows)` (per-size price, per-size stock) → Explore/Product/Cart/Checkout. Availability flags (`is_available`, `manual_out_of_stock`, `size_stock`) are **derived by the database** from finished stock; the client never sets them (the manual-availability RPC is manufacturer-only).

### 2.2 Cart (write, optimistic)
Tap → store `addToCart` → local `cart` → `customerSupabaseRepository.upsertCartItem` → `customer_cart_items` (trigger `new_cart_reprice` re-prices) . On sign-in `hydrateCustomerState` reloads the cart, wishlist, addresses, orders, returns, complaints, taste profile (repository line 731).

### 2.3 Order and payment (write, server authoritative)
```mermaid
sequenceDiagram
  participant App as Customer app
  participant EF as Edge create-payment-order
  participant DB as Postgres new_place_order
  participant RZ as Razorpay (server only)
  participant VP as Edge verify-payment
  App->>App: validateCartLive (re-read catalogue)
  App->>EF: items, addressId, deliverySlot, promoCode, idempotencyKey (JWT)
  EF->>DB: new_place_order (user client)
  DB-->>EF: orderId (server price, tax, stock reserved, slot booked, fulfilment hidden)
  EF->>RZ: POST /orders amount = DB total in paise
  EF->>DB: new_attach_razorpay_order
  EF-->>App: razorpayOrderId, amount, keyId (public key id only)
  App->>RZ: Razorpay checkout (SDK / web)
  RZ-->>App: payment_id + signature
  App->>VP: razorpay_order_id, payment_id, signature (JWT)
  VP->>VP: HMAC check with key secret
  VP->>RZ: GET /payments/{id}
  VP->>DB: new_mark_order_paid (amount re-checked in SQL)
  DB-->>VP: PAID, fulfilment becomes visible to manufacturer
  VP-->>App: order view
```
COD: `new-customer-orders` action `place` → `new_place_order` (payment stays `UNPAID`, status `NEW_ORDER`, payment row `PENDING_COLLECTION`). Unpaid online attempts expire via `new_expire_unpaid_orders()` (service-role only), which releases stock and slot.

### 2.4 Order tracking (read, push)
Manufacturer/Edge update → `customer_orders.status`, `new_order_status_history`, `notifications` → Realtime `postgres_changes` → `orders.tsx`, `order/[id].tsx`, `tracking/[id].tsx` refetch. Without Realtime the screens still load by pull-to-refresh/`loadOrder`.

### 2.5 Receipt
`new_receipt_get(order_id)` builds the receipt JSON server-side from order, items, payment (`new_receipt_build`); `new_receipt_save` upserts `new_order_receipts`. PDF and print are generated on the device.

### 2.6 Feedback / return / complaint / support
Taste feedback → RPC `new_submit_taste_feedback` → `new_taste_feedback`; the manufacturer reads it through the pseudonymous RPC `new_manufacturer_taste_feedback` (no customer identity returned). Return → Edge `new-customer-returns` → RPC `new_create_return` → `customer_returns`; approval by the manufacturer may create a `new_refunds` row processed by `processRefund` (Razorpay refund API). Complaint → direct INSERT `customer_complaints` (trigger notifies). Support → INSERT `new_support_tickets`.

## 3. Customer ↔ Manufacturer connection (Section 8)

| # | Question | Answer (evidence) |
|---|---|---|
| 1 | How are manufacturer products published to the customer app? | The manufacturer's batch publish RPC `new_batch_publish` writes finished stock (`new_finished_batch_stock`); `new_recompute_product_availability` and triggers update `customer_products.is_available / size_stock / available_jars`. The customer app only reads `customer_products` (anon/authenticated SELECT, `is_active`). LIVE-DB: 56 products, 1 available, 1 finished-stock row. |
| 2 | How do manufacturer prices reach Explore? | `new_mfg_publish_price` + trigger `new_product_price_sync` write `customer_products.price` and `sizes[]`; Explore reads them (`syncLiveCatalog`); checkout/payment re-price on the server with `new_catalog_price`. 16 products have a headline price ≠ default-size price (open decision). |
| 3 | How does finished stock affect availability? | Only QC-approved, unexpired jars count (`status='ELIGIBLE'`, `expiry_date > today`); zero stock → `is_available=false` → Out of Stock + Notify Me. Per-size stock in `size_stock`. |
| 4 | How do customer orders reach manufacturers? | `new_place_order` splits the order into `new_manufacturer_order_fulfillments` per mapped manufacturer (`new_product_manufacturer_map`); rows are `visible_to_manufacturer=false` until payment/COD confirmation (CODE `new_customer_05_order_rpcs.sql:408,763`). RLS `fulfil_read` exposes them to the manufacturer only when visible. |
| 5 | How does manufacturer order status return to the customer? | `new_update_fulfillment_status` (via Edge `update_status`) → `new_rollup_order` → `customer_orders.status` + `new_order_status_history` + `notifications`; Realtime pushes to the customer. |
| 6 | Is Realtime used? | Yes: customer screens subscribe to `customer_orders`, `new_manufacturer_order_fulfillments`, `order_items`, `new_order_status_history`, `notifications`; all in `supabase_realtime` (LIVE-DB). Delivery of events was **not measured** (DOCUMENTED: not tested). |
| 7 | Are batch IDs attached to order items? | Schema yes: `order_items.batch_id/batch_number` and `new_batch_allocations` (batch_code, production_batch_id, jars, manufactured_on, expiry_date). Written when the manufacturer assigns batches (Edge `assign_batches` → `new_assign_order_batches`). LIVE-DB: 1 allocation row. Visibility to the customer: RLS allows own-order allocations. Whether the order-detail screen displays the batch number: NOT VERIFIED in UI. |
| 8 | How do restock notifications work? | Customer subscribes (`new_stock_subscribe`) → `new_customer_stock_notifications`; when inventory rises, trigger `new_trg_restock_alerts` inserts `notifications` rows for subscribers (function exists; **not exercised in this audit**; LIVE-DB: 3 subscriptions). |
| 9 | How does taste feedback reach the manufacturer? | `new_manufacturer_taste_feedback()` returns a pseudonymous view (no customer identity); investigation notes via `new_manufacturer_update_taste_investigation` into `new_taste_feedback_investigations` (no direct policies). |
| 10 | How do returns reach the manufacturer? | `customer_returns.manufacturer_id` + RLS `returns_read`; Edge actions `manufacturer_list`, `review`. |

### End-to-end picture
```mermaid
flowchart TB
  subgraph M[Manufacturer module]
    MP[Recipe / production batch] --> QC[QC + packing]
    QC --> PUB[new_batch_publish]
    PRICE[new_mfg_publish_price]
    ORDV[Order view and status update]
  end
  subgraph DB[(Supabase)]
    FBS[new_finished_batch_stock]
    CP[customer_products price, sizes, size_stock, is_available]
    CO[customer_orders + order_items]
    FUL[new_manufacturer_order_fulfillments]
    HIST[new_order_status_history + notifications]
    ALLOC[new_batch_allocations]
  end
  subgraph C[Customer app]
    EXP[Home / Explore / Product]
    CART[Cart / Checkout / Payment]
    ORD[Orders / Tracking / Receipt]
    FB[Taste feedback / Returns / Complaints]
  end
  PUB --> FBS --> CP
  PRICE --> CP
  CP --> EXP --> CART
  CART -- Edge new_place_order --> CO --> FUL
  FUL --> ORDV
  ORDV -- update_status --> CO
  ORDV -- assign_batches --> ALLOC
  CO --> HIST -- Realtime --> ORD
  ALLOC --> ORD
  ORD --> FB -- RPC / Edge --> DB
  FB -.pseudonymous.-> M
```

## 4. Security properties of the data flow (CODE + LIVE-DB)
* No client write path to `customer_orders`, `order_items`, `customer_returns`, `new_payments`, `new_order_receipts`, `new_taste_feedback`, `new_customer_stock_notifications` (SELECT-only grants).
* Client-chosen prices are never trusted: cart trigger, `new_catalog_price`, and `new_place_order` recompute.
* Razorpay key secret and webhook secret exist only as Edge Function secrets (read from `Deno.env`); the browser receives `keyId` only.
* Optimistic client writes (cart, wishlist, addresses, avatar, complaint) can diverge from the database silently (M-02, H-01).
