-- new_mfg16_01: batches started before recipes were attached (e.g. PB-261221-1017) carry no recipe_id / recipe_snapshot_id.
-- 1) new_batch_attach_library_recipe: links such a batch to the product's EXISTING recipe (the manufacturer's own copy, or a copy of the
--    library template made by new_recipe_ensure_for_product) plus a recipe snapshot. Nothing is invented: ingredients and process come from the library.
--    Production, quantity, packaging, preservation and shelf-life records of the batch are not touched.
-- 2) new_batch_publish tries the link automatically (best effort; a failure to link NEVER blocks publication).
-- 3) new_batch_recipe_ref_guard: once a batch has a recipe reference it can never be cleared.
-- 4) Back-fills every existing batch that has no recipe link.
create or replace function public.new_batch_attach_library_recipe(p_batch_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $fn$
declare v_uid uuid := auth.uid(); b public.new_production_batches%rowtype; v_ens jsonb; v_rid uuid; r public.new_recipes%rowtype; v_snap uuid; tc record;
begin
  if v_uid is null then raise exception 'Please sign in.' using errcode = '28000'; end if;
  select * into b from public.new_production_batches where id = p_batch_id for update;
  if not found or b.manufacturer_user_id <> v_uid then raise exception 'Batch not found.' using errcode = 'P0002'; end if;
  if b.recipe_id is not null and b.recipe_snapshot_id is not null then
    return jsonb_build_object('batchId', b.id, 'linked', true, 'alreadyLinked', true, 'recipeId', b.recipe_id, 'recipeSnapshotId', b.recipe_snapshot_id);
  end if;
  if b.recipe_id is not null then
    select * into r from public.new_recipes where id = b.recipe_id;
  else
    v_ens := public.new_recipe_ensure_for_product(b.product_id);
    v_rid := nullif(v_ens ->> 'recipeId', '')::uuid;
    if v_rid is null then return jsonb_build_object('batchId', b.id, 'linked', false, 'reason', 'No library recipe exists for this product.'); end if;
    select * into r from public.new_recipes where id = v_rid;
  end if;
  select id into v_snap from public.new_recipe_snapshots where recipe_id = r.id order by created_at desc limit 1;
  if v_snap is null then
    select t.template_code, t.version into tc from public.new_recipe_details d join public.new_recipe_templates t on t.id = d.template_id where d.recipe_id = r.id;
    insert into public.new_recipe_snapshots (recipe_id, manufacturer_user_id, product_id, snapshot)
    values (r.id, r.manufacturer_user_id, r.product_id, jsonb_build_object('recipeId', r.id, 'revision', r.revision, 'productId', r.product_id,
      'shelfLifeDays', r.shelf_life_days, 'maturationDays', r.maturation_days, 'processNotes', r.process_notes, 'capturedAt', now(),
      'source', 'LIBRARY_LINKED_AFTER_PRODUCTION', 'recipeStatus', r.status, 'templateCode', tc.template_code, 'templateVersion', tc.version,
      'ingredients', (select coalesce(jsonb_agg(jsonb_build_object('materialKey', i.material_key, 'materialName', i.material_name,
        'quantityPerKg', i.quantity_per_kg, 'unit', i.unit) order by i.material_key), '[]'::jsonb) from public.new_recipe_ingredients i where i.recipe_id = r.id)))
    returning id into v_snap;
  end if;
  update public.new_production_batches set recipe_id = r.id, recipe_snapshot_id = v_snap, updated_at = now() where id = b.id;
  insert into public.new_batch_preservation_audit (batch_id, event, actor_user_id, detail)
  values (b.id, 'RECIPE_LINKED', v_uid, jsonb_build_object('recipeId', r.id, 'recipeSnapshotId', v_snap, 'source', 'LIBRARY_LINKED_AFTER_PRODUCTION'));
  return jsonb_build_object('batchId', b.id, 'linked', true, 'alreadyLinked', false, 'recipeId', r.id, 'recipeSnapshotId', v_snap);
end $fn$;
revoke all on function public.new_batch_attach_library_recipe(uuid) from public, anon;
grant execute on function public.new_batch_attach_library_recipe(uuid) to authenticated;

create or replace function public.new_batch_recipe_ref_guard() returns trigger language plpgsql set search_path = '' as $fn$
begin
  if (old.recipe_id is not null and new.recipe_id is null) or (old.recipe_snapshot_id is not null and new.recipe_snapshot_id is null) then
    raise exception 'A batch keeps its recipe reference once it is set.' using errcode = '42501';
  end if;
  return new;
end $fn$;
drop trigger if exists new_batch_recipe_ref_guard_trg on public.new_production_batches;
create trigger new_batch_recipe_ref_guard_trg before update on public.new_production_batches for each row execute function public.new_batch_recipe_ref_guard();

do $$
declare def text; anchor text := E'  v_chk := public.new_batch_publish_check(p_batch_id, p_shelf_life_days);\n';
  add_ text := E'  if b.recipe_id is null or b.recipe_snapshot_id is null then\n    begin perform public.new_batch_attach_library_recipe(p_batch_id); exception when others then null; end;\n  end if;\n';
begin
  select pg_get_functiondef(p.oid) into def from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'new_batch_publish';
  if def like '%new_batch_attach_library_recipe%' then return; end if;
  if (length(def) - length(replace(def, anchor, ''))) / length(anchor) <> 1 then raise exception 'expected exactly one anchor in new_batch_publish'; end if;
  execute replace(def, anchor, add_ || anchor);
end $$;

do $$
declare x record;
begin
  for x in select id, manufacturer_user_id from public.new_production_batches where recipe_id is null or recipe_snapshot_id is null loop
    perform set_config('request.jwt.claims', json_build_object('sub', x.manufacturer_user_id, 'role', 'authenticated')::text, true);
    perform set_config('request.jwt.claim.sub', x.manufacturer_user_id::text, true);
    perform public.new_batch_attach_library_recipe(x.id);
  end loop;
  perform set_config('request.jwt.claims', '', true); perform set_config('request.jwt.claim.sub', '', true);
end $$;
