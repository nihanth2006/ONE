-- Manufacturer redesign: security and isolation tests. Everything runs inside one transaction that is rolled back
-- (the final RAISE EXCEPTION aborts it), so no data is changed. The RESULT lines list pass/FAIL per check.
-- Test users: manufacturer 179865f4-..., plain customers 53e4598d-... (acts as shop owner) and 65f8d3a2-... (unrelated).
do $$
declare
  mfg uuid := '179865f4-0840-435f-bba2-12f9e72fa51a'; shop uuid := '53e4598d-5f0d-47a2-a236-907439df54b3'; other uuid := '65f8d3a2-e898-4689-bca7-20c20fe03ec4';
  out text := ''; n int; v jsonb;
begin
  -- 1. a plain customer cannot read manufacturer dashboards or ledgers
  perform set_config('request.jwt.claims', json_build_object('sub', other, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', other::text, true); set local role authenticated;
  begin perform public.new_mfg_home_overview(); out := concat(out, E'\nFAIL customer read home overview'); exception when others then out := concat(out, E'\npass customer blocked from home overview'); end;
  begin perform public.new_mfg_ledger('raw', 10); out := concat(out, E'\nFAIL customer read ledger'); exception when others then out := concat(out, E'\npass customer blocked from ledgers'); end;
  begin perform public.new_mfg_finished_stock(); out := concat(out, E'\nFAIL customer read finished stock'); exception when others then out := concat(out, E'\npass customer blocked from finished stock'); end;
  -- 2. shop-owner tables expose nothing to an unregistered user
  select count(*) into n from public.new_shop_requests; out := concat(out, E'\n', case when n = 0 then 'pass' else 'FAIL' end, ' unrelated user sees ', n, ' shop requests');
  select count(*) into n from public.new_outlet_stock_listings; out := concat(out, E'\n', case when n = 0 then 'pass' else 'FAIL' end, ' unrelated user sees ', n, ' outlet listings');
  begin perform public.new_shop_submit_request('[]'::jsonb, 'x', ''); out := concat(out, E'\nFAIL non-shop submit'); exception when others then out := concat(out, E'\npass non-shop owner cannot submit a request'); end;
  -- 3. append-only ledgers and price history cannot be edited or deleted by an authenticated user
  begin delete from public.new_outlet_stock_ledger; get diagnostics n = row_count; out := concat(out, E'\n', case when n = 0 then 'pass' else 'FAIL' end, ' outlet ledger delete affected ', n); exception when others then out := concat(out, E'\npass outlet ledger delete blocked'); end;
  begin update public.new_product_price_history set reason = 'x'; get diagnostics n = row_count; out := concat(out, E'\n', case when n = 0 then 'pass' else 'FAIL' end, ' price history update affected ', n); exception when others then out := concat(out, E'\npass price history update blocked'); end;
  begin update public.new_quotation_versions set note = 'x'; get diagnostics n = row_count; out := concat(out, E'\n', case when n = 0 then 'pass' else 'FAIL' end, ' quotation version update affected ', n); exception when others then out := concat(out, E'\npass quotation versions update blocked'); end;
  -- 4. a non-manufacturer cannot publish prices, list outlet stock or save combos
  begin perform public.new_mfg_publish_price('x', '[]'::jsonb, 'r', null); out := concat(out, E'\nFAIL customer published a price'); exception when others then out := concat(out, E'\npass customer cannot publish prices'); end;
  begin perform public.new_mfg_combo_save(null, 't', null, '500g', 1, '[]'::jsonb, true); out := concat(out, E'\nFAIL customer saved combo'); exception when others then out := concat(out, E'\npass customer cannot save combos'); end;
  reset role;
  -- 5. the manufacturer can read the dashboard and all six ledgers
  perform set_config('request.jwt.claims', json_build_object('sub', mfg, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', mfg::text, true); set local role authenticated;
  v := public.new_mfg_home_overview(); out := concat(out, E'\n', case when v is not null then 'pass' else 'FAIL' end, ' manufacturer home overview returned data');
  perform public.new_mfg_ledger('raw', 5); perform public.new_mfg_ledger('production', 5); perform public.new_mfg_ledger('finished', 5);
  perform public.new_mfg_ledger('sales', 5); perform public.new_mfg_ledger('outlet', 5); perform public.new_mfg_ledger('adjustments', 5);
  out := concat(out, E'\npass all six ledgers readable by the manufacturer');
  reset role;
  raise exception E'RESULT%', out;
end $$;
