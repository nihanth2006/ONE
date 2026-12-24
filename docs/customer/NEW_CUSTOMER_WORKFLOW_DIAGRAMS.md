# NEW_CUSTOMER_WORKFLOW_DIAGRAMS — Customer Role Technical Audit (Section 10)

Ten workflows drawn from the code and live schema read on 2026-12-24. Each diagram shows the **real** path; steps with no live evidence are annotated. Legend: solid = implemented in code; `⚠` = note on evidence.

## 1. Registration and login

```mermaid
flowchart TD
  A[App start: app/index.tsx] --> B{Session restored?}
  B -- yes --> H[restored dashboard]
  B -- no --> C[newBrandIntro, onboarding, language]
  C --> L[/auth/login/]
  L --> R[/auth/register: customer form/]
  R --> S[supabase.auth.signUp: no role in payload]
  S --> T[DB trigger assigns customer role in platform_user_roles]
  S --> U{Session returned?}
  U -- no --> V[Toast: confirm e-mail then sign in] --> L
  U -- yes --> W[UPSERT customer_profiles; trigger forces role=customer]
  W --> X[hydrateCustomerFromSupabase] --> Y[/customer/(tabs)/]
  L --> P[signInWithPassword]
  P --> Q[RPC get_my_auth_context: roles, manufacturer/supplier status]
  Q --> Z{Portal allowed for roles?}
  Z -- no --> E[signOut + error message]
  Z -- yes --> X
  L --> F[Forgot password: resetPasswordForEmail] --> G[Mail link -> PASSWORD_RECOVERY -> /reset-password: updateUser, local signOut -> login]
```
⚠ Live signup/login not run in this audit. Unit: registration 2/2, role routing 5/5.

## 2. Product discovery

```mermaid
flowchart LR
  M[Manufacturer publishes batch / price] --> DB[(customer_products: price, sizes, size_stock, is_available)]
  DB --> H[Home]
  DB --> X[Explore: 3D jars]
  X --> Q{Search / select jar}
  Q --> P[Product detail: sizes, qty stepper, sections]
  P --> D{In stock for size?}
  D -- yes --> AC[Add to Cart / Buy Now]
  D -- no --> NM[Notify Me]
  H --> P
```
⚠ Live data: 56 active products, **1 available**. Explore reads with the `anon`/`authenticated` public policies; a signed-out visitor is redirected to login by the layout guard after hydration.

## 3. Taste Matcher

```mermaid
flowchart TD
  T[Taste tab: quiz steps] --> N[Next]
  N --> SV[UPDATE customer_profiles.taste_profile where id = me]
  SV -- error --> ER[Toast; stay on quiz]
  SV -- ok --> RS[/taste-results/]
  RS --> LP[SELECT customer_products taste attributes]
  LP --> RK[rankTasteProducts: spice 25, tang 20, oil 15, ingredients 25, garlic 15]
  RK --> BN[Buy now -> checkout] 
  RK --> PD[Product detail]
  RK --> ED[Edit preferences -> quiz]
```
⚠ The ranking engine has no executing unit test (its test file imports `bun:test`).

## 4. Wishlist and cart

```mermaid
flowchart TD
  H[Heart on ProductTile] --> TW[store.toggleWishlist optimistic]
  TW --> W[(customer_wishlist UPSERT / DELETE)]
  A[Add to cart] --> AC[store.addToCart: local line]
  AC --> UP[(customer_cart_items UPSERT)]
  UP --> TR[trigger new_cart_reprice sets unit_price from catalogue]
  CART[/cart/] --> QTY[updateCartQty / removeFromCart]
  QTY --> UP
  CART --> PR[Promo box: UI accepts AVAKAYA10 / PICKLE10 only]
  CART --> OOS{Any line out of stock?}
  OOS -- yes --> BL[Banner, cannot proceed]
  OOS -- no --> CO[/checkout/]
```
⚠ Optimistic writes ignore DB errors (finding M-02). 0 cart/wishlist rows exist in the live DB.

## 5. Checkout and payment

```mermaid
flowchart TD
  CO[/checkout: address + morning/evening window/] --> PAY[/payment: choose method/]
  PAY --> GATE[validateCartLive: re-read catalogue]
  GATE -- out of stock --> FAIL1[Failure card, no order created]
  GATE -- ok --> M{Method}
  M -- Razorpay --> CPO[Edge create-payment-order]
  CPO --> PLACE[new_place_order: server price, tax, promo, stock reserve, slot, fulfilment hidden]
  PLACE --> RZO[Razorpay /orders with DB total in paise] --> ATT[new_attach_razorpay_order]
  ATT --> CHK[Razorpay checkout in app]
  CHK -- cancelled / failed --> FAIL2[Failure card: Check Payment Status, Retry]
  CHK -- success --> VP[Edge verify-payment: HMAC + fetch payment + captured?]
  VP -- captured --> PAID[new_mark_order_paid: PAID, fulfilment visible, receipt data] --> OK1[/newPaymentSuccess/]
  VP -- not captured --> FAIL2
  FAIL2 --> CPS[Edge check-payment-status: reconcile with Razorpay] --> PAID
  M -- COD --> NCO[Edge new-customer-orders place] --> PLACE2[new_place_order, payment UNPAID, PENDING_COLLECTION] --> OK2[/order-confirmation/]
  PLACE -.unpaid expiry.-> EXP[new_expire_unpaid_orders releases stock + slot]
```
⚠ Live evidence: one real captured payment (user-performed, `PP-C-300029`, confirmed via `verify`); no live evidence for failure/cancel, expiry release, webhook (0 events) or refund (0 rows). COD: 15 historical orders (fixture/test runs).

## 6. Receipt

```mermaid
flowchart LR
  O[Orders / Order detail / Payment success] --> RC[/newOrderReceipt?orderId/]
  RC --> G[RPC new_receipt_get: owner or admin]
  G --> PR[Dark screen, small black printer, progressive print animation]
  PR --> BT[Buttons appear after printing]
  BT --> P1[Print: web iframe / native expo-print]
  BT --> P2[Download PDF: pdf-lib, share/download]
  BT --> P3[Save to My Orders: RPC new_receipt_save -> new_order_receipts]
  PR --> RP[Replay / reduced motion]
```
⚠ Browser-tested only with a mocked Supabase (23/23). 0 saved receipts live. Native print/share not tested.

## 7. Order tracking

```mermaid
sequenceDiagram
  participant M as Manufacturer / Edge update_status
  participant DB as Postgres
  participant RT as Realtime
  participant C as Customer: Orders / Detail / Tracking
  M->>DB: new_update_fulfillment_status -> new_rollup_order
  DB->>DB: customer_orders.status, new_order_status_history, notifications
  DB-->>RT: postgres_changes (own rows only, RLS)
  RT-->>C: event -> reload order
  C->>DB: my_orders / get_order (RLS-scoped)
  C->>C: timeline, batch allocation, cancel if status allows
  C->>DB: cancel -> new_customer_cancel_order (release stock/slot, refund row if paid)
```
⚠ Realtime delivery not measured. Statuses seen live: CANCELLED 9, REJECTED 3, DELIVERED 3, NEW_ORDER 1.

## 8. Taste feedback

```mermaid
flowchart TD
  D[Delivered order] --> F[/taste-feedback/]
  F --> SB[Submit -> RPC new_submit_taste_feedback]
  SB --> CK{DB checks: caller owns order, delivered, one per product/order}
  CK -- fail --> MSG[Server message shown]
  CK -- ok --> TB[(new_taste_feedback)]
  TB --> HIS[History tab + Realtime channel]
  TB --> MFG[Manufacturer: pseudonymous RPC new_manufacturer_taste_feedback]
  MFG --> INV[Investigation notes: RPC -> new_taste_feedback_investigations]
```
⚠ 2 live rows. Documented API/SQL/browser tests pass in the earlier report (not re-run).

## 9. Complaint

```mermaid
flowchart TD
  C[/complaints form: react-hook-form/] --> S[store.submitCustomerComplaint]
  S --> L[Local entry: id CR-2026-#### , createdAt '16 Jun 2026', toast 'recorded']
  S --> I[createComplaint: INSERT customer_complaints]
  I --> TG[trigger new_complaint_guard: status UNDER REVIEW, order must be mine, notify customer + manufacturer]
  I -. error ignored .-> X[No UI feedback]
```
⚠ The toast appears before and regardless of the insert result (finding H-01).

## 10. Restock notification

```mermaid
flowchart TD
  P[Out-of-stock product] --> NM[Notify Me]
  NM --> EF[Edge new-stock-availability: notify_me_subscribe]
  EF --> RPC[RPC new_stock_subscribe]
  RPC --> SUB[(new_customer_stock_notifications SUBSCRIBED)]
  M[Manufacturer publishes batch] --> INV[inventory rises]
  INV --> TR[trigger new_trg_restock_alerts]
  TR --> NT[(notifications for subscribers)]
  NT --> RT[Realtime / inbox]
  RT --> LIST[/newStockNotifications/ list, unsubscribe]
```
⚠ 3 live subscriptions. The alert-generation trigger exists but was not executed in this audit.
