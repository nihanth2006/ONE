-- PicklePro · new_mfg10b · jar packaging + Make Available + customer availability + overselling · DB suite
-- One transaction, rolled back by the final exception. Run the whole file in ONE execute_sql call.
create temp table t_res (seq serial primary key, test_name text, passed boolean, detail text) on commit drop;
grant all on t_res to authenticated, anon;
grant all on t_res_seq_seq to authenticated, anon;
create function pg_temp.t_as(p text) returns void language plpgsql as $$
begin execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', '11111111-0000-4000-8000-00000000000' || p, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated'; end $$;
create function pg_temp.t_svc() returns void language plpgsql as $$
begin execute 'reset role'; perform set_config('request.jwt.claims', json_build_object('role','service_role')::text, true); end $$;
create function pg_temp.t_ok(n text, ok boolean, d text default '') returns void language sql as $$
  insert into t_res (test_name, passed, detail) values (n, coalesce(ok, false), coalesce(d, '')); $$;
create function pg_temp.t_deny(n text, stmt text, pat text default '%') returns void language plpgsql as $$
begin execute stmt; insert into t_res (test_name, passed, detail) values (n, false, 'was allowed');
exception when others then insert into t_res (test_name, passed, detail) values (n, sqlerrm ilike pat, sqlerrm); end $$;

do $$
declare
  mA uuid := '11111111-0000-4000-8000-000000000002'; mB uuid := '11111111-0000-4000-8000-000000000009'; sup uuid := '11111111-0000-4000-8000-000000000003';
  prod text := 'prod-avakaya'; conv text; tpl uuid; rid uuid; ing record; fpo uuid; v jsonb; b1 uuid; b2 uuid; b3 uuid; leg uuid; n int; x numeric;
  planned numeric := 10; sizes0 jsonb; ord jsonb; msg text;
begin
  perform pg_temp.t_svc();
  insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at)
    values (mB, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'e2e.manufacturer.b@picklepro.test', '', now(), now(), now()) on conflict (id) do nothing;
  insert into public.manufacturer_profiles (id, company_name, status) values (mB, 'E2E Manufacturer B', 'APPROVED') on conflict (id) do update set status = 'APPROVED';
  insert into public.platform_user_roles (user_id, role_id) values (mB, 'manufacturer') on conflict do nothing;
  select id into tpl from public.new_recipe_templates where product_id = prod and status <> 'RETIRED' limit 1;
  select sizes into sizes0 from public.customer_products where id = prod;
  update public.manufacturer_profiles set fssai_number = 'E2E-FSSAI-0001', fssai_expiry_date = '2099-12-31' where id = mA;

  -- exact jar arithmetic (pure function)
  perform pg_temp.t_ok('J1 30 kg as 10 x 1 kg = 10.000 kg', public.new_pack_compute_kg('{"1000":10}') = 10);
  perform pg_temp.t_ok('J1 30 kg alternative: 20 x 500 g = 10.000 kg', public.new_pack_compute_kg('{"500":20}') = 10);
  perform pg_temp.t_ok('J1 30 kg alternative: 50 x 100 g = 5.000 kg', public.new_pack_compute_kg('{"100":50}') = 5);
  perform pg_temp.t_ok('J1 mixed 10x100g + 4x250g + 2x500g + 1x1kg = 4.000 kg (sizes are summed, not alternatives)', public.new_pack_compute_kg('{"100":10,"250":4,"500":2,"1000":1}') = 4);
  perform pg_temp.t_ok('J2 exact decimals: 3 x 100 g = exactly 0.3 kg, 7 x 250 g = exactly 1.75 kg, 333 x 100 g = exactly 33.3 kg',
    public.new_pack_compute_kg('{"100":3}') = 0.3 and public.new_pack_compute_kg('{"250":7}') = 1.75 and public.new_pack_compute_kg('{"100":333}') = 33.3);
  perform pg_temp.t_deny('J3 fractional jar count refused (2.5 x 500 g)', $q$select public.new_pack_compute_kg('{"500":2.5}')$q$, '%whole number%');
  perform pg_temp.t_deny('J3 negative jar count refused', $q$select public.new_pack_compute_kg('{"500":-1}')$q$, '%cannot be negative%');
  perform pg_temp.t_deny('J3 unknown jar size refused (750 g)', $q$select public.new_pack_compute_kg('{"750":1}')$q$, '%Unsupported jar size%');
  perform pg_temp.t_deny('J3 text instead of a number refused', $q$select public.new_pack_compute_kg('{"500":"2"}')$q$, '%must be a number%');
  perform pg_temp.t_deny('J3 zero jars refused', $q$select public.new_pack_compute_kg('{"500":0}')$q$, '%at least one jar%');

  -- fixtures: verified recipe, product assignment, stocked ingredients (same path as production)
  perform pg_temp.t_as('2');
  insert into public.new_business_conversations (id, manufacturer_user_id, manufacturer_name, supplier_user_id, supplier_name, ingredient_name, required_quantity, unit)
    values ('c', mA, 'Test Pickles Pvt', sup, 'Test Supplier', 'Stock', 1, 'kg') returning id into conv;
  perform pg_temp.t_as('7');
  perform public.new_admin_template_set_validation(tpl, 180, 2, 'TEST lab evidence LR-E2E-010 (rolled back)', 'Test Laboratory');
  perform public.new_recipe_template_verify(tpl);
  perform public.new_admin_assign_product(prod, mA, 'e2e', 'e2e fixture (one-time product assignment)');
  perform pg_temp.t_as('2');
  rid := public.new_recipe_use_verified_template(tpl);
  for ing in select material_name, quantity_per_kg from public.new_recipe_template_ingredients where template_id = tpl loop
    perform pg_temp.t_svc();
    insert into public.new_purchase_orders (manufacturer_user_id, manufacturer_name, supplier_user_id, supplier_name, conversation_id, material_name, quantity, unit, price_per_unit, total_amount, status, payment_status)
      values (mA, 'Test Pickles Pvt', sup, 'Test Supplier', conv, ing.material_name, ceil(ing.quantity_per_kg * planned * 4), 'kg', 10, ceil(ing.quantity_per_kg * planned * 4) * 10, 'DISPATCHED', 'PAID') returning id into fpo;
    perform pg_temp.t_as('2');
    perform public.new_receive_material(fpo, ceil(ing.quantity_per_kg * planned * 4), 0, null, 'A', null, current_date + 300, 'Bay 2', '', '{}');
  end loop;

  -- batch 1: produced 10 kg, wastage 1 kg -> finished cap 9 kg
  v := public.new_start_production(prod, planned, 'Bay 3', 'e2e', current_date); b1 := (v ->> 'batchId')::uuid;
  perform public.new_complete_production(b1, 10, 1);
  perform pg_temp.t_deny('P0 packaging refused while preservation is not verified (batch is MATURING)', format($q$select public.new_batch_packing_save(%L, 9, '{"1000":5}')$q$, b1), '%only after quality is approved%');
  perform public.new_preservation_verify_complete(b1, 15, 33, null, 'verified');
  perform pg_temp.t_deny('P0 packaging refused before QC approval (batch QC_PENDING)', format($q$select public.new_batch_packing_save(%L, 9, '{"1000":5}')$q$, b1), '%only after quality is approved%');
  perform pg_temp.t_ok('P0 the old 9-argument QC signature (jar counts + immediate stock) no longer exists', not exists (select 1 from pg_proc where proname = 'new_qc_inspect' and pronargs = 9 and pronamespace = 'public'::regnamespace));
  v := public.new_qc_inspect(b1, 'APPROVED', 4, 4, 4, 4, 3.6, 'Passed');
  perform pg_temp.t_ok('Q1 QC approval records only the quality result: batch QC_APPROVED, NO finished stock, NO inventory, NOTHING visible to customers',
    (select status from public.new_production_batches where id = b1) = 'QC_APPROVED' and (select count(*) from public.new_finished_batch_stock where batch_id = b1) = 0
    and (select coalesce(sum(available_jars), 0) from public.new_product_inventory where product_id = prod and manufacturer_id = mA) = 0 and (select available_jars from public.customer_products where id = prod) = 0
    and not (select is_available from public.customer_products where id = prod), v::text);

  -- publish blocked until packing is recorded
  v := public.new_batch_publish_check(b1);
  perform pg_temp.t_ok('M1 readiness check lists the exact reason: packaging not recorded', not (v ->> 'ready')::boolean and v ->> 'blockers' ilike '%packaging has not been recorded%', v::text);
  perform pg_temp.t_deny('M1 Make Available refused with that reason', format($q$select public.new_batch_publish(%L)$q$, b1), '%Cannot make available:%packaging has not been recorded%');

  -- packing validation (server-side)
  perform pg_temp.t_deny('P1 jars above the finished quantity refused (10 x 1 kg = 10 kg > 9 kg)', format($q$select public.new_batch_packing_save(%L, 9, '{"1000":10}')$q$, b1), '%exceeds the finished quantity%');
  perform pg_temp.t_deny('P1 finished quantity above produced minus wastage refused (9.5 > 9)', format($q$select public.new_batch_packing_save(%L, 9.5, '{"1000":5}')$q$, b1), '%cannot exceed produced%');
  perform pg_temp.t_deny('P1 finished quantity with a hidden 4th decimal refused (no silent rounding)', format($q$select public.new_batch_packing_save(%L, 8.9999, '{"1000":5}')$q$, b1), '%at most 3 decimal%');
  perform pg_temp.t_deny('P1 fractional jars refused', format($q$select public.new_batch_packing_save(%L, 9, '{"500":2.5}')$q$, b1), '%whole number%');
  perform pg_temp.t_deny('P1 no jars refused', format($q$select public.new_batch_packing_save(%L, 9, '{}')$q$, b1), '%at least one jar%');
  perform pg_temp.t_ok('P1 failed attempts stored nothing', (select count(*) from public.new_batch_packing where batch_id = b1) = 0);
  perform pg_temp.t_as('9');
  perform pg_temp.t_deny('P2 another manufacturer cannot pack this batch', format($q$select public.new_batch_packing_save(%L, 9, '{"1000":5}')$q$, b1), '%not found%');
  perform pg_temp.t_as('1');
  perform pg_temp.t_deny('P2 a customer cannot pack', format($q$select public.new_batch_packing_save(%L, 9, '{"1000":5}')$q$, b1));
  perform pg_temp.t_as('5');
  perform pg_temp.t_deny('P2 an unrelated user cannot pack', format($q$select public.new_batch_packing_save(%L, 9, '{"1000":5}')$q$, b1));
  perform pg_temp.t_as('2');
  v := public.new_batch_packing_save(b1, 9, '{"1000":3,"500":2,"250":4}');
  perform pg_temp.t_ok('TEST 9 finished 9 kg packed as 3x1kg + 2x500g + 4x250g = exactly 5.000 kg packed, 4.000 kg remaining, stored with user and date',
    (v ->> 'packedKg')::numeric = 5 and (v ->> 'remainingKg')::numeric = 4 and (select packed_by = mA and packed_at is not null and finished_kg = 9 from public.new_batch_packing where batch_id = b1), v::text);
  v := public.new_batch_packing_save(b1, 9, '{"1000":4,"500":2,"250":4}');
  perform pg_temp.t_ok('P3 re-saving updates the SAME record (no duplicate packing rows); both saves are in the audit history',
    (select count(*) from public.new_batch_packing where batch_id = b1) = 1 and (select count(*) from public.new_batch_packing_history where batch_id = b1) = 2 and (v ->> 'packedKg')::numeric = 6);
  perform pg_temp.t_as('9');
  perform pg_temp.t_ok('P3 another manufacturer reads zero packing rows / publications (RLS)', (select count(*) from public.new_batch_packing) = 0 and (select count(*) from public.new_batch_publications) = 0);
  perform pg_temp.t_as('2');
  perform pg_temp.t_deny('P3 direct insert into the packing table is not allowed (RLS)', format($q$insert into public.new_batch_packing (batch_id, manufacturer_user_id, finished_kg, jars, packed_kg, remaining_kg, packed_by) values (%L, %L, 9, '{}', 1, 8, %L)$q$, b1, mA, mA));

  -- Make Available: exact reasons
  perform pg_temp.t_svc();
  update public.manufacturer_profiles set fssai_number = '' where id = mA;
  perform pg_temp.t_as('2');
  v := public.new_batch_publish_check(b1);
  perform pg_temp.t_ok('M2 missing FSSAI licence is a named blocker', not (v ->> 'ready')::boolean and v ->> 'blockers' ilike '%FSSAI licence number is missing%', v::text);
  perform pg_temp.t_svc();
  update public.manufacturer_profiles set fssai_number = 'E2E-FSSAI-0001', fssai_expiry_date = '2020-01-01' where id = mA;
  perform pg_temp.t_as('2');
  perform pg_temp.t_ok('M2 expired FSSAI licence is a named blocker', (public.new_batch_publish_check(b1) ->> 'blockers') ilike '%FSSAI licence expired%');
  perform pg_temp.t_svc();
  update public.manufacturer_profiles set fssai_expiry_date = '2099-12-31' where id = mA;
  perform pg_temp.t_as('2');
  v := public.new_batch_publish_check(b1);
  perform pg_temp.t_ok('M3 batch 1 is ready: recipe, shelf life, preservation, QC, packaging, product info, licence all satisfied', (v ->> 'ready')::boolean and jsonb_array_length(v -> 'blockers') = 0, v::text);
  perform pg_temp.t_as('9');
  perform pg_temp.t_deny('M3 another manufacturer cannot publish this batch', format($q$select public.new_batch_publish(%L)$q$, b1), '%not found%');
  perform pg_temp.t_as('1');
  perform pg_temp.t_deny('M3 a customer cannot publish', format($q$select public.new_batch_publish(%L)$q$, b1));
  perform pg_temp.t_as('7');
  perform pg_temp.t_deny('M3 even a super admin cannot publish for a manufacturer (no admin path, no admin step)', format($q$select public.new_batch_publish(%L)$q$, b1));
  perform pg_temp.t_as('2');
  perform pg_temp.t_ok('M3 nothing is published yet: customers still see no stock', (select available_jars from public.customer_products where id = prod) = 0 and (select count(*) from public.new_batch_publications) = 0);

  v := public.new_batch_publish(b1);
  perform pg_temp.t_ok('TEST 12 manufacturer clicks Make Available -> 3 size lines, 10 jars', (v ->> 'sizesPublished')::int = 3 and (v ->> 'jarsPublished')::int = 10, v::text);
  perform pg_temp.t_ok('TEST 12 finished stock rows created with expiry = production date + validated shelf life (180)',
    (select count(*) from public.new_finished_batch_stock where batch_id = b1) = 3 and (select min(expiry_date - manufactured_on) from public.new_finished_batch_stock where batch_id = b1) = 180);
  perform pg_temp.t_ok('TEST 12 publication recorded with the manufacturer id and a timestamp',
    (select count(*) from public.new_batch_publications where batch_id = b1 and published_by = mA and published_at is not null) = 3);
  perform pg_temp.t_ok('TEST 13 customer-facing availability updated: product is available with 4 x 1 kg, 2 x 500 g, 4 x 250 g',
    (select is_available and available_jars = 10 and (size_stock ->> '1 kg')::int = 4 and (size_stock ->> '500 g')::int = 2 and (size_stock ->> '250 g')::int = 4 from public.customer_products where id = prod));
  perform pg_temp.t_deny('M4 publishing the same batch twice is refused (no duplicate stock)', format($q$select public.new_batch_publish(%L)$q$, b1), '%already been made available%');
  perform pg_temp.t_ok('M4 still exactly 3 stock rows and 10 jars after the duplicate attempt', (select count(*) from public.new_finished_batch_stock where batch_id = b1) = 3 and (select sum(available_jars) from public.new_product_inventory where product_id = prod and manufacturer_id = mA) = 10);
  perform pg_temp.t_deny('M4 packing is locked after publication', format($q$select public.new_batch_packing_save(%L, 9, '{"1000":1}')$q$, b1), '%already been made available%');

  -- overselling
  perform pg_temp.t_as('1');
  ord := public.new_place_order('{"idempotencyKey":"e2e-o1","paymentMethod":"Cash on Delivery","address":"12 Test Street, Hyderabad","items":[{"productId":"prod-avakaya","sizeLabel":"1 kg","quantity":3}]}'::jsonb);
  perform pg_temp.t_svc();
  perform pg_temp.t_ok('TEST 15 customer buys 3 x 1 kg: stock reserved atomically (1 left, 3 reserved)', (ord ->> 'ok')::boolean and (select available_jars from public.new_product_inventory where product_id = prod and size_label = '1 kg' and manufacturer_id = mA) = 1
    and (select reserved_jars from public.new_product_inventory where product_id = prod and size_label = '1 kg' and manufacturer_id = mA) = 3, ord::text);
  perform pg_temp.t_as('1');
  perform pg_temp.t_deny('TEST 15 buying 2 when 1 is left is refused (no overselling)', $q$select public.new_place_order('{"idempotencyKey":"e2e-o2","paymentMethod":"Cash on Delivery","address":"12 Test Street, Hyderabad","items":[{"productId":"prod-avakaya","sizeLabel":"1 kg","quantity":2}]}'::jsonb)$q$, '%limited stock%');
  perform public.new_place_order('{"idempotencyKey":"e2e-o3","paymentMethod":"Cash on Delivery","address":"12 Test Street, Hyderabad","items":[{"productId":"prod-avakaya","sizeLabel":"1 kg","quantity":1}]}'::jsonb);
  perform pg_temp.t_deny('TEST 16 the last jar is gone: a further order is refused', $q$select public.new_place_order('{"idempotencyKey":"e2e-o4","paymentMethod":"Cash on Delivery","address":"12 Test Street, Hyderabad","items":[{"productId":"prod-avakaya","sizeLabel":"1 kg","quantity":1}]}'::jsonb)$q$, '%limited stock%');
  perform pg_temp.t_svc();
  perform pg_temp.t_ok('TEST 16 inventory never negative; the 1 kg size shows 0 available to customers (4 reserved)',
    (select available_jars from public.new_product_inventory where product_id = prod and size_label = '1 kg' and manufacturer_id = mA) = 0 and (select reserved_jars from public.new_product_inventory where product_id = prod and size_label = '1 kg' and manufacturer_id = mA) = 4 and coalesce((select (size_stock ->> '1 kg')::int from public.customer_products where id = prod), 0) = 0);
  perform pg_temp.t_as('1');
  perform pg_temp.t_deny('TEST 16 duplicate checkout retry (same idempotency key) does not reserve twice',
    $q$select case when (public.new_place_order('{"idempotencyKey":"e2e-o1","paymentMethod":"Cash on Delivery","address":"12 Test Street, Hyderabad","items":[{"productId":"prod-avakaya","sizeLabel":"1 kg","quantity":3}]}'::jsonb) ->> 'duplicate')::boolean then 1/0 else 1 end$q$, '%division by zero%');

  -- batch 2: 100 g jars need a real 100 g size on the product (never invented)
  perform pg_temp.t_as('2');
  v := public.new_start_production(prod, 11, 'Bay 4', 'e2e second batch', current_date); b2 := (v ->> 'batchId')::uuid;
  perform public.new_complete_production(b2, 11, 0);
  perform public.new_preservation_verify_complete(b2, 20, 30, null, 'verified');
  perform public.new_qc_inspect(b2, 'APPROVED', 5, 4, 4, 4, 3.5, 'Passed');
  v := public.new_batch_packing_save(b2, 11, '{"100":50,"500":12}');
  perform pg_temp.t_ok('TEST 10 100 g jars accepted for packing: 50 x 100 g + 12 x 500 g = 11.000 kg, 0 remaining', (v ->> 'packedKg')::numeric = 11 and (v ->> 'remainingKg')::numeric = 0, v::text);
  v := public.new_batch_publish_check(b2);
  perform pg_temp.t_ok('TEST 10 publishing is blocked because the product has no 100 g size or price (nothing invented)', not (v ->> 'ready')::boolean and v ->> 'blockers' ilike '%no 100 g size defined%', v::text);
  perform pg_temp.t_svc();
  update public.customer_products set sizes = sizes || '[{"grams":100,"label":"100 g","price":59}]'::jsonb where id = prod;
  perform pg_temp.t_as('2');
  v := public.new_batch_publish(b2);
  perform pg_temp.t_ok('TEST 10 after the 100 g size and price exist on the product, the batch publishes (50 x 100 g visible)', (v ->> 'jarsPublished')::int = 62 and (select (size_stock ->> '100 g')::int from public.customer_products where id = prod) = 50, v::text);

  -- blockers: rejected, hold, legacy batch with no recipe
  perform pg_temp.t_svc();
  insert into public.new_production_batches (manufacturer_user_id, product_id, product_name, planned_output_kg, produced_kg, wastage_kg, status, production_date, maturation_days, eligible_date, started_by)
    values (mA, prod, 'Avakaya', 10, 10, 0, 'QC_PENDING', current_date, 0, current_date, mA) returning id into leg;
  perform pg_temp.t_as('2');
  perform public.new_preservation_verify_complete(leg, 10, 30, null, 'verified');
  perform public.new_qc_inspect(leg, 'NEEDS_REVIEW', 3, 3, 3, 3, 4.0, 'pH slightly high, retest');
  v := public.new_batch_publish_check(leg);
  perform pg_temp.t_ok('B1 a batch on hold (Needs review) cannot be published: reason named', v ->> 'blockers' ilike '%on hold%', v::text);
  perform pg_temp.t_ok('B1 a batch with no verified recipe names the missing recipe AND the missing validated shelf life',
    v ->> 'blockers' ilike '%No approved recipe is linked%' and v ->> 'blockers' ilike '%No validated shelf life%' and v ->> 'blockers' ilike '%packaging has not been recorded%', v::text);
  perform pg_temp.t_deny('B1 Make Available returns all reasons in one message', format($q$select public.new_batch_publish(%L)$q$, leg), '%Cannot make available:%No approved recipe%');
  perform public.new_qc_inspect(leg, 'REJECTED', 2, 2, 2, 2, 5.0, 'Mould on surface');
  perform pg_temp.t_ok('B2 a rejected batch cannot be published: reason named', (public.new_batch_publish_check(leg) ->> 'blockers') ilike '%rejected in quality control%');
  perform pg_temp.t_ok('B2 rejected / held batches created no stock', (select count(*) from public.new_finished_batch_stock where batch_id = leg) = 0);
  perform pg_temp.t_svc();

end $$;

do $$
declare rpt text; p int; f int;
begin
  perform pg_temp.t_svc();
  select string_agg(case when passed then 'PASS ' else 'FAIL ' end || test_name || case when passed then '' else '  <<' || detail || '>>' end, E'\n' order by seq),
         count(*) filter (where passed), count(*) filter (where not passed) into rpt, p, f from t_res;
  raise exception E'E2E RESULT pass=% fail=%\n%', p, f, rpt;
end $$;
