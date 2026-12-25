-- new_mfg14_02: publishing finished stock must leave the product orderable.
-- Found by end-to-end testing: new_place_order refuses any product with no row in new_product_manufacturer_map
-- ("... is not available for delivery yet"), but publishing a batch never created that row. Customers saw stock they could not buy.
-- Fix: when a manufacturer publishes a batch for a product that has NO manufacturer link yet, link it to that manufacturer.
-- An existing (admin) assignment is never overridden (on conflict do nothing).
do $$
declare d text; marker constant text := 'perform public.new_recompute_product_availability(b.product_id);'; n int;
begin
  select pg_get_functiondef(p.oid) into d from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'public' and p.proname = 'new_batch_publish';
  n := (length(d) - length(replace(d, marker, ''))) / length(marker);
  if n <> 1 then raise exception 'expected exactly one availability recompute in new_batch_publish, found %', n; end if;
  execute replace(d, marker,
    'insert into public.new_product_manufacturer_map (product_id, manufacturer_id, notes, updated_by) values (b.product_id, v_uid, ''Linked automatically when the first batch was published'', v_uid) on conflict (product_id) do nothing; ' || marker);
end $$;
