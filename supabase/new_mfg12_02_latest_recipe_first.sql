-- When no recipe is chosen explicitly, the manufacturer's most recently saved recipe is used (an earlier "approved"
-- status no longer outranks a newer revision). Patches the three functions in place; no data is changed.
do $$
declare d text; d2 text;
begin
  select pg_get_functiondef('public.new_production_check(text,numeric,uuid)'::regprocedure) into d;
  d2 := replace(d, 'order by (status = ''APPROVED'') desc, revision desc, updated_at desc limit 1', 'order by revision desc, updated_at desc limit 1');
  if d2 = d then raise exception 'new_production_check not patched'; end if; execute d2;

  select pg_get_functiondef('public.new_batch_link_verified_recipe(uuid,text)'::regprocedure) into d;
  d2 := replace(d, 'order by (status = ''APPROVED'') desc, revision desc limit 1', 'order by revision desc limit 1');
  if d2 = d then raise exception 'new_batch_link_verified_recipe not patched'; end if; execute d2;

  select pg_get_functiondef('public.new_my_assigned_products()'::regprocedure) into d;
  d2 := replace(d, 'order by (r.status = ''APPROVED'') desc, r.revision desc limit 1', 'order by r.revision desc limit 1');
  if d2 = d then raise exception 'new_my_assigned_products not patched'; end if; execute d2;
end $$;
