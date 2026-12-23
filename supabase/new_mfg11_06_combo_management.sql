-- PicklePro · Manufacturer redesign · migration 06
-- Combo offers on the Customer Home screen can be managed by approved manufacturers (own combos only; admins manage all).
-- The original price is always computed on the server from live catalog prices; the client never supplies it.
alter table public.new_combo_offers add column if not exists manufacturer_user_id uuid;

create or replace function public.new_mfg_combo_save(
  p_combo_id text, p_title text, p_description text, p_size_label text, p_offer_price integer, p_items jsonb, p_is_active boolean default true)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare
  v_uid uuid := auth.uid(); v_id text := nullif(btrim(coalesce(p_combo_id, '')), ''); v_owner uuid; it jsonb; v_orig integer := 0; v_price integer; v_n integer := 0; v_seen text[] := '{}';
begin
  if v_uid is null then raise exception 'Please sign in.' using errcode = '28000'; end if;
  if not (public.is_admin() or public.is_approved_manufacturer()) then raise exception 'Only approved manufacturers can manage combo offers.' using errcode = '42501'; end if;
  if length(btrim(coalesce(p_title, ''))) < 3 then raise exception 'Give the combo a title (at least 3 characters).' using errcode = '22023'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) < 2 then raise exception 'A combo needs at least two pickles.' using errcode = '22023'; end if;
  if coalesce(p_offer_price, 0) <= 0 then raise exception 'Enter the combo price.' using errcode = '22023'; end if;
  if v_id is not null then
    select manufacturer_user_id into v_owner from public.new_combo_offers where id = v_id for update;
    if not found then raise exception 'Combo not found.' using errcode = 'P0002'; end if;
    if not public.is_admin() and v_owner is distinct from v_uid then raise exception 'You can only edit combos you created.' using errcode = '42501'; end if;
  end if;
  for it in select * from jsonb_array_elements(p_items) loop
    if (it ->> 'productId') = any (v_seen) then raise exception 'A pickle can appear only once in a combo.' using errcode = '22023'; end if;
    v_seen := v_seen || (it ->> 'productId');
    if coalesce((it ->> 'quantity')::integer, 0) <= 0 then raise exception 'Quantities must be at least 1.' using errcode = '22023'; end if;
    select c.unit_price into v_price from public.new_catalog_price(it ->> 'productId', p_size_label) c;
    if v_price is null then raise exception '% is not sold in size %.', it ->> 'productId', p_size_label using errcode = '22023'; end if;
    v_orig := v_orig + v_price * (it ->> 'quantity')::integer; v_n := v_n + 1;
  end loop;
  if p_offer_price >= v_orig then raise exception 'The combo price (%) must be lower than the separate price (%).', p_offer_price, v_orig using errcode = '22023'; end if;
  if v_id is null then
    v_id := public.new_mfg_short_id('combo');
    insert into public.new_combo_offers (id, title, description, size_label, original_price, offer_price, is_active, manufacturer_user_id)
    values (v_id, btrim(p_title), coalesce(btrim(p_description), ''), p_size_label, v_orig, p_offer_price, coalesce(p_is_active, true), v_uid);
  else
    update public.new_combo_offers set title = btrim(p_title), description = coalesce(btrim(p_description), ''), size_label = p_size_label,
      original_price = v_orig, offer_price = p_offer_price, is_active = coalesce(p_is_active, is_active) where id = v_id;
    delete from public.new_combo_offer_items where combo_id = v_id;
  end if;
  for it in select * from jsonb_array_elements(p_items) loop
    insert into public.new_combo_offer_items (combo_id, product_id, size_label, quantity) values (v_id, it ->> 'productId', p_size_label, (it ->> 'quantity')::integer);
  end loop;
  insert into public.manufacturer_audit_logs (manufacturer_id, actor_user_id, actor_role, action, note)
  values (v_uid, v_uid, 'manufacturer', 'Saved combo offer', btrim(p_title) || ' · ' || v_n || ' pickles · Rs. ' || p_offer_price);
  return jsonb_build_object('ok', true, 'id', v_id, 'originalPrice', v_orig, 'offerPrice', p_offer_price);
end; $$;
revoke all on function public.new_mfg_combo_save(text, text, text, text, integer, jsonb, boolean) from public, anon;
grant execute on function public.new_mfg_combo_save(text, text, text, text, integer, jsonb, boolean) to authenticated;

create or replace function public.new_mfg_combo_set_active(p_combo_id text, p_active boolean)
returns void language plpgsql security definer set search_path to '' as $$
declare v_uid uuid := auth.uid(); v_owner uuid;
begin
  if v_uid is null then raise exception 'Please sign in.' using errcode = '28000'; end if;
  select manufacturer_user_id into v_owner from public.new_combo_offers where id = p_combo_id for update;
  if not found then raise exception 'Combo not found.' using errcode = 'P0002'; end if;
  if not (public.is_admin() or (public.is_approved_manufacturer() and v_owner = v_uid)) then raise exception 'You can only change combos you created.' using errcode = '42501'; end if;
  update public.new_combo_offers set is_active = p_active where id = p_combo_id;
end; $$;
revoke all on function public.new_mfg_combo_set_active(text, boolean) from public, anon;
grant execute on function public.new_mfg_combo_set_active(text, boolean) to authenticated;

-- Manufacturers can read their own inactive combos too (the public policy only shows active ones).
drop policy if exists combos_owner_read on public.new_combo_offers;
create policy combos_owner_read on public.new_combo_offers for select to authenticated using (manufacturer_user_id = (select auth.uid()) or (select public.is_admin()));
