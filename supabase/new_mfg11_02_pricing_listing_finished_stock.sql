-- PicklePro · Manufacturer redesign · migration 02
-- Customer Home management (publish / feature / order / promo / image), price publishing with history,
-- finished-stock breakdown (available / reserved / sold / outlet / damaged).
-- Additive only; customer orders keep their snapshotted prices (order_items.unit_price).

-- 1. Who may manage a product listing --------------------------------------------------------------
-- Same rule as the existing availability RPC (any approved manufacturer), but a product that has been
-- assigned to a different manufacturer can only be managed by that manufacturer (or an admin).
create or replace function public.new_mfg11_can_manage_product(p_product_id text)
returns boolean language sql stable security definer set search_path to '' as $$
  select (public.is_admin() or public.is_approved_manufacturer())
     and (public.is_admin()
          or not exists (select 1 from public.new_product_manufacturer_map m where m.product_id = p_product_id)
          or exists (select 1 from public.new_product_manufacturer_map m
                     where m.product_id = p_product_id and m.manufacturer_id = (select auth.uid())));
$$;
revoke all on function public.new_mfg11_can_manage_product(text) from public, anon;
grant execute on function public.new_mfg11_can_manage_product(text) to authenticated;

-- 2. Listing fields ------------------------------------------------------------------------------------
alter table public.customer_products
  add column if not exists is_featured boolean not null default false,
  add column if not exists featured_order integer,
  add column if not exists promo_text text check (promo_text is null or length(promo_text) <= 160);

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
revoke all on function public.new_mfg_set_product_listing(text, boolean, boolean, integer, integer, text, text, text, boolean) from public, anon;
grant execute on function public.new_mfg_set_product_listing(text, boolean, boolean, integer, integer, text, text, text, boolean) to authenticated;

-- Manufacturers may upload product images into their own folder only (admins keep full access)
drop policy if exists new_mfg_product_images_insert_own on storage.objects;
create policy new_mfg_product_images_insert_own on storage.objects for insert to authenticated with check (
  bucket_id = 'product-images' and (storage.foldername(name))[1] = 'manufacturer'
  and (storage.foldername(name))[2] = (select auth.uid())::text and (select public.is_approved_manufacturer())
);

-- 3. Price history + publish ---------------------------------------------------------------------------
create table if not exists public.new_product_price_history (
  id uuid primary key default gen_random_uuid(),
  product_id text not null references public.customer_products(id),
  size_label text not null,
  previous_price numeric(10,2),
  new_price numeric(10,2) not null check (new_price > 0),
  effective_at timestamptz not null default now(),
  reason text not null check (length(btrim(reason)) >= 3),
  batch_id uuid,
  batch_code text,
  actor_user_id uuid not null,
  created_at timestamptz not null default now()
);
create index if not exists new_pph_product_idx on public.new_product_price_history (product_id, created_at desc);
alter table public.new_product_price_history enable row level security;
drop policy if exists pph_actor_read on public.new_product_price_history;
create policy pph_actor_read on public.new_product_price_history for select to authenticated using (
  actor_user_id = (select auth.uid()) or (select public.is_admin())
);
revoke all on public.new_product_price_history from anon;
revoke insert, update, delete on public.new_product_price_history from authenticated;
grant select on public.new_product_price_history to authenticated;
drop trigger if exists new_pph_append_only on public.new_product_price_history;
create trigger new_pph_append_only before update or delete on public.new_product_price_history
  for each row execute function public.new_immutable_row();

create or replace function public.new_mfg_publish_price(p_product_id text, p_prices jsonb, p_reason text, p_batch_id uuid default null)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare
  v_uid uuid := auth.uid(); r public.customer_products%rowtype; v_new jsonb := '[]'::jsonb; s jsonb; v_in jsonb;
  v_label text; v_old numeric; v_price numeric; v_changed integer := 0; v_batch_code text; v_default numeric;
begin
  if v_uid is null then raise exception 'Please sign in.' using errcode = '28000'; end if;
  if not public.new_mfg11_can_manage_product(p_product_id) then raise exception 'You cannot price this product.' using errcode = '42501'; end if;
  if length(btrim(coalesce(p_reason, ''))) < 3 then raise exception 'A reason for the price change is required.' using errcode = '22023'; end if;
  if jsonb_typeof(p_prices) <> 'array' or jsonb_array_length(p_prices) = 0 then raise exception 'Enter at least one price.' using errcode = '22023'; end if;
  if p_batch_id is not null then
    select batch_code into v_batch_code from public.new_production_batches where id = p_batch_id and manufacturer_user_id = v_uid;
    if v_batch_code is null then raise exception 'Batch not found.' using errcode = 'P0002'; end if;
  end if;
  select * into r from public.customer_products where id = p_product_id for update;
  if not found then raise exception 'Product not found.' using errcode = 'P0002'; end if;
  for v_in in select * from jsonb_array_elements(p_prices) loop
    if not exists (select 1 from jsonb_array_elements(r.sizes) e where e ->> 'label' = v_in ->> 'label') then
      raise exception 'Size % is not offered for %.', v_in ->> 'label', r.name using errcode = '22023';
    end if;
    if coalesce((v_in ->> 'price')::numeric, 0) <= 0 then raise exception 'Prices must be greater than zero.' using errcode = '22023'; end if;
  end loop;
  for s in select * from jsonb_array_elements(r.sizes) loop
    v_label := s ->> 'label'; v_old := (s ->> 'price')::numeric;
    select round((e ->> 'price')::numeric) into v_price from jsonb_array_elements(p_prices) e where e ->> 'label' = v_label limit 1;
    if v_price is not null and v_price <> v_old then
      v_new := v_new || jsonb_set(s, '{price}', to_jsonb(v_price::integer));
      insert into public.new_product_price_history (product_id, size_label, previous_price, new_price, reason, batch_id, batch_code, actor_user_id)
      values (r.id, v_label, v_old, v_price, btrim(p_reason), p_batch_id, v_batch_code, v_uid);
      v_changed := v_changed + 1;
    else
      v_new := v_new || s;
    end if;
  end loop;
  if v_changed = 0 then raise exception 'No price changed.' using errcode = 'P0001'; end if;
  select (e ->> 'price')::numeric into v_default from jsonb_array_elements(v_new) e where e ->> 'label' = r.weight_label limit 1;
  update public.customer_products set sizes = v_new, price = coalesce(v_default::integer, price), updated_at = now() where id = r.id;
  insert into public.manufacturer_audit_logs (manufacturer_id, actor_user_id, actor_role, action, note)
  values (v_uid, v_uid, 'manufacturer', 'Published product price', r.name || ': ' || v_changed || ' size price(s) - ' || left(btrim(p_reason), 120));
  return jsonb_build_object('ok', true, 'productId', r.id, 'changed', v_changed, 'sizes', v_new);
end; $$;
revoke all on function public.new_mfg_publish_price(text, jsonb, text, uuid) from public, anon;
grant execute on function public.new_mfg_publish_price(text, jsonb, text, uuid) to authenticated;

-- 4. Finished goods with the full stock separation ---------------------------------------------------------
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
revoke all on function public.new_mfg_finished_stock() from public, anon;
grant execute on function public.new_mfg_finished_stock() to authenticated;
