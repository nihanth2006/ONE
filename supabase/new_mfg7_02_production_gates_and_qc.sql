-- PicklePro · Manufacturer 7-step redesign · Phases 6–8
-- Restores the production gates removed by new_start_production_direct_verify.sql and tightens QC.
--
--  * new_production_check   : returns ALL blocking problems (assignment, verified recipe, snapshot,
--                             minimum preservation period, ingredient shortages). Never returns ok=true
--                             without a verified recipe.
--  * new_start_production  : refuses unless new_production_check is ok; always stores recipe + snapshot;
--                             consumes raw-material lots FIFO in the same transaction (any failure rolls back
--                             the batch AND the consumption); blocks an accidental duplicate batch.
--  * new_complete_production: wastage can not exceed produced.
--  * new_batch_ready_for_qc : requires the preservation sign-off (observation + completion), not only the date.
--  * new_qc_inspect         : approval requires completed preservation; jars filled can not exceed
--                             FINISHED quantity = produced - wasted.
--  * unique (batch, size) on finished stock to make a double release impossible at table level.
-- No data is deleted. Existing batches keep their history.

create or replace function public.new_production_check(p_product_id text, p_planned_kg numeric)
returns jsonb
language plpgsql
stable
security definer
set search_path to ''
as $function$
declare
  v_uid uuid := auth.uid();
  v_info record;
  r public.new_recipes%rowtype;
  ing record;
  v_avail numeric;
  v_need numeric;
  v_lines jsonb := '[]'::jsonb;
  v_errors jsonb := '[]'::jsonb;
  v_snap uuid;
  v_assigned boolean;
  v_pname text;
begin
  if v_uid is null then raise exception 'Please sign in.' using errcode = '28000'; end if;
  select * into v_info from public.new_mfg_manufacturer_info_i(v_uid);
  if not coalesce(v_info.approved, false) then
    raise exception 'Only approved manufacturers can produce.' using errcode = '42501';
  end if;
  if p_planned_kg is null or p_planned_kg <= 0 then
    raise exception 'Planned output must be positive.' using errcode = '22023';
  end if;

  select name into v_pname from public.customer_products where id = p_product_id and is_active;
  if not found then raise exception 'Pickle product not found.' using errcode = 'P0002'; end if;

  select exists (select 1 from public.new_product_manufacturer_map m
                  where m.product_id = p_product_id and m.manufacturer_id = v_uid) into v_assigned;
  if not v_assigned then
    v_errors := v_errors || to_jsonb('This pickle is not assigned to your manufacturing unit. Ask the administrator to assign it.'::text);
  end if;

  select * into r from public.new_recipes
   where manufacturer_user_id = v_uid and product_id = p_product_id and status = 'APPROVED';
  if not found then
    v_errors := v_errors || to_jsonb('There is no verified recipe for this pickle. Submit the recipe for approval first.'::text);
    return jsonb_build_object('ok', false, 'errors', v_errors, 'requirements', v_lines,
      'recipeId', null, 'recipeRevision', null, 'maturationDays', null, 'shelfLifeDays', null, 'assigned', v_assigned);
  end if;

  select id into v_snap from public.new_recipe_snapshots where recipe_id = r.id order by created_at desc limit 1;
  if v_snap is null then
    v_errors := v_errors || to_jsonb('The verified recipe has no approval snapshot. Ask the administrator to re-approve it.'::text);
  end if;
  if coalesce(r.maturation_days, 0) < 1 then
    v_errors := v_errors || to_jsonb('The verified recipe has no minimum preservation period (maturation days).'::text);
  end if;
  if coalesce(r.shelf_life_days, 0) < 1 then
    v_errors := v_errors || to_jsonb('The verified recipe has no validated shelf life.'::text);
  end if;
  if not exists (select 1 from public.new_recipe_ingredients where recipe_id = r.id) then
    v_errors := v_errors || to_jsonb('The verified recipe has no ingredients.'::text);
  end if;

  for ing in select * from public.new_recipe_ingredients where recipe_id = r.id order by material_key loop
    v_need := round(ing.quantity_per_kg * p_planned_kg, 3);
    select coalesce(sum(l.on_hand_quantity - l.reserved_quantity), 0) into v_avail
      from public.new_raw_material_lots l
     where l.manufacturer_user_id = v_uid
       and l.material_key = ing.material_key
       and l.status = 'ACTIVE'
       and (l.expiry_date is null or l.expiry_date >= current_date);
    v_lines := v_lines || jsonb_build_object(
      'materialKey', ing.material_key,
      'materialName', ing.material_name,
      'unit', ing.unit,
      'required', v_need,
      'available', v_avail,
      'shortfall', greatest(v_need - v_avail, 0),
      'status', case when v_avail >= v_need then 'AVAILABLE' else 'INSUFFICIENT' end
    );
    if v_avail < v_need then
      v_errors := v_errors || to_jsonb('Insufficient ' || ing.material_name || ': need ' || v_need || ' ' || ing.unit || ', usable ' || v_avail || ' ' || ing.unit || '.');
    end if;
  end loop;

  return jsonb_build_object(
    'ok', jsonb_array_length(v_errors) = 0,
    'errors', v_errors,
    'requirements', v_lines,
    'recipeId', r.id,
    'recipeRevision', r.revision,
    'maturationDays', r.maturation_days,
    'shelfLifeDays', r.shelf_life_days,
    'assigned', v_assigned
  );
end; $function$;

create or replace function public.new_start_production(
  p_product_id text, p_planned_kg numeric, p_storage_location text default ''::text,
  p_notes text default ''::text, p_production_date date default current_date)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_uid uuid := auth.uid();
  v_info record;
  r public.new_recipes%rowtype;
  v_snap uuid;
  v_b public.new_production_batches%rowtype;
  ing record;
  lot record;
  v_need numeric;
  v_take numeric;
  v_pname text;
  v_chk jsonb;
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

  -- Serialise concurrent starts for the same manufacturer + product (double tap / two devices).
  perform pg_advisory_xact_lock(hashtextextended(v_uid::text || ':' || p_product_id, 0));

  if exists (select 1 from public.new_production_batches b
              where b.manufacturer_user_id = v_uid and b.product_id = p_product_id
                and b.planned_output_kg = p_planned_kg and b.production_date = p_production_date
                and b.created_at > now() - interval '2 minutes') then
    raise exception 'An identical batch was just started. Check Production before starting another.' using errcode = 'P0001';
  end if;

  v_chk := public.new_production_check(p_product_id, p_planned_kg);
  if not (v_chk ->> 'ok')::boolean then
    raise exception '%', (v_chk -> 'errors') ->> 0 using errcode = 'P0001';
  end if;

  select * into r from public.new_recipes where id = (v_chk ->> 'recipeId')::uuid;
  select id into v_snap from public.new_recipe_snapshots where recipe_id = r.id order by created_at desc limit 1;

  insert into public.new_production_batches (
    manufacturer_user_id, product_id, product_name, recipe_id, recipe_snapshot_id, planned_output_kg,
    production_date, maturation_days, eligible_date, shelf_life_days, storage_location, notes, started_by)
  values (
    v_uid, p_product_id, coalesce(v_pname, p_product_id), r.id, v_snap, p_planned_kg,
    p_production_date, r.maturation_days, p_production_date + r.maturation_days, r.shelf_life_days,
    left(coalesce(p_storage_location, ''), 120), left(coalesce(p_notes, ''), 500), v_uid)
  returning * into v_b;

  for ing in select * from public.new_recipe_ingredients where recipe_id = r.id order by material_key loop
    v_need := round(ing.quantity_per_kg * p_planned_kg, 3);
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
      v_need := v_need - v_take;
    end loop;
    if v_need > 0 then raise exception 'Insufficient % to start production.', ing.material_name using errcode = 'P0001'; end if;
  end loop;

  return jsonb_build_object('batchId', v_b.id, 'batchCode', v_b.batch_code, 'status', v_b.status,
    'eligibleDate', v_b.eligible_date, 'recipeId', r.id, 'recipeSnapshotId', v_snap);
end; $function$;

create or replace function public.new_complete_production(p_batch_id uuid, p_produced_kg numeric, p_wastage_kg numeric default 0)
returns public.new_production_batches
language plpgsql
security definer
set search_path to ''
as $function$
declare b public.new_production_batches%rowtype;
begin
select * into b from public.new_production_batches where id = p_batch_id for update;
if not found or b.manufacturer_user_id <> auth.uid() then raise exception 'Batch not found.' using errcode = 'P0002'; end if;
if b.status <> 'IN_PRODUCTION' then raise exception 'Batch is already %.', b.status using errcode = 'P0001'; end if;
if p_produced_kg is null or p_produced_kg <= 0 then raise exception 'Enter the actual produced quantity.' using errcode = '22023'; end if;
if coalesce(p_wastage_kg, 0) < 0 then raise exception 'Wastage cannot be negative.' using errcode = '22023'; end if;
if coalesce(p_wastage_kg, 0) > p_produced_kg then raise exception 'Wasted quantity cannot be more than the total produced quantity.' using errcode = '22023'; end if;
if p_produced_kg > b.planned_output_kg * 1.25 then raise exception 'Produced quantity is more than 125%% of the plan — check the entry.' using errcode = '22023'; end if;
update public.new_production_batches
set produced_kg = p_produced_kg, wastage_kg = coalesce(p_wastage_kg, 0), updated_at = now(),
status = case when maturation_days > 0 then 'MATURING' else 'QC_PENDING' end
where id = b.id returning * into b;
return b;
end; $function$;

create or replace function public.new_batch_ready_for_qc(p_batch_id uuid)
returns public.new_production_batches
language plpgsql
security definer
set search_path to ''
as $function$
declare b public.new_production_batches%rowtype; p public.new_batch_preservation%rowtype;
begin
select * into b from public.new_production_batches where id = p_batch_id for update;
if not found or b.manufacturer_user_id <> auth.uid() then raise exception 'Batch not found.' using errcode = 'P0002'; end if;
if b.status <> 'MATURING' then raise exception 'Batch is %, not maturing.', b.status using errcode = 'P0001'; end if;
if current_date < b.eligible_date then raise exception 'Maturation is not complete until %.', b.eligible_date using errcode = 'P0001'; end if;
select * into p from public.new_batch_preservation where batch_id = b.id;
if not found or p.status <> 'MATURATION_COMPLETE' then
  raise exception 'Complete the preservation record (inspection observation and sign-off) before quality control.' using errcode = 'P0001';
end if;
update public.new_production_batches set status = 'QC_PENDING', updated_at = now() where id = b.id returning * into b;
return b;
end; $function$;

create or replace function public.new_qc_inspect(
  p_batch_id uuid, p_result text, p_taste integer, p_aroma integer, p_texture integer, p_color integer,
  p_ph numeric, p_notes text, p_jar_counts jsonb default null::jsonb)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_uid uuid := auth.uid(); v_info record; b public.new_production_batches%rowtype; v_new text; v_kg numeric := 0;
  v_sizes jsonb; k text; v_jars integer; v_grams integer; v_qc uuid; v_count integer := 0; v_finished numeric;
  v_pres text;
begin
  if v_uid is null then raise exception 'Please sign in.' using errcode = '28000'; end if;
  select * into v_info from public.new_mfg_manufacturer_info(v_uid);
  if not coalesce(v_info.approved, false) then raise exception 'Only approved manufacturers can inspect batches.' using errcode = '42501'; end if;
  select * into b from public.new_production_batches where id = p_batch_id for update;
  if not found or b.manufacturer_user_id <> v_uid then raise exception 'Batch not found.' using errcode = 'P0002'; end if;
  if b.status not in ('QC_PENDING','NEEDS_REVIEW') then raise exception 'Batch is %; QC applies only to matured batches awaiting inspection.', b.status using errcode = 'P0001'; end if;
  if current_date < b.eligible_date then raise exception 'Maturation is not complete until %.', b.eligible_date using errcode = 'P0001'; end if;
  if p_result not in ('APPROVED','REJECTED','NEEDS_REVIEW') then raise exception 'Result must be APPROVED, REJECTED or NEEDS_REVIEW.' using errcode = '22023'; end if;
  if p_result <> 'APPROVED' and length(coalesce(p_notes, '')) < 3 then raise exception 'Notes are required unless the batch is approved.' using errcode = '22023'; end if;
  if p_result = 'APPROVED' then
    select status into v_pres from public.new_batch_preservation where batch_id = b.id;
    if v_pres is distinct from 'MATURATION_COMPLETE' then
      raise exception 'Preservation must be completed and signed off before finished stock can be released.' using errcode = 'P0001';
    end if;
    if b.produced_kg is null or b.produced_kg <= 0 then
      raise exception 'Record the total produced quantity before approving.' using errcode = '22023';
    end if;
    if b.shelf_life_days is null then
      raise exception 'Set shelf life days on this batch before approving finished stock.' using errcode = '22023';
    end if;
    if p_taste is null or p_aroma is null or p_texture is null or p_color is null or p_ph is null then
      raise exception 'Taste, aroma, texture, colour and pH are required to approve.' using errcode = '22023';
    end if;
    if least(p_taste, p_aroma, p_texture, p_color) < 3 then raise exception 'A score below 3 cannot be approved — mark NEEDS_REVIEW or REJECTED.' using errcode = '22023'; end if;
    if jsonb_typeof(p_jar_counts) <> 'object' or p_jar_counts = '{}'::jsonb then raise exception 'Enter the jar counts per size.' using errcode = '22023'; end if;
    select sizes into v_sizes from public.customer_products where id = b.product_id;
    for k in select jsonb_object_keys(p_jar_counts) loop
      v_jars := (p_jar_counts ->> k)::integer;
      select (s ->> 'grams')::integer into v_grams from jsonb_array_elements(coalesce(v_sizes, '[]'::jsonb)) s where s ->> 'label' = k;
      if v_grams is null then raise exception 'Unknown size % for this product.', k using errcode = '22023'; end if;
      if v_jars is null or v_jars < 0 then raise exception 'Jar counts cannot be negative.' using errcode = '22023'; end if;
      v_kg := v_kg + v_jars * v_grams / 1000.0;
    end loop;
    if v_kg <= 0 then raise exception 'Enter at least one jar.' using errcode = '22023'; end if;
    v_finished := b.produced_kg - coalesce(b.wastage_kg, 0);
    if v_kg > v_finished then
      raise exception 'Jars filled (% kg) exceed the finished quantity (% kg = produced % kg - wasted % kg).',
        round(v_kg, 3), round(v_finished, 3), b.produced_kg, coalesce(b.wastage_kg, 0) using errcode = '23514';
    end if;
  end if;
  v_new := case p_result when 'APPROVED' then 'QC_APPROVED' when 'REJECTED' then 'QC_REJECTED' else 'NEEDS_REVIEW' end;
  insert into public.new_quality_inspections (batch_id, manufacturer_user_id, inspector_user_id, result, taste_score, aroma_score, texture_score,
    color_score, ph_value, notes, jar_counts)
  values (b.id, v_uid, v_uid, p_result, p_taste, p_aroma, p_texture, p_color, p_ph, left(coalesce(p_notes, ''), 1000), p_jar_counts) returning id into v_qc;
  update public.new_production_batches set status = v_new, updated_at = now() where id = b.id;
  if p_result = 'APPROVED' then
    for k in select jsonb_object_keys(p_jar_counts) loop
      v_jars := (p_jar_counts ->> k)::integer;
      continue when v_jars = 0;
      select (s ->> 'grams')::integer into v_grams from jsonb_array_elements(v_sizes) s where s ->> 'label' = k;
      insert into public.new_finished_batch_stock (batch_id, batch_code, manufacturer_user_id, product_id, size_label, grams, jars_total, jars_remaining,
        manufactured_on, expiry_date)
      values (b.id, b.batch_code, v_uid, b.product_id, k, v_grams, v_jars, v_jars, b.production_date, b.production_date + b.shelf_life_days);
      perform public.new_fs_adjust_inventory(v_uid, b.product_id, k, v_jars, 'RESTOCK');
      v_count := v_count + 1;
    end loop;
  end if;
  return jsonb_build_object('inspectionId', v_qc, 'batchStatus', v_new, 'stockLines', v_count,
    'finishedKg', case when p_result = 'APPROVED' then round(v_kg, 3) else null end);
end; $function$;

-- A batch can release a given jar size only once.
create unique index if not exists new_finished_batch_stock_batch_size_uq
  on public.new_finished_batch_stock (batch_id, size_label);

-- Same execution privileges as before: signed-in users only (each RPC checks the caller itself).
revoke all on function public.new_production_check(text, numeric) from public, anon;
revoke all on function public.new_start_production(text, numeric, text, text, date) from public, anon;
revoke all on function public.new_complete_production(uuid, numeric, numeric) from public, anon;
revoke all on function public.new_batch_ready_for_qc(uuid) from public, anon;
revoke all on function public.new_qc_inspect(uuid, text, integer, integer, integer, integer, numeric, text, jsonb) from public, anon;
grant execute on function public.new_production_check(text, numeric) to authenticated;
grant execute on function public.new_start_production(text, numeric, text, text, date) to authenticated;
grant execute on function public.new_complete_production(uuid, numeric, numeric) to authenticated;
grant execute on function public.new_batch_ready_for_qc(uuid) to authenticated;
grant execute on function public.new_qc_inspect(uuid, text, integer, integer, integer, integer, numeric, text, jsonb) to authenticated;
