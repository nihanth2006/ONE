-- Direct production: rolled-back end-to-end tests (the final RAISE EXCEPTION aborts the transaction, so nothing is kept).
-- Run each block separately in the SQL editor; the RESULT lines list pass / FAIL.
-- Users: manufacturer 179865f4-... (has raw stock: lemons, sunflower oil), plain customer 65f8d3a2-...
-- Pickle used: prod-avakaya, which previously failed with "not assigned to your manufacturing unit" and "no verified recipe".

-- Block 1: previously blocked pickle -> recipe created and used immediately -> production started, FIFO, snapshot, QC gates
do $$
declare
  mfg uuid := '179865f4-0840-435f-bba2-12f9e72fa51a'; other uuid := '65f8d3a2-e898-4689-bca7-20c20fe03ec4';
  out text := ''; v jsonb; rid uuid; rid2 uuid; bid uuid; q numeric; snap uuid; cnt int;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', mfg, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', mfg::text, true); set local role authenticated;
  select count(*) into cnt from public.new_my_assigned_products(); out := concat(out, E'\n', case when cnt >= 56 then 'pass' else 'FAIL' end, ' picker lists ', cnt, ' pickles');
  v := public.new_production_check('prod-avakaya', 10);
  out := concat(out, E'\n', case when (v->>'errors') ilike '%not assigned%' or (v->>'errors') ilike '%verified recipe%' then 'FAIL' else 'pass' end, ' no assignment/verification wording: ', v->>'errors');
  begin perform public.new_recipe_save('prod-avakaya', null, 7, 'x', '[]'::jsonb); out := concat(out, E'\nFAIL empty recipe saved'); exception when others then out := concat(out, E'\npass empty recipe rejected'); end;
  begin perform public.new_recipe_save('prod-avakaya', null, 7, 'x', '[{"materialName":"Lemons","quantityPerKg":0}]'::jsonb); out := concat(out, E'\nFAIL zero quantity saved'); exception when others then out := concat(out, E'\npass zero quantity rejected'); end;
  rid := public.new_recipe_save('prod-avakaya', null, null, 'Mix and fill jars.', '[{"materialName":"Lemons","quantityPerKg":0.8,"unit":"kg"},{"materialName":"Sunflower Oil","quantityPerKg":0.2,"unit":"kg"}]'::jsonb);
  v := public.new_production_check('prod-avakaya', 10);
  out := concat(out, E'\n', case when (v->>'ok')::boolean then 'FAIL' else 'pass' end, ' blocked without maturation days');
  rid := public.new_recipe_save('prod-avakaya', null, 7, 'Mix and fill jars.', '[{"materialName":"Lemons","quantityPerKg":0.8,"unit":"kg"},{"materialName":"Sunflower Oil","quantityPerKg":0.2,"unit":"kg"}]'::jsonb);
  v := public.new_production_check('prod-avakaya', 10, rid);
  out := concat(out, E'\n', case when (v->>'ok')::boolean then 'pass' else 'FAIL' end, ' check ok for an unapproved recipe (status ', v->>'recipeStatus', ')');
  begin perform public.new_start_production('prod-avakaya', 2000, 'Store A', 'test', current_date, rid); out := concat(out, E'\nFAIL oversize batch started'); exception when others then out := concat(out, E'\npass oversize batch blocked'); end;
  v := public.new_start_production('prod-avakaya', 10, 'Store A', 'test batch', current_date, rid);
  bid := (v->>'batchId')::uuid;
  select recipe_snapshot_id into snap from public.new_production_batches where id = bid;
  out := concat(out, E'\n', case when snap is not null then 'pass' else 'FAIL' end, ' production started with a recipe snapshot');
  select coalesce(sum(quantity),0) into q from public.new_batch_lot_consumption where batch_id = bid and material_key='lemons';
  out := concat(out, E'\n', case when q = 8 then 'pass' else 'FAIL' end, ' FIFO consumed lemons ', q);
  select count(*) into cnt from public.new_raw_material_ledger where ref_id = bid::text;
  out := concat(out, E'\n', case when cnt >= 4 then 'pass' else 'FAIL' end, ' inventory ledger rows ', cnt);
  v := public.new_batch_publish_check(bid);
  out := concat(out, E'\n', case when (v->>'ready')::boolean or (v->>'blockers') ilike '%not assigned%' then 'FAIL' else 'pass' end, ' publish still blocked by QC/preservation/packaging, no assignment blocker');
  begin perform public.new_batch_set_shelf_life(bid, 180, 'x'); out := concat(out, E'\nFAIL shelf life without basis'); exception when others then out := concat(out, E'\npass shelf life needs a basis'); end;
  perform public.new_batch_set_shelf_life(bid, 180, 'Manufacturer stability record');
  rid2 := public.new_recipe_save('prod-avakaya', 90, 9, 'edited', '[{"materialName":"Lemons","quantityPerKg":0.5,"unit":"kg"}]'::jsonb);
  select count(*) into cnt from public.new_recipe_snapshots where id = snap and (snapshot->'ingredients'->0->>'quantityPerKg')::numeric in (0.8, 0.2);
  out := concat(out, E'\n', case when cnt = 1 then 'pass' else 'FAIL' end, ' batch snapshot unchanged by a later recipe edit');
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', other, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', other::text, true); set local role authenticated;
  begin perform public.new_production_check('prod-avakaya', 5); out := concat(out, E'\nFAIL customer ran production check'); exception when others then out := concat(out, E'\npass customer blocked from production check'); end;
  begin perform public.new_start_production('prod-avakaya', 5); out := concat(out, E'\nFAIL customer started production'); exception when others then out := concat(out, E'\npass customer blocked from starting production'); end;
  begin perform public.new_recipe_save('prod-avakaya', null, 7, 'x', '[{"materialName":"Lemons","quantityPerKg":1}]'::jsonb); out := concat(out, E'\nFAIL customer saved recipe'); exception when others then out := concat(out, E'\npass customer blocked from saving recipes'); end;
  reset role;
  raise exception E'RESULT%', out;
end $$;

-- Block 2: expired and quarantined raw material can never be consumed
do $$
declare mfg uuid := '179865f4-0840-435f-bba2-12f9e72fa51a'; out text := ''; v jsonb; rid uuid;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', mfg, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', mfg::text, true); set local role authenticated;
  rid := public.new_recipe_save('prod-avakaya', null, 7, 'n', '[{"materialName":"Sunflower Oil","quantityPerKg":0.2,"unit":"kg"}]'::jsonb);
  v := public.new_production_check('prod-avakaya', 10, rid);
  out := concat(out, E'\n', case when (v->>'ok')::boolean then 'pass' else 'FAIL' end, ' fresh oil usable');
  reset role;
  update public.new_raw_material_lots set expiry_date = current_date - 1 where manufacturer_user_id = mfg and material_key = 'sunflower oil';
  perform set_config('request.jwt.claims', json_build_object('sub', mfg, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', mfg::text, true); set local role authenticated;
  v := public.new_production_check('prod-avakaya', 10, rid);
  out := concat(out, E'\n', case when (v->>'ok')::boolean then 'FAIL' else 'pass' end, ' expired oil blocks production');
  begin perform public.new_start_production('prod-avakaya', 10, 'S', 'n', current_date, rid); out := concat(out, E'\nFAIL started with expired oil'); exception when others then out := concat(out, E'\npass start refused with expired oil'); end;
  reset role;
  update public.new_raw_material_lots set expiry_date = '2027-06-30', status = 'QUARANTINE' where manufacturer_user_id = mfg and material_key = 'sunflower oil';
  perform set_config('request.jwt.claims', json_build_object('sub', mfg, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', mfg::text, true); set local role authenticated;
  v := public.new_production_check('prod-avakaya', 10, rid);
  out := concat(out, E'\n', case when (v->>'ok')::boolean then 'FAIL' else 'pass' end, ' quarantined lot not usable');
  reset role;
  raise exception E'RESULT%', out;
end $$;
