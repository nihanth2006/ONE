-- PicklePro · Shop Owner role · migration 01 (ADDITIVE; builds on new_mfg11_03_shop_owner_ledgers_home.sql)
--
-- What this adds to the Shop Owner backend that already exists (profile, outlet listings, requests, outlet ledger):
--   1. Profile: unique Shop Owner ID, unique shop number, unique mobile, shop type, location, contact e-mail, PIN code required.
--   2. Request lifecycle: Pending (SUBMITTED) -> Accepted -> Revision Requested -> Approved (stock reserved) -> Preparing ->
--      Dispatched -> Fulfilled (only the SHOP OWNER confirms receipt). Rejected / Cancelled release any reservation.
--   3. Duplicate protection: per-request idempotency key, per-shop advisory lock, one line per (listing, packet size).
--   4. Partial fulfilment: the manufacturer may dispatch fewer packets than approved; the rest is released back to the listing.
--   5. Receipt confirmation with discrepancy recording (received vs dispatched), separate from dispatch.
--   6. Shop stock (new_shop_inventory) and an append-only shop stock ledger (new_shop_inventory_ledger).
--   7. Complete request history (new_shop_request_events, written by a trigger so no code path can skip it).
--   8. Shop Owner dashboard overview computed from live tables.
-- No table or row is deleted. Three function signatures are replaced by supersets (old versions dropped): new_shop_save_profile,
-- new_shop_browse_listings, new_shop_submit_request, new_shop_cancel_request, new_mfg_outlet_list_stock.

-- 1. Profile -------------------------------------------------------------------------------------------------
alter table public.new_shop_owner_profiles
  add column if not exists shop_owner_code text,
  add column if not exists shop_type text,
  add column if not exists location_text text,
  add column if not exists latitude numeric(9,6),
  add column if not exists longitude numeric(9,6),
  add column if not exists contact_email text,
  add column if not exists alternate_contact text;

update public.new_shop_owner_profiles
   set shop_owner_code = 'SO-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))
 where shop_owner_code is null;
alter table public.new_shop_owner_profiles
  alter column shop_owner_code set default ('SO-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))),
  alter column shop_owner_code set not null;

create unique index if not exists new_sop_code_uq on public.new_shop_owner_profiles (shop_owner_code);
create unique index if not exists new_sop_shop_number_uq on public.new_shop_owner_profiles ((lower(btrim(shop_number))));
create unique index if not exists new_sop_phone_uq on public.new_shop_owner_profiles ((right(regexp_replace(phone, '[^0-9]', '', 'g'), 10)));

do $$ begin
  alter table public.new_shop_owner_profiles add constraint new_sop_shop_type_check
    check (shop_type is null or shop_type in ('KIRANA','SUPERMARKET','SWEET_SHOP','RESTAURANT','ORGANIC_STORE','OTHER'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.new_shop_owner_profiles add constraint new_sop_geo_check
    check ((latitude is null or latitude between -90 and 90) and (longitude is null or longitude between -180 and 180));
exception when duplicate_object then null; end $$;

drop function if exists public.new_shop_save_profile(text, text, text, text, text, text, text, text, text);
create or replace function public.new_shop_save_profile(
  p_shop_name text, p_shop_number text, p_owner_name text, p_phone text, p_address text, p_city text,
  p_pincode text, p_shop_type text, p_state text default null, p_location text default null,
  p_latitude numeric default null, p_longitude numeric default null, p_email text default null,
  p_alternate_contact text default null, p_gst text default null)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare v_uid uuid := auth.uid(); v_new boolean; v_code text; v_phone10 text;
begin
  if v_uid is null then raise exception 'Please sign in.' using errcode = '28000'; end if;
  if exists (select 1 from public.new_shop_owner_profiles where id = v_uid and status = 'SUSPENDED') then
    raise exception 'This shop account is suspended.' using errcode = '42501';
  end if;
  if coalesce(btrim(p_pincode), '') !~ '^[0-9]{6}$' then raise exception 'Enter a 6-digit PIN code.' using errcode = '22023'; end if;
  if coalesce(p_shop_type, '') not in ('KIRANA','SUPERMARKET','SWEET_SHOP','RESTAURANT','ORGANIC_STORE','OTHER') then
    raise exception 'Choose a shop type.' using errcode = '22023';
  end if;
  if p_email is not null and btrim(p_email) <> '' and btrim(p_email) !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Enter a valid contact e-mail.' using errcode = '22023';
  end if;
  v_phone10 := right(regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g'), 10);
  if length(v_phone10) < 10 then raise exception 'Enter a valid 10-digit mobile number.' using errcode = '22023'; end if;
  if exists (select 1 from public.new_shop_owner_profiles where lower(btrim(shop_number)) = lower(btrim(p_shop_number)) and id <> v_uid) then
    raise exception 'This shop number is already registered.' using errcode = '23505';
  end if;
  if exists (select 1 from public.new_shop_owner_profiles where right(regexp_replace(phone, '[^0-9]', '', 'g'), 10) = v_phone10 and id <> v_uid) then
    raise exception 'This mobile number is already registered to another shop.' using errcode = '23505';
  end if;
  v_new := not exists (select 1 from public.new_shop_owner_profiles where id = v_uid);
  begin
    insert into public.new_shop_owner_profiles (id, shop_name, shop_number, owner_name, phone, address, city, state, pincode, gst_number,
      shop_type, location_text, latitude, longitude, contact_email, alternate_contact)
    values (v_uid, btrim(p_shop_name), btrim(p_shop_number), btrim(p_owner_name), btrim(p_phone), btrim(p_address), btrim(p_city),
      nullif(btrim(p_state), ''), btrim(p_pincode), nullif(btrim(p_gst), ''), p_shop_type, nullif(btrim(p_location), ''),
      p_latitude, p_longitude, nullif(btrim(p_email), ''), nullif(btrim(p_alternate_contact), ''))
    on conflict (id) do update set shop_name = excluded.shop_name, shop_number = excluded.shop_number, owner_name = excluded.owner_name,
      phone = excluded.phone, address = excluded.address, city = excluded.city, state = excluded.state, pincode = excluded.pincode,
      gst_number = excluded.gst_number, shop_type = excluded.shop_type, location_text = excluded.location_text,
      latitude = excluded.latitude, longitude = excluded.longitude, contact_email = excluded.contact_email,
      alternate_contact = excluded.alternate_contact, updated_at = now();
  exception when unique_violation then
    raise exception 'This shop number or mobile number is already registered.' using errcode = '23505';
  end;
  if v_new then perform public.new_grant_role(v_uid, 'shop_owner', v_uid); end if;
  select shop_owner_code into v_code from public.new_shop_owner_profiles where id = v_uid;
  return jsonb_build_object('ok', true, 'created', v_new, 'shopOwnerCode', v_code);
end; $$;
revoke all on function public.new_shop_save_profile(text, text, text, text, text, text, text, text, text, text, numeric, numeric, text, text, text) from public, anon;
grant execute on function public.new_shop_save_profile(text, text, text, text, text, text, text, text, text, text, numeric, numeric, text, text, text) to authenticated;

-- 2. Request / item / listing columns and statuses ---------------------------------------------------------------------
alter table public.new_shop_requests
  add column if not exists idempotency_key text,
  add column if not exists accepted_at timestamptz,
  add column if not exists revision_requested_at timestamptz,
  add column if not exists received_at timestamptz,
  add column if not exists has_discrepancy boolean not null default false,
  add column if not exists receipt_note text,
  add column if not exists status_note text;
create unique index if not exists new_sr_idem_uq on public.new_shop_requests (shop_owner_id, idempotency_key) where idempotency_key is not null;
alter table public.new_shop_requests drop constraint if exists new_shop_requests_status_check;
alter table public.new_shop_requests add constraint new_shop_requests_status_check
  check (status in ('SUBMITTED','ACCEPTED','REVISION_REQUESTED','APPROVED','PREPARING','DISPATCHED','DELIVERED','FULFILLED','REJECTED','CANCELLED'));

alter table public.new_shop_request_items
  add column if not exists suggested_packets integer check (suggested_packets is null or suggested_packets >= 0),
  add column if not exists packets_dispatched integer not null default 0 check (packets_dispatched >= 0),
  add column if not exists packets_received integer check (packets_received is null or packets_received >= 0),
  add column if not exists receipt_note text;
alter table public.new_shop_request_items drop constraint if exists new_shop_request_items_item_status_check;
alter table public.new_shop_request_items add constraint new_shop_request_items_item_status_check
  check (item_status in ('REQUESTED','APPROVED','REJECTED','DISPATCHED','DELIVERED','RELEASED','RECEIVED','DISCREPANCY'));
do $$ begin
  alter table public.new_shop_request_items add constraint new_sri_received_le_dispatched check (packets_received is null or packets_received <= packets_dispatched);
exception when duplicate_object then null; end $$;
create unique index if not exists new_sri_line_uq on public.new_shop_request_items (request_id, listing_id, packet_grams);

alter table public.new_outlet_stock_listings
  add column if not exists allowed_packet_grams integer[] not null default array[10, 20, 50, 100, 250, 500, 1000];
do $$ begin
  alter table public.new_outlet_stock_listings add constraint new_osl_packet_options_check
    check (cardinality(allowed_packet_grams) > 0 and allowed_packet_grams <@ array[10, 20, 50, 100, 250, 500, 1000]);
exception when duplicate_object then null; end $$;

-- 3. Request history (written by a trigger so every status change is recorded) ------------------------------------------------
create table if not exists public.new_shop_request_events (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.new_shop_requests(id) on delete cascade,
  event_type text not null,
  from_status text,
  to_status text,
  actor_user_id uuid,
  actor_role text,
  note text,
  created_at timestamptz not null default now()
);
create index if not exists new_sre_req_idx on public.new_shop_request_events (request_id, created_at);
alter table public.new_shop_request_events enable row level security;
drop policy if exists sre_party_read on public.new_shop_request_events;
create policy sre_party_read on public.new_shop_request_events for select to authenticated using (
  exists (select 1 from public.new_shop_requests r where r.id = request_id
          and (r.shop_owner_id = (select auth.uid()) or r.manufacturer_user_id = (select auth.uid()) or (select public.is_admin()))));
revoke all on public.new_shop_request_events from anon;
revoke insert, update, delete on public.new_shop_request_events from authenticated;
grant select on public.new_shop_request_events to authenticated;
drop trigger if exists new_sre_append_only on public.new_shop_request_events;
create trigger new_sre_append_only before update or delete on public.new_shop_request_events for each row execute function public.new_immutable_row();

create or replace function public.new_shop_request_log_event() returns trigger language plpgsql security definer set search_path to '' as $$
declare v_role text;
begin
  v_role := case when auth.uid() is not null and auth.uid() = new.shop_owner_id then 'shop_owner'
                 when auth.uid() is not null and auth.uid() = new.manufacturer_user_id then 'manufacturer' else 'system' end;
  if tg_op = 'INSERT' then
    insert into public.new_shop_request_events (request_id, event_type, from_status, to_status, actor_user_id, actor_role, note)
    values (new.id, 'SUBMITTED', null, new.status, auth.uid(), v_role, new.notes);
  elsif new.status is distinct from old.status then
    insert into public.new_shop_request_events (request_id, event_type, from_status, to_status, actor_user_id, actor_role, note)
    values (new.id, new.status, old.status, new.status, auth.uid(), v_role, new.status_note);
  end if;
  return new;
end; $$;
revoke all on function public.new_shop_request_log_event() from public, anon, authenticated;
drop trigger if exists new_shop_request_events_trg on public.new_shop_requests;
create trigger new_shop_request_events_trg after insert or update on public.new_shop_requests for each row execute function public.new_shop_request_log_event();

-- 4. Shop stock and its append-only ledger -----------------------------------------------------------------------------------
create table if not exists public.new_shop_inventory (
  id uuid primary key default gen_random_uuid(),
  shop_owner_id uuid not null references public.new_shop_owner_profiles(id),
  request_id uuid not null references public.new_shop_requests(id),
  request_item_id uuid not null unique references public.new_shop_request_items(id),
  manufacturer_user_id uuid not null,
  manufacturer_name text not null,
  product_id text not null,
  product_name text not null,
  batch_code text not null,
  expiry_date date not null,
  packet_grams integer not null check (packet_grams in (10, 20, 50, 100, 250, 500, 1000)),
  price_per_kg numeric(10,2) not null check (price_per_kg > 0),
  received_packets integer not null check (received_packets > 0),
  sold_packets integer not null default 0 check (sold_packets >= 0),
  written_off_packets integer not null default 0 check (written_off_packets >= 0),
  available_packets integer not null check (available_packets >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint new_ssi_balance check (available_packets = received_packets - sold_packets - written_off_packets)
);
create index if not exists new_ssi_shop_idx on public.new_shop_inventory (shop_owner_id, created_at desc);
create index if not exists new_ssi_req_idx on public.new_shop_inventory (request_id);

create table if not exists public.new_shop_inventory_ledger (
  id uuid primary key default gen_random_uuid(),
  shop_owner_id uuid not null references public.new_shop_owner_profiles(id),
  inventory_id uuid not null references public.new_shop_inventory(id),
  request_id uuid references public.new_shop_requests(id),
  entry_type text not null check (entry_type in ('RECEIVED','SOLD','WRITTEN_OFF')),
  packets integer not null check (packets > 0),
  kg numeric(12,3) not null check (kg > 0),
  balance_after integer not null check (balance_after >= 0),
  note text,
  actor_user_id uuid,
  created_at timestamptz not null default now()
);
create index if not exists new_ssl_shop_idx on public.new_shop_inventory_ledger (shop_owner_id, created_at desc);
create index if not exists new_ssl_inv_idx on public.new_shop_inventory_ledger (inventory_id);
create index if not exists new_ssl_req_idx on public.new_shop_inventory_ledger (request_id);

alter table public.new_shop_inventory enable row level security;
alter table public.new_shop_inventory_ledger enable row level security;
drop policy if exists ssi_owner_read on public.new_shop_inventory;
create policy ssi_owner_read on public.new_shop_inventory for select to authenticated using (shop_owner_id = (select auth.uid()) or (select public.is_admin()));
drop policy if exists ssl_owner_read on public.new_shop_inventory_ledger;
create policy ssl_owner_read on public.new_shop_inventory_ledger for select to authenticated using (shop_owner_id = (select auth.uid()) or (select public.is_admin()));
revoke all on public.new_shop_inventory, public.new_shop_inventory_ledger from anon;
revoke insert, update, delete on public.new_shop_inventory, public.new_shop_inventory_ledger from authenticated;
grant select on public.new_shop_inventory, public.new_shop_inventory_ledger to authenticated;
drop trigger if exists new_ssl_append_only on public.new_shop_inventory_ledger;
create trigger new_ssl_append_only before update or delete on public.new_shop_inventory_ledger for each row execute function public.new_immutable_row();

-- 5. Manufacturer lists leftover stock (adds the packet sizes the manufacturer supports) ------------------------------------------
drop function if exists public.new_mfg_outlet_list_stock(uuid, integer, numeric, text);
create or replace function public.new_mfg_outlet_list_stock(p_finished_stock_id uuid, p_jars integer, p_price_per_kg numeric, p_notes text default '', p_packet_options integer[] default null)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare v_uid uuid := auth.uid(); fs public.new_finished_batch_stock%rowtype; v_kg numeric(12,3); l public.new_outlet_stock_listings%rowtype; v_pname text;
  v_opts integer[] := coalesce(p_packet_options, array[10, 20, 50, 100, 250, 500, 1000]);
begin
  if v_uid is null then raise exception 'Please sign in.' using errcode = '28000'; end if;
  if not public.is_approved_manufacturer() then raise exception 'Only approved manufacturers can list outlet stock.' using errcode = '42501'; end if;
  if coalesce(p_jars, 0) <= 0 then raise exception 'Enter a positive number of jars.' using errcode = '22023'; end if;
  if coalesce(p_price_per_kg, 0) <= 0 then raise exception 'Enter the price per kg.' using errcode = '22023'; end if;
  if cardinality(v_opts) = 0 or not (v_opts <@ array[10, 20, 50, 100, 250, 500, 1000]) then raise exception 'Choose valid packet sizes.' using errcode = '22023'; end if;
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
    manufactured_on, expiry_date, size_grams, jars_taken, initial_kg, remaining_kg, price_per_kg, notes, allowed_packet_grams)
  values (v_uid, fs.id, fs.product_id, coalesce(v_pname, fs.product_id), fs.batch_id, fs.batch_code, fs.manufactured_on, fs.expiry_date,
    fs.grams, p_jars, v_kg, v_kg, round(p_price_per_kg, 2), left(coalesce(p_notes, ''), 300), v_opts) returning * into l;
  insert into public.new_outlet_stock_ledger (manufacturer_user_id, listing_id, entry_type, kg, remaining_after, note, actor_user_id)
  values (v_uid, l.id, 'LISTED', v_kg, v_kg, 'Listed ' || p_jars || ' x ' || fs.size_label || ' from ' || fs.batch_code, v_uid);
  return jsonb_build_object('ok', true, 'listingId', l.id, 'listingNo', l.listing_no, 'kg', v_kg);
end; $$;
revoke all on function public.new_mfg_outlet_list_stock(uuid, integer, numeric, text, integer[]) from public, anon;
grant execute on function public.new_mfg_outlet_list_stock(uuid, integer, numeric, text, integer[]) to authenticated;

-- close: a listing with ANY open (not yet approved/rejected) request cannot be closed
create or replace function public.new_mfg_outlet_close_listing(p_listing_id uuid)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare v_uid uuid := auth.uid(); l public.new_outlet_stock_listings%rowtype; fs public.new_finished_batch_stock%rowtype; v_back integer; v_kg numeric(12,3);
begin
  if v_uid is null then raise exception 'Please sign in.' using errcode = '28000'; end if;
  select * into l from public.new_outlet_stock_listings where id = p_listing_id and manufacturer_user_id = v_uid for update;
  if not found then raise exception 'Listing not found.' using errcode = 'P0002'; end if;
  if l.status <> 'ACTIVE' then raise exception 'This listing is already closed.' using errcode = 'P0001'; end if;
  if exists (select 1 from public.new_shop_request_items i join public.new_shop_requests r on r.id = i.request_id
             where i.listing_id = l.id and r.status in ('SUBMITTED','ACCEPTED','REVISION_REQUESTED')) then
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

-- 6. Shop owner browses published stock -----------------------------------------------------------------------------------------
-- Only ACTIVE, unexpired listings whose finished-stock lot is still quality ELIGIBLE (a recalled lot disappears at once).
-- remaining_kg is stock not reserved for any approved shop request; customer stock was taken out when the listing was created.
drop function if exists public.new_shop_browse_listings();
create or replace function public.new_shop_browse_listings()
returns table (listing_id uuid, listing_no text, manufacturer_user_id uuid, manufacturer_name text, manufacturer_city text, manufacturer_state text,
  product_id text, product_name text, category text, image text, description text, batch_code text, manufactured_on date, expiry_date date,
  remaining_kg numeric, price_per_kg numeric, allowed_packet_grams integer[], listed_at timestamptz)
language plpgsql stable security definer set search_path to '' as $$
begin
  if not public.new_is_active_shop_owner() then raise exception 'Register your shop first.' using errcode = '42501'; end if;
  return query
  select l.id, l.listing_no, l.manufacturer_user_id, i.company_name, i.city, i.state, l.product_id, l.product_name, cp.category, cp.image, cp.description,
         l.batch_code, l.manufactured_on, l.expiry_date, l.remaining_kg, l.price_per_kg, l.allowed_packet_grams, l.created_at
  from public.new_outlet_stock_listings l
  join public.new_finished_batch_stock fs on fs.id = l.finished_stock_id and fs.status = 'ELIGIBLE'
  join lateral public.new_mfg_manufacturer_info_i(l.manufacturer_user_id) i on coalesce(i.approved, false)
  left join public.customer_products cp on cp.id = l.product_id
  where l.status = 'ACTIVE' and l.remaining_kg > 0 and l.expiry_date > current_date
  order by l.product_name, l.expiry_date;
end; $$;
revoke all on function public.new_shop_browse_listings() from public, anon;
grant execute on function public.new_shop_browse_listings() to authenticated;

-- 7. Shop owner submits a request (idempotent; stock is NOT deducted here) -----------------------------------------------------------
drop function if exists public.new_shop_submit_request(jsonb, text, text);
create or replace function public.new_shop_submit_request(p_items jsonb, p_delivery_address text default null, p_notes text default '', p_idempotency_key text default null)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare
  v_uid uuid := auth.uid(); sp public.new_shop_owner_profiles%rowtype; v_mfg uuid; ag record; l public.new_outlet_stock_listings%rowtype;
  v_req uuid; v_no text; v_total numeric(14,2) := 0; v_line numeric(14,2); v_key text := nullif(left(btrim(coalesce(p_idempotency_key, '')), 80), '');
  dup public.new_shop_requests%rowtype; v_addr text; v_pkg text := '';
begin
  if v_uid is null then raise exception 'Please sign in.' using errcode = '28000'; end if;
  select * into sp from public.new_shop_owner_profiles where id = v_uid and status = 'ACTIVE';
  if not found or not public.has_role('shop_owner') then raise exception 'Register your shop first.' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended('shop-submit:' || v_uid::text, 0));
  if v_key is not null then
    select * into dup from public.new_shop_requests where shop_owner_id = v_uid and idempotency_key = v_key;
    if found then return jsonb_build_object('ok', true, 'duplicate', true, 'requestId', dup.id, 'requestNo', dup.request_no, 'total', dup.total_amount); end if;
  end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then raise exception 'Add at least one pickle to the request.' using errcode = '22023'; end if;
  if jsonb_array_length(p_items) > 30 then raise exception 'Too many lines in one request.' using errcode = '22023'; end if;
  v_addr := coalesce(nullif(btrim(p_delivery_address), ''), sp.address || ', ' || sp.city);
  if length(v_addr) < 5 then raise exception 'Enter a delivery address.' using errcode = '22023'; end if;

  -- validate: lines are grouped per (listing, packet size); the per-listing total is checked against what is left
  for ag in
    with a as (select (e ->> 'listingId')::uuid lid, (e ->> 'packetGrams')::integer g, sum(coalesce((e ->> 'packets')::integer, 0)) pk
                 from jsonb_array_elements(p_items) e group by 1, 2)
    select lid, g, pk, sum(g * pk) over (partition by lid) lid_grams from a
  loop
    select * into l from public.new_outlet_stock_listings where id = ag.lid;
    if not found or l.status <> 'ACTIVE' or l.expiry_date <= current_date then raise exception 'A selected listing is no longer available.' using errcode = 'P0001'; end if;
    if not exists (select 1 from public.new_finished_batch_stock where id = l.finished_stock_id and status = 'ELIGIBLE') then
      raise exception '% is no longer approved for sale.', l.product_name using errcode = 'P0001';
    end if;
    if v_mfg is null then v_mfg := l.manufacturer_user_id;
    elsif v_mfg <> l.manufacturer_user_id then raise exception 'One request can only contain stock from a single manufacturer.' using errcode = '22023'; end if;
    if not (ag.g = any (l.allowed_packet_grams)) then raise exception '% is not offered in % g packets by this manufacturer.', l.product_name, ag.g using errcode = '22023'; end if;
    if coalesce(ag.pk, 0) <= 0 then raise exception 'Packets must be a positive number.' using errcode = '22023'; end if;
    if ag.lid_grams / 1000.0 > l.remaining_kg then
      raise exception '% only has % kg available; you asked for % kg.', l.product_name, l.remaining_kg, round(ag.lid_grams / 1000.0, 3) using errcode = 'P0001';
    end if;
  end loop;

  begin
    insert into public.new_shop_requests (shop_owner_id, manufacturer_user_id, shop_name, shop_number, shop_phone, delivery_address, notes, idempotency_key)
    values (v_uid, v_mfg, sp.shop_name, sp.shop_number, sp.phone, v_addr, left(coalesce(p_notes, ''), 300), v_key)
    returning id, request_no into v_req, v_no;
  exception when unique_violation then
    select * into dup from public.new_shop_requests where shop_owner_id = v_uid and idempotency_key = v_key;
    return jsonb_build_object('ok', true, 'duplicate', true, 'requestId', dup.id, 'requestNo', dup.request_no, 'total', dup.total_amount);
  end;

  for ag in
    select (e ->> 'listingId')::uuid lid, (e ->> 'packetGrams')::integer g, sum((e ->> 'packets')::integer) pk
      from jsonb_array_elements(p_items) e group by 1, 2
  loop
    select * into l from public.new_outlet_stock_listings where id = ag.lid;
    v_line := round((ag.pk * ag.g / 1000.0) * l.price_per_kg, 2); v_total := v_total + v_line;
    insert into public.new_shop_request_items (request_id, listing_id, product_id, product_name, batch_code, packet_grams, packets_requested, price_per_kg, line_amount)
    values (v_req, l.id, l.product_id, l.product_name, l.batch_code, ag.g, ag.pk, l.price_per_kg, v_line);
    v_pkg := v_pkg || case when v_pkg = '' then '' else ', ' end || ag.pk || ' x ' || ag.g || ' g ' || l.product_name;
  end loop;
  update public.new_shop_requests set total_amount = v_total where id = v_req;
  perform public.new_notify(v_mfg, 'manufacturer', 'SHOP_REQUEST', 'New shop request ' || v_no, sp.shop_name || ' (shop ' || sp.shop_number || ') · Rs. ' || v_total || ' · ' || left(v_pkg, 120),
    'storefront-outline', '/manufacturer/newShopRequests', null, 'shopreq:' || v_req || ':SUBMITTED');
  perform public.new_notify(v_uid, 'shop_owner', 'SHOP_REQUEST', 'Request ' || v_no || ' submitted', 'Sent to the manufacturer · estimated Rs. ' || v_total,
    'paper-plane-outline', '/shop-owner/newShopRequestDetails?id=' || v_req, null, 'shopreq:' || v_req || ':SUBMITTED:SHOP');
  return jsonb_build_object('ok', true, 'duplicate', false, 'requestId', v_req, 'requestNo', v_no, 'total', v_total);
end; $$;
revoke all on function public.new_shop_submit_request(jsonb, text, text, text) from public, anon;
grant execute on function public.new_shop_submit_request(jsonb, text, text, text) to authenticated;

-- 8. Shop owner cancels (before approval: nothing to release; after approval: the reservation is released) ---------------------------
drop function if exists public.new_shop_cancel_request(uuid);
create or replace function public.new_shop_cancel_request(p_request_id uuid, p_reason text default null)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare v_uid uuid := auth.uid(); r public.new_shop_requests%rowtype; i public.new_shop_request_items%rowtype; l public.new_outlet_stock_listings%rowtype; v_kg numeric(12,3);
begin
  if v_uid is null then raise exception 'Please sign in.' using errcode = '28000'; end if;
  select * into r from public.new_shop_requests where id = p_request_id and shop_owner_id = v_uid for update;
  if not found then raise exception 'Request not found.' using errcode = 'P0002'; end if;
  if r.status = 'CANCELLED' then return jsonb_build_object('ok', true, 'duplicate', true, 'status', 'CANCELLED'); end if;
  if r.status not in ('SUBMITTED','ACCEPTED','REVISION_REQUESTED','APPROVED') then
    raise exception 'This request can no longer be cancelled here (status %). Contact the manufacturer.', r.status using errcode = 'P0001';
  end if;
  if r.status = 'APPROVED' then
    for i in select * from public.new_shop_request_items where request_id = r.id and item_status = 'APPROVED' order by listing_id, id loop
      v_kg := round(i.packets_approved * i.packet_grams / 1000.0, 3);
      select * into l from public.new_outlet_stock_listings where id = i.listing_id for update;
      update public.new_outlet_stock_listings set remaining_kg = remaining_kg + v_kg where id = i.listing_id returning * into l;
      insert into public.new_outlet_stock_ledger (manufacturer_user_id, listing_id, request_id, entry_type, kg, remaining_after, note, actor_user_id)
      values (r.manufacturer_user_id, i.listing_id, r.id, 'RELEASED', v_kg, l.remaining_kg, 'Released: ' || r.request_no || ' cancelled by the shop owner', v_uid);
      update public.new_shop_request_items set item_status = 'RELEASED' where id = i.id;
    end loop;
  else
    update public.new_shop_request_items set item_status = 'REJECTED' where request_id = r.id;
  end if;
  update public.new_shop_requests set status = 'CANCELLED', cancelled_at = now(), updated_at = now(),
    status_note = coalesce(nullif(btrim(p_reason), ''), 'Cancelled by the shop owner') where id = r.id;
  perform public.new_notify(r.manufacturer_user_id, 'manufacturer', 'SHOP_REQUEST', 'Shop request ' || r.request_no || ' cancelled', r.shop_name || ' cancelled the request.',
    'close-circle-outline', '/manufacturer/newShopRequests', null, 'shopreq:' || r.id || ':CANCELLED');
  return jsonb_build_object('ok', true, 'status', 'CANCELLED');
end; $$;
revoke all on function public.new_shop_cancel_request(uuid, text) from public, anon;
grant execute on function public.new_shop_cancel_request(uuid, text) to authenticated;

-- 9. Manufacturer reviews: ACCEPT / REVISE / APPROVE (reserves stock) / REJECT / CANCEL (releases stock) -------------------------------------
create or replace function public.new_mfg_shop_request_review(p_request_id uuid, p_decision text, p_reason text default null, p_adjustments jsonb default null)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare
  v_uid uuid := auth.uid(); r public.new_shop_requests%rowtype; i public.new_shop_request_items%rowtype; l public.new_outlet_stock_listings%rowtype;
  v_dec text := upper(btrim(coalesce(p_decision, ''))); v_approved integer; v_kg numeric(12,3); v_total numeric(14,2) := 0; v_any boolean := false;
  v_line numeric(14,2); v_changed boolean := false;
begin
  if v_uid is null then raise exception 'Please sign in.' using errcode = '28000'; end if;
  if not public.is_approved_manufacturer() then raise exception 'Only approved manufacturers can review shop requests.' using errcode = '42501'; end if;
  select * into r from public.new_shop_requests where id = p_request_id and manufacturer_user_id = v_uid for update;
  if not found then raise exception 'Request not found.' using errcode = 'P0002'; end if;
  if v_dec not in ('ACCEPT','REVISE','APPROVE','REJECT','CANCEL') then raise exception 'Decision must be ACCEPT, REVISE, APPROVE, REJECT or CANCEL.' using errcode = '22023'; end if;

  if v_dec = 'ACCEPT' then
    if r.status <> 'SUBMITTED' then raise exception 'Only a new request can be accepted.' using errcode = 'P0001'; end if;
    update public.new_shop_requests set status = 'ACCEPTED', accepted_at = now(), reviewed_at = coalesce(reviewed_at, now()), updated_at = now(),
      status_note = nullif(btrim(coalesce(p_reason, '')), '') where id = r.id;
    perform public.new_notify(r.shop_owner_id, 'shop_owner', 'SHOP_REQUEST', 'Request ' || r.request_no || ' accepted',
      'The manufacturer accepted your request. Stock is reserved only after approval.', 'checkmark-outline', '/shop-owner/newShopRequestDetails?id=' || r.id, null, 'shopreq:' || r.id || ':ACCEPTED');
    return jsonb_build_object('ok', true, 'status', 'ACCEPTED');
  end if;

  if v_dec = 'REVISE' then
    if r.status not in ('SUBMITTED','ACCEPTED') then raise exception 'Only a new or accepted request can be sent back for revision.' using errcode = 'P0001'; end if;
    if length(btrim(coalesce(p_reason, ''))) < 3 then raise exception 'Tell the shop owner why the quantity must change.' using errcode = '22023'; end if;
    if p_adjustments is null or jsonb_typeof(p_adjustments) <> 'object' then raise exception 'Enter the quantity you can supply for at least one line.' using errcode = '22023'; end if;
    for i in select * from public.new_shop_request_items where request_id = r.id order by id loop
      v_approved := i.packets_requested;
      if p_adjustments ? i.id::text then
        v_approved := (p_adjustments ->> i.id::text)::integer;
        if v_approved < 0 or v_approved > i.packets_requested then raise exception 'A revised quantity cannot exceed what the shop requested.' using errcode = '22023'; end if;
        if v_approved <> i.packets_requested then v_changed := true; end if;
      end if;
      update public.new_shop_request_items set suggested_packets = v_approved where id = i.id;
    end loop;
    if not v_changed then raise exception 'Lower at least one line, or approve the request as it is.' using errcode = '22023'; end if;
    update public.new_shop_requests set status = 'REVISION_REQUESTED', revision_requested_at = now(), reviewed_at = coalesce(reviewed_at, now()), updated_at = now(),
      status_note = btrim(p_reason), decision_reason = btrim(p_reason) where id = r.id;
    perform public.new_notify(r.shop_owner_id, 'shop_owner', 'SHOP_REQUEST', 'Request ' || r.request_no || ': quantity revision requested', btrim(p_reason),
      'create-outline', '/shop-owner/newShopRequestDetails?id=' || r.id, null, 'shopreq:' || r.id || ':REVISION_REQUESTED');
    return jsonb_build_object('ok', true, 'status', 'REVISION_REQUESTED');
  end if;

  if v_dec in ('REJECT','CANCEL') then
    if length(btrim(coalesce(p_reason, ''))) < 3 then raise exception 'A reason is required.' using errcode = '22023'; end if;
    if v_dec = 'REJECT' and r.status not in ('SUBMITTED','ACCEPTED','REVISION_REQUESTED') then raise exception 'Only a request that is not yet approved can be rejected.' using errcode = 'P0001'; end if;
    if v_dec = 'CANCEL' and r.status not in ('APPROVED','PREPARING') then raise exception 'Only an approved request that has not been dispatched can be cancelled.' using errcode = 'P0001'; end if;
    if v_dec = 'CANCEL' then
      for i in select * from public.new_shop_request_items where request_id = r.id and item_status = 'APPROVED' order by listing_id, id loop
        v_kg := round(i.packets_approved * i.packet_grams / 1000.0, 3);
        select * into l from public.new_outlet_stock_listings where id = i.listing_id for update;
        update public.new_outlet_stock_listings set remaining_kg = remaining_kg + v_kg where id = i.listing_id returning * into l;
        insert into public.new_outlet_stock_ledger (manufacturer_user_id, listing_id, request_id, entry_type, kg, remaining_after, note, actor_user_id)
        values (v_uid, i.listing_id, r.id, 'RELEASED', v_kg, l.remaining_kg, 'Released: ' || r.request_no || ' cancelled', v_uid);
        update public.new_shop_request_items set item_status = 'RELEASED' where id = i.id;
      end loop;
    else
      update public.new_shop_request_items set item_status = 'REJECTED' where request_id = r.id;
    end if;
    update public.new_shop_requests set status = case when v_dec = 'REJECT' then 'REJECTED' else 'CANCELLED' end, decision_reason = btrim(p_reason), status_note = btrim(p_reason),
      reviewed_at = now(), cancelled_at = case when v_dec = 'CANCEL' then now() else cancelled_at end, updated_at = now() where id = r.id;
    perform public.new_notify(r.shop_owner_id, 'shop_owner', 'SHOP_REQUEST', 'Request ' || r.request_no || ' ' || case when v_dec = 'REJECT' then 'rejected' else 'cancelled' end,
      btrim(p_reason), 'close-circle-outline', '/shop-owner/newShopRequestDetails?id=' || r.id, null, 'shopreq:' || r.id || ':' || v_dec);
    return jsonb_build_object('ok', true, 'status', case when v_dec = 'REJECT' then 'REJECTED' else 'CANCELLED' end);
  end if;

  -- APPROVE (optional per-line adjustment: only downward). Reserves stock: remaining_kg is reduced and an ALLOCATED ledger row is written.
  if r.status not in ('SUBMITTED','ACCEPTED') then raise exception 'Only a new or accepted request can be approved.' using errcode = 'P0001'; end if;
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
    if not exists (select 1 from public.new_finished_batch_stock where id = l.finished_stock_id and status = 'ELIGIBLE') then
      raise exception '% is no longer quality-approved.', l.product_name using errcode = 'P0001';
    end if;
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
  update public.new_shop_requests set status = 'APPROVED', total_amount = v_total, reviewed_at = now(), updated_at = now(),
    decision_reason = nullif(btrim(coalesce(p_reason, '')), ''), status_note = nullif(btrim(coalesce(p_reason, '')), '') where id = r.id;
  perform public.new_notify(r.shop_owner_id, 'shop_owner', 'SHOP_REQUEST', 'Request ' || r.request_no || ' approved', 'Stock reserved for you · approved amount Rs. ' || v_total,
    'checkmark-circle-outline', '/shop-owner/newShopRequestDetails?id=' || r.id, null, 'shopreq:' || r.id || ':APPROVED');
  return jsonb_build_object('ok', true, 'status', 'APPROVED', 'total', v_total);
end; $$;

-- 10. Shop owner answers a revision request ---------------------------------------------------------------------------------------------
create or replace function public.new_shop_respond_revision(p_request_id uuid, p_accept boolean, p_note text default null)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare v_uid uuid := auth.uid(); r public.new_shop_requests%rowtype; i public.new_shop_request_items%rowtype; v_total numeric(14,2) := 0; v_line numeric(14,2); v_any boolean := false;
begin
  if v_uid is null then raise exception 'Please sign in.' using errcode = '28000'; end if;
  select * into r from public.new_shop_requests where id = p_request_id and shop_owner_id = v_uid for update;
  if not found then raise exception 'Request not found.' using errcode = 'P0002'; end if;
  if r.status <> 'REVISION_REQUESTED' then raise exception 'This request is not waiting for your answer.' using errcode = 'P0001'; end if;
  if coalesce(p_accept, false) then
    for i in select * from public.new_shop_request_items where request_id = r.id order by id loop
      if coalesce(i.suggested_packets, i.packets_requested) = 0 then
        update public.new_shop_request_items set item_status = 'REJECTED', suggested_packets = null where id = i.id;
      else
        v_line := round((coalesce(i.suggested_packets, i.packets_requested) * i.packet_grams / 1000.0) * i.price_per_kg, 2);
        v_total := v_total + v_line; v_any := true;
        update public.new_shop_request_items set packets_requested = coalesce(i.suggested_packets, i.packets_requested), line_amount = v_line, suggested_packets = null where id = i.id;
      end if;
    end loop;
    if not v_any then raise exception 'The revision removes every line. Cancel the request instead.' using errcode = 'P0001'; end if;
    update public.new_shop_requests set status = 'SUBMITTED', total_amount = v_total, updated_at = now(),
      status_note = coalesce(nullif(btrim(p_note), ''), 'Revised quantities accepted by the shop owner') where id = r.id;
    perform public.new_notify(r.manufacturer_user_id, 'manufacturer', 'SHOP_REQUEST', 'Revision accepted for ' || r.request_no, r.shop_name || ' accepted the revised quantities.',
      'checkmark-outline', '/manufacturer/newShopRequests', null, 'shopreq:' || r.id || ':REVISION_ACCEPTED:' || extract(epoch from now())::bigint);
    return jsonb_build_object('ok', true, 'status', 'SUBMITTED', 'total', v_total);
  end if;
  update public.new_shop_request_items set item_status = 'REJECTED' where request_id = r.id;
  update public.new_shop_requests set status = 'CANCELLED', cancelled_at = now(), updated_at = now(),
    status_note = coalesce(nullif(btrim(p_note), ''), 'Revision declined by the shop owner') where id = r.id;
  perform public.new_notify(r.manufacturer_user_id, 'manufacturer', 'SHOP_REQUEST', 'Revision declined for ' || r.request_no, r.shop_name || ' declined the revised quantities; the request is cancelled.',
    'close-circle-outline', '/manufacturer/newShopRequests', null, 'shopreq:' || r.id || ':REVISION_DECLINED');
  return jsonb_build_object('ok', true, 'status', 'CANCELLED');
end; $$;
revoke all on function public.new_shop_respond_revision(uuid, boolean, text) from public, anon;
grant execute on function public.new_shop_respond_revision(uuid, boolean, text) to authenticated;

-- 11. Manufacturer prepares / dispatches (partial dispatch allowed). Delivery is confirmed ONLY by the shop owner. ----------------------------
create or replace function public.new_mfg_shop_request_advance(p_request_id uuid, p_to text, p_payload jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare
  v_uid uuid := auth.uid(); r public.new_shop_requests%rowtype; i public.new_shop_request_items%rowtype; l public.new_outlet_stock_listings%rowtype;
  v_to text := upper(btrim(coalesce(p_to, ''))); v_kg numeric(12,3); v_disp integer; v_total numeric(14,2) := 0; v_any boolean := false; v_short boolean := false;
begin
  if v_uid is null then raise exception 'Please sign in.' using errcode = '28000'; end if;
  if not public.is_approved_manufacturer() then raise exception 'Only approved manufacturers can update shop requests.' using errcode = '42501'; end if;
  if v_to = 'DELIVERED' then raise exception 'Delivery is confirmed by the shop owner when the stock arrives.' using errcode = 'P0001'; end if;
  select * into r from public.new_shop_requests where id = p_request_id and manufacturer_user_id = v_uid for update;
  if not found then raise exception 'Request not found.' using errcode = 'P0002'; end if;
  if not ((r.status = 'APPROVED' and v_to = 'PREPARING') or (r.status = 'PREPARING' and v_to = 'DISPATCHED')) then
    raise exception 'Invalid status change from % to %.', r.status, v_to using errcode = 'P0001';
  end if;
  if v_to = 'DISPATCHED' then
    if length(btrim(coalesce(p_payload ->> 'courierPartner', ''))) < 2 then raise exception 'Enter the courier or vehicle used to dispatch.' using errcode = '22023'; end if;
    for i in select * from public.new_shop_request_items where request_id = r.id and item_status = 'APPROVED' order by listing_id, id loop
      v_disp := i.packets_approved;
      if p_payload ? 'dispatched' and (p_payload -> 'dispatched') ? i.id::text then
        v_disp := ((p_payload -> 'dispatched') ->> i.id::text)::integer;
        if v_disp < 0 or v_disp > i.packets_approved then raise exception 'Dispatched packets cannot exceed the approved quantity.' using errcode = '22023'; end if;
      end if;
      select * into l from public.new_outlet_stock_listings where id = i.listing_id for update;
      if v_disp < i.packets_approved then
        v_short := true;
        v_kg := round((i.packets_approved - v_disp) * i.packet_grams / 1000.0, 3);
        update public.new_outlet_stock_listings set remaining_kg = remaining_kg + v_kg where id = i.listing_id returning * into l;
        insert into public.new_outlet_stock_ledger (manufacturer_user_id, listing_id, request_id, entry_type, kg, remaining_after, note, actor_user_id)
        values (v_uid, i.listing_id, r.id, 'RELEASED', v_kg, l.remaining_kg, 'Released: partial dispatch of ' || r.request_no, v_uid);
      end if;
      if v_disp = 0 then
        update public.new_shop_request_items set item_status = 'RELEASED', packets_dispatched = 0, line_amount = 0 where id = i.id;
      else
        v_kg := round(v_disp * i.packet_grams / 1000.0, 3); v_any := true;
        insert into public.new_outlet_stock_ledger (manufacturer_user_id, listing_id, request_id, entry_type, kg, remaining_after, note, actor_user_id)
        values (v_uid, i.listing_id, r.id, 'DISPATCHED', v_kg, l.remaining_kg, r.request_no || ' dispatched ' || v_disp || ' x ' || i.packet_grams || ' g', v_uid);
        update public.new_shop_request_items set item_status = 'DISPATCHED', packets_dispatched = v_disp, line_amount = round(v_kg * i.price_per_kg, 2) where id = i.id;
        v_total := v_total + round(v_kg * i.price_per_kg, 2);
      end if;
    end loop;
    if not v_any then raise exception 'Dispatch at least one packet, or cancel the request to release everything.' using errcode = 'P0001'; end if;
    update public.new_shop_requests set status = 'DISPATCHED', dispatched_at = now(), total_amount = v_total, updated_at = now(),
      courier_partner = nullif(btrim(p_payload ->> 'courierPartner'), ''), tracking_reference = nullif(btrim(p_payload ->> 'trackingReference'), ''),
      status_note = case when v_short then 'Partial dispatch: part of the approved quantity was released' else null end where id = r.id;
    perform public.new_notify(r.shop_owner_id, 'shop_owner', 'SHOP_REQUEST', 'Request ' || r.request_no || ': stock dispatched',
      'Courier ' || btrim(p_payload ->> 'courierPartner') || '. Confirm the quantity when it arrives.' || case when v_short then ' Part of the approved quantity was not dispatched.' else '' end,
      'cube-outline', '/shop-owner/newShopReceiveStock?id=' || r.id, null, 'shopreq:' || r.id || ':DISPATCHED');
    return jsonb_build_object('ok', true, 'status', 'DISPATCHED', 'partial', v_short, 'total', v_total);
  end if;
  update public.new_shop_requests set status = 'PREPARING', preparing_at = now(), updated_at = now() where id = r.id;
  perform public.new_notify(r.shop_owner_id, 'shop_owner', 'SHOP_REQUEST', 'Request ' || r.request_no || ': being prepared', 'The manufacturer is preparing your stock.',
    'cube-outline', '/shop-owner/newShopRequestDetails?id=' || r.id, null, 'shopreq:' || r.id || ':PREPARING');
  return jsonb_build_object('ok', true, 'status', 'PREPARING');
end; $$;

-- 12. Shop owner confirms what physically arrived (creates shop stock + ledger; records any discrepancy) ----------------------------------
create or replace function public.new_shop_confirm_receipt(p_request_id uuid, p_items jsonb, p_note text default null)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare
  v_uid uuid := auth.uid(); r public.new_shop_requests%rowtype; i public.new_shop_request_items%rowtype; l public.new_outlet_stock_listings%rowtype; el jsonb;
  v_recv integer; v_kg numeric(12,3); v_short boolean := false; v_inv uuid; v_mname text; v_exp date; v_lines integer := 0; v_gap text := '';
begin
  if v_uid is null then raise exception 'Please sign in.' using errcode = '28000'; end if;
  select * into r from public.new_shop_requests where id = p_request_id and shop_owner_id = v_uid for update;
  if not found then raise exception 'Request not found.' using errcode = 'P0002'; end if;
  if r.status = 'FULFILLED' then return jsonb_build_object('ok', true, 'duplicate', true, 'status', 'FULFILLED', 'discrepancy', r.has_discrepancy); end if;
  if r.status <> 'DISPATCHED' then raise exception 'You can confirm receipt only after the manufacturer has dispatched the stock (status %).', r.status using errcode = 'P0001'; end if;
  if jsonb_typeof(p_items) <> 'array' then raise exception 'Enter the quantity received for every line.' using errcode = '22023'; end if;
  select company_name into v_mname from public.new_mfg_manufacturer_info_i(r.manufacturer_user_id);
  for i in select * from public.new_shop_request_items where request_id = r.id and item_status = 'DISPATCHED' order by id loop
    select e.value into el from jsonb_array_elements(p_items) e where e.value ->> 'itemId' = i.id::text limit 1;
    if el is null then raise exception 'Enter the received quantity for % (% g).', i.product_name, i.packet_grams using errcode = '22023'; end if;
    v_recv := (el ->> 'packetsReceived')::integer;
    if v_recv is null or v_recv < 0 then raise exception 'Received packets must be zero or more.' using errcode = '22023'; end if;
    if v_recv > i.packets_dispatched then raise exception 'You cannot receive more than was dispatched (% packets of %).', i.packets_dispatched, i.product_name using errcode = '22023'; end if;
    if v_recv < i.packets_dispatched then
      v_short := true;
      if length(btrim(coalesce(el ->> 'note', p_note, ''))) < 3 then raise exception 'Add a note explaining the shortage for %.', i.product_name using errcode = '22023'; end if;
      v_gap := v_gap || case when v_gap = '' then '' else '; ' end || i.product_name || ' ' || i.packet_grams || ' g: dispatched ' || i.packets_dispatched || ', received ' || v_recv;
    end if;
    select expiry_date into v_exp from public.new_outlet_stock_listings where id = i.listing_id;
    if v_recv > 0 then
      v_kg := round(v_recv * i.packet_grams / 1000.0, 3);
      insert into public.new_shop_inventory (shop_owner_id, request_id, request_item_id, manufacturer_user_id, manufacturer_name, product_id, product_name, batch_code, expiry_date,
        packet_grams, price_per_kg, received_packets, available_packets)
      values (v_uid, r.id, i.id, r.manufacturer_user_id, coalesce(v_mname, 'Manufacturer'), i.product_id, i.product_name, i.batch_code, v_exp, i.packet_grams, i.price_per_kg, v_recv, v_recv)
      returning id into v_inv;
      insert into public.new_shop_inventory_ledger (shop_owner_id, inventory_id, request_id, entry_type, packets, kg, balance_after, note, actor_user_id)
      values (v_uid, v_inv, r.id, 'RECEIVED', v_recv, v_kg, v_recv, 'Received against ' || r.request_no, v_uid);
      select * into l from public.new_outlet_stock_listings where id = i.listing_id for update;
      insert into public.new_outlet_stock_ledger (manufacturer_user_id, listing_id, request_id, entry_type, kg, remaining_after, note, actor_user_id)
      values (r.manufacturer_user_id, i.listing_id, r.id, 'DELIVERED', v_kg, l.remaining_kg, r.request_no || ' receipt confirmed by shop: ' || v_recv || ' x ' || i.packet_grams || ' g', v_uid);
    end if;
    update public.new_shop_request_items set packets_received = v_recv, item_status = case when v_recv < packets_dispatched then 'DISCREPANCY' else 'RECEIVED' end,
      receipt_note = nullif(btrim(coalesce(el ->> 'note', '')), '') where id = i.id;
    v_lines := v_lines + 1;
  end loop;
  if v_lines = 0 then raise exception 'There is nothing to receive on this request.' using errcode = 'P0001'; end if;
  update public.new_shop_requests set status = 'FULFILLED', received_at = now(), delivered_at = now(), has_discrepancy = v_short, updated_at = now(),
    receipt_note = nullif(btrim(coalesce(p_note, '')), ''),
    status_note = case when v_short then 'Received with a discrepancy: ' || v_gap else 'Received in full' end where id = r.id;
  perform public.new_notify(r.manufacturer_user_id, 'manufacturer', 'SHOP_REQUEST',
    case when v_short then 'Delivery discrepancy on ' || r.request_no else 'Receipt confirmed for ' || r.request_no end,
    r.shop_name || (case when v_short then ' reported: ' || left(v_gap, 200) else ' confirmed the stock was received in full.' end),
    case when v_short then 'alert-circle-outline' else 'checkmark-done-outline' end, '/manufacturer/newShopRequests', null, 'shopreq:' || r.id || ':RECEIVED');
  perform public.new_notify(v_uid, 'shop_owner', 'SHOP_REQUEST', case when v_short then 'Receipt recorded with a discrepancy' else 'Stock received: ' || r.request_no end,
    case when v_short then left(v_gap, 200) else 'Added to My Shop Stock.' end, 'cube-outline', '/shop-owner/newShopStock', null, 'shopreq:' || r.id || ':RECEIVED:SHOP');
  return jsonb_build_object('ok', true, 'duplicate', false, 'status', 'FULFILLED', 'discrepancy', v_short);
end; $$;
revoke all on function public.new_shop_confirm_receipt(uuid, jsonb, text) from public, anon;
grant execute on function public.new_shop_confirm_receipt(uuid, jsonb, text) to authenticated;

-- 13. Shop owner records a sale or write-off against their own stock --------------------------------------------------------------------------
create or replace function public.new_shop_record_stock_movement(p_inventory_id uuid, p_type text, p_packets integer, p_note text default null)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare v_uid uuid := auth.uid(); s public.new_shop_inventory%rowtype; v_type text := upper(btrim(coalesce(p_type, '')));
begin
  if v_uid is null then raise exception 'Please sign in.' using errcode = '28000'; end if;
  if not public.new_is_active_shop_owner() then raise exception 'Register your shop first.' using errcode = '42501'; end if;
  if v_type not in ('SOLD','WRITTEN_OFF') then raise exception 'Type must be SOLD or WRITTEN_OFF.' using errcode = '22023'; end if;
  if coalesce(p_packets, 0) <= 0 then raise exception 'Enter a positive number of packets.' using errcode = '22023'; end if;
  if v_type = 'WRITTEN_OFF' and length(btrim(coalesce(p_note, ''))) < 3 then raise exception 'Add a reason for the write-off.' using errcode = '22023'; end if;
  select * into s from public.new_shop_inventory where id = p_inventory_id and shop_owner_id = v_uid for update;
  if not found then raise exception 'Stock line not found.' using errcode = 'P0002'; end if;
  if p_packets > s.available_packets then raise exception 'Only % packet(s) are available.', s.available_packets using errcode = 'P0001'; end if;
  update public.new_shop_inventory set available_packets = available_packets - p_packets,
    sold_packets = sold_packets + case when v_type = 'SOLD' then p_packets else 0 end,
    written_off_packets = written_off_packets + case when v_type = 'WRITTEN_OFF' then p_packets else 0 end, updated_at = now()
   where id = s.id returning * into s;
  insert into public.new_shop_inventory_ledger (shop_owner_id, inventory_id, request_id, entry_type, packets, kg, balance_after, note, actor_user_id)
  values (v_uid, s.id, s.request_id, v_type, p_packets, round(p_packets * s.packet_grams / 1000.0, 3), s.available_packets, left(nullif(btrim(coalesce(p_note, '')), ''), 300), v_uid);
  return jsonb_build_object('ok', true, 'available', s.available_packets);
end; $$;
revoke all on function public.new_shop_record_stock_movement(uuid, text, integer, text) from public, anon;
grant execute on function public.new_shop_record_stock_movement(uuid, text, integer, text) to authenticated;

-- 14. Shop owner dashboard overview (every number is computed from live tables, scoped to the signed-in shop) ----------------------------------------
create or replace function public.new_shop_home_overview()
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare v_uid uuid := auth.uid(); j jsonb;
begin
  if v_uid is null then raise exception 'Please sign in.' using errcode = '28000'; end if;
  if not public.new_is_active_shop_owner() then raise exception 'Register your shop first.' using errcode = '42501'; end if;
  select jsonb_build_object(
    'shop', (select jsonb_build_object('shopName', p.shop_name, 'shopNumber', p.shop_number, 'shopOwnerCode', p.shop_owner_code, 'ownerName', p.owner_name, 'city', p.city)
               from public.new_shop_owner_profiles p where p.id = v_uid),
    'market', jsonb_build_object(
      'listings', (select count(*) from public.new_outlet_stock_listings l join public.new_finished_batch_stock fs on fs.id = l.finished_stock_id and fs.status = 'ELIGIBLE'
                    where l.status = 'ACTIVE' and l.remaining_kg > 0 and l.expiry_date > current_date),
      'kg', (select coalesce(round(sum(l.remaining_kg), 3), 0) from public.new_outlet_stock_listings l join public.new_finished_batch_stock fs on fs.id = l.finished_stock_id and fs.status = 'ELIGIBLE'
              where l.status = 'ACTIVE' and l.remaining_kg > 0 and l.expiry_date > current_date),
      'manufacturers', (select count(distinct l.manufacturer_user_id) from public.new_outlet_stock_listings l join public.new_finished_batch_stock fs on fs.id = l.finished_stock_id and fs.status = 'ELIGIBLE'
                         where l.status = 'ACTIVE' and l.remaining_kg > 0 and l.expiry_date > current_date)),
    'requests', jsonb_build_object(
      'total', (select count(*) from public.new_shop_requests where shop_owner_id = v_uid),
      'pending', (select count(*) from public.new_shop_requests where shop_owner_id = v_uid and status in ('SUBMITTED','ACCEPTED','REVISION_REQUESTED')),
      'approved', (select count(*) from public.new_shop_requests where shop_owner_id = v_uid and status in ('APPROVED','PREPARING')),
      'inTransit', (select count(*) from public.new_shop_requests where shop_owner_id = v_uid and status = 'DISPATCHED'),
      'fulfilled', (select count(*) from public.new_shop_requests where shop_owner_id = v_uid and status = 'FULFILLED'),
      'closed', (select count(*) from public.new_shop_requests where shop_owner_id = v_uid and status in ('REJECTED','CANCELLED'))),
    'stock', jsonb_build_object(
      'lines', (select count(*) from public.new_shop_inventory where shop_owner_id = v_uid and available_packets > 0),
      'packets', (select coalesce(sum(available_packets), 0) from public.new_shop_inventory where shop_owner_id = v_uid),
      'kg', (select coalesce(round(sum(available_packets * packet_grams) / 1000.0, 3), 0) from public.new_shop_inventory where shop_owner_id = v_uid),
      'receivedKg', (select coalesce(round(sum(received_packets * packet_grams) / 1000.0, 3), 0) from public.new_shop_inventory where shop_owner_id = v_uid),
      'soldKg', (select coalesce(round(sum(sold_packets * packet_grams) / 1000.0, 3), 0) from public.new_shop_inventory where shop_owner_id = v_uid)),
    'recent', (select coalesce(jsonb_agg(to_jsonb(x) order by x.at desc), '[]'::jsonb) from (
        select e.created_at as at, r.request_no as "requestNo", r.id as "requestId", e.to_status as status, e.note as note
          from public.new_shop_request_events e join public.new_shop_requests r on r.id = e.request_id
         where r.shop_owner_id = v_uid order by e.created_at desc limit 8) x)
  ) into j;
  return j;
end; $$;
revoke all on function public.new_shop_home_overview() from public, anon;
grant execute on function public.new_shop_home_overview() to authenticated;

-- 15. Realtime ----------------------------------------------------------------------------------------------------------------------------------
do $$ begin
  begin alter publication supabase_realtime add table public.new_shop_request_events; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.new_shop_inventory; exception when duplicate_object then null; end;
end $$;
