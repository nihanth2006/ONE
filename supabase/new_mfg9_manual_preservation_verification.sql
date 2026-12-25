-- PicklePro · Manual preservation verification (new_mfg9)
--
-- Business rule: preservation is completed ONLY when the manufacturer enters the ACTUAL preservation duration (days) and
-- temperature (°C) and confirms completion. The calendar never decides: no current-date comparison, no automatic completion,
-- no scheduled job. The verification timestamp is audit history only.
--
-- Separate values (never conflated):
--   * actual_duration_days / actual_temperature_c  = what the manufacturer recorded for THIS batch (new_batch_preservation)
--   * new_production_batches.maturation_days       = the RECIPE-recommended maturation copied at production start (0 for a batch without a recipe)
--   * new_production_batches.shelf_life_days       = the VALIDATED shelf life copied from the verified recipe (null when none exists)
--
-- This migration also retires the calendar-based automation added in new_mfg8 (daily sweep + completion-on-observation), renames
-- the completed status to COMPLETED, and gives a batch that was started without a recipe a proper way to be linked to the
-- manufacturer's verified recipe (shelf life is then taken from that recipe, never typed in or defaulted).

-- 1. Structured verification fields -------------------------------------------------------------------------------------
alter table public.new_batch_preservation
  add column if not exists actual_duration_days integer,
  add column if not exists actual_temperature_c numeric,
  add column if not exists verified_at timestamptz;

-- 2. Retire the calendar automation -----------------------------------------------------------------------------------
do $$ begin
  if exists (select 1 from cron.job where jobname = 'new-preservation-autocomplete') then
    perform cron.unschedule('new-preservation-autocomplete');
  end if;
end $$;

-- 3. Status MATURATION_COMPLETE -> COMPLETED, with the manufacturer's own recorded values -------------------------------
alter table public.new_batch_preservation disable trigger new_bp_guard_trg;
alter table public.new_batch_preservation drop constraint if exists new_batch_preservation_check;
alter table public.new_batch_preservation drop constraint if exists new_batch_preservation_status_check;

-- Existing completed rows: copy the duration and temperature the manufacturer already recorded (observation text such as
-- "15 days" and its temperature) into the structured fields. Nothing is invented: a row that cannot be derived makes the
-- constraint below fail and this migration roll back.
update public.new_batch_preservation p set
  status = 'COMPLETED',
  actual_duration_days = coalesce(p.actual_duration_days, (
    select (substring(o.observation from '^\s*([0-9]+)\s*days?\s*$'))::integer
      from public.new_batch_preservation_observations o
     where o.batch_id = p.batch_id and o.observation ~* '^\s*[0-9]+\s*days?\s*$'
     order by o.created_at desc limit 1)),
  actual_temperature_c = coalesce(p.actual_temperature_c, (
    select o.temperature_c from public.new_batch_preservation_observations o
     where o.batch_id = p.batch_id and o.temperature_c is not null
     order by o.created_at desc limit 1)),
  verified_at = coalesce(p.verified_at, (
    select a.created_at from public.new_batch_preservation_audit a
     where a.batch_id = p.batch_id and a.event = 'COMPLETED' order by a.created_at desc limit 1), p.updated_at)
where p.status = 'MATURATION_COMPLETE';

insert into public.new_batch_preservation_audit (batch_id, event, actor_user_id, detail)
select p.batch_id, 'MIGRATED', p.completed_by,
       jsonb_build_object('note', 'Status renamed to COMPLETED; duration and temperature copied from the manufacturer''s own recorded observation',
                          'durationDays', p.actual_duration_days, 'temperatureC', p.actual_temperature_c)
  from public.new_batch_preservation p
 where p.status = 'COMPLETED' and not exists (select 1 from public.new_batch_preservation_audit a where a.batch_id = p.batch_id and a.event = 'MIGRATED');

alter table public.new_batch_preservation
  add constraint new_batch_preservation_status_check check (status in ('PRESERVING', 'COMPLETED')),
  add constraint new_batch_preservation_check check (
    (status = 'PRESERVING' and completed_on is null and completed_by is null and verified_at is null
       and actual_duration_days is null and actual_temperature_c is null)
    or
    (status = 'COMPLETED' and completed_on is not null and completed_by is not null and verified_at is not null
       and actual_duration_days is not null and actual_duration_days between 1 and 3650
       and actual_temperature_c is not null and actual_temperature_c between -30 and 90));  -- explicit NOT NULL: a CHECK passes on NULL

alter table public.new_batch_preservation enable trigger new_bp_guard_trg;

create or replace function public.new_bp_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'Preservation records cannot be deleted.' using errcode = '42501';
  end if;
  if old.status = 'COMPLETED' then
    raise exception 'A completed preservation record cannot be changed.' using errcode = '42501';
  end if;
  if new.batch_id is distinct from old.batch_id
     or new.manufacturer_user_id is distinct from old.manufacturer_user_id
     or new.product_id is distinct from old.product_id
     or new.recipe_id is distinct from old.recipe_id
     or new.recipe_snapshot_id is distinct from old.recipe_snapshot_id
     or new.requirements is distinct from old.requirements then
    raise exception 'Linked recipe, batch and captured requirements are fixed once the record is created.' using errcode = '42501';
  end if;
  if new.preservation_start_date is distinct from old.preservation_start_date and new.status <> 'COMPLETED' then
    raise exception 'The preservation start date is recorded when preservation is verified.' using errcode = '42501';
  end if;
  new.updated_at := now();
  return new;
end; $$;

-- 4. Manual verification (the only way preservation is completed) ------------------------------------------------------
create or replace function public.new_preservation_verify_complete(
  p_batch_id uuid, p_duration_days integer, p_temperature_c numeric, p_start_date date default null, p_notes text default '')
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid(); p public.new_batch_preservation%rowtype; b public.new_production_batches%rowtype;
  v_start date; v_at timestamptz := now(); v_next text;
begin
  if v_uid is null then raise exception 'AUTH_REQUIRED' using errcode = '28000'; end if;
  select * into p from public.new_batch_preservation where batch_id = p_batch_id for update;
  if not found or p.manufacturer_user_id <> v_uid or not public.is_approved_manufacturer() then
    raise exception 'Batch not found.' using errcode = 'P0002';
  end if;
  if p.status <> 'PRESERVING' then raise exception 'Preservation for this batch is already COMPLETED.' using errcode = 'P0001'; end if;
  select * into b from public.new_production_batches where id = p.batch_id for update;
  if b.status = 'IN_PRODUCTION' then
    raise exception 'Record the production output before verifying preservation.' using errcode = 'P0001';
  end if;
  if b.status not in ('MATURING', 'QC_PENDING', 'NEEDS_REVIEW') then
    raise exception 'Batch is %; preservation cannot be verified in this state.', b.status using errcode = 'P0001';
  end if;
  if p_duration_days is null or p_duration_days < 1 or p_duration_days > 3650 then
    raise exception 'Enter the actual preservation duration in whole days (1 or more).' using errcode = '22023';
  end if;
  if p_temperature_c is null or p_temperature_c < -30 or p_temperature_c > 90 then
    raise exception 'Enter the actual preservation temperature in °C (between -30 and 90).' using errcode = '22023';
  end if;
  v_start := coalesce(p_start_date, p.preservation_start_date);
  if v_start < b.production_date then
    raise exception 'The preservation start date cannot be before the production date (%).', b.production_date using errcode = '22023';
  end if;
  update public.new_batch_preservation set
    status = 'COMPLETED', preservation_start_date = v_start, actual_duration_days = p_duration_days, actual_temperature_c = p_temperature_c,
    verified_at = v_at, completed_on = v_at::date, completed_by = v_uid,
    completion_notes = nullif(left(btrim(coalesce(p_notes, '')), 500), '')
   where batch_id = p.batch_id;
  v_next := b.status;
  if b.status = 'MATURING' then
    update public.new_production_batches set status = 'QC_PENDING', updated_at = now() where id = b.id;
    v_next := 'QC_PENDING';
  end if;
  insert into public.new_batch_preservation_audit (batch_id, event, actor_user_id, detail)
  values (p.batch_id, 'COMPLETED', v_uid, jsonb_build_object('source', 'manual_verification', 'durationDays', p_duration_days,
          'temperatureC', p_temperature_c, 'startDate', v_start));
  return jsonb_build_object('batchId', p.batch_id, 'status', 'COMPLETED', 'durationDays', p_duration_days, 'temperatureC', p_temperature_c,
                            'startDate', v_start, 'verifiedAt', v_at, 'verifiedBy', v_uid, 'batchStatus', v_next);
end; $$;
revoke all on function public.new_preservation_verify_complete(uuid, integer, numeric, date, text) from public, anon;
grant execute on function public.new_preservation_verify_complete(uuid, integer, numeric, date, text) to authenticated;

-- The old sign-off RPC took no duration/temperature: it can no longer complete anything.
create or replace function public.new_preservation_complete(p_batch_id uuid, p_notes text default ''::text)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  raise exception 'Enter the actual preservation duration (days) and temperature (°C) to verify and complete preservation.' using errcode = '22023';
end; $$;

-- Observations are an optional inspection log: they never complete anything and are not date-checked against today.
create or replace function public.new_preservation_add_observation(
  p_batch_id uuid, p_observation text, p_observed_on date default current_date, p_temperature_c numeric default null,
  p_humidity_pct numeric default null, p_ph numeric default null, p_container_ok boolean default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); p public.new_batch_preservation%rowtype; b public.new_production_batches%rowtype; v_id uuid;
begin
  if v_uid is null then raise exception 'AUTH_REQUIRED' using errcode = '28000'; end if;
  select * into p from public.new_batch_preservation where batch_id = p_batch_id for update;
  if not found or p.manufacturer_user_id <> v_uid or not public.is_approved_manufacturer() then raise exception 'Batch not found.' using errcode = 'P0002'; end if;
  if p.status <> 'PRESERVING' then raise exception 'This preservation record is already COMPLETED.' using errcode = 'P0001'; end if;
  select * into b from public.new_production_batches where id = p.batch_id;
  if b.status not in ('MATURING','QC_PENDING','NEEDS_REVIEW') then raise exception 'Batch is %; observations apply while it is maturing or awaiting QC.', b.status using errcode = 'P0001'; end if;
  if p_observed_on is null then raise exception 'Enter the observation date.' using errcode = '22023'; end if;
  if p_observed_on < p.preservation_start_date then raise exception 'Observation date cannot precede the preservation start date.' using errcode = '22023'; end if;
  insert into public.new_batch_preservation_observations (batch_id, observed_on, observer_user_id, observation, temperature_c, humidity_pct, ph_value, container_ok)
  values (p.batch_id, p_observed_on, v_uid, left(btrim(coalesce(p_observation, '')), 1000), p_temperature_c, p_humidity_pct, p_ph, p_container_ok) returning id into v_id;
  insert into public.new_batch_preservation_audit (batch_id, event, actor_user_id, detail) values (p.batch_id, 'OBSERVATION', v_uid, jsonb_build_object('observationId', v_id));
  return v_id;
end; $$;

drop function if exists public.new_preservation_try_complete(uuid, uuid, text);
drop function if exists public.new_preservation_autocomplete_due();

-- Repair path for a batch whose preservation is verified but which is still MATURING; no calendar check.
create or replace function public.new_batch_ready_for_qc(p_batch_id uuid)
returns public.new_production_batches language plpgsql security definer set search_path = '' as $$
declare b public.new_production_batches%rowtype; p public.new_batch_preservation%rowtype;
begin
  select * into b from public.new_production_batches where id = p_batch_id for update;
  if not found or b.manufacturer_user_id <> auth.uid() then raise exception 'Batch not found.' using errcode = 'P0002'; end if;
  if b.status <> 'MATURING' then raise exception 'Batch is %, not maturing.', b.status using errcode = 'P0001'; end if;
  select * into p from public.new_batch_preservation where batch_id = b.id;
  if not found or p.status <> 'COMPLETED' then
    raise exception 'Verify preservation (actual duration and temperature) before quality control.' using errcode = 'P0001';
  end if;
  update public.new_production_batches set status = 'QC_PENDING', updated_at = now() where id = b.id returning * into b;
  return b;
end; $$;

create or replace function public.new_fs_release_gate()
returns trigger language plpgsql security definer set search_path = '' as $$
declare p public.new_batch_preservation%rowtype;
begin
  select * into p from public.new_batch_preservation where batch_id = new.batch_id;
  if not found or p.status <> 'COMPLETED' or p.actual_duration_days is null or p.actual_temperature_c is null then
    raise exception 'Finished stock cannot be released: preservation has not been manually verified (actual duration and temperature) for this batch.' using errcode = 'P0001';
  end if;
  return new;
end; $$;

-- 5. Quality control: no calendar gate; preservation must be manually COMPLETED; shelf life must exist and says why not ---------
create or replace function public.new_qc_inspect(p_batch_id uuid, p_result text, p_taste integer, p_aroma integer, p_texture integer,
  p_color integer, p_ph numeric, p_notes text, p_jar_counts jsonb default null::jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid(); v_info record; b public.new_production_batches%rowtype; v_new text; v_kg numeric := 0;
  v_sizes jsonb; k text; v_jars integer; v_grams integer; v_qc uuid; v_count integer := 0; v_finished numeric; v_pres text;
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
      raise exception 'Preservation must be manually verified (actual duration and temperature) before finished stock can be released.' using errcode = 'P0001';
    end if;
    if b.produced_kg is null or b.produced_kg <= 0 then
      raise exception 'Record the total produced quantity before approving.' using errcode = '22023';
    end if;
    if b.shelf_life_days is null then
      if b.recipe_id is null then
        raise exception 'No validated shelf life: this batch has no verified recipe. Link it to your verified recipe (Recipe & Ingredient Validation) before releasing finished stock.' using errcode = '22023';
      end if;
      raise exception 'No validated shelf life: the recipe linked to this batch has no validated shelf life. Validate it in Recipe Review & Validation first.' using errcode = '22023';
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
end; $$;

-- 6. A batch started without a recipe is linked to the manufacturer's VERIFIED recipe (shelf life comes from it, never typed) -
create or replace function public.new_batch_link_verified_recipe(p_batch_id uuid, p_confirmation text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); b public.new_production_batches%rowtype; r public.new_recipes%rowtype; v_snap uuid;
begin
  if v_uid is null then raise exception 'Please sign in.' using errcode = '28000'; end if;
  if not public.is_approved_manufacturer() then raise exception 'Only approved manufacturers can link a recipe.' using errcode = '42501'; end if;
  select * into b from public.new_production_batches where id = p_batch_id for update;
  if not found or b.manufacturer_user_id <> v_uid then raise exception 'Batch not found.' using errcode = 'P0002'; end if;
  if b.recipe_id is not null then raise exception 'This batch is already linked to a recipe.' using errcode = 'P0001'; end if;
  if b.status in ('QC_APPROVED', 'QC_REJECTED') then raise exception 'Batch is %; its recipe can no longer be linked.', b.status using errcode = 'P0001'; end if;
  if length(btrim(coalesce(p_confirmation, ''))) < 10 then
    raise exception 'Confirm in writing (at least 10 characters) that this batch was produced to the verified recipe.' using errcode = '22023';
  end if;
  select * into r from public.new_recipes where manufacturer_user_id = v_uid and product_id = b.product_id and status = 'APPROVED' order by revision desc limit 1;
  if not found then
    raise exception 'No verified recipe exists for this product yet. Select a lab-verified recipe from the recipe library first.' using errcode = 'P0001';
  end if;
  if r.shelf_life_status <> 'VALIDATED' or coalesce(r.shelf_life_days, 0) < 1 then
    raise exception 'The verified recipe has no validated shelf life.' using errcode = 'P0001';
  end if;
  select id into v_snap from public.new_recipe_snapshots where recipe_id = r.id order by created_at desc limit 1;
  if v_snap is null then raise exception 'The verified recipe has no stored snapshot. Select the verified recipe again.' using errcode = 'P0001'; end if;
  update public.new_production_batches set recipe_id = r.id, recipe_snapshot_id = v_snap, shelf_life_days = r.shelf_life_days, updated_at = now() where id = b.id;
  insert into public.new_batch_preservation_audit (batch_id, event, actor_user_id, detail)
  values (b.id, 'RECIPE_LINKED', v_uid, jsonb_build_object('recipeId', r.id, 'recipeSnapshotId', v_snap, 'shelfLifeDays', r.shelf_life_days,
          'confirmation', left(btrim(p_confirmation), 300)));
  return jsonb_build_object('batchId', b.id, 'recipeId', r.id, 'recipeSnapshotId', v_snap, 'shelfLifeDays', r.shelf_life_days);
end; $$;
revoke all on function public.new_batch_link_verified_recipe(uuid, text) from public, anon;
grant execute on function public.new_batch_link_verified_recipe(uuid, text) to authenticated;

-- 7. Dashboard: no calendar-based "ready" count; new count of QC batches that cannot be released for lack of a validated shelf life;
--    analytics use the renamed status. Both are patched from their live definitions so nothing else changes.
do $$
declare d text; n text;
begin
  d := pg_get_functiondef('public.new_manufacturer_dashboard()'::regprocedure);
  n := replace(d, ' and status = ''MATURING'' and eligible_date <= current_date)', ' and status = ''MATURING'')');
  if n = d then raise exception 'dashboard patch 1 did not apply'; end if;
  d := n;
  n := replace(d, '''finishedStockRecords'',', '''batchesWithoutShelfLife'', (select count(*) from public.new_production_batches where manufacturer_user_id = v_uid and status in (''QC_PENDING'',''NEEDS_REVIEW'') and shelf_life_days is null),' || chr(10) || '''finishedStockRecords'',');
  if n = d then raise exception 'dashboard patch 2 did not apply'; end if;
  execute n;

  d := pg_get_functiondef('public.new_manufacturer_sales_analytics'::regproc);
  n := replace(d, 'MATURATION_COMPLETE', 'COMPLETED');
  if n = d then raise exception 'analytics patch did not apply'; end if;
  execute n;
end $$;
