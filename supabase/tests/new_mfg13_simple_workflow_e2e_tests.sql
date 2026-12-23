-- Rolled-back end-to-end test: Andhra Tomato Pickle (prod-tomato), 40 kg planned, 38 kg finished.
-- Run in the Supabase SQL editor. Everything is rolled back by the final RAISE; read the RESULT text.
do $$
declare
  mfg uuid := '179865f4-0840-435f-bba2-12f9e72fa51a'; cust uuid := '53e4598d-5f0d-47a2-a236-907439df54b3';
  out text := ''; d1 jsonb; d2 jsonb; chk jsonb; st jsonb; keys text[]; bid uuid; code text; v jsonb; n int; x numeric; r record;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', mfg, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', mfg::text, true); set local role authenticated;

  d1 := public.new_batch_draft_open('prod-tomato'); d2 := public.new_batch_draft_open('prod-tomato');
  out := concat(out, E'\n1 draft batch id ', d1->>'batchCode', ' recipeId set=', (d1->>'recipeId') is not null, ' source=', d1->>'recipeSource');
  out := concat(out, E'\n2 reopen returns SAME id: ', (d1->>'batchCode') = (d2->>'batchCode'), ' resumed=', d2->>'resumed');
  perform public.new_batch_draft_set_plan((d1->>'draftId')::uuid, 40, null);
  chk := public.new_production_check('prod-tomato', 40, (d1->>'recipeId')::uuid);
  out := concat(out, E'\n3 production_check ok=', chk->>'ok', ' errors=', chk->'errors', ' ingredients=', jsonb_array_length(chk->'requirements'), ' shortages=', chk->>'shortages');
  begin perform public.new_start_production_from_draft((d1->>'draftId')::uuid, 40, '{}', 'Godown', ''); out := concat(out, E'\n4 FAIL started without physical confirmation');
  exception when others then out := concat(out, E'\n4 pass: blocked without confirmation -> ', sqlerrm); end;
  select array_agg(e->>'materialKey') into keys from jsonb_array_elements(chk->'requirements') e;   -- since new_mfg15 every ingredient must be ticked, whatever the recorded stock
  v := public.new_start_production_from_draft((d1->>'draftId')::uuid, 40, keys, 'Godown', '');
  bid := (v->>'batchId')::uuid; code := v->>'batchCode';
  out := concat(out, E'\n5 started batch ', code, ' (same as draft: ', code = d1->>'batchCode', ') manual confirmations=', jsonb_array_length(v->'manualConfirmations'));
  v := public.new_start_production_from_draft((d1->>'draftId')::uuid, 40, keys, 'Godown', '');
  select count(*) into n from public.new_production_batches where batch_code = code;
  out := concat(out, E'\n6 repeat start returns alreadyStarted=', v->>'alreadyStarted', ', batches with that code: ', n, ' (expect 1)');
  select count(*) into n from public.new_raw_material_lots where manufacturer_user_id = mfg and on_hand_quantity < 0;
  out := concat(out, E'\n7 negative stock lots: ', n, ' (expect 0)');
  begin perform public.new_batch_confirm_quantity(bid, 38, 2); out := concat(out, E'\n8 FAIL quantity accepted before preservation');
  exception when others then out := concat(out, E'\n8 pass: quantity blocked before preservation -> ', sqlerrm); end;
  v := public.new_preservation_confirm_simple(bid, current_date - 1, current_date + 5, current_date, '');
  out := concat(out, E'\n9 preservation completed, batch status ', v->>'batchStatus');
  v := public.new_batch_confirm_quantity(bid, 38, 2);
  out := concat(out, E'\n10 quantity confirmed: planned ', v->>'plannedKg', ' finished ', v->>'finishedKg', ' difference ', v->>'differenceKg', ' status ', v->>'batchStatus');
  begin perform public.new_batch_packing_save(bid, 38, '{"250":40,"500":30,"1000":14}'::jsonb); out := concat(out, E'\n11 FAIL over-allocation accepted');
  exception when others then out := concat(out, E'\n11 pass: over-allocation (39 kg > 38) blocked -> ', sqlerrm); end;
  v := public.new_batch_packing_save(bid, 38, '{"250":40,"500":30,"1000":13}'::jsonb);
  out := concat(out, E'\n12 packaging saved: packed ', v->>'packedKg', ' remaining ', v->>'remainingKg');
  chk := public.new_batch_publish_check(bid);
  out := concat(out, E'\n13 publish check ready=', chk->>'ready', ' needsBestBefore=', chk->>'needsBestBefore', ' blockers=', chk->'blockers');
  begin perform public.new_batch_publish(bid); out := concat(out, E'\n14 FAIL published without best-before');
  exception when others then out := concat(out, E'\n14 pass: asks best-before, never invents it -> ', sqlerrm); end;
  if (chk->>'ready')::boolean then
    v := public.new_batch_publish(bid, 365);
    out := concat(out, E'\n15 pushed: ', v);
    begin perform public.new_batch_publish(bid, 365); out := concat(out, E'\n16 FAIL double push'); exception when others then out := concat(out, E'\n16 pass: second push blocked -> ', sqlerrm); end;
    for r in select size_label, packaged_jars, available_jars, reserved_jars, sold_jars, outlet_jars, is_published from public.new_mfg_finished_stock() where batch_code = code order by size_label loop
      out := concat(out, E'\n17 stock visibility ', r.size_label, ': packaged ', r.packaged_jars, ' available ', r.available_jars, ' reserved ', r.reserved_jars, ' sold ', r.sold_jars, ' outlet ', r.outlet_jars, ' published ', r.is_published);
    end loop;
    for r in select size_label, available_jars from public.new_product_inventory where product_id = 'prod-tomato' and manufacturer_id = mfg order by size_label loop
      out := concat(out, E'\n18 inventory ', r.size_label, ' = ', r.available_jars);
    end loop;
    select available_jars, is_available into r from public.customer_products where id = 'prod-tomato';
    out := concat(out, E'\n19 customer product available_jars=', r.available_jars, ' is_available=', r.is_available);
  end if;
  reset role;
  raise exception E'RESULT%', out;
end $$;
