-- new_mfg15_01: the manufacturer's ingredient checkbox confirmation is the ONLY authority to start production.
--   * Recorded stock quantity never blocks a batch (no "insufficient / short / expired" refusal in the database any more).
--   * Every recipe ingredient must be confirmed by the manufacturer (confirmation completeness, not stock sufficiency).
--   * Inventory stays truthful: only stock that is actually recorded (ACTIVE, unexpired, unreserved) is consumed, FIFO. Balances never go negative.
--     Whatever the manufacturer physically used beyond the records is stored separately (new_batch_manual_confirmations.unrecorded_qty)
--     for later reconciliation. No stock is created or increased.
--   * Every confirmed ingredient is recorded per batch in new_batch_ingredient_confirmations.

create table if not exists public.new_batch_ingredient_confirmations (
  id uuid primary key default gen_random_uuid(),
  batch_id uuid not null references public.new_production_batches(id),
  manufacturer_user_id uuid not null references auth.users(id),
  material_key text not null,
  material_name text not null,
  unit text not null default 'kg',
  required_qty numeric not null,
  recorded_consumed_qty numeric not null default 0 check (recorded_consumed_qty >= 0),
  unrecorded_qty numeric not null default 0 check (unrecorded_qty >= 0),
  confirmed_at timestamptz not null default now(),
  unique (batch_id, material_key)
);
alter table public.new_batch_ingredient_confirmations enable row level security;
drop policy if exists new_batch_ingredient_confirmations_read on public.new_batch_ingredient_confirmations;
create policy new_batch_ingredient_confirmations_read on public.new_batch_ingredient_confirmations for select to authenticated
  using (manufacturer_user_id = (select auth.uid()) or public.is_admin());
revoke all on public.new_batch_ingredient_confirmations from anon, public;
grant select on public.new_batch_ingredient_confirmations to authenticated;

-- Start from a draft batch. p_confirmed_keys = the material keys the manufacturer ticked.
create or replace function public.new_start_production_from_draft(p_draft_id uuid, p_planned_kg numeric, p_confirmed_keys text[] default '{}'::text[], p_storage_location text default ''::text, p_notes text default ''::text)
 returns jsonb language plpgsql security definer set search_path to '' as $function$
declare
  v_uid uuid := auth.uid(); v_info record; d public.new_production_drafts%rowtype; r public.new_recipes%rowtype; v_snap uuid;
  v_b public.new_production_batches%rowtype; ing record; lot record; v_need numeric; v_take numeric; v_unconfirmed text[] := '{}';
  v_conf jsonb := '[]'::jsonb; v_ens jsonb; v_keys text[]; v_mat integer; v_consumed numeric; v_required numeric;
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

  -- The manufacturer's confirmation is the authority. Every ingredient must be confirmed; recorded stock is NOT consulted here.
  select coalesce(array_agg(lower(btrim(x))), '{}') into v_keys from unnest(coalesce(p_confirmed_keys, '{}')) x;
  for ing in select * from public.new_recipe_ingredients where recipe_id = r.id order by material_key loop
    if not (lower(btrim(ing.material_key)) = any (v_keys)) then v_unconfirmed := v_unconfirmed || ing.material_name; end if;
  end loop;
  if cardinality(v_unconfirmed) > 0 then
    raise exception 'Please confirm the ingredient(s): %.', array_to_string(v_unconfirmed, ', ') using errcode = 'P0001';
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

  -- Consume only what the records support (FIFO, ACTIVE, unexpired, unreserved). The rest is physical use the records do not show.
  for ing in select * from public.new_recipe_ingredients where recipe_id = r.id order by material_key loop
    v_required := round(ing.quantity_per_kg * p_planned_kg, 3); v_need := v_required; v_consumed := 0;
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
    insert into public.new_batch_ingredient_confirmations (batch_id, manufacturer_user_id, material_key, material_name, unit, required_qty, recorded_consumed_qty, unrecorded_qty)
    values (v_b.id, v_uid, ing.material_key, ing.material_name, coalesce(ing.unit, 'kg'), v_required, v_consumed, greatest(v_need, 0));
    if v_need > 0 then
      insert into public.new_batch_manual_confirmations (batch_id, manufacturer_user_id, material_key, material_name, unit, required_qty, recorded_consumed_qty, unrecorded_qty)
      values (v_b.id, v_uid, ing.material_key, ing.material_name, coalesce(ing.unit, 'kg'), v_required, v_consumed, v_need);
      v_conf := v_conf || jsonb_build_object('materialKey', ing.material_key, 'materialName', ing.material_name, 'unit', coalesce(ing.unit, 'kg'),
        'requiredQty', v_required, 'recordedConsumedQty', v_consumed, 'unrecordedQty', v_need);
    end if;
  end loop;
  update public.new_production_drafts set status = 'STARTED', batch_id = v_b.id, planned_kg = p_planned_kg, started_at = now(), manual_confirmations = v_conf, recipe_id = r.id, updated_at = now() where id = d.id;
  return jsonb_build_object('batchId', v_b.id, 'batchCode', v_b.batch_code, 'status', v_b.status, 'recipeId', r.id, 'recipeSnapshotId', v_snap,
    'manualConfirmations', v_conf, 'alreadyStarted', false);
end $function$;

-- Legacy direct start (older app builds): no longer refuses on stock. It consumes only recorded stock and keeps the remainder as unrecorded use.
create or replace function public.new_start_production(p_product_id text, p_planned_kg numeric, p_storage_location text default ''::text, p_notes text default ''::text, p_production_date date default current_date, p_recipe_id uuid default null::uuid)
 returns jsonb language plpgsql security definer set search_path to '' as $function$
declare
  v_uid uuid := auth.uid(); v_info record; r public.new_recipes%rowtype; v_snap uuid; v_b public.new_production_batches%rowtype;
  ing record; lot record; v_need numeric; v_take numeric; v_pname text; v_chk jsonb; v_required numeric; v_consumed numeric;
begin
  if v_uid is null then raise exception 'Please sign in.' using errcode = '28000'; end if;
  select * into v_info from public.new_mfg_manufacturer_info(v_uid);
  if not coalesce(v_info.approved, false) then raise exception 'Only approved manufacturers can produce.' using errcode = '42501'; end if;
  if p_planned_kg is null or p_planned_kg <= 0 then raise exception 'Planned output must be positive.' using errcode = '22023'; end if;
  if p_production_date is null or p_production_date > current_date then
    raise exception 'Production date cannot be in the future.' using errcode = '22023';
  end if;
  select name into v_pname from public.customer_products where id = p_product_id and is_active;
  if not found then raise exception 'Pickle product not found.' using errcode = 'P0002'; end if;

  perform pg_advisory_xact_lock(hashtextextended(v_uid::text || ':' || p_product_id, 0));

  if exists (select 1 from public.new_production_batches b
              where b.manufacturer_user_id = v_uid and b.product_id = p_product_id
                and b.planned_output_kg = p_planned_kg and b.production_date = p_production_date
                and b.created_at > now() - interval '2 minutes') then
    raise exception 'An identical batch was just started. Check Production before starting another.' using errcode = 'P0001';
  end if;

  v_chk := public.new_production_check(p_product_id, p_planned_kg, p_recipe_id);
  if not (v_chk ->> 'ok')::boolean then
    raise exception '%', (v_chk -> 'errors') ->> 0 using errcode = 'P0001';
  end if;

  select * into r from public.new_recipes where id = (v_chk ->> 'recipeId')::uuid;
  if r.status = 'APPROVED' then
    select id into v_snap from public.new_recipe_snapshots where recipe_id = r.id order by created_at desc limit 1;
  end if;
  if v_snap is null then
    insert into public.new_recipe_snapshots (recipe_id, manufacturer_user_id, product_id, snapshot)
    values (r.id, r.manufacturer_user_id, r.product_id, jsonb_build_object(
      'recipeId', r.id, 'revision', r.revision, 'productId', r.product_id, 'shelfLifeDays', r.shelf_life_days,
      'maturationDays', r.maturation_days, 'processNotes', r.process_notes, 'capturedAt', now(), 'source', 'MANUFACTURER_DIRECT',
      'recipeStatus', r.status,
      'ingredients', (select coalesce(jsonb_agg(jsonb_build_object('materialKey', i.material_key, 'materialName', i.material_name,
        'quantityPerKg', i.quantity_per_kg, 'unit', i.unit) order by i.material_key), '[]'::jsonb)
        from public.new_recipe_ingredients i where i.recipe_id = r.id)))
    returning id into v_snap;
  end if;

  insert into public.new_production_batches (
    manufacturer_user_id, product_id, product_name, recipe_id, recipe_snapshot_id, planned_output_kg,
    production_date, maturation_days, eligible_date, shelf_life_days, storage_location, notes, started_by)
  values (
    v_uid, p_product_id, coalesce(v_pname, p_product_id), r.id, v_snap, p_planned_kg,
    p_production_date, coalesce(r.maturation_days, 0), p_production_date + coalesce(r.maturation_days, 0), r.shelf_life_days,
    left(coalesce(p_storage_location, ''), 120), left(coalesce(p_notes, ''), 500), v_uid)
  returning * into v_b;

  for ing in select * from public.new_recipe_ingredients where recipe_id = r.id order by material_key loop
    v_required := round(ing.quantity_per_kg * p_planned_kg, 3); v_need := v_required; v_consumed := 0;
    for lot in select * from public.new_raw_material_lots
                where manufacturer_user_id = v_uid and material_key = ing.material_key and status = 'ACTIVE'
                  and on_hand_quantity - reserved_quantity > 0
                  and (expiry_date is null or expiry_date >= current_date)
                order by received_at, expiry_date nulls last, id for update loop
      exit when v_need <= 0;
      v_take := least(v_need, lot.on_hand_quantity - lot.reserved_quantity);
      perform public.new_raw_ledger_post(lot.id, 'RESERVED', v_take, 'batch', v_b.id::text, 'Reserved for ' || v_b.batch_code, v_uid);
      perform public.new_raw_ledger_post(lot.id, 'CONSUMED', v_take, 'batch', v_b.id::text, 'Consumed by ' || v_b.batch_code, v_uid, true);
      insert into public.new_batch_lot_consumption (batch_id, lot_id, material_key, quantity, unit_cost)
      values (v_b.id, lot.id, ing.material_key, v_take, lot.unit_cost);
      v_need := v_need - v_take; v_consumed := v_consumed + v_take;
    end loop;
    insert into public.new_batch_ingredient_confirmations (batch_id, manufacturer_user_id, material_key, material_name, unit, required_qty, recorded_consumed_qty, unrecorded_qty)
    values (v_b.id, v_uid, ing.material_key, ing.material_name, coalesce(ing.unit, 'kg'), v_required, v_consumed, greatest(v_need, 0));
    if v_need > 0 then
      insert into public.new_batch_manual_confirmations (batch_id, manufacturer_user_id, material_key, material_name, unit, required_qty, recorded_consumed_qty, unrecorded_qty)
      values (v_b.id, v_uid, ing.material_key, ing.material_name, coalesce(ing.unit, 'kg'), v_required, v_consumed, v_need);
    end if;
  end loop;

  return jsonb_build_object('batchId', v_b.id, 'batchCode', v_b.batch_code, 'status', v_b.status,
    'eligibleDate', v_b.eligible_date, 'recipeId', r.id, 'recipeSnapshotId', v_snap, 'shelfLifeDays', v_b.shelf_life_days);
end; $function$;
