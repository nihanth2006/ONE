-- new_mfg15_02: a batch without a recipe record (started before recipes were linked) can be pushed to customer stock. ROLLED BACK; read the RESULT text.
do $$
declare mfg uuid := '179865f4-0840-435f-bba2-12f9e72fa51a'; cust uuid := '53e4598d-5f0d-47a2-a236-907439df54b3'; bid uuid; chk jsonb; v jsonb; n int; j int; before_jars int; out text := '';
begin
  select id into bid from public.new_production_batches where manufacturer_user_id = mfg and status = 'QC_APPROVED' and recipe_id is null
     and exists (select 1 from public.new_batch_packing p where p.batch_id = new_production_batches.id) and not exists (select 1 from public.new_batch_publications q where q.batch_id = new_production_batches.id) limit 1;
  if bid is null then raise exception 'RESULT NO_RECIPELESS_PACKED_BATCH_FOUND'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', mfg, 'role','authenticated')::text, true); perform set_config('request.jwt.claim.sub', mfg::text, true); set local role authenticated;
  chk := public.new_batch_publish_check(bid, null);
  out := concat(out, 'CHK1 recipe-less batch: ready=', chk->>'ready', ' blockers=', chk->'blockers', ' needsBestBefore=', chk->>'needsBestBefore', E'\n');
  select coalesce(available_jars,0) into before_jars from public.customer_products where id = (select product_id from public.new_production_batches where id = bid);
  v := public.new_batch_publish(bid, 365);
  out := concat(out, 'CHK2 push: ', v::text, E'\n');
  select count(*), coalesce(sum(jars_total),0) into n, j from public.new_finished_batch_stock where batch_id = bid;
  out := concat(out, 'CHK3 finished stock rows=', n, ' jars=', j, E'\n');
  reset role; perform set_config('request.jwt.claims', json_build_object('sub', cust, 'role','authenticated')::text, true); perform set_config('request.jwt.claim.sub', cust::text, true); set local role authenticated;
  select available_jars into n from public.customer_products where id = (select product_id from public.new_production_batches where id = bid);
  out := concat(out, 'CHK4 customer sees jars ', before_jars, ' -> ', n, E'\n');
  reset role;
  raise exception E'RESULT\n%', out;
end $$;
