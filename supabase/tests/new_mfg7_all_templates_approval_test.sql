-- PicklePro · Manufacturer 7-step · ALL-TEMPLATES approval + assignment pipeline test
-- SAFE: runs in one transaction rolled back by a final exception that carries the result. Nothing persists.
-- It proves the admin pipeline works for every recipe template (56 live): record validated shelf-life/maturation
-- (with a TEST evidence string, never kept) -> verify template -> super admin assigns the product -> the manufacturer
-- selects the verified recipe (new_recipe_use_verified_template: NO submit / NO per-recipe admin review queue) ->
-- production check no longer reports a recipe/assignment blocker. It does NOT validate real food-safety values: real lab evidence must be entered by a person.
-- Fixtures already live: 2 = approved manufacturer, 7 = super admin.
create function pg_temp.t_as(p text) returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', '11111111-0000-4000-8000-00000000000' || p, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end $$;
do $$
declare
  mA uuid := '11111111-0000-4000-8000-000000000002';
  t record; rid uuid; chk jsonb; n_tpl int := 0; n_ok int := 0; fails text := ''; blockers text; step text;
  n_noing int := 0; n_noprod int := 0; n_after_recipes int; n_after_assign int; n_approved int; n_assigned int;
begin
  perform pg_temp.t_as('7');
  for t in select tp.id, tp.template_code, tp.product_id from public.new_recipe_templates tp where tp.status <> 'RETIRED' order by tp.template_code loop
    n_tpl := n_tpl + 1;
    begin
      step := 'validate';
      perform pg_temp.t_as('7');
      perform public.new_admin_template_set_validation(t.id, 180, 7, 'TEST evidence (rolled back) ' || t.template_code, 'Test Laboratory');
      step := 'verify';
      perform public.new_recipe_template_verify(t.id);
      step := 'assign';
      perform public.new_admin_assign_product(t.product_id, mA, 'e2e', 'e2e');
      step := 'select-verified';
      perform pg_temp.t_as('2');
      rid := public.new_recipe_use_verified_template(t.id);
      if (select status from public.new_recipes where id = rid) <> 'APPROVED' then raise exception 'recipe not APPROVED'; end if;
      if not exists (select 1 from public.new_recipe_snapshots where recipe_id = rid) then raise exception 'no snapshot'; end if;
      step := 'check';
      perform pg_temp.t_as('2');
      chk := public.new_production_check(t.product_id, 1);
      blockers := coalesce((select string_agg(e, ' | ') from jsonb_array_elements_text(chk->'errors') e
                  where e ilike '%recipe%' or e ilike '%assign%'), '');
      if blockers <> '' then fails := fails || t.template_code || ' [check: ' || blockers || ']; ';
      else n_ok := n_ok + 1; end if;
    exception when others then
      fails := fails || t.template_code || ' [' || step || ': ' || sqlerrm || ']; ';
    end;
  end loop;
  perform pg_temp.t_as('7');
  execute 'reset role';
  select count(*) into n_approved from public.new_recipes where status = 'APPROVED';
  select count(*) into n_assigned from public.new_product_manufacturer_map where manufacturer_id = mA;
  raise exception 'TEMPLATES RESULT templates=% fully_through_pipeline=% approved_recipes=% assigned_products=% failures=%', n_tpl, n_ok, n_approved, n_assigned, left(fails, 1500);
end $$;
