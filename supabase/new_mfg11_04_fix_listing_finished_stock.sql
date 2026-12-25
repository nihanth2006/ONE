-- PicklePro · Manufacturer redesign · migration 04 (fixes found by the rolled-back E2E run)
-- 1) array literal typing in new_mfg_set_product_listing  2) numeric cast of customer_price in new_mfg_finished_stock
create or replace function public.new_mfg_set_product_listing(
  p_product_id text, p_is_active boolean default null, p_is_featured boolean default null,
  p_featured_order integer default null, p_display_order integer default null,
  p_description text default null, p_promo_text text default null, p_image text default null, p_clear_promo boolean default false)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare
  v_uid uuid := auth.uid(); r public.customer_products%rowtype; v_prefix text := 'https://evinazsokefuaxxgrmob.supabase.co/storage/v1/object/public/product-images/';
  v_changes text[] := '{}';
begin
  if v_uid is null then raise exception 'Please sign in.' using errcode = '28000'; end if;
  if not public.new_mfg11_can_manage_product(p_product_id) then
    raise exception 'You cannot manage this product.' using errcode = '42501';
  end if;
  select * into r from public.customer_products where id = p_product_id for update;
  if not found then raise exception 'Product not found.' using errcode = 'P0002'; end if;
  if p_image is not null and p_image <> '' and left(p_image, length(v_prefix)) <> v_prefix then
    raise exception 'The product image must be an uploaded image from this project''s product-images storage.' using errcode = '22023';
  end if;
  if p_is_active is true and (coalesce(nullif(coalesce(p_image, r.image), ''), '') = '' or r.price is null or r.price <= 0) then
    raise exception 'A product needs an image and a price before it can be published.' using errcode = '23514';
  end if;
  if p_description is not null and length(btrim(p_description)) < 10 then
    raise exception 'The description should be at least 10 characters.' using errcode = '22023';
  end if;
  update public.customer_products set
    is_active = coalesce(p_is_active, is_active),
    is_featured = coalesce(p_is_featured, is_featured),
    featured_order = case when p_is_featured is false then null else coalesce(p_featured_order, featured_order) end,
    display_order = coalesce(p_display_order, display_order),
    description = coalesce(nullif(btrim(p_description), ''), description),
    promo_text = case when p_clear_promo then null else coalesce(nullif(left(btrim(p_promo_text), 160), ''), promo_text) end,
    image = coalesce(nullif(p_image, ''), image),
    updated_at = now()
  where id = p_product_id returning * into r;
  if p_is_active is not null then v_changes := v_changes || (case when p_is_active then 'published' else 'unpublished' end); end if;
  if p_is_featured is not null then v_changes := v_changes || (case when p_is_featured then 'featured' else 'unfeatured' end); end if;
  if p_display_order is not null then v_changes := array_append(v_changes, 'reordered'::text); end if;
  if p_description is not null then v_changes := array_append(v_changes, 'description'::text); end if;
  if p_promo_text is not null or p_clear_promo then v_changes := array_append(v_changes, 'promo'::text); end if;
  if p_image is not null and p_image <> '' then v_changes := array_append(v_changes, 'image'::text); end if;
  insert into public.manufacturer_audit_logs (manufacturer_id, actor_user_id, actor_role, action, note)
  values (v_uid, v_uid, 'manufacturer', 'Updated customer listing', r.name || ': ' || array_to_string(v_changes, ', '));
  return jsonb_build_object('ok', true, 'id', r.id, 'isActive', r.is_active, 'isFeatured', r.is_featured, 'displayOrder', r.display_order);
end; $$;

create or replace function public.new_mfg_finished_stock()
returns table (
  finished_stock_id uuid, batch_id uuid, batch_code text, product_id text, product_name text, category text,
  size_label text, grams integer, manufactured_on date, expiry_date date, recipe_revision integer,
  quality_status text, packaged_jars integer, available_jars integer, reserved_jars integer, sold_jars integer,
  outlet_jars integer, damaged_jars integer, is_published boolean, customer_price numeric)
language plpgsql stable security definer set search_path to '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'Please sign in.' using errcode = '28000'; end if;
  if not public.is_approved_manufacturer() then raise exception 'Only approved manufacturers can read finished stock.' using errcode = '42501'; end if;
  return query
  select fs.id, fs.batch_id, fs.batch_code, fs.product_id, coalesce(cp.name, fs.product_id), coalesce(c.name, cp.category::text, ''),
    fs.size_label, fs.grams, fs.manufactured_on, fs.expiry_date,
    (select rc.revision from public.new_production_batches b join public.new_recipes rc on rc.id = b.recipe_id where b.id = fs.batch_id),
    case when fs.status = 'ELIGIBLE' and fs.expiry_date <= current_date then 'EXPIRED' else fs.status end,
    fs.jars_total,
    case when fs.status = 'ELIGIBLE' and fs.expiry_date > current_date then fs.jars_remaining else 0 end,
    coalesce((select sum(a.jars) from public.new_batch_allocations a where a.finished_stock_id = fs.id and a.allocation_status = 'ALLOCATED'), 0)::integer,
    coalesce((select sum(a.jars) from public.new_batch_allocations a where a.finished_stock_id = fs.id and a.allocation_status = 'DISPATCHED'), 0)::integer,
    (coalesce((select sum(o.jars) from public.new_outlet_order_allocations o where o.finished_stock_id = fs.id and o.status in ('ALLOCATED','DISPATCHED','DELIVERED')), 0)
      + coalesce((select sum(l.jars_taken - l.returned_jars) from public.new_outlet_stock_listings l where l.finished_stock_id = fs.id), 0))::integer,
    case when fs.status in ('RECALLED','EXPIRED') or fs.expiry_date <= current_date then fs.jars_remaining else 0 end,
    exists (select 1 from public.new_batch_publications p where p.finished_stock_id = fs.id),
    cp.price::numeric
  from public.new_finished_batch_stock fs
  left join public.customer_products cp on cp.id = fs.product_id
  left join public.categories c on c.id = cp.category_id
  where fs.manufacturer_user_id = v_uid
  order by fs.manufactured_on desc, fs.batch_code, fs.grams;
end; $$;

revoke all on function public.new_mfg_set_product_listing(text, boolean, boolean, integer, integer, text, text, text, boolean) from public, anon;
grant execute on function public.new_mfg_set_product_listing(text, boolean, boolean, integer, integer, text, text, text, boolean) to authenticated;
revoke all on function public.new_mfg_finished_stock() from public, anon;
grant execute on function public.new_mfg_finished_stock() to authenticated;
