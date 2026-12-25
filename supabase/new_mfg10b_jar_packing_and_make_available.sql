-- PicklePro · new_mfg10b · Jar packaging (exact decimal) + manufacturer "Make Available to Customers"
-- QC records the quality result only. Packing is a separate server-validated record. Publishing is the manufacturer's explicit final action:
-- no Super Admin approval, no auto-publish. Customers see stock only after new_batch_publish succeeds.

-- ───────────── tables ─────────────
create table if not exists public.new_batch_packing (
  id uuid primary key default gen_random_uuid(),
  batch_id uuid not null unique references public.new_production_batches(id),
  manufacturer_user_id uuid not null,
  finished_kg numeric(12,3) not null check (finished_kg > 0),
  jars jsonb not null,
  packed_kg numeric(12,3) not null check (packed_kg > 0),
  remaining_kg numeric(12,3) not null check (remaining_kg >= 0),
  packed_by uuid not null,
  packed_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint new_batch_packing_balance check (packed_kg <= finished_kg and remaining_kg = finished_kg - packed_kg)
);
create table if not exists public.new_batch_packing_history (
  id uuid primary key default gen_random_uuid(),
  batch_id uuid not null references public.new_production_batches(id),
  manufacturer_user_id uuid not null,
  finished_kg numeric(12,3) not null,
  jars jsonb not null,
  packed_kg numeric(12,3) not null,
  remaining_kg numeric(12,3) not null,
  actor_user_id uuid not null,
  created_at timestamptz not null default now()
);
create table if not exists public.new_batch_publications (
  id uuid primary key default gen_random_uuid(),
  batch_id uuid not null references public.new_production_batches(id),
  manufacturer_user_id uuid not null,
  product_id text not null,
  size_label text not null,
  grams integer not null,
  jars integer not null check (jars > 0),
  finished_stock_id uuid references public.new_finished_batch_stock(id),
  published_by uuid not null,
  published_at timestamptz not null default now(),
  unique (batch_id, size_label)
);
create index if not exists new_batch_packing_mfr_idx on public.new_batch_packing (manufacturer_user_id);
create index if not exists new_batch_packing_history_batch_idx on public.new_batch_packing_history (batch_id);
create index if not exists new_batch_publications_mfr_idx on public.new_batch_publications (manufacturer_user_id, published_at desc);

alter table public.new_batch_packing enable row level security;
alter table public.new_batch_packing_history enable row level security;
alter table public.new_batch_publications enable row level security;
drop policy if exists packing_read on public.new_batch_packing;
create policy packing_read on public.new_batch_packing for select to authenticated using (manufacturer_user_id = (select auth.uid()) or (select public.is_admin()));
drop policy if exists packing_hist_read on public.new_batch_packing_history;
create policy packing_hist_read on public.new_batch_packing_history for select to authenticated using (manufacturer_user_id = (select auth.uid()) or (select public.is_admin()));
drop policy if exists publications_read on public.new_batch_publications;
create policy publications_read on public.new_batch_publications for select to authenticated using (manufacturer_user_id = (select auth.uid()) or (select public.is_admin()));
-- no insert/update/delete policy: all writes go through the SECURITY DEFINER RPCs below

-- ───────────── exact jar arithmetic ─────────────
-- jars = {"100": n, "250": n, "500": n, "1000": n} (key = jar size in grams). Returns packed kg as exact numeric.
create or replace function public.new_pack_compute_kg(p_jars jsonb) returns numeric
language plpgsql immutable set search_path = '' as $$
declare k text; v jsonb; n numeric; g integer; total numeric := 0; any_jar boolean := false;
begin
  if p_jars is null or jsonb_typeof(p_jars) <> 'object' then raise exception 'Enter the jar counts per size.' using errcode = '22023'; end if;
  for k, v in select * from jsonb_each(p_jars) loop
    if k not in ('100', '250', '500', '1000') then raise exception 'Unsupported jar size "%". Use 100, 250, 500 or 1000 (grams).', k using errcode = '22023'; end if;
    g := k::integer;
    if jsonb_typeof(v) <> 'number' then raise exception 'Jar count for % g must be a number.', g using errcode = '22023'; end if;
    n := (v #>> '{}')::numeric;
    if n < 0 then raise exception 'Jar count for % g cannot be negative.', g using errcode = '22023'; end if;
    if n <> trunc(n) then raise exception 'Jar count for % g must be a whole number (got %).', g, n using errcode = '22023'; end if;
    if n > 0 then any_jar := true; end if;
    total := total + (n * g) / 1000;   -- exact: numeric arithmetic, division by 1000 is finite
  end loop;
  if not any_jar then raise exception 'Enter at least one jar.' using errcode = '22023'; end if;
  return total;
end $$;

-- ───────────── QC: records the quality result ONLY (no stock, no publishing) ─────────────
drop function if exists public.new_qc_inspect(uuid, text, integer, integer, integer, integer, numeric, text, jsonb);
create or replace function public.new_qc_inspect(p_batch_id uuid, p_result text, p_taste integer, p_aroma integer, p_texture integer, p_color integer, p_ph numeric, p_notes text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_info record; b public.new_production_batches%rowtype; v_new text; v_qc uuid; v_pres text;
begin
  if v_uid is null then raise exception 'Please sign in.' using errcode = '28000'; end if;
  select * into v_info from public.new_mfg_manufacturer_info(v_uid);
  if not coalesce(v_info.approved, false) then raise exception 'Only approved manufacturers can inspect batches.' using errcode = '42501'; end if;
  select * into b from public.new_production_batches where id = p_batch_id for update;
  if not found or b.manufacturer_user_id <> v_uid then raise exception 'Batch not found.' using errcode = 'P0002'; end if;
  if b.status not in ('QC_PENDING','NEEDS_REVIEW') then raise exception 'Batch is %; QC applies only to batches whose preservation has been verified.', b.status using errcode = 'P0001'; end if;
  if p_result not in ('APPROVED','REJECTED','NEEDS_REVIEW') then raise exception 'Result must be APPROVED, REJECTED or NEEDS_REVIEW.' using errcode = '22023'; end if;
  if p_result <> 'APPROVED' and length(coalesce(p_notes, '')) < 3 then raise exception 'Notes are required unless the batch is approved.' using errcode = '22023'; end if;
  if p_result = 'APPROVED' then
    select status into v_pres from public.new_batch_preservation where batch_id = b.id;
    if v_pres is distinct from 'COMPLETED' then
      raise exception 'Preservation must be manually verified (actual duration and temperature) before quality can be approved.' using errcode = 'P0001';
    end if;
    if b.produced_kg is null or b.produced_kg <= 0 then raise exception 'Record the total produced quantity before approving.' using errcode = '22023'; end if;
    if p_taste is null or p_aroma is null or p_texture is null or p_color is null or p_ph is null then
      raise exception 'Taste, aroma, texture, colour and pH are required to approve.' using errcode = '22023';
    end if;
    if least(p_taste, p_aroma, p_texture, p_color) < 3 then raise exception 'A score below 3 cannot be approved — mark NEEDS_REVIEW or REJECTED.' using errcode = '22023'; end if;
  end if;
  v_new := case p_result when 'APPROVED' then 'QC_APPROVED' when 'REJECTED' then 'QC_REJECTED' else 'NEEDS_REVIEW' end;
  insert into public.new_quality_inspections (batch_id, manufacturer_user_id, inspector_user_id, result, taste_score, aroma_score, texture_score, color_score, ph_value, notes)
  values (b.id, v_uid, v_uid, p_result, p_taste, p_aroma, p_texture, p_color, p_ph, left(coalesce(p_notes, ''), 1000)) returning id into v_qc;
  update public.new_production_batches set status = v_new, updated_at = now() where id = b.id;
  return jsonb_build_object('inspectionId', v_qc, 'batchStatus', v_new);
end $$;

-- ───────────── Jar packaging ─────────────
create or replace function public.new_batch_packing_save(p_batch_id uuid, p_finished_kg numeric, p_jars jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); b public.new_production_batches%rowtype; v_packed numeric; v_cap numeric; rec public.new_batch_packing%rowtype;
begin
  if v_uid is null then raise exception 'Please sign in.' using errcode = '28000'; end if;
  if not public.is_approved_manufacturer() then raise exception 'Only approved manufacturers can record packaging.' using errcode = '42501'; end if;
  select * into b from public.new_production_batches where id = p_batch_id for update;
  if not found or b.manufacturer_user_id <> v_uid then raise exception 'Batch not found.' using errcode = 'P0002'; end if;
  if exists (select 1 from public.new_batch_publications where batch_id = b.id) then
    raise exception 'This batch has already been made available to customers; its packaging is locked.' using errcode = 'P0001';
  end if;
  if b.status <> 'QC_APPROVED' then raise exception 'Batch is %; packaging can be recorded only after quality is approved.', b.status using errcode = 'P0001'; end if;
  if p_finished_kg is null or p_finished_kg <= 0 then raise exception 'Enter the finished quantity in kg (greater than zero).' using errcode = '22023'; end if;
  if p_finished_kg <> round(p_finished_kg, 3) then raise exception 'Finished quantity can have at most 3 decimal places.' using errcode = '22023'; end if;
  v_cap := coalesce(b.produced_kg, 0) - coalesce(b.wastage_kg, 0);
  if p_finished_kg > v_cap then
    raise exception 'Finished quantity (% kg) cannot exceed produced % kg minus wastage % kg = % kg.', p_finished_kg, coalesce(b.produced_kg, 0), coalesce(b.wastage_kg, 0), v_cap using errcode = '23514';
  end if;
  v_packed := public.new_pack_compute_kg(p_jars);
  if v_packed > p_finished_kg then
    raise exception 'Packed jars total % kg, which exceeds the finished quantity % kg by % kg. Reduce the jar counts.', v_packed, p_finished_kg, v_packed - p_finished_kg using errcode = '23514';
  end if;
  insert into public.new_batch_packing (batch_id, manufacturer_user_id, finished_kg, jars, packed_kg, remaining_kg, packed_by)
  values (b.id, v_uid, p_finished_kg, p_jars, v_packed, p_finished_kg - v_packed, v_uid)
  on conflict (batch_id) do update set finished_kg = excluded.finished_kg, jars = excluded.jars, packed_kg = excluded.packed_kg,
    remaining_kg = excluded.remaining_kg, packed_by = excluded.packed_by, packed_at = now(), updated_at = now()
  returning * into rec;
  insert into public.new_batch_packing_history (batch_id, manufacturer_user_id, finished_kg, jars, packed_kg, remaining_kg, actor_user_id)
  values (b.id, v_uid, rec.finished_kg, rec.jars, rec.packed_kg, rec.remaining_kg, v_uid);
  return jsonb_build_object('batchId', b.id, 'finishedKg', rec.finished_kg, 'packedKg', rec.packed_kg, 'remainingKg', rec.remaining_kg, 'jars', rec.jars);
end $$;

-- ───────────── Make Available: readiness check (exact reasons) ─────────────
create or replace function public.new_batch_publish_check(p_batch_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); b public.new_production_batches%rowtype; pres public.new_batch_preservation%rowtype; pk public.new_batch_packing%rowtype;
  prod public.customer_products%rowtype; mp public.manufacturer_profiles%rowtype; qc public.new_quality_inspections%rowtype;
  v_block text[] := '{}'; k text; v jsonb; n integer; ok boolean; exp date;
begin
  if v_uid is null then raise exception 'Please sign in.' using errcode = '28000'; end if;
  if not public.is_approved_manufacturer() then raise exception 'Only approved manufacturers can make stock available.' using errcode = '42501'; end if;
  select * into b from public.new_production_batches where id = p_batch_id;
  if not found or b.manufacturer_user_id <> v_uid then raise exception 'Batch not found.' using errcode = 'P0002'; end if;
  if exists (select 1 from public.new_batch_publications where batch_id = b.id) then
    return jsonb_build_object('ready', false, 'alreadyPublished', true, 'blockers', jsonb_build_array('This batch has already been made available to customers.'));
  end if;
  if b.recipe_id is null then v_block := array_append(v_block, ('No approved recipe is linked to this batch. Link it to your verified recipe first.')::text);
  elsif b.recipe_snapshot_id is null then v_block := array_append(v_block, ('The batch has no recipe snapshot.')::text); end if;
  if b.shelf_life_days is null or b.shelf_life_days < 1 then
    v_block := array_append(v_block, (case when b.recipe_id is null then 'No validated shelf life: this batch has no verified recipe.' else 'No validated shelf life: the linked recipe has no validated shelf life.' end)::text);
  end if;
  select * into pres from public.new_batch_preservation where batch_id = b.id;
  if not found or pres.status <> 'COMPLETED' or pres.actual_duration_days is null or pres.actual_temperature_c is null then
    v_block := array_append(v_block, ('Preservation has not been manually verified (actual duration and temperature).')::text);
  end if;
  select * into qc from public.new_quality_inspections where batch_id = b.id order by created_at desc limit 1;
  if b.status = 'QC_REJECTED' then v_block := array_append(v_block, ('The batch was rejected in quality control.')::text);
  elsif b.status = 'NEEDS_REVIEW' then v_block := array_append(v_block, ('The batch is on hold: quality control marked it Needs review.')::text);
  elsif b.status <> 'QC_APPROVED' or qc.result is distinct from 'APPROVED' then v_block := array_append(v_block, ('Quality control has not approved this batch.')::text);
  elsif qc.taste_score is null or qc.aroma_score is null or qc.texture_score is null or qc.color_score is null or qc.ph_value is null then
    v_block := array_append(v_block, ('The quality record is incomplete (taste, aroma, texture, colour and pH are required).')::text); end if;
  if exists (select 1 from public.new_finished_batch_stock where batch_id = b.id and status = 'RECALLED') then v_block := array_append(v_block, ('This batch has been recalled.')::text); end if;
  select * into pk from public.new_batch_packing where batch_id = b.id;
  if not found then v_block := array_append(v_block, ('Jar packaging has not been recorded for this batch.')::text);
  elsif pk.packed_kg <= 0 or pk.packed_kg > pk.finished_kg then v_block := array_append(v_block, ('The recorded packaging is invalid (packed quantity must be above zero and not exceed the finished quantity).')::text); end if;
  select * into prod from public.customer_products where id = b.product_id;
  if not found then v_block := array_append(v_block, ('The product is not in the customer catalogue.')::text);
  else
    if not prod.is_active then v_block := array_append(v_block, ('The product is inactive in the customer catalogue.')::text); end if;
    if prod.ingredients is null or btrim(prod.ingredients::text) in ('', '[]', 'null') then v_block := array_append(v_block, ('The product has no ingredient list (required on the customer label).')::text); end if;
    if not exists (select 1 from public.new_product_manufacturer_map where product_id = b.product_id and manufacturer_id = v_uid) then
      v_block := array_append(v_block, ('This product is not assigned to your manufacturing account.')::text); end if;
    if pk.id is not null then
      for k, v in select * from jsonb_each(pk.jars) loop
        n := (v #>> '{}')::numeric;
        continue when n = 0;
        select (s ->> 'price')::numeric > 0 into ok from jsonb_array_elements(coalesce(prod.sizes, '[]'::jsonb)) s where (s ->> 'grams')::integer = k::integer limit 1;
        if ok is null then v_block := array_append(v_block, (format('The product has no %s g size defined. Add the %s g size and its price to the product before making it available.', k, k))::text);
        elsif not ok then v_block := array_append(v_block, (format('The %s g size has no valid price.', k))::text); end if;
      end loop;
    end if;
  end if;
  select * into mp from public.manufacturer_profiles where id = v_uid;
  if coalesce(btrim(mp.fssai_number), '') = '' then v_block := array_append(v_block, ('Your FSSAI licence number is missing from your manufacturer profile.')::text);
  elsif coalesce(btrim(mp.fssai_expiry_date), '') <> '' then
    begin exp := btrim(mp.fssai_expiry_date)::date; exception when others then exp := null; end;
    if exp is not null and exp < current_date then v_block := array_append(v_block, ('Your FSSAI licence expired on ' || exp || '.')::text); end if;
  end if;
  return jsonb_build_object('ready', coalesce(array_length(v_block, 1), 0) = 0, 'alreadyPublished', false, 'blockers', to_jsonb(v_block),
    'packedKg', pk.packed_kg, 'jars', pk.jars);
end $$;

-- ───────────── Make Available: the manufacturer's explicit final action ─────────────
create or replace function public.new_batch_publish(p_batch_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); b public.new_production_batches%rowtype; pk public.new_batch_packing%rowtype; prod public.customer_products%rowtype;
  v_chk jsonb; k text; v jsonb; n integer; g integer; lbl text; v_stock uuid; v_lines integer := 0; v_total integer := 0;
begin
  if v_uid is null then raise exception 'Please sign in.' using errcode = '28000'; end if;
  if not public.is_approved_manufacturer() then raise exception 'Only approved manufacturers can make stock available.' using errcode = '42501'; end if;
  select * into b from public.new_production_batches where id = p_batch_id for update;     -- serialises double-taps / retries
  if not found or b.manufacturer_user_id <> v_uid then raise exception 'Batch not found.' using errcode = 'P0002'; end if;
  v_chk := public.new_batch_publish_check(p_batch_id);
  if (v_chk ->> 'alreadyPublished')::boolean then raise exception 'This batch has already been made available to customers.' using errcode = 'P0001'; end if;
  if not (v_chk ->> 'ready')::boolean then
    raise exception 'Cannot make available: %', (select string_agg(x, ' · ') from jsonb_array_elements_text(v_chk -> 'blockers') x) using errcode = 'P0001';
  end if;
  select * into pk from public.new_batch_packing where batch_id = b.id;
  select * into prod from public.customer_products where id = b.product_id;
  for k, v in select * from jsonb_each(pk.jars) loop
    n := (v #>> '{}')::numeric::integer; g := k::integer;
    continue when n = 0;
    select s ->> 'label' into lbl from jsonb_array_elements(prod.sizes) s where (s ->> 'grams')::integer = g limit 1;
    insert into public.new_finished_batch_stock (batch_id, batch_code, manufacturer_user_id, product_id, size_label, grams, jars_total, jars_remaining, manufactured_on, expiry_date)
    values (b.id, b.batch_code, v_uid, b.product_id, lbl, g, n, n, b.production_date, b.production_date + b.shelf_life_days) returning id into v_stock;
    perform public.new_fs_adjust_inventory(v_uid, b.product_id, lbl, n, 'RESTOCK');
    insert into public.new_batch_publications (batch_id, manufacturer_user_id, product_id, size_label, grams, jars, finished_stock_id, published_by)
    values (b.id, v_uid, b.product_id, lbl, g, n, v_stock, v_uid);
    v_lines := v_lines + 1; v_total := v_total + n;
  end loop;
  perform public.new_recompute_product_availability(b.product_id);
  return jsonb_build_object('batchId', b.id, 'batchCode', b.batch_code, 'productId', b.product_id, 'sizesPublished', v_lines, 'jarsPublished', v_total, 'publishedAt', now());
end $$;

revoke all on function public.new_pack_compute_kg(jsonb), public.new_qc_inspect(uuid, text, integer, integer, integer, integer, numeric, text),
  public.new_batch_packing_save(uuid, numeric, jsonb), public.new_batch_publish_check(uuid), public.new_batch_publish(uuid) from public, anon;
grant execute on function public.new_pack_compute_kg(jsonb), public.new_qc_inspect(uuid, text, integer, integer, integer, integer, numeric, text),
  public.new_batch_packing_save(uuid, numeric, jsonb), public.new_batch_publish_check(uuid), public.new_batch_publish(uuid) to authenticated;

-- Realtime for the manufacturer's own finished-goods / packing screens (RLS keeps rows owner-only)
do $$ declare t text; begin
  foreach t in array array['new_finished_batch_stock','new_batch_packing','new_batch_publications'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- (applied as new_mfg10b3_grants) tables are readable by the owner through RLS; writes only through the RPCs above
revoke all on public.new_batch_packing, public.new_batch_packing_history, public.new_batch_publications from public, anon;
grant select on public.new_batch_packing, public.new_batch_packing_history, public.new_batch_publications to authenticated;
