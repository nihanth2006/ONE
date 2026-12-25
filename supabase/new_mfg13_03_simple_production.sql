-- new_mfg13_03_simple_production: draft batch id at pickle selection, manual physical-stock confirmation, simple preservation,
-- quantity confirmation (replaces the quality rating gate) and publish without shelf-life/score requirements.

-- 1. Draft batches: the batch id exists from the moment a pickle is selected. Cancelled drafts are kept (codes are never reused).
create table if not exists public.new_production_drafts (
  id uuid primary key default gen_random_uuid(),
  batch_code text not null unique default ('PB-' || to_char(now(), 'YYMMDD') || '-' || lpad(nextval('public.new_production_batch_seq')::text, 4, '0')),
  manufacturer_user_id uuid not null references auth.users(id),
  product_id text not null references public.customer_products(id),
  product_name text not null default '',
  recipe_id uuid references public.new_recipes(id),
  planned_kg numeric check (planned_kg is null or planned_kg > 0),
  status text not null default 'DRAFT' check (status in ('DRAFT', 'STARTED', 'CANCELLED')),
  manual_confirmations jsonb not null default '[]'::jsonb,
  batch_id uuid references public.new_production_batches(id),
  cancel_reason text,
  cancelled_at timestamptz,
  started_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists new_production_drafts_one_open on public.new_production_drafts (manufacturer_user_id, product_id) where status = 'DRAFT';
alter table public.new_production_drafts enable row level security;
drop policy if exists new_production_drafts_read on public.new_production_drafts;
create policy new_production_drafts_read on public.new_production_drafts for select to authenticated using (manufacturer_user_id = (select auth.uid()));
revoke all on public.new_production_drafts from anon, public;
grant select on public.new_production_drafts to authenticated;

-- Physical stock the manufacturer confirmed but that is not in the digital inventory. Recorded only; stock is never invented.
create table if not exists public.new_batch_manual_confirmations (
  id uuid primary key default gen_random_uuid(),
  batch_id uuid not null references public.new_production_batches(id),
  manufacturer_user_id uuid not null references auth.users(id),
  material_key text not null,
  material_name text not null,
  unit text not null default 'kg',
  required_qty numeric not null,
  recorded_consumed_qty numeric not null default 0,
  unrecorded_qty numeric not null,
  note text not null default 'Manufacturer confirmed physical availability. No stock record was created.',
  confirmed_at timestamptz not null default now()
);
alter table public.new_batch_manual_confirmations enable row level security;
drop policy if exists new_batch_manual_confirmations_read on public.new_batch_manual_confirmations;
create policy new_batch_manual_confirmations_read on public.new_batch_manual_confirmations for select to authenticated using (manufacturer_user_id = (select auth.uid()) or public.is_admin());
revoke all on public.new_batch_manual_confirmations from anon, public;
grant select on public.new_batch_manual_confirmations to authenticated;

-- 2. Availability check. Missing recipe data or ingredients are errors; a stock shortfall is NOT an error: it is returned per ingredient so the
--    manufacturer can confirm physical availability. Library recipes are used directly when the manufacturer has no recipe of their own yet.
create or replace function public.new_production_check(p_product_id text, p_planned_kg numeric, p_recipe_id uuid default null)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare
  v_uid uuid := auth.uid(); v_info record; r public.new_recipes%rowtype; t public.new_recipe_templates%rowtype;
  v_ings jsonb; ing jsonb; v_avail numeric; v_need numeric; v_lines jsonb := '[]'::jsonb; v_errors jsonb := '[]'::jsonb;
  v_src text; v_short int := 0; v_mat int; v_shelf int; v_rid uuid; v_rev int; v_rstatus text; v_key text;
begin
  if v_uid is null then raise exception 'Please sign in.' using errcode = '28000'; end if;
  select * into v_info from public.new_mfg_manufacturer_info_i(v_uid);
  if not coalesce(v_info.approved, false) then raise exception 'Only approved manufacturers can produce.' using errcode = '42501'; end if;
  if p_planned_kg is null or p_planned_kg <= 0 then raise exception 'Planned output must be positive.' using errcode = '22023'; end if;
  if not exists (select 1 from public.customer_products where id = p_product_id and is_active) then raise exception 'Pickle product not found.' using errcode = 'P0002'; end if;
  if p_recipe_id is not null then
    select * into r from public.new_recipes where id = p_recipe_id and manufacturer_user_id = v_uid and product_id = p_product_id and status <> 'ARCHIVED';
  else
    select * into r from public.new_recipes where manufacturer_user_id = v_uid and product_id = p_product_id and status <> 'ARCHIVED'
       and exists (select 1 from public.new_recipe_ingredients i where i.recipe_id = new_recipes.id) order by revision desc, updated_at desc limit 1;
  end if;
  if found then
    v_src := 'OWN'; v_rid := r.id; v_rev := r.revision; v_rstatus := r.status; v_mat := r.maturation_days; v_shelf := r.shelf_life_days;
    select coalesce(jsonb_agg(jsonb_build_object('k', material_key, 'n', material_name, 'q', quantity_per_kg, 'u', unit) order by material_key), '[]'::jsonb)
      into v_ings from public.new_recipe_ingredients where recipe_id = r.id;
  else
    select * into t from public.new_recipe_templates where product_id = p_product_id and status <> 'RETIRED'
       and exists (select 1 from public.new_recipe_template_ingredients i where i.template_id = new_recipe_templates.id)
     order by (status = 'VERIFIED') desc, version desc limit 1;
    if not found then
      return jsonb_build_object('ok', false, 'errors', jsonb_build_array('No recipe data exists for this pickle yet. Create a recipe for it first.'),
        'warnings', '[]'::jsonb, 'requirements', '[]'::jsonb, 'shortages', 0, 'recipeId', null, 'recipeSource', 'NONE');
    end if;
    v_src := 'LIBRARY'; v_mat := t.maturation_days; v_shelf := t.shelf_life_days;
    select coalesce(jsonb_agg(jsonb_build_object('k', material_key, 'n', material_name, 'q', quantity_per_kg, 'u', unit) order by material_key), '[]'::jsonb)
      into v_ings from public.new_recipe_template_ingredients where template_id = t.id;
  end if;
  if jsonb_array_length(v_ings) = 0 then v_errors := v_errors || to_jsonb('The recipe has no ingredients. Add the ingredients and quantities first.'::text); end if;
  for ing in select * from jsonb_array_elements(v_ings) loop
    v_key := ing ->> 'k';
    v_need := round((ing ->> 'q')::numeric * p_planned_kg, 3);
    select coalesce(sum(l.on_hand_quantity - l.reserved_quantity), 0) into v_avail from public.new_raw_material_lots l
     where l.manufacturer_user_id = v_uid and l.material_key = v_key and l.status = 'ACTIVE' and (l.expiry_date is null or l.expiry_date >= current_date);
    if v_avail < v_need then v_short := v_short + 1; end if;
    v_lines := v_lines || jsonb_build_object('materialKey', v_key, 'materialName', ing ->> 'n', 'unit', ing ->> 'u',
      'required', v_need, 'available', v_avail, 'shortfall', greatest(v_need - v_avail, 0),
      'status', case when v_avail >= v_need then 'AVAILABLE' else 'INSUFFICIENT' end);
  end loop;
  return jsonb_build_object('ok', jsonb_array_length(v_errors) = 0, 'errors', v_errors, 'warnings', '[]'::jsonb, 'requirements', v_lines,
    'shortages', v_short, 'recipeId', v_rid, 'recipeSource', v_src, 'recipeRevision', v_rev, 'recipeStatus', v_rstatus,
    'templateId', t.id, 'maturationDays', v_mat, 'shelfLifeDays', v_shelf);
end $$;

-- the older one-shot start (still used by the Edge Function) must also cope with a recipe that has no maturation days
do $$
declare d text;
begin
  select pg_get_functiondef('public.new_start_production(text, numeric, text, text, date, uuid)'::regprocedure) into d;
  d := replace(d, 'p_production_date, r.maturation_days, p_production_date + r.maturation_days', 'p_production_date, coalesce(r.maturation_days, 0), p_production_date + coalesce(r.maturation_days, 0)');
  execute d;
end $$;

-- 3. Draft batch lifecycle
create or replace function public.new_batch_draft_open(p_product_id text)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare v_uid uuid := auth.uid(); v_info record; d public.new_production_drafts%rowtype; v_name text; v_ens jsonb; v_rid uuid; v_resumed boolean := false;
begin
  if v_uid is null then raise exception 'Please sign in.' using errcode = '28000'; end if;
  select * into v_info from public.new_mfg_manufacturer_info_i(v_uid);
  if not coalesce(v_info.approved, false) then raise exception 'Only approved manufacturers can produce.' using errcode = '42501'; end if;
  select name into v_name from public.customer_products where id = p_product_id and is_active;
  if not found then raise exception 'Pickle product not found.' using errcode = 'P0002'; end if;
  perform pg_advisory_xact_lock(hashtextextended(v_uid::text || ':draft:' || p_product_id, 0));
  v_ens := public.new_recipe_ensure_for_product(p_product_id);
  v_rid := nullif(v_ens ->> 'recipeId', '')::uuid;
  select * into d from public.new_production_drafts where manufacturer_user_id = v_uid and product_id = p_product_id and status = 'DRAFT';
  if found then
    v_resumed := true;
    if d.recipe_id is null or not exists (select 1 from public.new_recipes where id = d.recipe_id and status <> 'ARCHIVED') then
      update public.new_production_drafts set recipe_id = v_rid, updated_at = now() where id = d.id returning * into d;
    end if;
  else
    insert into public.new_production_drafts (manufacturer_user_id, product_id, product_name, recipe_id) values (v_uid, p_product_id, v_name, v_rid) returning * into d;
  end if;
  return jsonb_build_object('draftId', d.id, 'batchCode', d.batch_code, 'status', d.status, 'productId', d.product_id, 'productName', d.product_name,
    'plannedKg', d.planned_kg, 'recipeId', d.recipe_id, 'recipeSource', v_ens ->> 'source', 'createdAt', d.created_at, 'resumed', v_resumed);
end $$;

create or replace function public.new_batch_draft_set_plan(p_draft_id uuid, p_planned_kg numeric, p_recipe_id uuid default null)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare v_uid uuid := auth.uid(); d public.new_production_drafts%rowtype;
begin
  if v_uid is null then raise exception 'Please sign in.' using errcode = '28000'; end if;
  select * into d from public.new_production_drafts where id = p_draft_id and manufacturer_user_id = v_uid for update;
  if not found then raise exception 'Draft batch not found.' using errcode = 'P0002'; end if;
  if d.status <> 'DRAFT' then raise exception 'This batch is already %.', lower(d.status) using errcode = 'P0001'; end if;
  if p_planned_kg is not null and p_planned_kg <= 0 then raise exception 'Planned output must be positive.' using errcode = '22023'; end if;
  if p_recipe_id is not null and not exists (select 1 from public.new_recipes where id = p_recipe_id and manufacturer_user_id = v_uid and product_id = d.product_id and status <> 'ARCHIVED') then
    raise exception 'That recipe does not belong to this pickle.' using errcode = '22023';
  end if;
  update public.new_production_drafts set planned_kg = p_planned_kg, recipe_id = coalesce(p_recipe_id, recipe_id), updated_at = now() where id = d.id returning * into d;
  return jsonb_build_object('draftId', d.id, 'batchCode', d.batch_code, 'plannedKg', d.planned_kg, 'recipeId', d.recipe_id);
end $$;

create or replace function public.new_batch_draft_cancel(p_draft_id uuid, p_reason text default '')
returns jsonb language plpgsql security definer set search_path to '' as $$
declare v_uid uuid := auth.uid(); d public.new_production_drafts%rowtype;
begin
  if v_uid is null then raise exception 'Please sign in.' using errcode = '28000'; end if;
  select * into d from public.new_production_drafts where id = p_draft_id and manufacturer_user_id = v_uid for update;
  if not found then raise exception 'Draft batch not found.' using errcode = 'P0002'; end if;
  if d.status = 'STARTED' then raise exception 'Production for % has already started and cannot be cancelled here.', d.batch_code using errcode = 'P0001'; end if;
  if d.status = 'DRAFT' then
    update public.new_production_drafts set status = 'CANCELLED', cancelled_at = now(), cancel_reason = left(coalesce(nullif(btrim(p_reason), ''), 'Cancelled by manufacturer'), 300), updated_at = now() where id = d.id returning * into d;
  end if;
  return jsonb_build_object('draftId', d.id, 'batchCode', d.batch_code, 'status', d.status);
end $$;

-- 4. Start production from a draft. Recorded stock is consumed oldest-first; any shortfall the manufacturer physically confirmed is recorded
--    as a manual confirmation and does NOT change digital stock.
create or replace function public.new_start_production_from_draft(p_draft_id uuid, p_planned_kg numeric, p_confirmed_keys text[] default '{}', p_storage_location text default '', p_notes text default '')
returns jsonb language plpgsql security definer set search_path to '' as $$
declare
  v_uid uuid := auth.uid(); v_info record; d public.new_production_drafts%rowtype; r public.new_recipes%rowtype; v_snap uuid;
  v_b public.new_production_batches%rowtype; ing record; lot record; v_need numeric; v_take numeric; v_avail numeric; v_missing text[] := '{}';
  v_conf jsonb := '[]'::jsonb; v_ens jsonb; v_keys text[]; v_mat integer; v_consumed numeric;
begin
  if v_uid is null then raise exception 'Please sign in.' using errcode = '28000'; end if;
  select * into v_info from public.new_mfg_manufacturer_info_i(v_uid);
  if not coalesce(v_info.approved, false) then raise exception 'Only approved manufacturers can produce.' using errcode = '42501'; end if;
  select * into d from public.new_production_drafts where id = p_draft_id and manufacturer_user_id = v_uid for update;
  if not found then raise exception 'Draft batch not found.' using errcode = 'P0002'; end if;
  if d.status = 'STARTED' then
    select * into v_b from public.new_production_batches where id = d.batch_id;
    return jsonb_build_object('batchId', v_b.id, 'batchCode', v_b.batch_code, 'status', v_b.status, 'alreadyStarted', true);
  end if;
  if d.status = 'CANCELLED' then raise exception 'This draft batch was cancelled. Select the pickle again to get a new batch ID.' using errcode = 'P0001'; end if;
  if p_planned_kg is null or p_planned_kg <= 0 then raise exception 'Enter how much pickle you want to produce.' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended(v_uid::text || ':' || d.product_id, 0));
  select * into r from public.new_recipes where id = d.recipe_id and manufacturer_user_id = v_uid and status <> 'ARCHIVED';
  if not found then
    v_ens := public.new_recipe_ensure_for_product(d.product_id);
    select * into r from public.new_recipes where id = nullif(v_ens ->> 'recipeId', '')::uuid;
    if not found then raise exception 'No recipe data exists for this pickle yet. Create a recipe for it first.' using errcode = 'P0001'; end if;
  end if;
  if not exists (select 1 from public.new_recipe_ingredients where recipe_id = r.id) then
    raise exception 'The recipe has no ingredients. Add the ingredients and quantities first.' using errcode = 'P0001';
  end if;
  select coalesce(array_agg(lower(btrim(x))), '{}') into v_keys from unnest(coalesce(p_confirmed_keys, '{}')) x;
  for ing in select * from public.new_recipe_ingredients where recipe_id = r.id order by material_key loop
    v_need := round(ing.quantity_per_kg * p_planned_kg, 3);
    select coalesce(sum(l.on_hand_quantity - l.reserved_quantity), 0) into v_avail from public.new_raw_material_lots l
     where l.manufacturer_user_id = v_uid and l.material_key = ing.material_key and l.status = 'ACTIVE' and (l.expiry_date is null or l.expiry_date >= current_date);
    if v_avail < v_need and not (lower(ing.material_key) = any (v_keys)) then v_missing := v_missing || ing.material_name; end if;
  end loop;
  if cardinality(v_missing) > 0 then
    raise exception 'Please confirm that you have physically verified: %.', array_to_string(v_missing, ', ') using errcode = 'P0001';
  end if;

  if r.status = 'APPROVED' then select id into v_snap from public.new_recipe_snapshots where recipe_id = r.id order by created_at desc limit 1; end if;
  if v_snap is null then
    insert into public.new_recipe_snapshots (recipe_id, manufacturer_user_id, product_id, snapshot)
    values (r.id, r.manufacturer_user_id, r.product_id, jsonb_build_object(
      'recipeId', r.id, 'revision', r.revision, 'productId', r.product_id, 'shelfLifeDays', r.shelf_life_days,
      'maturationDays', r.maturation_days, 'processNotes', r.process_notes, 'capturedAt', now(), 'source', 'MANUFACTURER_DIRECT', 'recipeStatus', r.status,
      'ingredients', (select coalesce(jsonb_agg(jsonb_build_object('materialKey', i.material_key, 'materialName', i.material_name,
        'quantityPerKg', i.quantity_per_kg, 'unit', i.unit) order by i.material_key), '[]'::jsonb) from public.new_recipe_ingredients i where i.recipe_id = r.id)))
    returning id into v_snap;
  end if;
  v_mat := coalesce(r.maturation_days, 0);
  insert into public.new_production_batches (batch_code, manufacturer_user_id, product_id, product_name, recipe_id, recipe_snapshot_id, planned_output_kg,
    production_date, maturation_days, eligible_date, shelf_life_days, storage_location, notes, started_by)
  values (d.batch_code, v_uid, d.product_id, d.product_name, r.id, v_snap, p_planned_kg, current_date, v_mat, current_date + v_mat, r.shelf_life_days,
    left(coalesce(p_storage_location, ''), 120), left(coalesce(p_notes, ''), 500), v_uid)
  returning * into v_b;

  for ing in select * from public.new_recipe_ingredients where recipe_id = r.id order by material_key loop
    v_need := round(ing.quantity_per_kg * p_planned_kg, 3); v_consumed := 0;
    for lot in select * from public.new_raw_material_lots
                where manufacturer_user_id = v_uid and material_key = ing.material_key and status = 'ACTIVE' and on_hand_quantity - reserved_quantity > 0
                  and (expiry_date is null or expiry_date >= current_date)
                order by received_at, expiry_date nulls last, id for update loop
      exit when v_need <= 0;
      v_take := least(v_need, lot.on_hand_quantity - lot.reserved_quantity);
      perform public.new_raw_ledger_post(lot.id, 'RESERVED', v_take, 'batch', v_b.id::text, 'Reserved for ' || v_b.batch_code, v_uid);
      perform public.new_raw_ledger_post(lot.id, 'CONSUMED', v_take, 'batch', v_b.id::text, 'Consumed by ' || v_b.batch_code, v_uid, true);
      insert into public.new_batch_lot_consumption (batch_id, lot_id, material_key, quantity, unit_cost) values (v_b.id, lot.id, ing.material_key, v_take, lot.unit_cost);
      v_need := v_need - v_take; v_consumed := v_consumed + v_take;
    end loop;
    if v_need > 0 then
      insert into public.new_batch_manual_confirmations (batch_id, manufacturer_user_id, material_key, material_name, unit, required_qty, recorded_consumed_qty, unrecorded_qty)
      values (v_b.id, v_uid, ing.material_key, ing.material_name, coalesce(ing.unit, 'kg'), round(ing.quantity_per_kg * p_planned_kg, 3), v_consumed, v_need);
      v_conf := v_conf || jsonb_build_object('materialKey', ing.material_key, 'materialName', ing.material_name, 'unit', coalesce(ing.unit, 'kg'),
        'requiredQty', round(ing.quantity_per_kg * p_planned_kg, 3), 'recordedConsumedQty', v_consumed, 'unrecordedQty', v_need);
    end if;
  end loop;
  update public.new_production_drafts set status = 'STARTED', batch_id = v_b.id, planned_kg = p_planned_kg, started_at = now(), manual_confirmations = v_conf, recipe_id = r.id, updated_at = now() where id = d.id;
  return jsonb_build_object('batchId', v_b.id, 'batchCode', v_b.batch_code, 'status', v_b.status, 'recipeId', r.id, 'recipeSnapshotId', v_snap,
    'manualConfirmations', v_conf, 'alreadyStarted', false);
end $$;

-- 5. Preservation: only dates and one manual confirmation. Duration and temperature stay optional (kept for older records).
alter table public.new_batch_preservation add column if not exists expected_completion_date date;
alter table public.new_batch_preservation drop constraint if exists new_batch_preservation_check;
alter table public.new_batch_preservation add constraint new_batch_preservation_check check (
  (status = 'PRESERVING' and completed_on is null and completed_by is null and verified_at is null and actual_duration_days is null and actual_temperature_c is null)
  or (status = 'COMPLETED' and completed_on is not null and completed_by is not null and verified_at is not null
      and (actual_duration_days is null or actual_duration_days between 0 and 3650)
      and (actual_temperature_c is null or actual_temperature_c between -30 and 90)));

create or replace function public.new_bp_guard() returns trigger language plpgsql set search_path to '' as $$
begin
  if tg_op = 'DELETE' then raise exception 'Preservation records cannot be deleted.' using errcode = '42501'; end if;
  if old.status = 'COMPLETED' then raise exception 'A completed preservation record cannot be changed.' using errcode = '42501'; end if;
  if new.batch_id is distinct from old.batch_id or new.manufacturer_user_id is distinct from old.manufacturer_user_id or new.product_id is distinct from old.product_id
     or new.recipe_id is distinct from old.recipe_id or new.recipe_snapshot_id is distinct from old.recipe_snapshot_id or new.requirements is distinct from old.requirements then
    raise exception 'Linked recipe, batch and captured requirements are fixed once the record is created.' using errcode = '42501';
  end if;
  new.updated_at := now();
  return new;
end $$;

create or replace function public.new_preservation_save_dates(p_batch_id uuid, p_start date, p_expected date default null)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare v_uid uuid := auth.uid(); p public.new_batch_preservation%rowtype;
begin
  if v_uid is null then raise exception 'Please sign in.' using errcode = '28000'; end if;
  select * into p from public.new_batch_preservation where batch_id = p_batch_id for update;
  if not found or p.manufacturer_user_id <> v_uid or not public.is_approved_manufacturer() then raise exception 'Batch not found.' using errcode = 'P0002'; end if;
  if p.status <> 'PRESERVING' then raise exception 'Preservation for this batch is already completed.' using errcode = 'P0001'; end if;
  if p_start is null then raise exception 'Enter the preservation start date.' using errcode = '22023'; end if;
  if p_expected is not null and p_expected < p_start then raise exception 'The expected completion cannot be before the start date.' using errcode = '22023'; end if;
  update public.new_batch_preservation set preservation_start_date = p_start, expected_completion_date = p_expected where batch_id = p.batch_id;
  return jsonb_build_object('batchId', p.batch_id, 'startDate', p_start, 'expectedCompletion', p_expected);
end $$;

create or replace function public.new_preservation_confirm_simple(p_batch_id uuid, p_start date default null, p_expected date default null, p_completed date default null, p_notes text default '')
returns jsonb language plpgsql security definer set search_path to '' as $$
declare
  v_uid uuid := auth.uid(); p public.new_batch_preservation%rowtype; b public.new_production_batches%rowtype; v_start date; v_done date; v_next text;
begin
  if v_uid is null then raise exception 'Please sign in.' using errcode = '28000'; end if;
  select * into p from public.new_batch_preservation where batch_id = p_batch_id for update;
  if not found or p.manufacturer_user_id <> v_uid or not public.is_approved_manufacturer() then raise exception 'Batch not found.' using errcode = 'P0002'; end if;
  select * into b from public.new_production_batches where id = p.batch_id for update;
  if p.status = 'COMPLETED' then
    return jsonb_build_object('batchId', p.batch_id, 'status', 'COMPLETED', 'completedOn', p.completed_on, 'batchStatus', b.status, 'alreadyCompleted', true);
  end if;
  if b.status not in ('IN_PRODUCTION', 'MATURING', 'QC_PENDING', 'NEEDS_REVIEW') then
    raise exception 'Batch is %; preservation cannot be confirmed in this state.', b.status using errcode = 'P0001';
  end if;
  v_start := coalesce(p_start, p.preservation_start_date);
  v_done := coalesce(p_completed, current_date);
  if v_done > current_date then raise exception 'The completion date cannot be in the future.' using errcode = '22023'; end if;
  if v_done < v_start then raise exception 'The completion date cannot be before the start date.' using errcode = '22023'; end if;
  if p_expected is not null and p_expected < v_start then raise exception 'The expected completion cannot be before the start date.' using errcode = '22023'; end if;
  update public.new_batch_preservation set status = 'COMPLETED', preservation_start_date = v_start, expected_completion_date = coalesce(p_expected, expected_completion_date),
    completed_on = v_done, completed_by = v_uid, verified_at = now(), actual_duration_days = greatest(v_done - v_start, 0),
    completion_notes = nullif(left(btrim(coalesce(p_notes, '')), 500), '')
   where batch_id = p.batch_id;
  v_next := b.status;
  if b.status in ('IN_PRODUCTION', 'MATURING') then
    update public.new_production_batches set status = 'QC_PENDING', updated_at = now() where id = b.id;
    v_next := 'QC_PENDING';
  end if;
  insert into public.new_batch_preservation_audit (batch_id, event, actor_user_id, detail)
  values (p.batch_id, 'COMPLETED', v_uid, jsonb_build_object('source', 'manual_confirmation', 'startDate', v_start, 'completedOn', v_done));
  return jsonb_build_object('batchId', p.batch_id, 'status', 'COMPLETED', 'completedOn', v_done, 'batchStatus', v_next, 'alreadyCompleted', false);
end $$;

-- 6. Quantity confirmation replaces the quality rating gate. The actual finished weight is what packaging uses.
--    produced_kg stores finished + wastage so the existing packaging cap (produced - wastage) equals the finished quantity.
create or replace function public.new_batch_confirm_quantity(p_batch_id uuid, p_finished_kg numeric, p_wastage_kg numeric default 0)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare v_uid uuid := auth.uid(); b public.new_production_batches%rowtype; v_pres text; pk public.new_batch_packing%rowtype; v_w numeric := coalesce(p_wastage_kg, 0);
begin
  if v_uid is null then raise exception 'Please sign in.' using errcode = '28000'; end if;
  if not public.is_approved_manufacturer() then raise exception 'Only approved manufacturers can confirm production quantity.' using errcode = '42501'; end if;
  select * into b from public.new_production_batches where id = p_batch_id for update;
  if not found or b.manufacturer_user_id <> v_uid then raise exception 'Batch not found.' using errcode = 'P0002'; end if;
  if exists (select 1 from public.new_batch_publications where batch_id = b.id) then raise exception 'This batch has already been pushed to customer stock; its quantity is locked.' using errcode = 'P0001'; end if;
  if b.status not in ('QC_PENDING', 'NEEDS_REVIEW', 'QC_APPROVED') then
    raise exception 'Batch is %; confirm preservation first, then record the finished quantity.', b.status using errcode = 'P0001';
  end if;
  select status into v_pres from public.new_batch_preservation where batch_id = b.id;
  if v_pres is distinct from 'COMPLETED' then raise exception 'Confirm preservation and maturation as completed first.' using errcode = 'P0001'; end if;
  if p_finished_kg is null or p_finished_kg <= 0 then raise exception 'Enter how much finished pickle you actually produced.' using errcode = '22023'; end if;
  if p_finished_kg <> round(p_finished_kg, 3) or v_w <> round(v_w, 3) then raise exception 'Use at most 3 decimal places.' using errcode = '22023'; end if;
  if v_w < 0 then raise exception 'Wastage cannot be negative.' using errcode = '22023'; end if;
  if p_finished_kg > b.planned_output_kg * 1.25 then raise exception 'Finished quantity is more than 125 percent of the planned % kg. Please check the entry.', b.planned_output_kg using errcode = '22023'; end if;
  select * into pk from public.new_batch_packing where batch_id = b.id;
  if pk.batch_id is not null and pk.packed_kg > p_finished_kg then
    raise exception 'Packaging of % kg is already saved, which is more than % kg. Reduce the packaging first.', pk.packed_kg, p_finished_kg using errcode = 'P0001';
  end if;
  update public.new_production_batches set produced_kg = p_finished_kg + v_w, wastage_kg = v_w, status = 'QC_APPROVED', updated_at = now() where id = b.id returning * into b;
  if pk.batch_id is not null then
    update public.new_batch_packing set finished_kg = p_finished_kg, remaining_kg = p_finished_kg - packed_kg, updated_at = now() where batch_id = b.id;
  end if;
  insert into public.new_quality_inspections (batch_id, manufacturer_user_id, inspector_user_id, result, notes)
  values (b.id, v_uid, v_uid, 'APPROVED', 'Production quantity confirmed by the manufacturer (' || p_finished_kg || ' kg finished). No quality ratings recorded.');
  return jsonb_build_object('batchId', b.id, 'batchCode', b.batch_code, 'plannedKg', b.planned_output_kg, 'finishedKg', p_finished_kg,
    'differenceKg', round(b.planned_output_kg - p_finished_kg, 3), 'wastageKg', v_w, 'batchStatus', b.status);
end $$;

-- 7. Publishing: no shelf-life, preservation-parameter or quality-score requirements. A best-before period is asked for only at the push step.
drop function if exists public.new_batch_publish_check(uuid);
drop function if exists public.new_batch_publish(uuid);

create or replace function public.new_batch_publish_check(p_batch_id uuid, p_shelf_life_days integer default null)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare v_uid uuid := auth.uid(); b public.new_production_batches%rowtype; pres public.new_batch_preservation%rowtype; pk public.new_batch_packing%rowtype;
  prod public.customer_products%rowtype; mp public.manufacturer_profiles%rowtype; v_block text[] := '{}'; k text; v jsonb; n integer; ok boolean; exp date; v_needs boolean;
begin
  if v_uid is null then raise exception 'Please sign in.' using errcode = '28000'; end if;
  if not public.is_approved_manufacturer() then raise exception 'Only approved manufacturers can make stock available.' using errcode = '42501'; end if;
  select * into b from public.new_production_batches where id = p_batch_id;
  if not found or b.manufacturer_user_id <> v_uid then raise exception 'Batch not found.' using errcode = 'P0002'; end if;
  if exists (select 1 from public.new_batch_publications where batch_id = b.id) then
    return jsonb_build_object('ready', false, 'alreadyPublished', true, 'needsBestBefore', false, 'blockers', jsonb_build_array('This batch has already been pushed to customer stock.'));
  end if;
  if b.recipe_id is null or b.recipe_snapshot_id is null then v_block := array_append(v_block, 'The batch has no recipe on record.'); end if;
  v_needs := (b.shelf_life_days is null or b.shelf_life_days < 1);
  if v_needs and p_shelf_life_days is not null and (p_shelf_life_days < 1 or p_shelf_life_days > 1095) then
    v_block := array_append(v_block, 'The best-before period must be between 1 and 1095 days.');
  end if;
  select * into pres from public.new_batch_preservation where batch_id = b.id;
  if not found or pres.status <> 'COMPLETED' then v_block := array_append(v_block, 'Preservation and maturation has not been confirmed as completed.'); end if;
  if b.status = 'QC_REJECTED' then v_block := array_append(v_block, 'The batch was rejected in an earlier quality check.');
  elsif b.status <> 'QC_APPROVED' then v_block := array_append(v_block, 'Confirm the production quantity first.'); end if;
  if exists (select 1 from public.new_finished_batch_stock where batch_id = b.id and status = 'RECALLED') then v_block := array_append(v_block, 'This batch has been recalled.'); end if;
  select * into pk from public.new_batch_packing where batch_id = b.id;
  if not found then v_block := array_append(v_block, 'Packaging has not been confirmed for this batch.');
  elsif pk.packed_kg <= 0 or pk.packed_kg > pk.finished_kg then v_block := array_append(v_block, 'The packaging is invalid (packed quantity must be above zero and not exceed the finished quantity).'); end if;
  select * into prod from public.customer_products where id = b.product_id;
  if not found then v_block := array_append(v_block, 'The product is not in the customer catalogue.');
  else
    if not prod.is_active then v_block := array_append(v_block, 'The product is inactive in the customer catalogue.'); end if;
    if prod.ingredients is null or btrim(prod.ingredients::text) in ('', '[]', 'null') then v_block := array_append(v_block, 'The product has no ingredient list (required on the customer label).'); end if;
    if pk.batch_id is not null then
      for k, v in select * from jsonb_each(pk.jars) loop
        n := (v #>> '{}')::numeric;
        continue when n = 0;
        select (s ->> 'price')::numeric > 0 into ok from jsonb_array_elements(coalesce(prod.sizes, '[]'::jsonb)) s where (s ->> 'grams')::integer = k::integer limit 1;
        if ok is null then v_block := array_append(v_block, format('The product has no %s g size defined. Add the %s g size and its price to the product before pushing it.', k, k));
        elsif not ok then v_block := array_append(v_block, format('The %s g size has no valid price.', k)); end if;
      end loop;
    end if;
  end if;
  select * into mp from public.manufacturer_profiles where id = v_uid;
  if coalesce(btrim(mp.fssai_number), '') = '' then v_block := array_append(v_block, 'Your FSSAI licence number is missing from your manufacturer profile.');
  elsif coalesce(btrim(mp.fssai_expiry_date), '') <> '' then
    begin exp := btrim(mp.fssai_expiry_date)::date; exception when others then exp := null; end;
    if exp is not null and exp < current_date then v_block := array_append(v_block, 'Your FSSAI licence expired on ' || exp || '.'); end if;
  end if;
  return jsonb_build_object('ready', coalesce(array_length(v_block, 1), 0) = 0, 'alreadyPublished', false, 'blockers', to_jsonb(v_block),
    'needsBestBefore', v_needs, 'packedKg', pk.packed_kg, 'jars', pk.jars);
end $$;

create or replace function public.new_batch_publish(p_batch_id uuid, p_shelf_life_days integer default null)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare v_uid uuid := auth.uid(); b public.new_production_batches%rowtype; pk public.new_batch_packing%rowtype; prod public.customer_products%rowtype;
  v_chk jsonb; k text; v jsonb; n integer; g integer; lbl text; v_stock uuid; v_lines integer := 0; v_total integer := 0; v_shelf integer;
begin
  if v_uid is null then raise exception 'Please sign in.' using errcode = '28000'; end if;
  if not public.is_approved_manufacturer() then raise exception 'Only approved manufacturers can make stock available.' using errcode = '42501'; end if;
  select * into b from public.new_production_batches where id = p_batch_id for update;
  if not found or b.manufacturer_user_id <> v_uid then raise exception 'Batch not found.' using errcode = 'P0002'; end if;
  v_chk := public.new_batch_publish_check(p_batch_id, p_shelf_life_days);
  if (v_chk ->> 'alreadyPublished')::boolean then raise exception 'This batch has already been pushed to customer stock.' using errcode = 'P0001'; end if;
  if not (v_chk ->> 'ready')::boolean then
    raise exception 'Cannot push to customer stock: %', (select string_agg(x, ' · ') from jsonb_array_elements_text(v_chk -> 'blockers') x) using errcode = 'P0001';
  end if;
  v_shelf := b.shelf_life_days;
  if v_shelf is null or v_shelf < 1 then
    if p_shelf_life_days is null then raise exception 'Enter the best-before period (days) to print on the customer label.' using errcode = '22023'; end if;
    v_shelf := p_shelf_life_days;
    update public.new_production_batches set shelf_life_days = v_shelf, updated_at = now() where id = b.id;
    insert into public.new_batch_preservation_audit (batch_id, event, actor_user_id, detail)
    values (b.id, 'SHELF_LIFE_SET', v_uid, jsonb_build_object('days', v_shelf, 'basis', 'Entered by the manufacturer when pushing to customer stock'));
  end if;
  select * into pk from public.new_batch_packing where batch_id = b.id;
  select * into prod from public.customer_products where id = b.product_id;
  for k, v in select * from jsonb_each(pk.jars) loop
    n := (v #>> '{}')::numeric::integer; g := k::integer;
    continue when n = 0;
    select s ->> 'label' into lbl from jsonb_array_elements(prod.sizes) s where (s ->> 'grams')::integer = g limit 1;
    insert into public.new_finished_batch_stock (batch_id, batch_code, manufacturer_user_id, product_id, size_label, grams, jars_total, jars_remaining, manufactured_on, expiry_date)
    values (b.id, b.batch_code, v_uid, b.product_id, lbl, g, n, n, b.production_date, b.production_date + v_shelf) returning id into v_stock;
    perform public.new_fs_adjust_inventory(v_uid, b.product_id, lbl, n, 'RESTOCK');
    insert into public.new_batch_publications (batch_id, manufacturer_user_id, product_id, size_label, grams, jars, finished_stock_id, published_by)
    values (b.id, v_uid, b.product_id, lbl, g, n, v_stock, v_uid);
    v_lines := v_lines + 1; v_total := v_total + n;
  end loop;
  perform public.new_recompute_product_availability(b.product_id);
  return jsonb_build_object('batchId', b.id, 'batchCode', b.batch_code, 'productId', b.product_id, 'sizesPublished', v_lines, 'jarsPublished', v_total, 'publishedAt', now());
end $$;

do $$
declare d text;
begin
  select pg_get_functiondef('public.new_batch_packing_save(uuid, numeric, jsonb)'::regprocedure) into d;
  d := replace(d, 'packaging can be recorded only after quality is approved', 'packaging can be recorded only after the production quantity is confirmed');
  execute d;
end $$;

-- grants
revoke all on function public.new_production_check(text, numeric, uuid) from public, anon;
revoke all on function public.new_batch_draft_open(text) from public, anon;
revoke all on function public.new_batch_draft_set_plan(uuid, numeric, uuid) from public, anon;
revoke all on function public.new_batch_draft_cancel(uuid, text) from public, anon;
revoke all on function public.new_start_production_from_draft(uuid, numeric, text[], text, text) from public, anon;
revoke all on function public.new_preservation_save_dates(uuid, date, date) from public, anon;
revoke all on function public.new_preservation_confirm_simple(uuid, date, date, date, text) from public, anon;
revoke all on function public.new_batch_confirm_quantity(uuid, numeric, numeric) from public, anon;
revoke all on function public.new_batch_publish_check(uuid, integer) from public, anon;
revoke all on function public.new_batch_publish(uuid, integer) from public, anon;
grant execute on function public.new_production_check(text, numeric, uuid) to authenticated;
grant execute on function public.new_batch_draft_open(text) to authenticated;
grant execute on function public.new_batch_draft_set_plan(uuid, numeric, uuid) to authenticated;
grant execute on function public.new_batch_draft_cancel(uuid, text) to authenticated;
grant execute on function public.new_start_production_from_draft(uuid, numeric, text[], text, text) to authenticated;
grant execute on function public.new_preservation_save_dates(uuid, date, date) to authenticated;
grant execute on function public.new_preservation_confirm_simple(uuid, date, date, date, text) to authenticated;
grant execute on function public.new_batch_confirm_quantity(uuid, numeric, numeric) to authenticated;
grant execute on function public.new_batch_publish_check(uuid, integer) to authenticated;
grant execute on function public.new_batch_publish(uuid, integer) to authenticated;

-- 8. Finished-stock release gate (migration new_mfg13_03d): preservation must be COMPLETED; the old actual duration/temperature entries are no longer required.
create or replace function public.new_fs_release_gate() returns trigger language plpgsql security definer set search_path to '' as $$
declare p public.new_batch_preservation%rowtype;
begin
  select * into p from public.new_batch_preservation where batch_id = new.batch_id;
  if not found or p.status <> 'COMPLETED' then
    raise exception 'Finished stock cannot be released: preservation and maturation has not been confirmed as completed for this batch.' using errcode = 'P0001';
  end if;
  return new;
end $$;
