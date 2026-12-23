-- Direct production: a manufacturer can start production for any active pickle without Super Admin assignment
-- (new_product_manufacturer_map) and without recipe verification/approval.
-- Kept on purpose: sign-in, approved-manufacturer ownership, valid recipe data (ingredients, positive quantities,
-- maturation period), raw-material availability, FIFO lot allocation (ACTIVE, unexpired lots only), batch traceability
-- through an immutable recipe snapshot, manual preservation verification, mandatory QC, and a shelf life that must be
-- recorded before QC approval / publishing to customers (never defaulted).
-- Nothing is deleted: historical assignments, recipes, snapshots and batches stay as they are.

-- 1. Production check (recipe may be any of the manufacturer's own non-archived recipes) -----------------------------
drop function if exists public.new_production_check(text, numeric);
create or replace function public.new_production_check(p_product_id text, p_planned_kg numeric, p_recipe_id uuid default null)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare
  v_uid uuid := auth.uid(); v_info record; r public.new_recipes%rowtype; ing record; v_avail numeric; v_need numeric;
  v_lines jsonb := '[]'::jsonb; v_errors jsonb := '[]'::jsonb; v_warn jsonb := '[]'::jsonb; v_assigned boolean; v_pname text;
begin
  if v_uid is null then raise exception 'Please sign in.' using errcode = '28000'; end if;
  select * into v_info from public.new_mfg_manufacturer_info_i(v_uid);
  if not coalesce(v_info.approved, false) then raise exception 'Only approved manufacturers can produce.' using errcode = '42501'; end if;
  if p_planned_kg is null or p_planned_kg <= 0 then raise exception 'Planned output must be positive.' using errcode = '22023'; end if;
  select name into v_pname from public.customer_products where id = p_product_id and is_active;
  if not found then raise exception 'Pickle product not found.' using errcode = 'P0002'; end if;
  -- informational only: an Admin assignment is no longer required
  select exists (select 1 from public.new_product_manufacturer_map m where m.product_id = p_product_id and m.manufacturer_id = v_uid) into v_assigned;

  if p_recipe_id is not null then
    select * into r from public.new_recipes
     where id = p_recipe_id and manufacturer_user_id = v_uid and product_id = p_product_id and status <> 'ARCHIVED';
  else
    select * into r from public.new_recipes
     where manufacturer_user_id = v_uid and product_id = p_product_id and status <> 'ARCHIVED'
     order by (status = 'APPROVED') desc, revision desc, updated_at desc limit 1;
  end if;
  if not found then
    v_errors := v_errors || to_jsonb('No recipe exists for this pickle yet. Choose a recipe from the library or create your own recipe first.'::text);
    return jsonb_build_object('ok', false, 'errors', v_errors, 'warnings', v_warn, 'requirements', v_lines,
      'recipeId', null, 'recipeRevision', null, 'maturationDays', null, 'shelfLifeDays', null, 'assigned', v_assigned);
  end if;
  if not exists (select 1 from public.new_recipe_ingredients where recipe_id = r.id) then
    v_errors := v_errors || to_jsonb('The recipe has no ingredients. Add the ingredients and quantities first.'::text);
  end if;
  if coalesce(r.maturation_days, 0) < 1 then
    v_errors := v_errors || to_jsonb('Enter the minimum preservation period (maturation days) in the recipe before starting production.'::text);
  end if;
  if coalesce(r.shelf_life_days, 0) < 1 then
    v_warn := v_warn || to_jsonb('No shelf life is recorded yet. Production can start, but it must be recorded before quality approval and before finished stock can be pushed to customers.'::text);
  end if;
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
  return jsonb_build_object('ok', jsonb_array_length(v_errors) = 0, 'errors', v_errors, 'warnings', v_warn, 'requirements', v_lines,
    'recipeId', r.id, 'recipeRevision', r.revision, 'recipeStatus', r.status, 'maturationDays', r.maturation_days,
    'shelfLifeDays', r.shelf_life_days, 'assigned', v_assigned);
end; $$;
revoke all on function public.new_production_check(text, numeric, uuid) from public, anon;
grant execute on function public.new_production_check(text, numeric, uuid) to authenticated;

-- 2. Start production (FIFO allocation unchanged; an immutable snapshot records exactly what was used) -------------
drop function if exists public.new_start_production(text, numeric, text, text, date);
create or replace function public.new_start_production(
  p_product_id text, p_planned_kg numeric, p_storage_location text default '', p_notes text default '',
  p_production_date date default current_date, p_recipe_id uuid default null)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare
  v_uid uuid := auth.uid(); v_info record; r public.new_recipes%rowtype; v_snap uuid; v_b public.new_production_batches%rowtype;
  ing record; lot record; v_need numeric; v_take numeric; v_pname text; v_chk jsonb;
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
  -- approved (legacy) recipes keep their stored snapshot; any other recipe gets a fresh immutable snapshot of its current content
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
    'eligibleDate', v_b.eligible_date, 'recipeId', r.id, 'recipeSnapshotId', v_snap, 'shelfLifeDays', v_b.shelf_life_days);
end; $$;
revoke all on function public.new_start_production(text, numeric, text, text, date, uuid) from public, anon;
grant execute on function public.new_start_production(text, numeric, text, text, date, uuid) to authenticated;

-- 3. Recipes: save and use immediately; a recipe that was waiting for review stays editable ----------------------
create or replace function public.new_recipe_save(p_product_id text, p_shelf_life_days integer, p_maturation_days integer, p_process_notes text, p_ingredients jsonb)
returns uuid language plpgsql security definer set search_path to '' as $$
declare v_uid uuid := auth.uid(); v_info record; v_id uuid; v_rev integer; i jsonb; v_name text; v_qty numeric; v_unit text;
begin
  if v_uid is null then raise exception 'Please sign in.' using errcode = '28000'; end if;
  select * into v_info from public.new_mfg_manufacturer_info(v_uid);
  if not coalesce(v_info.approved, false) then raise exception 'Only approved manufacturers can manage recipes.' using errcode = '42501'; end if;
  if not exists (select 1 from public.customer_products cp where cp.id = p_product_id and cp.is_active) then
    raise exception 'Pickle product not found.' using errcode = 'P0002';
  end if;
  if jsonb_typeof(p_ingredients) <> 'array' or jsonb_array_length(p_ingredients) = 0 then
    raise exception 'A recipe needs at least one ingredient.' using errcode = '22023';
  end if;
  if p_maturation_days is not null and (p_maturation_days < 0 or p_maturation_days > 365) then
    raise exception 'Maturation days must be between 0 and 365.' using errcode = '22023';
  end if;
  if p_shelf_life_days is not null and (p_shelf_life_days < 1 or p_shelf_life_days > 1095) then
    raise exception 'Shelf life must be between 1 and 1095 days.' using errcode = '22023';
  end if;
  -- the open working copy (DRAFT, or a legacy SUBMITTED one) is edited in place; an approved/archived recipe is never modified
  select id into v_id from public.new_recipes
   where manufacturer_user_id = v_uid and product_id = p_product_id and status in ('DRAFT', 'SUBMITTED')
   order by revision desc limit 1 for update;
  if v_id is null then
    select coalesce(max(revision), 0) + 1 into v_rev from public.new_recipes where manufacturer_user_id = v_uid and product_id = p_product_id;
    insert into public.new_recipes (manufacturer_user_id, product_id, revision, shelf_life_days, maturation_days, process_notes)
    values (v_uid, p_product_id, v_rev, p_shelf_life_days, p_maturation_days, left(coalesce(p_process_notes, ''), 2000))
    returning id into v_id;
  else
    update public.new_recipes set shelf_life_days = p_shelf_life_days, maturation_days = p_maturation_days,
      process_notes = left(coalesce(p_process_notes, ''), 2000), updated_at = now() where id = v_id;
    delete from public.new_recipe_ingredients where recipe_id = v_id;
  end if;
  for i in select * from jsonb_array_elements(p_ingredients) loop
    v_name := btrim(coalesce(i ->> 'materialName', ''));
    v_qty := (i ->> 'quantityPerKg')::numeric;
    v_unit := coalesce(nullif(btrim(i ->> 'unit'), ''), 'kg');
    if v_name = '' or v_qty is null or v_qty <= 0 then raise exception 'Every ingredient needs a name and a positive quantity per kg.' using errcode = '22023'; end if;
    insert into public.new_recipe_ingredients (recipe_id, material_key, material_name, quantity_per_kg, unit)
    values (v_id, lower(v_name), v_name, v_qty, left(v_unit, 12));
  end loop;
  return v_id;
end; $$;

-- 4. Pickle picker: every active pickle, with the manufacturer's own recipe status (assignment is informational) ------
create or replace function public.new_my_assigned_products()
returns table(product_id text, product_name text, category_id text, assigned_at timestamptz, recipe_status text, template_status text)
language sql stable security definer set search_path to 'public' as $$
select p.id, p.name, p.category_id, m.updated_at,
       (select r.status::text from new_recipes r where r.product_id = p.id and r.manufacturer_user_id = (select auth.uid()) and r.status <> 'ARCHIVED'
         order by (r.status = 'APPROVED') desc, r.revision desc limit 1),
       (select t.status::text from new_recipe_templates t where t.product_id = p.id limit 1)
  from customer_products p
  left join new_product_manufacturer_map m on m.product_id = p.id and m.manufacturer_id = (select auth.uid())
 where p.is_active and public.is_approved_manufacturer()
 order by p.name;
$$;

-- 5. Using a recipe already on file: any own non-archived recipe can be linked to a batch ------------------------------
create or replace function public.new_batch_link_verified_recipe(p_batch_id uuid, p_confirmation text)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare v_uid uuid := auth.uid(); b public.new_production_batches%rowtype; r public.new_recipes%rowtype; v_snap uuid;
begin
  if v_uid is null then raise exception 'Please sign in.' using errcode = '28000'; end if;
  if not public.is_approved_manufacturer() then raise exception 'Only approved manufacturers can link a recipe.' using errcode = '42501'; end if;
  select * into b from public.new_production_batches where id = p_batch_id for update;
  if not found or b.manufacturer_user_id <> v_uid then raise exception 'Batch not found.' using errcode = 'P0002'; end if;
  if b.recipe_id is not null then raise exception 'This batch is already linked to a recipe.' using errcode = 'P0001'; end if;
  if b.status in ('QC_APPROVED', 'QC_REJECTED') then raise exception 'Batch is %; its recipe can no longer be linked.', b.status using errcode = 'P0001'; end if;
  if length(btrim(coalesce(p_confirmation, ''))) < 10 then
    raise exception 'Confirm in writing (at least 10 characters) that this batch was produced to this recipe.' using errcode = '22023';
  end if;
  select * into r from public.new_recipes where manufacturer_user_id = v_uid and product_id = b.product_id and status <> 'ARCHIVED'
   order by (status = 'APPROVED') desc, revision desc limit 1;
  if not found then raise exception 'No recipe exists for this product yet. Choose a recipe from the library or create one first.' using errcode = 'P0001'; end if;
  if coalesce(r.shelf_life_days, 0) < 1 then raise exception 'The recipe has no shelf life recorded yet.' using errcode = 'P0001'; end if;
  select id into v_snap from public.new_recipe_snapshots where recipe_id = r.id order by created_at desc limit 1;
  if v_snap is null then
    insert into public.new_recipe_snapshots (recipe_id, manufacturer_user_id, product_id, snapshot)
    values (r.id, r.manufacturer_user_id, r.product_id, jsonb_build_object('recipeId', r.id, 'revision', r.revision, 'productId', r.product_id,
      'shelfLifeDays', r.shelf_life_days, 'maturationDays', r.maturation_days, 'processNotes', r.process_notes, 'capturedAt', now(), 'source', 'MANUFACTURER_DIRECT',
      'ingredients', (select coalesce(jsonb_agg(jsonb_build_object('materialKey', i.material_key, 'materialName', i.material_name,
        'quantityPerKg', i.quantity_per_kg, 'unit', i.unit) order by i.material_key), '[]'::jsonb) from public.new_recipe_ingredients i where i.recipe_id = r.id)))
    returning id into v_snap;
  end if;
  update public.new_production_batches set recipe_id = r.id, recipe_snapshot_id = v_snap, shelf_life_days = r.shelf_life_days, updated_at = now() where id = b.id;
  insert into public.new_batch_preservation_audit (batch_id, event, actor_user_id, detail)
  values (b.id, 'RECIPE_LINKED', v_uid, jsonb_build_object('recipeId', r.id, 'recipeSnapshotId', v_snap, 'shelfLifeDays', r.shelf_life_days,
          'confirmation', left(btrim(p_confirmation), 300)));
  return jsonb_build_object('batchId', b.id, 'recipeId', r.id, 'recipeSnapshotId', v_snap, 'shelfLifeDays', r.shelf_life_days);
end; $$;

-- 6. Shelf life for a batch: entered by the manufacturer with its basis; never defaulted ------------------------------
create or replace function public.new_batch_set_shelf_life(p_batch_id uuid, p_days integer, p_basis text)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare v_uid uuid := auth.uid(); b public.new_production_batches%rowtype;
begin
  if v_uid is null then raise exception 'Please sign in.' using errcode = '28000'; end if;
  if not public.is_approved_manufacturer() then raise exception 'Only approved manufacturers can record a shelf life.' using errcode = '42501'; end if;
  select * into b from public.new_production_batches where id = p_batch_id for update;
  if not found or b.manufacturer_user_id <> v_uid then raise exception 'Batch not found.' using errcode = 'P0002'; end if;
  if b.status in ('QC_APPROVED', 'QC_REJECTED') then raise exception 'Batch is %; its shelf life can no longer be changed.', b.status using errcode = 'P0001'; end if;
  if p_days is null or p_days < 1 or p_days > 1095 then raise exception 'Shelf life must be between 1 and 1095 days.' using errcode = '22023'; end if;
  if length(btrim(coalesce(p_basis, ''))) < 5 then raise exception 'State how the shelf life was determined (at least 5 characters).' using errcode = '22023'; end if;
  update public.new_production_batches set shelf_life_days = p_days, updated_at = now() where id = b.id;
  insert into public.new_batch_preservation_audit (batch_id, event, actor_user_id, detail)
  values (b.id, 'SHELF_LIFE_SET', v_uid, jsonb_build_object('previous', b.shelf_life_days, 'shelfLifeDays', p_days, 'basis', left(btrim(p_basis), 300)));
  return jsonb_build_object('batchId', b.id, 'shelfLifeDays', p_days);
end; $$;
revoke all on function public.new_batch_set_shelf_life(uuid, integer, text) from public, anon;
grant execute on function public.new_batch_set_shelf_life(uuid, integer, text) to authenticated;

-- 7. Product cost inputs: any approved manufacturer (was: only the assigned one) ---------------------------------
create or replace function public.new_pci_can_enter(p_product_id text)
returns boolean language sql stable security definer set search_path to '' as $$
  select auth.uid() is not null and (public.is_admin() or public.is_approved_manufacturer());
$$;

-- 8. Library template shortcut no longer needs an assignment (verification of that template is unchanged) ------------
do $$
declare d text;
begin
  select pg_get_functiondef('public.new_recipe_use_verified_template(uuid)'::regprocedure) into d;
  d := regexp_replace(d, E'  if not exists \\(select 1 from public\\.new_product_manufacturer_map m where m\\.product_id = t\\.product_id and m\\.manufacturer_id = v_uid\\) then\\s+raise exception ''This pickle is not assigned to your manufacturing unit\\.'' using errcode = ''42501'';\\s+end if;\\n', '');
  execute d;
end $$;

-- 9. Publish check: no assignment or "verified recipe" wording; shelf life, preservation, QC and packaging stay mandatory ---
do $$
declare d text; d2 text;
begin
  select pg_get_functiondef('public.new_batch_publish_check(uuid)'::regprocedure) into d;
  d2 := regexp_replace(d, 'if not exists \(select 1 from public\.new_product_manufacturer_map where product_id = b\.product_id and manufacturer_id = v_uid\) then\s+v_block := array_append\(v_block, \(''This product is not assigned to your manufacturing account\.''\)::text\); end if;\s+', '');
  d2 := replace(d2, 'No approved recipe is linked to this batch. Link it to your verified recipe first.', 'No recipe is linked to this batch.');
  d2 := replace(d2, 'No validated shelf life: this batch has no verified recipe.', 'No shelf life is recorded for this batch. Record it before pushing to customer stock.');
  d2 := replace(d2, 'No validated shelf life: the linked recipe has no validated shelf life.', 'No shelf life is recorded for this batch. Record it before pushing to customer stock.');
  if d2 like '%not assigned to your manufacturing%' or d2 = d then
    raise exception 'new_batch_publish_check was not patched as expected';
  end if;
  execute d2;
end $$;
