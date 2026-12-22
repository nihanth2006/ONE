-- new_mfg8_no_intermediate_approvals.sql
-- Removes unnecessary stage-to-stage approval gates from the supplier -> manufacturer workflow.
-- Kept (not approvals): auth, ownership, RLS, payment verification, product assignment, lab-validated
-- template data, ingredient stock validation, the final QC / finished-stock release check.
--
-- 1. Supplier "accept order for fulfilment" gate  -> automatic once the PO is CONFIRMED (payment verified / credit granted)
-- 2. Manual "complete maturation" sign-off         -> automatic once maturity date reached and an inspection is recorded
-- 3. Recipe submit + admin review queue            -> selecting a VERIFIED library template creates the approved recipe + snapshot
-- 4. Production-check message no longer asks for "approval"

-- ---------------------------------------------------------------- 1. PO auto-accept
create or replace function public.new_po_auto_accept()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.status = 'CONFIRMED' and new.supplier_confirmed_at is null then
    new.supplier_confirmed_at := now();
  end if;
  return new;
end; $$;

drop trigger if exists new_po_auto_accept_trg on public.new_purchase_orders;
create trigger new_po_auto_accept_trg before insert or update on public.new_purchase_orders
  for each row execute function public.new_po_auto_accept();

-- ---------------------------------------------------------------- 2. Maturation auto-complete
create or replace function public.new_preservation_try_complete(p_batch_id uuid, p_actor uuid, p_source text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare p public.new_batch_preservation%rowtype; b public.new_production_batches%rowtype; v_obs integer;
begin
  select * into p from public.new_batch_preservation where batch_id = p_batch_id for update;
  if not found or p.status <> 'PRESERVING' then return false; end if;
  select * into b from public.new_production_batches where id = p.batch_id for update;
  if b.status not in ('MATURING','QC_PENDING','NEEDS_REVIEW') or current_date < b.eligible_date then return false; end if;
  select count(*) into v_obs from public.new_batch_preservation_observations where batch_id = p.batch_id;
  if v_obs < 1 or p_actor is null then return false; end if;
  update public.new_batch_preservation set status = 'MATURATION_COMPLETE', completed_on = current_date, completed_by = p_actor,
         completion_notes = 'Completed automatically (' || p_source || ').' where batch_id = p.batch_id;
  if b.status = 'MATURING' then update public.new_production_batches set status = 'QC_PENDING', updated_at = now() where id = b.id; end if;
  insert into public.new_batch_preservation_audit (batch_id, event, actor_user_id, detail)
  values (p.batch_id, 'COMPLETED', p_actor, jsonb_build_object('observations', v_obs, 'source', p_source));
  return true;
end; $$;
revoke all on function public.new_preservation_try_complete(uuid, uuid, text) from public, anon, authenticated;

create or replace function public.new_preservation_add_observation(p_batch_id uuid, p_observation text, p_observed_on date default current_date,
  p_temperature_c numeric default null, p_humidity_pct numeric default null, p_ph numeric default null, p_container_ok boolean default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); p public.new_batch_preservation%rowtype; b public.new_production_batches%rowtype; v_id uuid;
begin
  if v_uid is null then raise exception 'AUTH_REQUIRED' using errcode = '28000'; end if;
  select * into p from public.new_batch_preservation where batch_id = p_batch_id for update;
  if not found or p.manufacturer_user_id <> v_uid or not public.is_approved_manufacturer() then raise exception 'Batch not found.' using errcode = 'P0002'; end if;
  if p.status <> 'PRESERVING' then raise exception 'This preservation record is already complete.' using errcode = 'P0001'; end if;
  select * into b from public.new_production_batches where id = p.batch_id;
  if b.status not in ('MATURING','QC_PENDING','NEEDS_REVIEW') then raise exception 'Batch is %; observations apply while it is maturing or awaiting QC.', b.status using errcode = 'P0001'; end if;
  if p_observed_on is null or p_observed_on > current_date then raise exception 'Observation date cannot be in the future.' using errcode = '22023'; end if;
  if p_observed_on < p.preservation_start_date then raise exception 'Observation date cannot precede the preservation start date.' using errcode = '22023'; end if;
  insert into public.new_batch_preservation_observations (batch_id, observed_on, observer_user_id, observation, temperature_c, humidity_pct, ph_value, container_ok)
  values (p.batch_id, p_observed_on, v_uid, left(btrim(coalesce(p_observation, '')), 1000), p_temperature_c, p_humidity_pct, p_ph, p_container_ok) returning id into v_id;
  insert into public.new_batch_preservation_audit (batch_id, event, actor_user_id, detail) values (p.batch_id, 'OBSERVATION', v_uid, jsonb_build_object('observationId', v_id));
  -- no separate sign-off: once the maturity date is reached and an inspection is on record, the batch moves to quality control
  perform public.new_preservation_try_complete(p.batch_id, v_uid, 'inspection recorded after maturity date');
  return v_id;
end; $$;

-- Daily sweep: batches whose maturity date has arrived and which already hold an inspection observation move on by themselves.
create or replace function public.new_preservation_autocomplete_due()
returns integer language plpgsql security definer set search_path = '' as $$
declare r record; n integer := 0;
begin
  for r in
    select p.batch_id, (select o.observer_user_id from public.new_batch_preservation_observations o
                         where o.batch_id = p.batch_id order by o.created_at desc limit 1) as actor
      from public.new_batch_preservation p join public.new_production_batches b on b.id = p.batch_id
     where p.status = 'PRESERVING' and b.eligible_date <= current_date
  loop
    if public.new_preservation_try_complete(r.batch_id, r.actor, 'maturity date reached') then n := n + 1; end if;
  end loop;
  return n;
end; $$;
revoke all on function public.new_preservation_autocomplete_due() from public, anon, authenticated;

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron')
     and not exists (select 1 from cron.job where jobname = 'new-preservation-autocomplete') then
    perform cron.schedule('new-preservation-autocomplete', '10 0 * * *', 'select public.new_preservation_autocomplete_due();');
  end if;
end $$;

-- ---------------------------------------------------------------- 3. Verified library recipe -> approved recipe (no review queue)
create or replace function public.new_recipe_use_verified_template(p_template_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); t public.new_recipe_templates%rowtype; r public.new_recipes%rowtype;
        v_id uuid; v_ev text; v_by text; v_snap uuid; v_existing uuid;
begin
  if v_uid is null then raise exception 'Please sign in.' using errcode = '28000'; end if;
  if not public.is_approved_manufacturer() then raise exception 'Only approved manufacturers can select recipes.' using errcode = '42501'; end if;
  select * into t from public.new_recipe_templates where id = p_template_id;
  if not found then raise exception 'Template not found.' using errcode = 'P0002'; end if;
  if t.status <> 'VERIFIED' or t.shelf_life_days is null or t.maturation_days is null then
    raise exception 'This library recipe is not verified yet (shelf life and maturation must be lab-validated).' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.new_product_manufacturer_map m where m.product_id = t.product_id and m.manufacturer_id = v_uid) then
    raise exception 'This pickle is not assigned to your manufacturing unit.' using errcode = '42501';
  end if;
  select v.evidence_reference, v.validated_by_name into v_ev, v_by from public.new_recipe_template_validations v
   where v.template_id = t.id order by v.entered_at desc limit 1;
  if length(btrim(coalesce(v_ev, ''))) < 10 then
    raise exception 'The library recipe has no lab-validation evidence on record.' using errcode = 'P0001';
  end if;
  -- already selected and still current -> idempotent
  select r2.id into v_existing from public.new_recipes r2 join public.new_recipe_details d on d.recipe_id = r2.id
   where r2.manufacturer_user_id = v_uid and r2.product_id = t.product_id and r2.status = 'APPROVED' and d.template_id = t.id
     and r2.shelf_life_days = t.shelf_life_days and r2.maturation_days = t.maturation_days limit 1;
  if v_existing is not null then return v_existing; end if;

  v_id := public.new_recipe_from_template(t.id, 'Selected verified library recipe');
  update public.new_recipes set evidence_reference = left('Lab validation by ' || coalesce(v_by, 'validator') || ': ' || btrim(v_ev), 1000),
         evidence_entered_by = v_uid, evidence_entered_at = now(), updated_at = now() where id = v_id;
  update public.new_recipes set status = 'ARCHIVED', updated_at = now()
   where manufacturer_user_id = v_uid and product_id = t.product_id and status = 'APPROVED' and id <> v_id;
  update public.new_recipes set status = 'APPROVED', submitted_at = now(), reviewed_at = now(), rejection_reason = null, updated_at = now() where id = v_id
  returning * into r;
  insert into public.new_recipe_snapshots (recipe_id, manufacturer_user_id, product_id, snapshot)
  values (r.id, r.manufacturer_user_id, r.product_id, jsonb_build_object(
    'recipeId', r.id, 'revision', r.revision, 'productId', r.product_id, 'shelfLifeDays', r.shelf_life_days,
    'maturationDays', r.maturation_days, 'processNotes', r.process_notes, 'approvedAt', now(), 'source', 'VERIFIED_TEMPLATE', 'templateId', t.id,
    'ingredients', (select coalesce(jsonb_agg(jsonb_build_object('materialKey', i.material_key, 'materialName', i.material_name,
      'quantityPerKg', i.quantity_per_kg, 'unit', i.unit) order by i.material_key), '[]'::jsonb)
      from public.new_recipe_ingredients i where i.recipe_id = r.id)))
  returning id into v_snap;
  return v_id;
end; $$;
revoke all on function public.new_recipe_use_verified_template(uuid) from public, anon;
grant execute on function public.new_recipe_use_verified_template(uuid) to authenticated;

-- ---------------------------------------------------------------- 4. Production check: wording only (logic unchanged)
create or replace function public.new_production_check(p_product_id text, p_planned_kg numeric)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid(); v_info record; r public.new_recipes%rowtype; ing record; v_avail numeric; v_need numeric;
  v_lines jsonb := '[]'::jsonb; v_errors jsonb := '[]'::jsonb; v_snap uuid; v_assigned boolean; v_pname text;
begin
  if v_uid is null then raise exception 'Please sign in.' using errcode = '28000'; end if;
  select * into v_info from public.new_mfg_manufacturer_info_i(v_uid);
  if not coalesce(v_info.approved, false) then raise exception 'Only approved manufacturers can produce.' using errcode = '42501'; end if;
  if p_planned_kg is null or p_planned_kg <= 0 then raise exception 'Planned output must be positive.' using errcode = '22023'; end if;
  select name into v_pname from public.customer_products where id = p_product_id and is_active;
  if not found then raise exception 'Pickle product not found.' using errcode = 'P0002'; end if;
  select exists (select 1 from public.new_product_manufacturer_map m where m.product_id = p_product_id and m.manufacturer_id = v_uid) into v_assigned;
  if not v_assigned then
    v_errors := v_errors || to_jsonb('This pickle is not assigned to your manufacturing unit. Ask the administrator to assign it.'::text);
  end if;
  select * into r from public.new_recipes where manufacturer_user_id = v_uid and product_id = p_product_id and status = 'APPROVED';
  if not found then
    v_errors := v_errors || to_jsonb('There is no verified recipe for this pickle. Select a verified recipe from the recipe library first.'::text);
    return jsonb_build_object('ok', false, 'errors', v_errors, 'requirements', v_lines,
      'recipeId', null, 'recipeRevision', null, 'maturationDays', null, 'shelfLifeDays', null, 'assigned', v_assigned);
  end if;
  select id into v_snap from public.new_recipe_snapshots where recipe_id = r.id order by created_at desc limit 1;
  if v_snap is null then v_errors := v_errors || to_jsonb('The verified recipe has no recipe snapshot. Select the verified recipe again.'::text); end if;
  if coalesce(r.maturation_days, 0) < 1 then v_errors := v_errors || to_jsonb('The verified recipe has no minimum preservation period (maturation days).'::text); end if;
  if coalesce(r.shelf_life_days, 0) < 1 then v_errors := v_errors || to_jsonb('The verified recipe has no validated shelf life.'::text); end if;
  if not exists (select 1 from public.new_recipe_ingredients where recipe_id = r.id) then v_errors := v_errors || to_jsonb('The verified recipe has no ingredients.'::text); end if;
  for ing in select * from public.new_recipe_ingredients where recipe_id = r.id order by material_key loop
    v_need := round(ing.quantity_per_kg * p_planned_kg, 3);
    select coalesce(sum(l.on_hand_quantity - l.reserved_quantity), 0) into v_avail from public.new_raw_material_lots l
     where l.manufacturer_user_id = v_uid and l.material_key = ing.material_key and l.status = 'ACTIVE'
       and (l.expiry_date is null or l.expiry_date >= current_date);
    v_lines := v_lines || jsonb_build_object('materialKey', ing.material_key, 'materialName', ing.material_name, 'unit', ing.unit,
      'required', v_need, 'available', v_avail, 'shortfall', greatest(v_need - v_avail, 0),
      'status', case when v_avail >= v_need then 'AVAILABLE' else 'INSUFFICIENT' end);
    if v_avail < v_need then
      v_errors := v_errors || to_jsonb('Insufficient ' || ing.material_name || ': need ' || v_need || ' ' || ing.unit || ', usable ' || v_avail || ' ' || ing.unit || '.');
    end if;
  end loop;
  return jsonb_build_object('ok', jsonb_array_length(v_errors) = 0, 'errors', v_errors, 'requirements', v_lines,
    'recipeId', r.id, 'recipeRevision', r.revision, 'maturationDays', r.maturation_days, 'shelfLifeDays', r.shelf_life_days, 'assigned', v_assigned);
end; $$;
