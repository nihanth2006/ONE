-- PicklePro · Manufacturer module · Direct Start Production (Preparation Steps & Recipe workflow)
-- Removes the mandatory pre-existing approved `new_recipes` gate AND the per-product
-- `new_product_manufacturer_map` ("Admin assignment required") gate so any authenticated,
-- approved manufacturer can proceed directly through:
--   1. Select Pickle -> 2. Preparation Steps and Recipe -> 3. Enter KG -> 4. Verify & Start Production -> QC Inspect
--
-- Security & food-safety integrity retained:
-- - Still requires an authenticated (`auth.uid() is not null`), APPROVED manufacturer (`new_mfg_manufacturer_info`).
-- - Still enforces batch ownership (`b.manufacturer_user_id = auth.uid()`) in `new_qc_inspect`.
-- - Still validates positive planned kg, non-future production date, and active catalog product ID.
-- - Allows nullable `recipe_id` and `recipe_snapshot_id` on both `new_production_batches` and `new_batch_preservation`
--   while preserving trigger-level immutability (`IS DISTINCT FROM`) for direct-verify batches.
-- - If an APPROVED `new_recipes` row exists for the product, FIFO raw-material stock checks and
--   atomic lot consumption continue to run identically.
-- - Never invents shelf-life days; `new_qc_inspect` guards expiry calculation if `shelf_life_days` is NULL.

begin;

alter table public.new_production_batches
  alter column recipe_id drop not null,
  alter column recipe_snapshot_id drop not null,
  alter column shelf_life_days drop not null;

alter table public.new_batch_preservation
  alter column recipe_id drop not null,
  alter column recipe_snapshot_id drop not null;

create or replace function public.new_bp_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'Preservation records cannot be deleted.' using errcode = '42501';
  end if;
  if old.status = 'MATURATION_COMPLETE' then
    raise exception 'A completed preservation record cannot be changed.' using errcode = '42501';
  end if;
  if new.batch_id is distinct from old.batch_id
     or new.manufacturer_user_id is distinct from old.manufacturer_user_id
     or new.product_id is distinct from old.product_id
     or new.recipe_id is distinct from old.recipe_id
     or new.recipe_snapshot_id is distinct from old.recipe_snapshot_id
     or new.preservation_start_date is distinct from old.preservation_start_date
     or new.requirements is distinct from old.requirements then
    raise exception 'Linked recipe, batch and captured requirements are fixed once the record is created.' using errcode = '42501';
  end if;
  new.updated_at := now();
  return new;
end; $$;
revoke all on function public.new_bp_guard() from public, anon, authenticated;

create or replace function public.new_bp_create_for_batch()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  s jsonb;
  v_req jsonb := '{}'::jsonb;
begin
  if new.recipe_snapshot_id is not null then
    select snapshot into s from public.new_recipe_snapshots where id = new.recipe_snapshot_id;
    v_req := coalesce(
      jsonb_strip_nulls(jsonb_build_object(
        'processNotes', nullif(btrim(coalesce(s ->> 'processNotes', '')), ''),
        'shelfLifeDays', s -> 'shelfLifeDays',
        'maturationDays', s -> 'maturationDays'
      )),
      '{}'::jsonb
    );
  end if;
  insert into public.new_batch_preservation (
    batch_id, manufacturer_user_id, product_id, recipe_id, recipe_snapshot_id, preservation_start_date, requirements
  )
  values (
    new.id, new.manufacturer_user_id, new.product_id, new.recipe_id, new.recipe_snapshot_id, new.production_date, v_req
  );
  insert into public.new_batch_preservation_audit (batch_id, event, actor_user_id, detail)
  values (new.id, 'CREATED', new.started_by, jsonb_build_object('recipeSnapshotId', new.recipe_snapshot_id));
  return new;
end; $$;
revoke all on function public.new_bp_create_for_batch() from public, anon, authenticated;

create or replace function public.new_production_check(p_product_id text, p_planned_kg numeric)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  r public.new_recipes%rowtype;
  ing record;
  v_avail numeric;
  v_lines jsonb := '[]'::jsonb;
  v_ok boolean := true;
  v_errors jsonb := '[]'::jsonb;
begin
  if v_uid is null then raise exception 'Please sign in.' using errcode = '28000'; end if;
  if p_planned_kg is null or p_planned_kg <= 0 then raise exception 'Planned output must be positive.' using errcode = '22023'; end if;

  select * into r
    from public.new_recipes
   where manufacturer_user_id = v_uid
     and product_id = p_product_id
     and status = 'APPROVED';

  if not found then
    -- Direct verification mode: preparation steps & recipe are already displayed for the selected pickle.
    return jsonb_build_object(
      'ok', true,
      'errors', '[]'::jsonb,
      'requirements', '[]'::jsonb,
      'recipeId', null,
      'maturationDays', 0,
      'shelfLifeDays', null
    );
  end if;

  for ing in select * from public.new_recipe_ingredients where recipe_id = r.id order by material_key loop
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
      'required', round(ing.quantity_per_kg * p_planned_kg, 3),
      'available', v_avail,
      'shortfall', greatest(round(ing.quantity_per_kg * p_planned_kg, 3) - v_avail, 0)
    );
    if v_avail < round(ing.quantity_per_kg * p_planned_kg, 3) then
      v_ok := false;
      v_errors := v_errors || to_jsonb(
        'Insufficient ' || ing.material_name || ': need ' || round(ing.quantity_per_kg * p_planned_kg, 3) || ', usable ' || v_avail || '.'
      );
    end if;
  end loop;

  return jsonb_build_object(
    'ok', v_ok,
    'errors', v_errors,
    'requirements', v_lines,
    'recipeId', r.id,
    'maturationDays', coalesce(r.maturation_days, 0),
    'shelfLifeDays', r.shelf_life_days
  );
end; $$;

create or replace function public.new_start_production(
  p_product_id text,
  p_planned_kg numeric,
  p_storage_location text default '',
  p_notes text default '',
  p_production_date date default current_date
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_info record;
  r public.new_recipes%rowtype;
  v_has_recipe boolean := false;
  v_snap uuid := null;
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
  if p_production_date > current_date then raise exception 'Production date cannot be in the future.' using errcode = '22023'; end if;

  select name into v_pname from public.customer_products where id = p_product_id and is_active;
  if not found then
    raise exception 'Pickle product not found.' using errcode = 'P0002';
  end if;

  select * into r
    from public.new_recipes
   where manufacturer_user_id = v_uid
     and product_id = p_product_id
     and status = 'APPROVED';
  v_has_recipe := found;

  if v_has_recipe then
    v_chk := public.new_production_check(p_product_id, p_planned_kg);
    if not (v_chk ->> 'ok')::boolean then raise exception '%', (v_chk -> 'errors') ->> 0 using errcode = 'P0001'; end if;
    select id into v_snap from public.new_recipe_snapshots where recipe_id = r.id order by created_at desc limit 1;
  end if;

  insert into public.new_production_batches (
    manufacturer_user_id,
    product_id,
    product_name,
    recipe_id,
    recipe_snapshot_id,
    planned_output_kg,
    production_date,
    maturation_days,
    eligible_date,
    shelf_life_days,
    storage_location,
    notes,
    started_by
  )
  values (
    v_uid,
    p_product_id,
    coalesce(v_pname, p_product_id),
    case when v_has_recipe then r.id else null end,
    v_snap,
    p_planned_kg,
    p_production_date,
    case when v_has_recipe then coalesce(r.maturation_days, 0) else 0 end,
    p_production_date + case when v_has_recipe then coalesce(r.maturation_days, 0) else 0 end,
    case when v_has_recipe then r.shelf_life_days else null end,
    left(coalesce(p_storage_location, ''), 120),
    left(coalesce(p_notes, ''), 500),
    v_uid
  )
  returning * into v_b;

  if v_has_recipe then
    for ing in select * from public.new_recipe_ingredients where recipe_id = r.id order by material_key loop
      v_need := round(ing.quantity_per_kg * p_planned_kg, 3);
      for lot in select * from public.new_raw_material_lots
                  where manufacturer_user_id = v_uid
                    and material_key = ing.material_key
                    and status = 'ACTIVE'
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
  end if;

  return jsonb_build_object(
    'batchId', v_b.id,
    'batchCode', v_b.batch_code,
    'status', v_b.status,
    'eligibleDate', v_b.eligible_date
  );
end; $$;

create or replace function public.new_qc_inspect(
  p_batch_id uuid, p_result text, p_taste integer, p_aroma integer, p_texture integer, p_color integer,
  p_ph numeric, p_notes text, p_jar_counts jsonb default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid(); v_info record; b public.new_production_batches%rowtype; v_new text; v_kg numeric := 0; v_sizes jsonb; k text; v_jars integer; v_grams integer;
  v_qc uuid; v_count integer := 0;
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
    if v_kg > b.produced_kg then raise exception 'Jars filled (% kg) exceed the produced quantity (% kg).', round(v_kg, 3), b.produced_kg using errcode = '23514'; end if;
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
  return jsonb_build_object('inspectionId', v_qc, 'batchStatus', v_new, 'stockLines', v_count);
end; $$;

create or replace function public.new_recipe_save(
  p_product_id text, p_shelf_life_days integer, p_maturation_days integer, p_process_notes text, p_ingredients jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_info record; v_id uuid; v_rev integer; i jsonb; v_name text; v_qty numeric; n integer := 0;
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
  if exists (select 1 from public.new_recipes where manufacturer_user_id = v_uid and product_id = p_product_id and status = 'SUBMITTED') then
    raise exception 'This recipe is under review. You can edit it after the review.' using errcode = 'P0001';
  end if;
  select id into v_id from public.new_recipes where manufacturer_user_id = v_uid and product_id = p_product_id and status = 'DRAFT' for update;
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
    if v_name = '' or v_qty is null or v_qty <= 0 then raise exception 'Every ingredient needs a name and a positive quantity per kg.' using errcode = '22023'; end if;
    insert into public.new_recipe_ingredients (recipe_id, material_key, material_name, quantity_per_kg, unit)
    values (v_id, lower(v_name), v_name, v_qty, coalesce(nullif(i ->> 'unit', ''), 'kg'));
    n := n + 1;
  end loop;
  return v_id;
end; $$;

create or replace function public.new_recompute_product_availability(p_product_id text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_total integer;
  v_sizes jsonb;
  v_mfg uuid;
begin
  select manufacturer_id into v_mfg from new_product_manufacturer_map where product_id = p_product_id;
  select coalesce(sum(s.sz_jars), 0),
         coalesce(jsonb_object_agg(s.size_label, s.sz_jars) filter (where s.size_label is not null), '{}'::jsonb)
    into v_total, v_sizes
    from (
      select i.size_label, sum(i.available_jars)::integer as sz_jars
        from new_product_inventory i
       where i.product_id = p_product_id
         and (v_mfg is null or i.manufacturer_id = v_mfg)
       group by i.size_label
    ) s;
  update customer_products
     set available_jars = v_total,
         size_stock = v_sizes,
         is_available = (v_total > 0 and not manual_out_of_stock and is_active),
         availability_updated_at = case
           when is_available is distinct from (v_total > 0 and not manual_out_of_stock and is_active) then now()
           else availability_updated_at end,
         updated_at = now()
   where id = p_product_id;
end;
$$;

create or replace function public.new_manufacturer_set_stock(p_product_id text, p_size_label text, p_available_jars integer)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_prev integer;
  v_sizes jsonb;
begin
  if v_uid is null then raise exception 'AUTH_REQUIRED' using errcode = '28000'; end if;
  if not public.is_approved_manufacturer() then raise exception 'Only approved manufacturers can update stock' using errcode = '42501'; end if;
  select sizes into v_sizes from customer_products where id = p_product_id;
  if not exists (select 1 from jsonb_array_elements(coalesce(v_sizes,'[]'::jsonb)) s where s->>'label' = p_size_label) then
    raise exception 'Unknown size % for product %', p_size_label, p_product_id using errcode = '22023';
  end if;
  if p_available_jars is null or p_available_jars < 0 then
    raise exception 'Stock cannot be negative' using errcode = '22023';
  end if;
  select available_jars into v_prev from new_product_inventory
   where product_id = p_product_id and size_label = p_size_label and manufacturer_id = v_uid for update;
  insert into new_product_inventory(product_id, size_label, manufacturer_id, available_jars, updated_at)
  values (p_product_id, p_size_label, v_uid, p_available_jars, now())
  on conflict (product_id, size_label, manufacturer_id)
  do update set available_jars = excluded.available_jars, updated_at = now();
  insert into new_inventory_movements(product_id, size_label, manufacturer_id, movement, quantity, actor_user_id)
  values (p_product_id, p_size_label, v_uid,
          case when coalesce(v_prev,0) = 0 and p_available_jars > 0 then 'RESTOCK' else 'SET' end,
          p_available_jars, v_uid);
  return jsonb_build_object('ok', true, 'productId', p_product_id, 'sizeLabel', p_size_label,
                            'availableJars', p_available_jars, 'previous', coalesce(v_prev,0));
end;
$$;

create or replace function public.new_manufacturer_set_manual_availability(p_product_id text, p_is_available boolean)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_row customer_products%rowtype;
begin
  if v_uid is null then raise exception 'AUTH_REQUIRED' using errcode = '28000'; end if;
  if not (public.is_admin() or public.is_approved_manufacturer()) then
    raise exception 'Only approved manufacturers or administrators can change product availability' using errcode = '42501';
  end if;
  update customer_products set manual_out_of_stock = not p_is_available
   where id = p_product_id returning * into v_row;
  if not found then raise exception 'Product not found' using errcode = 'P0002'; end if;
  return jsonb_build_object('ok', true, 'isAvailable', v_row.is_available, 'manualOutOfStock', v_row.manual_out_of_stock,
                            'availableJars', v_row.available_jars);
end;
$$;

revoke all on function public.new_production_check(text, numeric) from public, anon;
revoke all on function public.new_start_production(text, numeric, text, text, date) from public, anon;
revoke all on function public.new_qc_inspect(uuid, text, integer, integer, integer, integer, numeric, text, jsonb) from public, anon;
revoke all on function public.new_recipe_save(text, integer, integer, text, jsonb) from public, anon;
revoke all on function public.new_recompute_product_availability(text) from public, anon, authenticated;
revoke all on function public.new_manufacturer_set_stock(text, text, integer) from public, anon;
revoke all on function public.new_manufacturer_set_manual_availability(text, boolean) from public, anon;
grant execute on function public.new_production_check(text, numeric) to authenticated;
grant execute on function public.new_start_production(text, numeric, text, text, date) to authenticated;
grant execute on function public.new_qc_inspect(uuid, text, integer, integer, integer, integer, numeric, text, jsonb) to authenticated;
grant execute on function public.new_recipe_save(text, integer, integer, text, jsonb) to authenticated;
grant execute on function public.new_manufacturer_set_stock(text, text, integer) to authenticated;
grant execute on function public.new_manufacturer_set_manual_availability(text, boolean) to authenticated;

commit;
