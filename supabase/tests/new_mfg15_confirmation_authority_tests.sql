-- new_mfg15: the manufacturer's ingredient tick is the only authority to start production. ONE transaction, ROLLED BACK by the final RAISE (read the RESULT text).
-- Real manufacturer / customer accounts under RLS. Setup uses the real opening-stock function (nothing is inserted directly except where noted).
create temp table t_res (seq serial primary key, id text, scenario text, expected text, actual text, passed boolean) on commit drop;
grant all on t_res to authenticated; grant all on t_res_seq_seq to authenticated;
create function pg_temp.t_as(p uuid) returns void language plpgsql as $$ begin execute 'reset role'; perform set_config('request.jwt.claims', json_build_object('sub', p, 'role','authenticated')::text, true); perform set_config('request.jwt.claim.sub', p::text, true); execute 'set local role authenticated'; end $$;
create function pg_temp.t_ok(i text, s text, e text, a text, ok boolean) returns void language sql as $$ insert into t_res(id,scenario,expected,actual,passed) values (i,s,e,coalesce(a,'<null>'),coalesce(ok,false)); $$;
do $$
declare
  mfg uuid := '179865f4-0840-435f-bba2-12f9e72fa51a'; cust uuid := '53e4598d-5f0d-47a2-a236-907439df54b3';
  d jsonb; chk jsonb; v jsonb; v2 jsonb; msg text; n int; n2 int; x numeric; y numeric; r record; bid uuid; code text; ev text := 'Physical count PC-MFG15, E2E';
  req jsonb := '{}'::jsonb; keys text[]; k text; lots_before int; sum_before numeric; sum_after numeric; ledger_bad int; setup_note text := '';
  gk constant text := 'gongura leaves (red-stem)'; ck constant text := 'dry red chilli (whole)'; lk constant text := 'garlic cloves';
  ok_ constant text := 'groundnut oil'; mk constant text := 'mustard seeds'; sk constant text := 'salt (iodised/non-iodised, food grade)';
begin
  perform pg_temp.t_as(mfg);
  d := public.new_batch_draft_open('prod-gongura');
  perform public.new_batch_draft_set_plan((d->>'draftId')::uuid, 20, (d->>'recipeId')::uuid);
  chk := public.new_production_check('prod-gongura', 20, (d->>'recipeId')::uuid);
  select jsonb_object_agg(e->>'materialKey', (e->>'required')::numeric) into req from jsonb_array_elements(chk->'requirements') e;
  select array_agg(e->>'materialKey') into keys from jsonb_array_elements(chk->'requirements') e;
  -- recorded-stock situations: gongura SUFFICIENT, chilli INSUFFICIENT (40%), garlic ZERO, oil EXPIRED, mustard ZERO, salt SUFFICIENT
  perform public.new_raw_opening_stock(gk, round((req->>gk)::numeric*2,3), 10, current_date+90, 'Godown', ev, 'Own stock');
  perform public.new_raw_opening_stock(ck, round((req->>ck)::numeric*0.4,3), 300, current_date+200, 'Godown', ev, 'Own stock');
  perform public.new_raw_opening_stock(sk, round((req->>sk)::numeric*1.5,3), 20, current_date+300, 'Godown', ev, 'Own stock');
  begin perform public.new_raw_opening_stock(ok_, round((req->>ok_)::numeric*2,3), 180, current_date-1, 'Godown', ev, 'Own stock');
  exception when others then
    reset role; insert into public.new_raw_material_lots (manufacturer_user_id, material_key, material_name, unit, received_quantity, on_hand_quantity, unit_cost, expiry_date, status, supplier_name, received_at)
      select mfg, ok_, ok_, 'kg', round((req->>ok_)::numeric*2,3), round((req->>ok_)::numeric*2,3), 180, current_date-1, 'ACTIVE', 'Own stock', now() - interval '60 days';
    setup_note := ' (expired lot inserted directly in the rolled-back test: the opening-stock function refuses past expiry dates)';
    perform pg_temp.t_as(mfg);
  end;
  select count(*), coalesce(sum(on_hand_quantity),0) into lots_before, sum_before from public.new_raw_material_lots where manufacturer_user_id = mfg;
  perform pg_temp.t_ok('CA-001','Setup: recorded stock = sufficient (gongura, salt), insufficient (chilli 40%), zero (garlic, mustard), expired (oil)'||setup_note,
    'the server still reports the different states (informational only)',
    (select string_agg((e->>'materialKey')||'='||(e->>'status'), ', ' order by e->>'materialKey') from jsonb_array_elements(public.new_production_check('prod-gongura', 20, (d->>'recipeId')::uuid)->'requirements') e), true);

  -- Scenario 6: one tick missing
  select array_agg(u.kk) into keys from unnest(keys) as u(kk) where u.kk <> lk;
  begin perform public.new_start_production_from_draft((d->>'draftId')::uuid, 20, keys, 'Godown', '');
    perform pg_temp.t_ok('CA-002','Scenario 6: garlic not ticked','Refused, asking to confirm garlic, no stock wording','Started (BUG)', false);
  exception when others then
    perform pg_temp.t_ok('CA-002','Scenario 6: garlic not ticked','Refused, asking to confirm garlic, no stock wording', sqlerrm, sqlerrm ilike '%Please confirm the ingredient%Garlic%' and sqlerrm !~* 'stock|insufficient|short|enough|available'); end;
  select count(*) into n from public.new_production_batches where batch_code = d->>'batchCode';
  perform pg_temp.t_ok('CA-003','Scenario 6: the refused attempt created no batch and changed no stock','0 batches, stock unchanged',
    format('batches=%s lots_unchanged=%s', n, (select coalesce(sum(on_hand_quantity),0) from public.new_raw_material_lots where manufacturer_user_id = mfg) = sum_before), n = 0 and (select coalesce(sum(on_hand_quantity),0) from public.new_raw_material_lots where manufacturer_user_id = mfg) = sum_before);
  -- Scenarios 1-5: every ingredient ticked
  select array_agg(e->>'materialKey') into keys from jsonb_array_elements(chk->'requirements') e;
  begin v := public.new_start_production_from_draft((d->>'draftId')::uuid, 20, keys, 'Godown', 'MFG15');
    bid := (v->>'batchId')::uuid; code := v->>'batchCode';
    select status into msg from public.new_production_batches where id = bid;
    perform pg_temp.t_ok('CA-004','Scenarios 1-5: all six ingredients ticked (sufficient, zero, insufficient, expired recorded stock) -> production starts','batch IN_PRODUCTION', format('%s %s', code, msg), msg = 'IN_PRODUCTION');
  exception when others then perform pg_temp.t_ok('CA-004','Scenarios 1-5: all ticked -> production starts','batch IN_PRODUCTION','ERROR: '||sqlerrm, false); end;
  -- inventory truth
  select coalesce(sum(quantity),0) into x from public.new_batch_lot_consumption where batch_id = bid and material_key = gk;
  perform pg_temp.t_ok('CA-005','Scenario 1 (sufficient): consumed exactly the requirement from recorded stock, no unrecorded use','consumed = required, unrecorded 0', format('consumed=%s required=%s unrecorded=%s', x, req->>gk, (select unrecorded_qty from public.new_batch_ingredient_confirmations where batch_id = bid and material_key = gk)), x = (req->>gk)::numeric and (select unrecorded_qty from public.new_batch_ingredient_confirmations where batch_id = bid and material_key = gk) = 0);
  select coalesce(sum(quantity),0) into x from public.new_batch_lot_consumption where batch_id = bid and material_key = ck;
  select * into r from public.new_batch_ingredient_confirmations where batch_id = bid and material_key = ck;
  perform pg_temp.t_ok('CA-006','Scenario 3 (insufficient): only the recorded 40% was consumed; the other 60% is kept as unrecorded use; lot is 0, never negative','consumed 40%, unrecorded 60%, on_hand 0', format('consumed=%s unrecorded=%s required=%s on_hand=%s', x, r.unrecorded_qty, r.required_qty, (select on_hand_quantity from public.new_raw_material_lots where manufacturer_user_id = mfg and material_key = ck)), x = round((req->>ck)::numeric*0.4,3) and r.unrecorded_qty = (req->>ck)::numeric - x and (select on_hand_quantity from public.new_raw_material_lots where manufacturer_user_id = mfg and material_key = ck) = 0);
  select * into r from public.new_batch_ingredient_confirmations where batch_id = bid and material_key = lk;
  select count(*) into n from public.new_raw_material_lots where manufacturer_user_id = mfg and material_key = lk;
  perform pg_temp.t_ok('CA-007','Scenario 2 (zero stock): nothing consumed, whole requirement kept as unrecorded use, no stock lot created','consumed 0, unrecorded = required, 0 lots', format('consumed=%s unrecorded=%s required=%s lots=%s', r.recorded_consumed_qty, r.unrecorded_qty, r.required_qty, n), r.recorded_consumed_qty = 0 and r.unrecorded_qty = r.required_qty and n = 0);
  select * into r from public.new_batch_ingredient_confirmations where batch_id = bid and material_key = ok_;
  perform pg_temp.t_ok('CA-008','Scenario 4 (expired recorded stock): expired lot untouched, requirement kept as unrecorded use','consumed 0, lot unchanged', format('consumed=%s unrecorded=%s expired_lot_on_hand=%s', r.recorded_consumed_qty, r.unrecorded_qty, (select on_hand_quantity from public.new_raw_material_lots where manufacturer_user_id = mfg and material_key = ok_)), r.recorded_consumed_qty = 0 and r.unrecorded_qty = r.required_qty and (select on_hand_quantity from public.new_raw_material_lots where manufacturer_user_id = mfg and material_key = ok_) = round((req->>ok_)::numeric*2,3));
  select count(*), coalesce(sum(on_hand_quantity),0) into n, sum_after from public.new_raw_material_lots where manufacturer_user_id = mfg;
  select coalesce(sum(quantity),0) into x from public.new_batch_lot_consumption where batch_id = bid;
  perform pg_temp.t_ok('CA-009','No fake stock: lot count unchanged, total on-hand fell by exactly the recorded consumption','lots same, delta = consumed', format('lots %s->%s, on_hand %s->%s, consumed=%s', lots_before, n, sum_before, sum_after, x), n = lots_before and abs((sum_before - sum_after) - x) < 0.0005);
  select count(*) into n from public.new_raw_material_lots where on_hand_quantity < 0 or reserved_quantity < 0;
  perform pg_temp.t_ok('CA-010','Inventory balances never negative','0 negative lots', n::text, n = 0);
  select count(*) into ledger_bad from public.new_raw_material_ledger g join public.new_raw_material_lots l on l.id = g.lot_id where l.manufacturer_user_id = mfg and g.ref_type = 'batch' and g.ref_id = bid::text and g.entry_type not in ('RESERVED','CONSUMED');
  perform pg_temp.t_ok('CA-011','The start wrote only RESERVED/CONSUMED ledger entries (nothing RECEIVED, ADJUSTED or invented)','0 other entries', ledger_bad::text, ledger_bad = 0);
  select count(*), coalesce(sum(unrecorded_qty),0) into n, y from public.new_batch_manual_confirmations where batch_id = bid;
  select count(*) into n2 from public.new_batch_ingredient_confirmations where batch_id = bid;
  perform pg_temp.t_ok('CA-012','Confirmation recorded: every ingredient has a confirmation row; unrecorded use listed separately for reconciliation','6 confirmations, 4 unrecorded rows (chilli, garlic, oil, mustard)', format('confirmations=%s unrecorded_rows=%s unrecorded_total=%s', n2, n, y), n2 = 6 and n = 4);
  v2 := public.new_start_production_from_draft((d->>'draftId')::uuid, 20, keys, 'Godown', 'MFG15');
  select count(*) into n from public.new_production_batches where batch_code = code; select coalesce(sum(quantity),0) into y from public.new_batch_lot_consumption where batch_id = bid;
  perform pg_temp.t_ok('CA-013','Starting twice is idempotent (no second batch, no double consumption)','alreadyStarted, 1 batch, same consumption', format('alreadyStarted=%s batches=%s consumed=%s', v2->>'alreadyStarted', n, y), (v2->>'alreadyStarted')::boolean and n = 1 and y = x);
  -- legacy direct start must not block on stock either (older app builds)
  begin v := public.new_start_production('prod-gongura', 5, 'Godown', 'legacy', current_date, (d->>'recipeId')::uuid);   -- legacy path only reads the manufacturer's own recipes
    perform pg_temp.t_ok('CA-014','Legacy direct start (older builds), stock mostly zero/short, no longer refuses','batch created, unrecorded use recorded', format('%s unrecorded_rows=%s', v->>'batchCode', (select count(*) from public.new_batch_manual_confirmations where batch_id = (v->>'batchId')::uuid)), (select count(*) from public.new_batch_manual_confirmations where batch_id = (v->>'batchId')::uuid) > 0);
  exception when others then perform pg_temp.t_ok('CA-014','Legacy direct start with no recorded stock','batch created','ERROR: '||sqlerrm, false); end;
  perform pg_temp.t_as(cust);
  select count(*) into n from public.new_batch_ingredient_confirmations; select count(*) into n2 from public.new_batch_manual_confirmations;
  perform pg_temp.t_ok('CA-015','RLS: a customer cannot read confirmation or unrecorded-use records','0 / 0', format('%s / %s', n, n2), n = 0 and n2 = 0);
  reset role;
  raise exception E'RESULT\n%', (select string_agg(id||' | '||scenario||' | EXP: '||expected||' | ACT: '||actual||' | '||case when passed then 'PASS' else 'FAIL' end, E'\n' order by seq) from t_res);
end $$;
