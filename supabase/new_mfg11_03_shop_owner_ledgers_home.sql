-- PicklePro · Manufacturer redesign · migration 03
-- Shop Owner backend (profile, outlet stock listings, requests, allocation, outlet ledger),
-- the six manufacturer ledgers, and the manufacturer home overview.
-- Additive only. Stock is moved only through auditable ledger rows.

-- 1. Shop owner profile --------------------------------------------------------------------------------
create table if not exists public.new_shop_owner_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  shop_name text not null check (length(btrim(shop_name)) >= 2),
  shop_number text not null check (length(btrim(shop_number)) >= 1),
  owner_name text not null check (length(btrim(owner_name)) >= 2),
  phone text not null check (phone ~ '^[0-9+ -]{7,15}$'),
  address text not null check (length(btrim(address)) >= 5),
  city text not null check (length(btrim(city)) >= 2),
  state text,
  pincode text check (pincode is null or pincode ~ '^[0-9]{6}$'),
  gst_number text check (gst_number is null or length(gst_number) between 10 and 20),
  status text not null default 'ACTIVE' check (status in ('ACTIVE','SUSPENDED')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.new_shop_owner_profiles enable row level security;
drop policy if exists shop_profile_self_read on public.new_shop_owner_profiles;
create policy shop_profile_self_read on public.new_shop_owner_profiles for select to authenticated
  using (id = (select auth.uid()) or (select public.is_admin()));
revoke all on public.new_shop_owner_profiles from anon;
revoke insert, update, delete on public.new_shop_owner_profiles from authenticated;
grant select on public.new_shop_owner_profiles to authenticated;

create or replace function public.new_shop_save_profile(
  p_shop_name text, p_shop_number text, p_owner_name text, p_phone text, p_address text, p_city text,
  p_state text default null, p_pincode text default null, p_gst text default null)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare v_uid uuid := auth.uid(); v_new boolean;
begin
  if v_uid is null then raise exception 'Please sign in.' using errcode = '28000'; end if;
  if exists (select 1 from public.new_shop_owner_profiles where id = v_uid and status = 'SUSPENDED') then
    raise exception 'This shop account is suspended.' using errcode = '42501';
  end if;
  v_new := not exists (select 1 from public.new_shop_owner_profiles where id = v_uid);
  insert into public.new_shop_owner_profiles (id, shop_name, shop_number, owner_name, phone, address, city, state, pincode, gst_number)
  values (v_uid, btrim(p_shop_name), btrim(p_shop_number), btrim(p_owner_name), btrim(p_phone), btrim(p_address), btrim(p_city),
          nullif(btrim(p_state), ''), nullif(btrim(p_pincode), ''), nullif(btrim(p_gst), ''))
  on conflict (id) do update set shop_name = excluded.shop_name, shop_number = excluded.shop_number, owner_name = excluded.owner_name,
    phone = excluded.phone, address = excluded.address, city = excluded.city, state = excluded.state, pincode = excluded.pincode,
    gst_number = excluded.gst_number, updated_at = now();
  if v_new then perform public.new_grant_role(v_uid, 'shop_owner', v_uid); end if;
  return jsonb_build_object('ok', true, 'created', v_new);
end; $$;
revoke all on function public.new_shop_save_profile(text, text, text, text, text, text, text, text, text) from public, anon;
grant execute on function public.new_shop_save_profile(text, text, text, text, text, text, text, text, text) to authenticated;

create or replace function public.new_is_active_shop_owner()
returns boolean language sql stable security definer set search_path to '' as $$
  select public.has_role('shop_owner') and exists (select 1 from public.new_shop_owner_profiles p where p.id = (select auth.uid()) and p.status = 'ACTIVE');
$$;
revoke all on function public.new_is_active_shop_owner() from public, anon;
grant execute on function public.new_is_active_shop_owner() to authenticated;

-- 2. Outlet stock listings (taken out of customer stock, kept as a kg pool) ----------------------------------
create table if not exists public.new_outlet_stock_listings (
  id uuid primary key default gen_random_uuid(),
  listing_no text not null unique default ('OSL-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))),
  manufacturer_user_id uuid not null,
  finished_stock_id uuid not null references public.new_finished_batch_stock(id),
  product_id text not null references public.customer_products(id),
  product_name text not null,
  batch_id uuid,
  batch_code text not null,
  manufactured_on date,
  expiry_date date not null,
  size_grams integer not null check (size_grams > 0),
  jars_taken integer not null check (jars_taken > 0),
  initial_kg numeric(12,3) not null check (initial_kg > 0),
  remaining_kg numeric(12,3) not null check (remaining_kg >= 0),
  price_per_kg numeric(10,2) not null check (price_per_kg > 0),
  status text not null default 'ACTIVE' check (status in ('ACTIVE','CLOSED')),
  returned_jars integer not null default 0 check (returned_jars >= 0),
  notes text check (notes is null or length(notes) <= 300),
  created_at timestamptz not null default now(),
  closed_at timestamptz,
  constraint new_osl_remaining_le_initial check (remaining_kg <= initial_kg)
);
create index if not exists new_osl_mfg_idx on public.new_outlet_stock_listings (manufacturer_user_id, status);
alter table public.new_outlet_stock_listings enable row level security;
drop policy if exists osl_owner_read on public.new_outlet_stock_listings;
create policy osl_owner_read on public.new_outlet_stock_listings for select to authenticated
  using (manufacturer_user_id = (select auth.uid()) or (select public.is_admin()));
revoke all on public.new_outlet_stock_listings from anon;
revoke insert, update, delete on public.new_outlet_stock_listings from authenticated;
grant select on public.new_outlet_stock_listings to authenticated;

-- append-only outlet stock ledger
create table if not exists public.new_outlet_stock_ledger (
  id uuid primary key default gen_random_uuid(),
  manufacturer_user_id uuid not null,
  listing_id uuid not null references public.new_outlet_stock_listings(id),
  request_id uuid,
  entry_type text not null check (entry_type in ('LISTED','ALLOCATED','RELEASED','DISPATCHED','DELIVERED','RETURNED')),
  kg numeric(12,3) not null check (kg > 0),
  remaining_after numeric(12,3) not null,
  note text,
  actor_user_id uuid,
  created_at timestamptz not null default now()
);
create index if not exists new_osled_mfg_idx on public.new_outlet_stock_ledger (manufacturer_user_id, created_at desc);
alter table public.new_outlet_stock_ledger enable row level security;
drop policy if exists osled_owner_read on public.new_outlet_stock_ledger;
create policy osled_owner_read on public.new_outlet_stock_ledger for select to authenticated
  using (manufacturer_user_id = (select auth.uid()) or (select public.is_admin()));
revoke all on public.new_outlet_stock_ledger from anon;
revoke insert, update, delete on public.new_outlet_stock_ledger from authenticated;
grant select on public.new_outlet_stock_ledger to authenticated;
drop trigger if exists new_osled_append_only on public.new_outlet_stock_ledger;
create trigger new_osled_append_only before update or delete on public.new_outlet_stock_ledger
  for each row execute function public.new_immutable_row();

-- 3. Shop requests -----------------------------------------------------------------------------------------------
create table if not exists public.new_shop_requests (
  id uuid primary key default gen_random_uuid(),
  request_no text not null unique default ('SR-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))),
  shop_owner_id uuid not null references public.new_shop_owner_profiles(id),
  manufacturer_user_id uuid not null,
  status text not null default 'SUBMITTED' check (status in ('SUBMITTED','APPROVED','PREPARING','DISPATCHED','DELIVERED','REJECTED','CANCELLED')),
  shop_name text not null, shop_number text not null, shop_phone text not null,
  delivery_address text not null,
  notes text check (notes is null or length(notes) <= 300),
  decision_reason text,
  total_amount numeric(14,2) not null default 0,
  courier_partner text, tracking_reference text,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz, preparing_at timestamptz, dispatched_at timestamptz, delivered_at timestamptz, cancelled_at timestamptz,
  updated_at timestamptz not null default now()
);
create index if not exists new_sr_mfg_idx on public.new_shop_requests (manufacturer_user_id, status, created_at desc);
create index if not exists new_sr_shop_idx on public.new_shop_requests (shop_owner_id, created_at desc);

create table if not exists public.new_shop_request_items (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.new_shop_requests(id) on delete cascade,
  listing_id uuid not null references public.new_outlet_stock_listings(id),
  product_id text not null, product_name text not null, batch_code text not null,
  packet_grams integer not null check (packet_grams in (10, 20, 50, 100, 250, 500, 1000)),
  packets_requested integer not null check (packets_requested > 0),
  packets_approved integer not null default 0 check (packets_approved >= 0),
  price_per_kg numeric(10,2) not null check (price_per_kg > 0),
  line_amount numeric(14,2) not null default 0,
  item_status text not null default 'REQUESTED' check (item_status in ('REQUESTED','APPROVED','REJECTED','DISPATCHED','DELIVERED','RELEASED')),
  created_at timestamptz not null default now()
);
create index if not exists new_sri_req_idx on public.new_shop_request_items (request_id);
create index if not exists new_sri_listing_idx on public.new_shop_request_items (listing_id);

alter table public.new_shop_requests enable row level security;
alter table public.new_shop_request_items enable row level security;
drop policy if exists sr_party_read on public.new_shop_requests;
create policy sr_party_read on public.new_shop_requests for select to authenticated
  using (shop_owner_id = (select auth.uid()) or manufacturer_user_id = (select auth.uid()) or (select public.is_admin()));
drop policy if exists sri_party_read on public.new_shop_request_items;
create policy sri_party_read on public.new_shop_request_items for select to authenticated using (
  exists (select 1 from public.new_shop_requests r where r.id = request_id
          and (r.shop_owner_id = (select auth.uid()) or r.manufacturer_user_id = (select auth.uid()) or (select public.is_admin()))));
revoke all on public.new_shop_requests, public.new_shop_request_items from anon;
revoke insert, update, delete on public.new_shop_requests, public.new_shop_request_items from authenticated;
grant select on public.new_shop_requests, public.new_shop_request_items to authenticated;

-- 4. Pure helpers -------------------------------------------------------------------------------------------------
create or replace function public.new_packet_count(p_kg numeric, p_packet_grams integer)
returns integer language sql immutable set search_path to '' as $$
  select case when p_kg is null or p_kg <= 0 or p_packet_grams is null or p_packet_grams <= 0 then 0
              else floor(round(p_kg * 1000, 6) / p_packet_grams)::integer end;
$$;
grant execute on function public.new_packet_count(numeric, integer) to authenticated;

-- 5. Manufacturer lists saleable leftover stock ----------------------------------------------------------------------
create or replace function public.new_mfg_outlet_list_stock(p_finished_stock_id uuid, p_jars integer, p_price_per_kg numeric, p_notes text default '')
returns jsonb language plpgsql security definer set search_path to '' as $$
declare v_uid uuid := auth.uid(); fs public.new_finished_batch_stock%rowtype; v_kg numeric(12,3); l public.new_outlet_stock_listings%rowtype; v_pname text;
begin
  if v_uid is null then raise exception 'Please sign in.' using errcode = '28000'; end if;
  if not public.is_approved_manufacturer() then raise exception 'Only approved manufacturers can list outlet stock.' using errcode = '42501'; end if;
  if coalesce(p_jars, 0) <= 0 then raise exception 'Enter a positive number of jars.' using errcode = '22023'; end if;
  if coalesce(p_price_per_kg, 0) <= 0 then raise exception 'Enter the price per kg.' using errcode = '22023'; end if;
  select * into fs from public.new_finished_batch_stock where id = p_finished_stock_id and manufacturer_user_id = v_uid for update;
  if not found then raise exception 'Finished stock not found.' using errcode = 'P0002'; end if;
  if fs.status <> 'ELIGIBLE' then raise exception 'Only quality-approved stock can be listed (this lot is %).', fs.status using errcode = 'P0001'; end if;
  if fs.expiry_date <= current_date then raise exception 'Expired stock cannot be listed.' using errcode = 'P0001'; end if;
  if fs.jars_remaining < p_jars then
    raise exception 'Only % unreserved jar(s) are available in this lot.', fs.jars_remaining using errcode = 'P0001';
  end if;
  select name into v_pname from public.customer_products where id = fs.product_id;
  v_kg := round(p_jars * fs.grams / 1000.0, 3);
  update public.new_finished_batch_stock set jars_remaining = jars_remaining - p_jars where id = fs.id;
  update public.new_product_inventory set available_jars = greatest(available_jars - p_jars, 0), updated_at = now()
   where product_id = fs.product_id and size_label = fs.size_label and manufacturer_id = v_uid;
  insert into public.new_inventory_movements (product_id, size_label, manufacturer_id, movement, quantity, actor_user_id)
  values (fs.product_id, fs.size_label, v_uid, 'OUTLET', p_jars, v_uid);
  insert into public.new_outlet_stock_listings (manufacturer_user_id, finished_stock_id, product_id, product_name, batch_id, batch_code,
    manufactured_on, expiry_date, size_grams, jars_taken, initial_kg, remaining_kg, price_per_kg, notes)
  values (v_uid, fs.id, fs.product_id, coalesce(v_pname, fs.product_id), fs.batch_id, fs.batch_code, fs.manufactured_on, fs.expiry_date,
    fs.grams, p_jars, v_kg, v_kg, round(p_price_per_kg, 2), left(coalesce(p_notes, ''), 300)) returning * into l;
  insert into public.new_outlet_stock_ledger (manufacturer_user_id, listing_id, entry_type, kg, remaining_after, note, actor_user_id)
  values (v_uid, l.id, 'LISTED', v_kg, v_kg, 'Listed ' || p_jars || ' x ' || fs.size_label || ' from ' || fs.batch_code, v_uid);
  return jsonb_build_object('ok', true, 'listingId', l.id, 'listingNo', l.listing_no, 'kg', v_kg);
end; $$;
revoke all on function public.new_mfg_outlet_list_stock(uuid, integer, numeric, text) from public, anon;
grant execute on function public.new_mfg_outlet_list_stock(uuid, integer, numeric, text) to authenticated;

create or replace function public.new_mfg_outlet_close_listing(p_listing_id uuid)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare v_uid uuid := auth.uid(); l public.new_outlet_stock_listings%rowtype; fs public.new_finished_batch_stock%rowtype; v_back integer; v_kg numeric(12,3);
begin
  if v_uid is null then raise exception 'Please sign in.' using errcode = '28000'; end if;
  select * into l from public.new_outlet_stock_listings where id = p_listing_id and manufacturer_user_id = v_uid for update;
  if not found then raise exception 'Listing not found.' using errcode = 'P0002'; end if;
  if l.status <> 'ACTIVE' then raise exception 'This listing is already closed.' using errcode = 'P0001'; end if;
  if exists (select 1 from public.new_shop_request_items i join public.new_shop_requests r on r.id = i.request_id
             where i.listing_id = l.id and r.status = 'SUBMITTED') then
    raise exception 'Resolve the open shop requests for this listing before closing it.' using errcode = 'P0001';
  end if;
  select * into fs from public.new_finished_batch_stock where id = l.finished_stock_id for update;
  v_back := case when fs.status = 'ELIGIBLE' and fs.expiry_date > current_date then public.new_packet_count(l.remaining_kg, l.size_grams) else 0 end;
  v_kg := round(v_back * l.size_grams / 1000.0, 3);
  if v_back > 0 then
    update public.new_finished_batch_stock set jars_remaining = jars_remaining + v_back where id = fs.id;
    update public.new_product_inventory set available_jars = available_jars + v_back, updated_at = now()
     where product_id = fs.product_id and size_label = fs.size_label and manufacturer_id = v_uid;
    insert into public.new_inventory_movements (product_id, size_label, manufacturer_id, movement, quantity, actor_user_id)
    values (fs.product_id, fs.size_label, v_uid, 'OUTLET_RETURN', v_back, v_uid);
    insert into public.new_outlet_stock_ledger (manufacturer_user_id, listing_id, entry_type, kg, remaining_after, note, actor_user_id)
    values (v_uid, l.id, 'RETURNED', v_kg, l.remaining_kg - v_kg, 'Returned ' || v_back || ' whole jar(s) to customer stock', v_uid);
  end if;
  update public.new_outlet_stock_listings set status = 'CLOSED', closed_at = now(), returned_jars = v_back, remaining_kg = l.remaining_kg - v_kg where id = l.id;
  return jsonb_build_object('ok', true, 'returnedJars', v_back);
end; $$;
revoke all on function public.new_mfg_outlet_close_listing(uuid) from public, anon;
grant execute on function public.new_mfg_outlet_close_listing(uuid) to authenticated;

-- 6. Shop owner browses published stock (no internal ids beyond what a request needs) ---------------------------------
create or replace function public.new_shop_browse_listings()
returns table (listing_id uuid, listing_no text, manufacturer_name text, manufacturer_city text, product_id text, product_name text,
  batch_code text, expiry_date date, remaining_kg numeric, price_per_kg numeric, image text, manufacturer_user_id uuid)
language plpgsql stable security definer set search_path to '' as $$
begin
  if not public.new_is_active_shop_owner() then raise exception 'Register your shop first.' using errcode = '42501'; end if;
  return query
  select l.id, l.listing_no, i.company_name, i.city, l.product_id, l.product_name, l.batch_code, l.expiry_date, l.remaining_kg, l.price_per_kg,
         cp.image, l.manufacturer_user_id
  from public.new_outlet_stock_listings l
  join lateral public.new_mfg_manufacturer_info_i(l.manufacturer_user_id) i on coalesce(i.approved, false)
  left join public.customer_products cp on cp.id = l.product_id
  where l.status = 'ACTIVE' and l.remaining_kg > 0 and l.expiry_date > current_date
  order by l.product_name, l.expiry_date;
end; $$;
revoke all on function public.new_shop_browse_listings() from public, anon;
grant execute on function public.new_shop_browse_listings() to authenticated;

-- 7. Shop owner submits / cancels a request ----------------------------------------------------------------------------------
create or replace function public.new_shop_submit_request(p_items jsonb, p_delivery_address text default null, p_notes text default '')
returns jsonb language plpgsql security definer set search_path to '' as $$
declare
  v_uid uuid := auth.uid(); sp public.new_shop_owner_profiles%rowtype; v_mfg uuid; it jsonb; l public.new_outlet_stock_listings%rowtype;
  v_req uuid; v_no text; v_grams integer; v_packets integer; v_total numeric(14,2) := 0; v_line numeric(14,2); v_kg numeric;
begin
  if v_uid is null then raise exception 'Please sign in.' using errcode = '28000'; end if;
  select * into sp from public.new_shop_owner_profiles where id = v_uid and status = 'ACTIVE';
  if not found or not public.has_role('shop_owner') then raise exception 'Register your shop first.' using errcode = '42501'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then raise exception 'Add at least one pickle to the request.' using errcode = '22023'; end if;
  if jsonb_array_length(p_items) > 30 then raise exception 'Too many lines in one request.' using errcode = '22023'; end if;
  for it in select * from jsonb_array_elements(p_items) loop
    select * into l from public.new_outlet_stock_listings where id = (it ->> 'listingId')::uuid;
    if not found or l.status <> 'ACTIVE' or l.expiry_date <= current_date then raise exception 'A selected listing is no longer available.' using errcode = 'P0001'; end if;
    if v_mfg is null then v_mfg := l.manufacturer_user_id;
    elsif v_mfg <> l.manufacturer_user_id then raise exception 'One request can only contain stock from a single manufacturer.' using errcode = '22023'; end if;
  end loop;
  insert into public.new_shop_requests (shop_owner_id, manufacturer_user_id, shop_name, shop_number, shop_phone, delivery_address, notes)
  values (v_uid, v_mfg, sp.shop_name, sp.shop_number, sp.phone, coalesce(nullif(btrim(p_delivery_address), ''), sp.address || ', ' || sp.city), left(coalesce(p_notes, ''), 300))
  returning id, request_no into v_req, v_no;
  for it in select * from jsonb_array_elements(p_items) loop
    select * into l from public.new_outlet_stock_listings where id = (it ->> 'listingId')::uuid;
    v_grams := (it ->> 'packetGrams')::integer; v_packets := (it ->> 'packets')::integer;
    if v_grams not in (10, 20, 50, 100, 250, 500, 1000) then raise exception 'Unsupported packet size %.', v_grams using errcode = '22023'; end if;
    if coalesce(v_packets, 0) <= 0 then raise exception 'Packets must be a positive number.' using errcode = '22023'; end if;
    v_kg := v_packets * v_grams / 1000.0;
    if v_kg > l.remaining_kg then
      raise exception '% only has % kg available; you asked for % kg.', l.product_name, l.remaining_kg, v_kg using errcode = 'P0001';
    end if;
    v_line := round(v_kg * l.price_per_kg, 2); v_total := v_total + v_line;
    insert into public.new_shop_request_items (request_id, listing_id, product_id, product_name, batch_code, packet_grams, packets_requested, price_per_kg, line_amount)
    values (v_req, l.id, l.product_id, l.product_name, l.batch_code, v_grams, v_packets, l.price_per_kg, v_line);
  end loop;
  update public.new_shop_requests set total_amount = v_total where id = v_req;
  perform public.new_notify(v_mfg, 'manufacturer', 'SHOP_REQUEST', 'New shop request ' || v_no, sp.shop_name || ' (shop ' || sp.shop_number || ') · Rs. ' || v_total,
    'storefront-outline', '/manufacturer/newShopRequests', null, 'shopreq:' || v_req || ':SUBMITTED');
  return jsonb_build_object('ok', true, 'requestId', v_req, 'requestNo', v_no, 'total', v_total);
end; $$;
revoke all on function public.new_shop_submit_request(jsonb, text, text) from public, anon;
grant execute on function public.new_shop_submit_request(jsonb, text, text) to authenticated;

create or replace function public.new_shop_cancel_request(p_request_id uuid)
returns void language plpgsql security definer set search_path to '' as $$
declare r public.new_shop_requests%rowtype;
begin
  select * into r from public.new_shop_requests where id = p_request_id and shop_owner_id = auth.uid() for update;
  if not found then raise exception 'Request not found.' using errcode = 'P0002'; end if;
  if r.status <> 'SUBMITTED' then raise exception 'Only a request that has not been reviewed can be cancelled.' using errcode = 'P0001'; end if;
  update public.new_shop_requests set status = 'CANCELLED', cancelled_at = now(), updated_at = now() where id = r.id;
  update public.new_shop_request_items set item_status = 'REJECTED' where request_id = r.id;
  perform public.new_notify(r.manufacturer_user_id, 'manufacturer', 'SHOP_REQUEST', 'Shop request ' || r.request_no || ' cancelled', r.shop_name || ' cancelled the request.',
    'close-circle-outline', '/manufacturer/newShopRequests', null, 'shopreq:' || r.id || ':CANCELLED');
end; $$;
revoke all on function public.new_shop_cancel_request(uuid) from public, anon;
grant execute on function public.new_shop_cancel_request(uuid) to authenticated;

-- 8. Manufacturer approves / adjusts / rejects / cancels --------------------------------------------------------------------------
create or replace function public.new_mfg_shop_request_review(p_request_id uuid, p_decision text, p_reason text default null, p_adjustments jsonb default null)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare
  v_uid uuid := auth.uid(); r public.new_shop_requests%rowtype; i public.new_shop_request_items%rowtype; l public.new_outlet_stock_listings%rowtype;
  v_dec text := upper(btrim(coalesce(p_decision, ''))); v_approved integer; v_kg numeric(12,3); v_total numeric(14,2) := 0; v_any boolean := false; v_line numeric(14,2);
begin
  if v_uid is null then raise exception 'Please sign in.' using errcode = '28000'; end if;
  if not public.is_approved_manufacturer() then raise exception 'Only approved manufacturers can review shop requests.' using errcode = '42501'; end if;
  select * into r from public.new_shop_requests where id = p_request_id and manufacturer_user_id = v_uid for update;
  if not found then raise exception 'Request not found.' using errcode = 'P0002'; end if;
  if v_dec not in ('APPROVE','REJECT','CANCEL') then raise exception 'Decision must be APPROVE, REJECT or CANCEL.' using errcode = '22023'; end if;

  if v_dec in ('REJECT','CANCEL') then
    if length(btrim(coalesce(p_reason, ''))) < 3 then raise exception 'A reason is required.' using errcode = '22023'; end if;
    if v_dec = 'REJECT' and r.status <> 'SUBMITTED' then raise exception 'Only a new request can be rejected.' using errcode = 'P0001'; end if;
    if v_dec = 'CANCEL' and r.status not in ('APPROVED','PREPARING') then raise exception 'Only an approved request that has not been dispatched can be cancelled.' using errcode = 'P0001'; end if;
    if v_dec = 'CANCEL' then
      for i in select * from public.new_shop_request_items where request_id = r.id and item_status = 'APPROVED' loop
        v_kg := round(i.packets_approved * i.packet_grams / 1000.0, 3);
        update public.new_outlet_stock_listings set remaining_kg = remaining_kg + v_kg where id = i.listing_id returning * into l;
        insert into public.new_outlet_stock_ledger (manufacturer_user_id, listing_id, request_id, entry_type, kg, remaining_after, note, actor_user_id)
        values (v_uid, i.listing_id, r.id, 'RELEASED', v_kg, l.remaining_kg, 'Released: ' || r.request_no || ' cancelled', v_uid);
        update public.new_shop_request_items set item_status = 'RELEASED' where id = i.id;
      end loop;
    else
      update public.new_shop_request_items set item_status = 'REJECTED' where request_id = r.id;
    end if;
    update public.new_shop_requests set status = case when v_dec = 'REJECT' then 'REJECTED' else 'CANCELLED' end, decision_reason = btrim(p_reason),
      reviewed_at = now(), cancelled_at = case when v_dec = 'CANCEL' then now() else cancelled_at end, updated_at = now() where id = r.id;
    perform public.new_notify(r.shop_owner_id, 'shop_owner', 'SHOP_REQUEST', 'Request ' || r.request_no || ' ' || case when v_dec = 'REJECT' then 'rejected' else 'cancelled' end,
      btrim(p_reason), 'close-circle-outline', '/shop-owner/newMyOrders', null, 'shopreq:' || r.id || ':' || v_dec);
    return jsonb_build_object('ok', true, 'status', case when v_dec = 'REJECT' then 'REJECTED' else 'CANCELLED' end);
  end if;

  -- APPROVE (with optional per-line adjustment: only downward)
  if r.status <> 'SUBMITTED' then raise exception 'Only a new request can be approved.' using errcode = 'P0001'; end if;
  for i in select * from public.new_shop_request_items where request_id = r.id order by listing_id, id loop
    v_approved := i.packets_requested;
    if p_adjustments is not null and p_adjustments ? i.id::text then
      v_approved := (p_adjustments ->> i.id::text)::integer;
      if v_approved < 0 or v_approved > i.packets_requested then raise exception 'An adjusted quantity cannot exceed what the shop requested.' using errcode = '22023'; end if;
    end if;
    if v_approved = 0 then
      update public.new_shop_request_items set item_status = 'REJECTED', packets_approved = 0, line_amount = 0 where id = i.id;
      continue;
    end if;
    select * into l from public.new_outlet_stock_listings where id = i.listing_id for update;
    v_kg := round(v_approved * i.packet_grams / 1000.0, 3);
    if l.status <> 'ACTIVE' or l.expiry_date <= current_date then raise exception '% is no longer available for outlets.', l.product_name using errcode = 'P0001'; end if;
    if v_kg > l.remaining_kg then
      raise exception 'Only % kg of % is left; this approval needs % kg.', l.remaining_kg, l.product_name, v_kg using errcode = 'P0001';
    end if;
    update public.new_outlet_stock_listings set remaining_kg = remaining_kg - v_kg where id = l.id returning * into l;
    insert into public.new_outlet_stock_ledger (manufacturer_user_id, listing_id, request_id, entry_type, kg, remaining_after, note, actor_user_id)
    values (v_uid, l.id, r.id, 'ALLOCATED', v_kg, l.remaining_kg, 'Allocated to ' || r.request_no || ' (' || v_approved || ' x ' || i.packet_grams || ' g)', v_uid);
    v_line := round(v_kg * i.price_per_kg, 2); v_total := v_total + v_line; v_any := true;
    update public.new_shop_request_items set packets_approved = v_approved, line_amount = v_line, item_status = 'APPROVED' where id = i.id;
  end loop;
  if not v_any then raise exception 'Every line was set to zero. Reject the request instead.' using errcode = 'P0001'; end if;
  update public.new_shop_requests set status = 'APPROVED', total_amount = v_total, reviewed_at = now(), decision_reason = nullif(btrim(coalesce(p_reason, '')), ''), updated_at = now() where id = r.id;
  perform public.new_notify(r.shop_owner_id, 'shop_owner', 'SHOP_REQUEST', 'Request ' || r.request_no || ' approved', 'Approved amount Rs. ' || v_total,
    'checkmark-circle-outline', '/shop-owner/newMyOrders', null, 'shopreq:' || r.id || ':APPROVED');
  return jsonb_build_object('ok', true, 'status', 'APPROVED', 'total', v_total);
end; $$;
revoke all on function public.new_mfg_shop_request_review(uuid, text, text, jsonb) from public, anon;
grant execute on function public.new_mfg_shop_request_review(uuid, text, text, jsonb) to authenticated;

create or replace function public.new_mfg_shop_request_advance(p_request_id uuid, p_to text, p_payload jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare
  v_uid uuid := auth.uid(); r public.new_shop_requests%rowtype; i public.new_shop_request_items%rowtype; l public.new_outlet_stock_listings%rowtype;
  v_to text := upper(btrim(coalesce(p_to, ''))); v_kg numeric(12,3);
begin
  if v_uid is null then raise exception 'Please sign in.' using errcode = '28000'; end if;
  select * into r from public.new_shop_requests where id = p_request_id and manufacturer_user_id = v_uid for update;
  if not found then raise exception 'Request not found.' using errcode = 'P0002'; end if;
  if not ((r.status = 'APPROVED' and v_to = 'PREPARING') or (r.status = 'PREPARING' and v_to = 'DISPATCHED') or (r.status = 'DISPATCHED' and v_to = 'DELIVERED')) then
    raise exception 'Invalid status change from % to %.', r.status, v_to using errcode = 'P0001';
  end if;
  if v_to = 'DISPATCHED' and length(btrim(coalesce(p_payload ->> 'courierPartner', ''))) < 2 then
    raise exception 'Enter the courier or vehicle used to dispatch.' using errcode = '22023';
  end if;
  if v_to in ('DISPATCHED','DELIVERED') then
    for i in select * from public.new_shop_request_items where request_id = r.id and item_status in ('APPROVED','DISPATCHED') loop
      v_kg := round(i.packets_approved * i.packet_grams / 1000.0, 3);
      select * into l from public.new_outlet_stock_listings where id = i.listing_id;
      insert into public.new_outlet_stock_ledger (manufacturer_user_id, listing_id, request_id, entry_type, kg, remaining_after, note, actor_user_id)
      values (v_uid, i.listing_id, r.id, v_to, v_kg, l.remaining_kg, r.request_no || ' ' || lower(v_to), v_uid);
      update public.new_shop_request_items set item_status = v_to where id = i.id;
    end loop;
  end if;
  update public.new_shop_requests set status = v_to,
    preparing_at = case when v_to = 'PREPARING' then now() else preparing_at end,
    dispatched_at = case when v_to = 'DISPATCHED' then now() else dispatched_at end,
    delivered_at = case when v_to = 'DELIVERED' then now() else delivered_at end,
    courier_partner = coalesce(nullif(btrim(p_payload ->> 'courierPartner'), ''), courier_partner),
    tracking_reference = coalesce(nullif(btrim(p_payload ->> 'trackingReference'), ''), tracking_reference),
    updated_at = now()
  where id = r.id;
  perform public.new_notify(r.shop_owner_id, 'shop_owner', 'SHOP_REQUEST', 'Request ' || r.request_no || ': ' || initcap(lower(v_to)), 'Your stock request is now ' || lower(v_to) || '.',
    'cube-outline', '/shop-owner/newMyOrders', null, 'shopreq:' || r.id || ':' || v_to);
  return jsonb_build_object('ok', true, 'status', v_to);
end; $$;
revoke all on function public.new_mfg_shop_request_advance(uuid, text, jsonb) from public, anon;
grant execute on function public.new_mfg_shop_request_advance(uuid, text, jsonb) to authenticated;

-- 9. Six ledgers (read-only, manufacturer scoped) ---------------------------------------------------------------------------------------
create or replace function public.new_mfg_ledger(p_kind text, p_limit integer default 200)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare v_uid uuid := auth.uid(); v_lim integer := least(greatest(coalesce(p_limit, 200), 1), 1000); v_out jsonb;
begin
  if v_uid is null then raise exception 'Please sign in.' using errcode = '28000'; end if;
  if not public.is_approved_manufacturer() then raise exception 'Only approved manufacturers can read ledgers.' using errcode = '42501'; end if;

  if p_kind = 'raw' then
    select coalesce(jsonb_agg(to_jsonb(x) order by x.at desc), '[]'::jsonb) into v_out from (
      select l.created_at as at, lo.lot_code as ref, lo.material_name as title,
             l.entry_type || coalesce(' · ' || l.ref_type || ' ' || l.ref_id, '') || coalesce(' · ' || nullif(l.note, ''), '') as subtitle,
             l.quantity as qty, lo.unit, l.on_hand_after as balance, null::numeric as amount, l.entry_type as status
        from public.new_raw_material_ledger l join public.new_raw_material_lots lo on lo.id = l.lot_id
       where l.manufacturer_user_id = v_uid order by l.created_at desc limit v_lim) x;
  elsif p_kind = 'production' then
    select coalesce(jsonb_agg(to_jsonb(x) order by x.at desc), '[]'::jsonb) into v_out from (
      select * from (
        select b.created_at as at, b.batch_code as ref,
               b.product_name || coalesce(' · recipe v' || rc.revision, '') as title,
               'Planned ' || b.planned_output_kg || ' kg · produced ' || coalesce(b.produced_kg::text, '-') || ' kg · wastage ' || b.wastage_kg || ' kg' as subtitle,
               b.produced_kg as qty, 'kg'::text as unit, null::numeric as balance, null::numeric as amount, b.status as status
          from public.new_production_batches b left join public.new_recipes rc on rc.id = b.recipe_id where b.manufacturer_user_id = v_uid
        union all
        select c.created_at, b.batch_code, 'Used ' || c.material_key, 'Lot ' || lo.lot_code || ' · FIFO consumption',
               c.quantity, lo.unit, null::numeric, round(c.quantity * coalesce(c.unit_cost, 0), 2), 'CONSUMED'
          from public.new_batch_lot_consumption c join public.new_production_batches b on b.id = c.batch_id
          join public.new_raw_material_lots lo on lo.id = c.lot_id where b.manufacturer_user_id = v_uid
      ) u order by u.at desc limit v_lim) x;
  elsif p_kind = 'finished' then
    select coalesce(jsonb_agg(to_jsonb(x) order by x.at desc), '[]'::jsonb) into v_out from (
      select * from (
        select p.published_at as at, pb.batch_code as ref, coalesce(cp.name, p.product_id) || ' · ' || p.size_label as title,
               'Published to customer stock' as subtitle, p.jars::numeric as qty, 'jars'::text as unit, null::numeric as balance, null::numeric as amount, 'PUBLISHED' as status
          from public.new_batch_publications p join public.new_production_batches pb on pb.id = p.batch_id
          left join public.customer_products cp on cp.id = p.product_id where p.manufacturer_user_id = v_uid
        union all
        select m.created_at, coalesce(m.order_id, '-'), coalesce(cp.name, m.product_id) || ' · ' || m.size_label, 'Stock movement', m.quantity::numeric, 'jars', null::numeric, null::numeric, m.movement
          from public.new_inventory_movements m left join public.customer_products cp on cp.id = m.product_id where m.manufacturer_id = v_uid
      ) u order by u.at desc limit v_lim) x;
  elsif p_kind = 'sales' then
    select coalesce(jsonb_agg(to_jsonb(x) order by x.at desc), '[]'::jsonb) into v_out from (
      select f.created_at as at, f.order_number as ref, oi.product_name || ' · ' || oi.size_label as title,
             'x' || oi.quantity || ' @ Rs. ' || oi.unit_price || coalesce(' · batch ' || oi.batch_number, '') || ' · ' || f.customer_name as subtitle,
             oi.quantity::numeric as qty, 'jars'::text as unit, null::numeric as balance, oi.item_subtotal::numeric as amount, f.fulfillment_status as status
        from public.order_items oi join public.new_manufacturer_order_fulfillments f on f.id = oi.fulfillment_id
       where f.manufacturer_id = v_uid order by f.created_at desc limit v_lim) x;
  elsif p_kind = 'outlet' then
    select coalesce(jsonb_agg(to_jsonb(x) order by x.at desc), '[]'::jsonb) into v_out from (
      select * from (
        select r.created_at as at, r.request_no as ref, i.product_name || ' · ' || i.packets_approved || ' x ' || i.packet_grams || ' g' as title,
               r.shop_name || ' (shop ' || r.shop_number || ') · batch ' || i.batch_code as subtitle,
               round(i.packets_approved * i.packet_grams / 1000.0, 3) as qty, 'kg'::text as unit, null::numeric as balance, i.line_amount as amount, r.status as status
          from public.new_shop_request_items i join public.new_shop_requests r on r.id = i.request_id
         where r.manufacturer_user_id = v_uid and i.item_status <> 'REJECTED'
        union all
        select o.created_at, o.order_no, o.product_name || ' · ' || o.size_label, 'Outlet ' || coalesce(ou.name, ''), o.jars::numeric, 'jars', null::numeric, o.total_amount, o.status
          from public.new_outlet_orders o left join public.new_outlets ou on ou.id = o.outlet_id where o.manufacturer_user_id = v_uid
      ) u order by u.at desc limit v_lim) x;
  elsif p_kind = 'adjustments' then
    select coalesce(jsonb_agg(to_jsonb(x) order by x.at desc), '[]'::jsonb) into v_out from (
      select * from (
        select l.created_at as at, lo.lot_code as ref, lo.material_name as title, l.entry_type || coalesce(' · ' || nullif(l.note, ''), '') as subtitle,
               l.quantity as qty, lo.unit, l.on_hand_after as balance, null::numeric as amount, l.entry_type as status
          from public.new_raw_material_ledger l join public.new_raw_material_lots lo on lo.id = l.lot_id
         where l.manufacturer_user_id = v_uid and l.entry_type in ('ADJUSTED','WASTED','RETURNED')
        union all
        select m.created_at, m.product_id, coalesce(cp.name, m.product_id) || ' · ' || m.size_label, 'Finished stock ' || lower(m.movement), m.quantity::numeric, 'jars', null::numeric, null::numeric, m.movement
          from public.new_inventory_movements m left join public.customer_products cp on cp.id = m.product_id
         where m.manufacturer_id = v_uid and m.movement in ('SET','EXPIRE','RECALL','RESTOCK')
      ) u order by u.at desc limit v_lim) x;
  else
    raise exception 'Unknown ledger.' using errcode = '22023';
  end if;
  return v_out;
end; $$;
revoke all on function public.new_mfg_ledger(text, integer) from public, anon;
grant execute on function public.new_mfg_ledger(text, integer) to authenticated;

-- 10. Home overview (every number is computed from live tables, manufacturer scoped) -------------------------------------------------
create or replace function public.new_mfg_home_overview()
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare
  v_uid uuid := auth.uid(); v_month_start timestamptz := date_trunc('month', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata'; j jsonb;
begin
  if v_uid is null then raise exception 'Please sign in.' using errcode = '28000'; end if;
  if not public.is_approved_manufacturer() then raise exception 'Only approved manufacturers have a dashboard.' using errcode = '42501'; end if;
  select jsonb_build_object(
    'orders', jsonb_build_object(
      'total', (select count(*) from public.new_manufacturer_order_fulfillments where manufacturer_id = v_uid),
      'pending', (select count(*) from public.new_manufacturer_order_fulfillments where manufacturer_id = v_uid and fulfillment_status = 'NEW_ORDER'),
      'accepted', (select count(*) from public.new_manufacturer_order_fulfillments where manufacturer_id = v_uid and fulfillment_status = 'CONFIRMED'),
      'preparing', (select count(*) from public.new_manufacturer_order_fulfillments where manufacturer_id = v_uid and fulfillment_status in ('PREPARING','READY_FOR_DISPATCH')),
      'dispatched', (select count(*) from public.new_manufacturer_order_fulfillments where manufacturer_id = v_uid and fulfillment_status in ('PICKED_UP','DISPATCHED','IN_TRANSIT','OUT_FOR_DELIVERY')),
      'delivered', (select count(*) from public.new_manufacturer_order_fulfillments where manufacturer_id = v_uid and fulfillment_status = 'DELIVERED')),
    'monthly', jsonb_build_object(
      'orders', (select count(*) from public.new_manufacturer_order_fulfillments where manufacturer_id = v_uid and created_at >= v_month_start
                   and fulfillment_status not in ('CANCELLED','REJECTED','RETURNED')),
      'revenue', (select coalesce(sum(total), 0) from public.new_manufacturer_order_fulfillments where manufacturer_id = v_uid and created_at >= v_month_start
                   and fulfillment_status not in ('CANCELLED','REJECTED','RETURNED','RETURN_REQUESTED')),
      'jars', (select coalesce(sum(oi.quantity), 0) from public.order_items oi join public.new_manufacturer_order_fulfillments f on f.id = oi.fulfillment_id
                where f.manufacturer_id = v_uid and f.created_at >= v_month_start and f.fulfillment_status not in ('CANCELLED','REJECTED','RETURNED'))),
    'rawStock', (select coalesce(jsonb_object_agg(unit, qty), '{}'::jsonb) from (
        select unit, round(sum(on_hand_quantity), 3) qty from public.new_raw_material_lots
         where manufacturer_user_id = v_uid and status = 'ACTIVE' and on_hand_quantity > 0 group by unit) s),
    'finishedStock', jsonb_build_object(
      'jars', (select coalesce(sum(jars_remaining), 0) from public.new_finished_batch_stock where manufacturer_user_id = v_uid and status = 'ELIGIBLE' and expiry_date > current_date),
      'kg', (select coalesce(round(sum(jars_remaining * grams) / 1000.0, 2), 0) from public.new_finished_batch_stock where manufacturer_user_id = v_uid and status = 'ELIGIBLE' and expiry_date > current_date)),
    'activeBatches', (select count(*) from public.new_production_batches where manufacturer_user_id = v_uid and status in ('IN_PRODUCTION','MATURING','QC_PENDING','NEEDS_REVIEW')),
    'lowStock', jsonb_build_object(
      'raw', (select count(*) from public.new_raw_material_stock where manufacturer_user_id = v_uid and is_low_stock),
      'rawExpiring', (select count(*) from public.new_raw_material_lots where manufacturer_user_id = v_uid and on_hand_quantity > 0 and expiry_date between current_date and current_date + 14),
      'finishedExpiring', (select coalesce(sum(jars_remaining), 0) from public.new_finished_batch_stock where manufacturer_user_id = v_uid and status = 'ELIGIBLE' and expiry_date between current_date and current_date + 30)),
    'procurement', jsonb_build_object(
      'pendingRequests', (select count(*) from public.new_manufacturer_requirements where manufacturer_user_id = v_uid and status in ('pending','in_discussion')),
      'awaitingPayment', (select count(*) from public.new_purchase_orders where manufacturer_user_id = v_uid and status = 'AWAITING_PAYMENT'),
      'awaitingReceipt', (select count(*) from public.new_purchase_orders where manufacturer_user_id = v_uid and (status = 'DISPATCHED' or status = 'PARTIALLY_RECEIVED'))),
    'shopRequests', jsonb_build_object(
      'pending', (select count(*) from public.new_shop_requests where manufacturer_user_id = v_uid and status = 'SUBMITTED'),
      'inProgress', (select count(*) from public.new_shop_requests where manufacturer_user_id = v_uid and status in ('APPROVED','PREPARING','DISPATCHED'))),
    'unreadChats', coalesce(public.new_chat_unread_total(), 0)
  ) into j;
  return j;
end; $$;
revoke all on function public.new_mfg_home_overview() from public, anon;
grant execute on function public.new_mfg_home_overview() to authenticated;

-- 11. Realtime for the new tables ----------------------------------------------------------------------------------------------------------
do $$ begin
  begin alter publication supabase_realtime add table public.new_shop_requests; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.new_outlet_stock_listings; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.new_quotation_versions; exception when duplicate_object then null; end;
end $$;
