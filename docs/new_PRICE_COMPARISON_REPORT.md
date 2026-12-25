# Explore vs Checkout price comparison (read-only; NO prices were changed)

Generated 2026-12-23 from the live database. 56 active pickles: 40 agree, **16 differ**. The other 40 are not listed.

## Where each price comes from
| Screen | Price shown | Database source |
|---|---|---|
| Explore card / selection panel ("Buy Now", "Add to Cart" there) | one price, labelled with the default size | `customer_products.price`, size from `customer_products.weight_label` |
| Product page size buttons, and checkout when added from the product page | price of the chosen size | `customer_products.sizes[]` (JSON list of `{label, grams, price}`) |

Code: `app/customer/(tabs)/explore.tsx` passes `activeProduct.price` + `weightLabel` to the cart; `app/customer/product/[id].tsx` passes `currentOption.price` from `product.sizes`.

## The 16 products (package size = the default size Explore labels; all are 250 g)
| Pickle | Package size | Explore price (₹) | Checkout price (₹) | Difference (₹) |
|---|---|---|---|---|
| Coriander Pickle | 250 g | 149 | 99 | 50 |
| Curd Chilli Pickle | 250 g | 169 | 119 | 50 |
| Curry Leaves Pickle | 250 g | 159 | 109 | 50 |
| Drumstick Pickle | 250 g | 199 | 129 | 70 |
| Garlic Pickle | 250 g | 199 | 119 | 80 |
| Ginger Pickle | 250 g | 179 | 105 | 74 |
| Gongura Garlic Pickle | 250 g | 169 | 115 | 54 |
| Gongura Mango Pickle | 250 g | 189 | 129 | 60 |
| Kakarakaya Pickle | 250 g | 219 | 129 | 90 |
| Mint Pickle | 250 g | 149 | 99 | 50 |
| Nalla Karam Pickle | 250 g | 159 | 89 | 70 |
| Onion Pickle | 250 g | 159 | 95 | 64 |
| Orange Peel Pickle | 250 g | 229 | 135 | 94 |
| Pulihora Gongura Pickle | 250 g | 179 | 99 | 80 |
| Stuffed Chilli Pickle | 250 g | 199 | 135 | 64 |
| Wood Apple Pickle | 250 g | 199 | 119 | 80 |

Source of the Explore price: `customer_products.price`. Source of the Checkout price: the 250 g entry of `customer_products.sizes[]`.
The 500 g and 1 kg prices of these products exist only in `sizes[]`; Explore never shows them, so there is nothing to compare.

## Why they differ
`customer_products.price` was restored on 2026-12-23 to the old Explore values (migration `new_mfg14_03_restore_explore_prices.sql`, at the owner's request); `sizes[]` kept the manufacturer-set prices.

## Effect to be aware of
Explore's "Buy Now"/"Add to Cart" puts the Explore price on the cart line for the default size (e.g. Coriander 250 g at ₹149), while the product page charges ₹99 for the same jar. I found no server-side re-pricing in the repo's Edge Functions or migrations; I did not test a live checkout, so what the payment total finally uses is not confirmed.

## Decision pending (owner): keep as is, or set the 250 g entry in `sizes[]` to the Explore price (or the reverse). Nothing will change until approved.
