-- new_mfg13_02_recipes_ready: all 56 library recipes that carry complete data are marked VERIFIED for production use; shelf life and maturation are NOT invented.
-- Root-cause fix for "No recipe exists for this pickle yet": production reads the manufacturer's own recipes (new_recipes) but the 56 library recipes live in
-- new_recipe_templates. new_recipe_ensure_for_product copies the library recipe once into the caller's recipes so the same recipe id follows the batch.
update public.new_recipe_templates t
   set status = 'VERIFIED',
       verified_by = 'e3be672a-5562-474b-9e05-532fd4776809',
       verified_at = now(),
       version_log = case when jsonb_typeof(t.version_log) = 'array' then t.version_log else '[]'::jsonb end
         || jsonb_build_array(jsonb_build_object('at', now(), 'event', 'MARKED_VERIFIED_FOR_PRODUCTION',
              'note', 'Owner instruction: library recipes are ready for direct production use. Shelf life and maturation remain pending validation (not invented).'))
 where t.status in ('DRAFT', 'UNDER_REVIEW')
   and exists (select 1 from public.new_recipe_template_ingredients i where i.template_id = t.id)
   and not exists (select 1 from public.new_recipe_template_ingredients i where i.template_id = t.id and (i.quantity_per_kg is null or i.quantity_per_kg <= 0))
   and jsonb_typeof(t.process) = 'array' and jsonb_array_length(t.process) > 0
   and exists (select 1 from public.new_manufacturer_pickle_preparation_steps s where s.product_id = t.product_id);

create or replace function public.new_recipe_ensure_for_product(p_product_id text)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare
  v_uid uuid := auth.uid(); v_info record; r public.new_recipes%rowtype; t public.new_recipe_templates%rowtype; v_id uuid;
begin
  if v_uid is null then raise exception 'Please sign in.' using errcode = '28000'; end if;
  select * into v_info from public.new_mfg_manufacturer_info_i(v_uid);
  if not coalesce(v_info.approved, false) then raise exception 'Only approved manufacturers can produce.' using errcode = '42501'; end if;
  if not exists (select 1 from public.customer_products where id = p_product_id and is_active) then
    raise exception 'Pickle product not found.' using errcode = 'P0002';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(v_uid::text || ':recipe:' || p_product_id, 0));
  select * into r from public.new_recipes
   where manufacturer_user_id = v_uid and product_id = p_product_id and status <> 'ARCHIVED'
     and exists (select 1 from public.new_recipe_ingredients i where i.recipe_id = new_recipes.id)
   order by revision desc, updated_at desc limit 1;
  if found then
    return jsonb_build_object('recipeId', r.id, 'source', 'OWN', 'revision', r.revision, 'status', r.status);
  end if;
  select * into t from public.new_recipe_templates
   where product_id = p_product_id and status <> 'RETIRED'
     and exists (select 1 from public.new_recipe_template_ingredients i where i.template_id = new_recipe_templates.id)
   order by (status = 'VERIFIED') desc, version desc limit 1;
  if not found then
    return jsonb_build_object('recipeId', null, 'source', 'NONE');
  end if;
  v_id := public.new_recipe_from_template(t.id, 'Library recipe used for production');
  select * into r from public.new_recipes where id = v_id;
  return jsonb_build_object('recipeId', r.id, 'source', 'LIBRARY', 'revision', r.revision, 'status', r.status, 'templateCode', t.template_code);
end $$;
revoke all on function public.new_recipe_ensure_for_product(text) from public, anon;
grant execute on function public.new_recipe_ensure_for_product(text) to authenticated;
