-- new_mfg16_01 verification. Both blocks end with RAISE so everything is ROLLED BACK; read the RESULT text.
-- Block 1 (as the manufacturer): push PB-261221-1017 -> exactly 1 finished-stock row, 44 jars, 1 kg inventory 0 -> 44; a second push is refused (no duplicates);
--   a brand-new batch for another pickle keeps recipe_id + recipe_snapshot_id; the customer sees 44 jars available.
-- Block 2 (as owner): the recipe link cannot be cleared; the linked recipe cannot be deleted (FK); the snapshot cannot be deleted (immutable).
-- Observed on 2026-12-23: T1 push 44 jars/1 size; T2 rows=1 jars=44, inventory 0->44; T3 second push refused ("already been pushed");
--   T4 rows=1 publications=1; T6 new batch PB-261223-1082 (prod-avakaya) recipe_linked=t snapshot_linked=t; T7 customer sees 44 jars, available, {"1 kg":44};
--   G1/G2 clearing refused ("A batch keeps its recipe reference once it is set."); G3 recipe delete refused (FK); G4 snapshot delete refused (immutable).
-- Block 1
do $$
declare mfg uuid := '179865f4-0840-435f-bba2-12f9e72fa51a'; cust uuid := '53e4598d-5f0d-47a2-a236-907439df54b3'; bid uuid; v jsonb; n int; j int; inv_before int; inv_after int; out text := ''; err text; pid text; d jsonb; keys text[]; nb jsonb; rr uuid; rs uuid;
begin
  select id into bid from public.new_production_batches where batch_code='PB-261221-1017';
  perform set_config('request.jwt.claims', json_build_object('sub', mfg, 'role','authenticated')::text, true); perform set_config('request.jwt.claim.sub', mfg::text, true); set local role authenticated;
  select coalesce(sum(available_jars),0) into inv_before from public.new_product_inventory where product_id='prod-amla' and size_label='1 kg';
  v := public.new_batch_publish(bid, 365); out := concat(out, 'T1 push: ', v::text, E'\n');
  select count(*), coalesce(sum(jars_total),0) into n, j from public.new_finished_batch_stock where batch_id=bid;
  select coalesce(sum(available_jars),0) into inv_after from public.new_product_inventory where product_id='prod-amla' and size_label='1 kg';
  out := concat(out, 'T2 finished rows=', n, ' jars=', j, ' | 1kg inventory ', inv_before, ' -> ', inv_after, E'\n');
  begin perform public.new_batch_publish(bid, 365); out := concat(out, E'T3 SECOND PUSH WAS ALLOWED (BAD)\n');
  exception when others then get stacked diagnostics err = message_text; out := concat(out, 'T3 second push refused: ', err, E'\n'); end;
  select t.product_id into pid from public.new_recipe_templates t join public.customer_products p on p.id=t.product_id and p.is_active where t.product_id <> 'prod-amla' and t.status <> 'RETIRED' and exists (select 1 from public.new_recipe_template_ingredients i where i.template_id=t.id) order by t.product_id limit 1;
  d := public.new_batch_draft_open(pid);
  select array_agg(i.material_key) into keys from public.new_recipe_ingredients i where i.recipe_id = (d->>'recipeId')::uuid;
  nb := public.new_start_production_from_draft((d->>'draftId')::uuid, 5, keys, '', 'TEST');
  select recipe_id, recipe_snapshot_id into rr, rs from public.new_production_batches where id = (nb->>'batchId')::uuid;
  out := concat(out, 'T6 new batch ', pid, ' ', nb->>'batchCode', ': recipe_linked=', rr is not null, ' snapshot_linked=', rs is not null, E'\n');
  reset role; perform set_config('request.jwt.claims', json_build_object('sub', cust, 'role','authenticated')::text, true); perform set_config('request.jwt.claim.sub', cust::text, true); set local role authenticated;
  out := concat(out, 'T7 customer sees: ', (select jsonb_build_object('jars',available_jars,'available',is_available,'size_stock',size_stock)::text from public.customer_products where id='prod-amla'), E'\n');
  reset role; raise exception E'RESULT\n%', out;
end $$;
-- Block 2
do $$
declare bid uuid; err text; out text := '';
begin
  select id into bid from public.new_production_batches where batch_code='PB-261221-1017';
  begin update public.new_production_batches set recipe_id = null where id = bid; out := concat(out, E'G1 BAD\n'); exception when others then get stacked diagnostics err = message_text; out := concat(out, 'G1 ', err, E'\n'); end;
  begin update public.new_production_batches set recipe_snapshot_id = null where id = bid; out := concat(out, E'G2 BAD\n'); exception when others then get stacked diagnostics err = message_text; out := concat(out, 'G2 ', err, E'\n'); end;
  begin delete from public.new_recipes where id = (select recipe_id from public.new_production_batches where id = bid); out := concat(out, E'G3 BAD\n'); exception when others then get stacked diagnostics err = message_text; out := concat(out, 'G3 ', err, E'\n'); end;
  begin delete from public.new_recipe_snapshots where id = (select recipe_snapshot_id from public.new_production_batches where id = bid); out := concat(out, E'G4 BAD\n'); exception when others then get stacked diagnostics err = message_text; out := concat(out, 'G4 ', err, E'\n'); end;
  raise exception E'RESULT\n%', out;
end $$;
