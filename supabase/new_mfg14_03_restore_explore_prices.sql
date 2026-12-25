-- new_mfg14_03: restore the 16 customer_products.price values (the "Explore" price) that migration new_mfg14_01 had aligned to the default-size price.
-- Requested by the owner. Only the price column is restored; the sizes[] prices (product page / checkout) are NOT touched, so for these 16 products
-- Explore and the product page/checkout can differ again (known inconsistency BUG-002). The new_product_price_sync trigger stays in place and is only
-- disabled for this one statement, so any later price publish/edit re-aligns price with the default size again.
begin;
alter table public.customer_products disable trigger new_product_price_sync;
update public.customer_products p set price = v.old_price
from (values
  ('prod-coriander',149),('prod-curd-chilli',169),('prod-curry-leaves',159),('prod-drumstick',199),('prod-garlic',199),('prod-ginger',179),
  ('prod-gongura-garlic',169),('prod-gongura-mango',189),('prod-kakarakaya',219),('prod-mint',149),('prod-nalla-karam',159),('prod-onion',159),
  ('prod-orange-peel',229),('prod-pulihora-gongura',179),('prod-stuffed-chilli',199),('prod-wood-apple',199)
) as v(id, old_price)
where p.id = v.id
  and p.price = (select (s->>'price')::numeric from jsonb_array_elements(p.sizes) s where s->>'label' = p.weight_label limit 1);  -- only rows still at the aligned value
alter table public.customer_products enable trigger new_product_price_sync;
commit;
