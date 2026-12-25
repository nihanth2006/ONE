# Customer Module — Executive Summary for the Project Manager

**PicklePro / MA INTI PACHALLU · Customer role technical audit · 2026-12-24**
Full detail: `docs/customer/NEW_CUSTOMER_TECHNICAL_AUDIT_REPORT.md` (and 11 supporting documents in the same folder).

## Bottom line

The customer side is **well built and secure by design, but not yet proven end to end in live operation.** It is fit to keep running in Razorpay *Test Mode*. It should not take real money until two items below are closed.

This was an inspection only. Nothing in the app or the database was changed, and no new payment or order was created.

## What works (and how we know)

| Area | Status | Evidence |
|---|---|---|
| Customers can buy and the server sets the price | Verified | Orders, stock reservation and totals are computed inside the database; 16 orders exist in the live database (most from earlier test runs), including a server-priced online order |
| Online payment (Razorpay) — one successful payment | Verified | One real Test-Mode payment is recorded as captured with a verified signature. **It was made by the project owner, not by this audit.** |
| Cash on Delivery through to delivered | Verified | 3 orders reached "Delivered" in the live database |
| Returns, taste feedback, support requests, saved addresses, restock sign-ups | Verified | Live records exist for each |
| Customer data privacy | Strong by design | All 33 customer-related tables have row-level security; customers cannot create or edit orders, payments, returns or receipts directly; no payment secret is in the app |
| Code health | Good | 628 of 629 automated tests pass; zero type errors in app code |

## What is not proven yet

1. **Payments beyond the happy path (High).** Failed or cancelled payments, expiry of unpaid orders, refunds and the Razorpay webhook have never run live (0 refunds and 0 webhook calls on record). Please do **not** describe payments as fully verified until a failure/cancel/refund test is done.
2. **No live customer-account test was possible in this audit** (no customer login available). All "works in the app" statements rest on code review, the automated tests, earlier reports (150 recorded checks that were not repeated) and the data those tests left behind. Phone/tablet behaviour (Razorpay app SDK, printing, secure storage) is unknown.

## Issues found (30 in total; none Critical)

| Severity | Count | Most important |
|---|---|---|
| Critical | 0 | – |
| High | 2 | **Complaints:** the app says "complaint recorded" even if the save fails, so a customer could believe a complaint was filed when it was not. **Payments:** only the successful-payment path has live proof. |
| Medium | 7 | A public Razorpay webhook is running in production but its code is not in the repository; leaked-password protection is switched off; Home combo offers and promo codes are hard-coded in the app; errors on cart/wishlist/address saves are hidden; the Taste Matcher's test cannot run |
| Low | 9 | Old demo code left in the app, a few extra database permissions, unused fallbacks |
| Observation | 12 | See below |

## Business points to be aware of

* **Only 1 of the 56 pickles can currently be bought.** The other 55 show "Out of Stock / Notify Me" because only one finished batch has been published. This is the stock model working as designed, but it limits what a customer can do today.
* **16 products still have two different prices** (headline price vs. 250 g size price). A decision from the owner is pending; nothing was changed.
* The live project mixes **test data** (fixture accounts, test complaints) with the owner's real test payment; consider a clean-up before launch.

## Recommended next steps (in order)

1. Run a Razorpay Test Mode failure / cancel / refund / webhook test and keep the evidence.
2. Make complaint submission wait for and report the real save result (fix H-01).
3. Decide whether to keep or remove the deployed webhook function and bring its code under version control.
4. Switch on leaked-password protection in Supabase Auth (a project-owner setting).
5. Run the existing live test suites again with an authorised test account, plus one end-to-end customer test on a real phone.
6. Tidy the medium/low items (hard-coded combos and promo codes, hidden save errors, dead demo code).

## Key numbers

27 customer screens · 4 tabs · 3 dynamic routes · 37 supporting service modules · 33 database tables mapped · 6 backend functions used by the customer app · 10 workflows documented · 47 features rated (10 verified, 25 implemented but not live-tested, 8 partial, 1 mocked, 1 not implemented, 2 unknown).
