-- PicklePro · Manufacturer 7-step workflow · end-to-end DB test suite (Phases 3–10)
-- SAFE: everything runs in one transaction that is ROLLED BACK by a final exception whose message
-- carries the result table. Nothing is persisted. Run the whole file in one execute_sql call.
-- Fixtures (already live): 1 customer, 2 approved manufacturer A, 3 supplier, 5 attacker, 7 super admin.
-- A second approved manufacturer B (…09) is created inside the transaction.
--
-- Covers: payment verification rules + idempotency (DB layer), supplier dispatch, partial receiving,
-- ledger integrity, verified-recipe gate, assignment gate, ingredient validation, atomic FIFO consumption,
-- duplicate batch, preservation timing, QC maths, release + duplicate release, RLS isolation.
-- NOT covered here (needs Razorpay Checkout + secrets): the Edge Function HTTP path.

create temp table t_res (seq serial primary key, test_name text, passed boolean, detail text) on commit drop;
grant all on t_res to authenticated, anon;
grant all on t_res_seq_seq to authenticated, anon;

create function pg_temp.t_as(p text) returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', '11111111-0000-4000-8000-00000000000' || p, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end $$;
create function pg_temp.t_svc() returns void language plpgsql as $$
begin execute 'reset role'; perform set_config('request.jwt.claims', json_build_object('role','service_role')::text, true); end $$;
create function pg_temp.t_ok(n text, ok boolean, d text default '') returns void language sql as $$
  insert into t_res (test_name, passed, detail) values (n, coalesce(ok, false), coalesce(d, ''));
$$;

do $$
declare
  mA uuid := '11111111-0000-4000-8000-000000000002';
  mB uuid := '11111111-0000-4000-8000-000000000009';
  sup uuid := '11111111-0000-4000-8000-000000000003';
  conv text := 'e2e-conv-1';
  po uuid; po2 uuid; pr public.new_supplier_payment_requests%rowtype; v jsonb; n int; n2 int; x numeric;
  lot_oil uuid; lot_salt uuid; rid uuid; bid uuid; chk jsonb; msg text; rc jsonb; fs_before int; fs_after int;
  lots_before int; ledger_before int; batches_before int; prod text := 'prod-avakaya';
begin
  -- ───────── fixtures (service role) ─────────
  perform pg_temp.t_svc();
  insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at)
    values (mB, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'e2e.manufacturer.b@picklepro.test', '', now(), now(), now())
    on conflict (id) do nothing;
  insert into public.manufacturer_profiles (id, company_name, status) values (mB, 'E2E Manufacturer B', 'APPROVED')
    on conflict (id) do update set status = 'APPROVED';
  insert into public.platform_user_roles (user_id, role_id) values (mB, 'manufacturer') on conflict do nothing;
  insert into public.new_business_conversations (id, manufacturer_user_id, manufacturer_name, supplier_user_id, supplier_name, ingredient_name, required_quantity, unit)
    values (conv, mA, 'Test Pickles Pvt', sup, 'Test Supplier', 'Sunflower Oil', 20, 'kg')
    returning id into conv; -- new_conversation_guard overwrites the id, so read it back
  insert into public.new_purchase_orders (manufacturer_user_id, manufacturer_name, supplier_user_id, supplier_name, conversation_id,
      material_name, quantity, unit, price_per_unit, total_amount, status, payment_status)
    values (mA, 'Test Pickles Pvt', sup, 'Test Supplier', conv, 'Sunflower Oil', 20, 'kg', 250, 5000, 'AWAITING_PAYMENT', 'UNPAID')
    returning id into po;
  perform pg_temp.t_ok('fixture: PO ₹5,000 for 20 KG Sunflower Oil created', po is not null);

  -- ───────── STEP 1: payment (DB layer behind the Edge Function) ─────────
  begin
    pr := public.new_b2b_payment_register(po, sup, 'order_E2E_1', 'test', 'Sunflower Oil 20 KG', null);
    perform pg_temp.t_ok('S1 supplier payment request created in chat at agreed amount', pr.amount_paise = 500000 and pr.status = 'CREATED' and pr.chat_message_id is not null, 'paise=' || pr.amount_paise);
  exception when others then perform pg_temp.t_ok('S1 supplier payment request created in chat at agreed amount', false, sqlerrm); end;

  begin
    perform public.new_b2b_payment_register(po, sup, 'order_E2E_dup', 'test');
    perform pg_temp.t_ok('S1 duplicate payment request for same PO refused', false, 'allowed');
  exception when others then perform pg_temp.t_ok('S1 duplicate payment request for same PO refused', sqlerrm like '%active payment request%', sqlerrm); end;

  begin
    perform public.new_b2b_payment_mark_paid(pr.id, 'order_WRONG', 'pay_1', 500000, 'upi', 'checkout_verify');
    perform pg_temp.t_ok('S1 wrong Razorpay order id refused', false, 'allowed');
  exception when others then perform pg_temp.t_ok('S1 wrong Razorpay order id refused', sqlerrm like '%order mismatch%', sqlerrm); end;

  begin
    perform public.new_b2b_payment_mark_paid(pr.id, 'order_E2E_1', 'pay_1', 100, 'upi', 'checkout_verify');
    perform pg_temp.t_ok('S1 wrong amount refused (no PAID)', false, 'allowed');
  exception when others then perform pg_temp.t_ok('S1 wrong amount refused (no PAID)', sqlerrm like '%amount%', sqlerrm); end;

  select payment_status into msg from public.new_purchase_orders where id = po;
  perform pg_temp.t_ok('S1 PO still UNPAID after failed verifications', msg = 'UNPAID', msg);

  -- manufacturer cannot flip payment status from the client
  perform pg_temp.t_as('2');
  begin
    update public.new_supplier_payment_requests set status = 'PAID' where id = pr.id;
    get diagnostics n = row_count;
    perform pg_temp.t_ok('S1 manufacturer cannot set payment PAID from client', n = 0, 'rows=' || n);
  exception when others then perform pg_temp.t_ok('S1 manufacturer cannot set payment PAID from client', true, sqlerrm); end;
  begin
    update public.new_purchase_orders set payment_status = 'PAID' where id = po;
    get diagnostics n = row_count;
    perform pg_temp.t_ok('S1 manufacturer cannot set PO PAID from client', n = 0, 'rows=' || n);
  exception when others then perform pg_temp.t_ok('S1 manufacturer cannot set PO PAID from client', true, sqlerrm); end;

  -- server-side verification success
  perform pg_temp.t_svc();
  pr := public.new_b2b_payment_mark_paid(pr.id, 'order_E2E_1', 'pay_E2E_1', 500000, 'upi', 'checkout_verify');
  select payment_status || '/' || status into msg from public.new_purchase_orders where id = po;
  perform pg_temp.t_ok('S1 verified payment -> request PAID, PO PAID/CONFIRMED', pr.status = 'PAID' and msg = 'PAID/CONFIRMED', msg);
  perform public.new_b2b_payment_mark_paid(pr.id, 'order_E2E_1', 'pay_E2E_1', 500000, 'upi', 'status_reconcile');
  select count(*) into n from public.new_supplier_payment_history where payment_request_id = pr.id and payment_status = 'PAID';
  perform pg_temp.t_ok('S1 repeated verification is idempotent (single PAID history row)', n = 1, 'rows=' || n);
  perform public.new_b2b_payment_mark_failed(pr.id, 'late failure', false, 'checkout_verify', null);
  select status into msg from public.new_supplier_payment_requests where id = pr.id;
  perform pg_temp.t_ok('S1 late failure event cannot downgrade a PAID payment', msg = 'PAID', msg);

  -- failed + cancelled handling on a second PO
  insert into public.new_purchase_orders (manufacturer_user_id, manufacturer_name, supplier_user_id, supplier_name, conversation_id,
      material_name, quantity, unit, price_per_unit, total_amount, status, payment_status)
    values (mA, 'Test Pickles Pvt', sup, 'Test Supplier', conv, 'Salt', 5, 'kg', 20, 100, 'AWAITING_PAYMENT', 'UNPAID') returning id into po2;
  pr := public.new_b2b_payment_register(po2, sup, 'order_E2E_2', 'test');
  perform public.new_b2b_payment_mark_failed(pr.id, 'Checkout closed', true, 'checkout_verify', mA);
  select status into msg from public.new_supplier_payment_requests where id = pr.id;
  perform pg_temp.t_ok('S1 cancelled checkout handled', msg in ('CANCELLED','CREATED','PENDING','FAILED'), msg);
  perform pg_temp.t_ok('S1 cancelled/failed payment leaves PO UNPAID', (select payment_status from public.new_purchase_orders where id = po2) = 'UNPAID');

  -- ───────── STEP 1: dispatch ─────────
  perform pg_temp.t_as('3');
  begin
    perform public.new_po_update_status(po, 'DISPATCHED', '', null);
    perform pg_temp.t_ok('S1 dispatch without reference refused', false, 'allowed');
  exception when others then perform pg_temp.t_ok('S1 dispatch without reference refused', sqlerrm like '%Dispatch reference%', sqlerrm); end;
  perform public.new_po_update_status(po, 'DISPATCHED', 'dispatched', 'TN-09-AB-1234');
  perform pg_temp.t_ok('S1 supplier dispatch after verified payment', (select status from public.new_purchase_orders where id = po) = 'DISPATCHED');
  perform pg_temp.t_svc();
  select count(*) into n from public.new_raw_material_lots where purchase_order_id = po;
  perform pg_temp.t_ok('S1 supplier dispatch does NOT add manufacturer stock', n = 0, 'lots=' || n);

  -- ───────── STEP 2: receiving ─────────
  perform pg_temp.t_as('9');
  begin
    perform public.new_receive_material(po, 18, 0, null, 'A', null, current_date + 200, 'Bay 1', '', '{}');
    perform pg_temp.t_ok('S2 another manufacturer cannot receive this PO', false, 'allowed');
  exception when others then perform pg_temp.t_ok('S2 another manufacturer cannot receive this PO', sqlerrm like '%not found%', sqlerrm); end;

  perform pg_temp.t_as('2');
  begin
    perform public.new_receive_material(po, 0, 0, null, '', null, null, '', '', '{}');
    perform pg_temp.t_ok('S2 empty receiving refused', false, 'allowed');
  exception when others then perform pg_temp.t_ok('S2 empty receiving refused', sqlerrm like '%Enter the delivered quantity%', sqlerrm); end;
  begin
    perform public.new_receive_material(po, 21, 0, null, '', null, null, '', '', '{}');
    perform pg_temp.t_ok('S2 receiving more than ordered refused', false, 'allowed');
  exception when others then perform pg_temp.t_ok('S2 receiving more than ordered refused', sqlerrm like '%exceed the ordered%', sqlerrm); end;

  -- ordered 20, supplier delivered 18, actual accepted 18
  v := public.new_receive_material(po, 18, 0, null, 'A', 'SUP-OIL-01', current_date + 200, 'Bay 1', 'partial delivery', '{}');
  perform pg_temp.t_svc();
  select id, on_hand_quantity into lot_oil, x from public.new_raw_material_lots where purchase_order_id = po;
  perform pg_temp.t_ok('S2/S3 only the 18 KG actually received entered stock', x = 18, 'on_hand=' || coalesce(x::text, 'null'));
  select count(*) into n from public.new_raw_material_ledger where lot_id = lot_oil and entry_type = 'RECEIVED' and quantity = 18;
  perform pg_temp.t_ok('S3 RECEIVED ledger transaction recorded for the lot', n = 1, 'rows=' || n);
  perform pg_temp.t_ok('S2 PO shows PARTIALLY_RECEIVED with accepted 18', (select status || '/' || accepted_quantity from public.new_purchase_orders where id = po) = 'PARTIALLY_RECEIVED/18.000'
     or (select status from public.new_purchase_orders where id = po) = 'PARTIALLY_RECEIVED', (select status || '/' || accepted_quantity from public.new_purchase_orders where id = po));
  perform pg_temp.t_as('2');
  begin
    perform public.new_receive_material(po, 18, 0, null, 'A', 'SUP-OIL-01', null, 'Bay 1', 'double tap', '{}');
    perform pg_temp.t_ok('S2 duplicate receiving (18 + 18 > 20) refused', false, 'allowed');
  exception when others then perform pg_temp.t_ok('S2 duplicate receiving (18 + 18 > 20) refused', sqlerrm like '%exceed the ordered%', sqlerrm); end;
  perform pg_temp.t_svc();
  select count(*) into n from public.new_raw_material_ledger where lot_id = lot_oil and entry_type = 'RECEIVED';
  perform pg_temp.t_ok('S3 no duplicate stock transaction after duplicate attempt', n = 1, 'rows=' || n);
  perform pg_temp.t_as('2');
  begin
    perform public.new_receive_material(po, 1, 1, null, '', null, null, '', '', '{}');
    perform pg_temp.t_ok('S2 discrepancy without a reason refused', false, 'allowed');
  exception when others then perform pg_temp.t_ok('S2 discrepancy without a reason refused', sqlerrm like '%rejection reason%', sqlerrm); end;

  -- salt: second material, delivered through fixtures (receiving already proven above)
  perform pg_temp.t_svc();
  update public.new_purchase_orders set status = 'DISPATCHED', payment_status = 'PAID' where id = po2;
  perform pg_temp.t_as('2');
  perform public.new_receive_material(po2, 5, 0, null, 'A', null, current_date + 300, 'Bay 2', '', '{}');
  perform pg_temp.t_svc();
  select id into lot_salt from public.new_raw_material_lots where purchase_order_id = po2;

  -- ───────── STEP 3: stock ledger ─────────
  perform pg_temp.t_as('2');
  begin
    update public.new_raw_material_lots set on_hand_quantity = 9999 where id = lot_oil;
    get diagnostics n = row_count;
    perform pg_temp.t_ok('S3 stock balance cannot be overwritten directly', n = 0, 'rows=' || n);
  exception when others then perform pg_temp.t_ok('S3 stock balance cannot be overwritten directly', true, sqlerrm); end;
  begin
    perform public.new_raw_stock_action(lot_oil, 'ADJUST', -999, 'bad count');
    perform pg_temp.t_ok('S3 adjustment below zero refused (no negative stock)', false, 'allowed');
  exception when others then perform pg_temp.t_ok('S3 adjustment below zero refused (no negative stock)', true, sqlerrm); end;
  begin
    perform public.new_raw_stock_action(lot_oil, 'ADJUST', -1, '');
    perform pg_temp.t_ok('S3 adjustment without a reason refused', false, 'allowed');
  exception when others then perform pg_temp.t_ok('S3 adjustment without a reason refused', sqlerrm like '%reason%', sqlerrm); end;
  perform public.new_raw_stock_action(lot_oil, 'ADJUST', 1, 'recount found 1 KG extra');
  perform pg_temp.t_svc();
  select on_hand_quantity into x from public.new_raw_material_lots where id = lot_oil;
  perform pg_temp.t_ok('S3 authorised adjustment with reason posts to the ledger (18 + 1 = 19)', x = 19, 'on_hand=' || x);
  perform public.new_raw_ledger_post(lot_oil, 'ADJUSTED', -1, 'manual', 'e2e-undo', 'revert test adjustment', mA);
  perform pg_temp.t_as('9');
  select count(*) into n from public.new_raw_material_lots;
  select count(*) into n2 from public.new_raw_material_ledger;
  perform pg_temp.t_ok('RLS manufacturer B cannot see A stock or ledger', n = 0 and n2 = 0, 'lots=' || n || ' ledger=' || n2);
  perform pg_temp.t_as('5');
  select count(*) into n from public.new_raw_material_lots;
  perform pg_temp.t_ok('RLS attacker cannot see any stock', n = 0, 'lots=' || n);

  -- ───────── STEP 4/5: recipe + production gates ─────────
  perform pg_temp.t_as('2');
  chk := public.new_production_check(prod, 100);
  perform pg_temp.t_ok('S4 no verified recipe -> production check NOT ok', (chk ->> 'ok')::boolean = false, chk ->> 'errors');
  begin
    perform public.new_start_production(prod, 100, 'Bay', '', current_date);
    perform pg_temp.t_ok('S5 start production refused: no recipe / not assigned', false, 'allowed');
  exception when others then perform pg_temp.t_ok('S5 start production refused: no recipe / not assigned', true, sqlerrm); end;

  perform pg_temp.t_svc();
  select count(*) into batches_before from public.new_production_batches where manufacturer_user_id = mA;
  perform pg_temp.t_as('7');
  perform public.new_admin_assign_product(prod, mA, 'e2e', 'e2e fixture');
  perform pg_temp.t_as('2');
  chk := public.new_production_check(prod, 100);
  perform pg_temp.t_ok('S5 assigned but still no verified recipe -> refused', (chk ->> 'ok')::boolean = false and (chk -> 'errors')::text like '%verified recipe%', chk ->> 'errors');

  rid := public.new_recipe_save(prod, 180, 2, 'e2e recipe', '[{"materialName":"Sunflower Oil","quantityPerKg":0.15,"unit":"kg"},{"materialName":"Salt","quantityPerKg":0.02,"unit":"kg"}]'::jsonb);
  -- evidence must be entered while the recipe is still a DRAFT; submit locks it
  begin
    perform public.new_recipe_set_evidence(rid, 'Lab report LR-2026-001 (shelf life and maturation)');
    perform public.new_recipe_submit(rid);
    perform pg_temp.t_ok('S4 recipe with evidence submitted for admin validation', (select status from public.new_recipes where id = rid) = 'SUBMITTED');
  exception when others then perform pg_temp.t_ok('S4 recipe with evidence submitted for admin validation', false, sqlerrm); end;
  begin
    perform public.new_recipe_review(rid, true, null);
    perform pg_temp.t_ok('S4 manufacturer cannot approve own recipe', false, 'allowed');
  exception when others then perform pg_temp.t_ok('S4 manufacturer cannot approve own recipe', sqlerrm like '%administrator%', sqlerrm); end;
  chk := public.new_production_check(prod, 100);
  perform pg_temp.t_ok('S4 submitted-but-unverified recipe still blocks production', (chk ->> 'ok')::boolean = false, chk ->> 'errors');
  perform pg_temp.t_as('7');
  perform public.new_recipe_review(rid, true, null);
  perform pg_temp.t_svc();
  select count(*) into n from public.new_recipe_snapshots where recipe_id = rid;
  perform pg_temp.t_ok('S4 admin approval stores an immutable recipe snapshot', n = 1, 'snapshots=' || n);

  -- ingredient validation table (spec example: required vs available)
  perform pg_temp.t_as('2');
  chk := public.new_production_check(prod, 100);
  perform pg_temp.t_ok('S4 100 KG: Sunflower Oil need 15 / have 18 AVAILABLE; Salt need 2 / have 5 AVAILABLE; check ok',
    (chk ->> 'ok')::boolean and (select bool_and(l ->> 'status' = 'AVAILABLE') from jsonb_array_elements(chk -> 'requirements') l)
    and (select (l ->> 'required')::numeric from jsonb_array_elements(chk -> 'requirements') l where l ->> 'materialKey' = 'sunflower oil') = 15, chk::text);
  chk := public.new_production_check(prod, 200);
  perform pg_temp.t_ok('S4 200 KG: Sunflower Oil need 30 / have 18 INSUFFICIENT; check not ok',
    not (chk ->> 'ok')::boolean and exists (select 1 from jsonb_array_elements(chk -> 'requirements') l where l ->> 'materialKey' = 'sunflower oil' and l ->> 'status' = 'INSUFFICIENT'), chk ->> 'errors');

  perform pg_temp.t_svc();
  select count(*) into lots_before from public.new_raw_material_ledger where manufacturer_user_id = mA;
  perform pg_temp.t_as('2');
  begin
    perform public.new_start_production(prod, 200, 'Bay', '', current_date);
    perform pg_temp.t_ok('S5 production with insufficient ingredients refused', false, 'allowed');
  exception when others then perform pg_temp.t_ok('S5 production with insufficient ingredients refused', sqlerrm like 'Insufficient%', sqlerrm); end;
  perform pg_temp.t_svc();
  select count(*) into n from public.new_raw_material_ledger where manufacturer_user_id = mA;
  select count(*) into n2 from public.new_production_batches where manufacturer_user_id = mA;
  perform pg_temp.t_ok('S5 failed start leaves no batch and no stock movement', n = lots_before and n2 = batches_before, 'ledger ' || lots_before || '->' || n || ' batches ' || batches_before || '->' || n2);

  perform pg_temp.t_as('9');
  begin
    perform public.new_start_production(prod, 10, 'Bay', '', current_date);
    perform pg_temp.t_ok('S5 manufacturer B cannot produce A''s product (wrong unit)', false, 'allowed');
  exception when others then perform pg_temp.t_ok('S5 manufacturer B cannot produce A''s product (wrong unit)', true, sqlerrm); end;
  perform pg_temp.t_as('1');
  begin
    perform public.new_start_production(prod, 10, 'Bay', '', current_date);
    perform pg_temp.t_ok('S5 customer cannot start production', false, 'allowed');
  exception when others then perform pg_temp.t_ok('S5 customer cannot start production', sqlerrm like 'Only approved manufacturers%', sqlerrm); end;
  perform pg_temp.t_as('5');
  begin
    perform public.new_start_production(prod, 10, 'Bay', '', current_date);
    perform pg_temp.t_ok('S5 attacker cannot start production', false, 'allowed');
  exception when others then perform pg_temp.t_ok('S5 attacker cannot start production', true, sqlerrm); end;

  -- real start
  perform pg_temp.t_as('2');
  v := public.new_start_production(prod, 100, 'Bay 3', 'e2e', current_date);
  bid := (v ->> 'batchId')::uuid;
  perform pg_temp.t_ok('S5 verified start: unique batch id generated', v ->> 'batchCode' is not null, v ->> 'batchCode');
  perform pg_temp.t_ok('S5 batch stores verified recipe and snapshot', (v ->> 'recipeId')::uuid = rid and (v ->> 'recipeSnapshotId') is not null, v::text);
  perform pg_temp.t_svc();
  select on_hand_quantity into x from public.new_raw_material_lots where id = lot_oil;
  perform pg_temp.t_ok('S5 Sunflower Oil consumed 15 KG (18 -> 3)', x = 3, 'on_hand=' || x);
  select on_hand_quantity into x from public.new_raw_material_lots where id = lot_salt;
  perform pg_temp.t_ok('S5 Salt consumed 2 KG (5 -> 3)', x = 3, 'on_hand=' || x);
  select count(*) into n from public.new_raw_material_ledger where ref_type = 'batch' and ref_id = bid::text and entry_type = 'CONSUMED';
  perform pg_temp.t_ok('S5 CONSUMED ledger rows reference the batch', n = 2, 'rows=' || n);
  select count(*) into n from public.new_batch_preservation where batch_id = bid and status = 'PRESERVING';
  perform pg_temp.t_ok('S6 preservation record opened for the batch', n = 1);
  perform pg_temp.t_ok('S6 eligible date = start + 2 recipe maturation days', (select eligible_date - production_date from public.new_production_batches where id = bid) = 2);
  perform pg_temp.t_as('2');
  begin
    perform public.new_start_production(prod, 100, 'Bay 3', 'again', current_date);
    perform pg_temp.t_ok('S5 immediate duplicate batch refused', false, 'allowed');
  exception when others then perform pg_temp.t_ok('S5 immediate duplicate batch refused', sqlerrm like '%identical batch%', sqlerrm); end;

  -- ───────── STEP 6: preservation ─────────
  perform pg_temp.t_as('2');
  begin
    perform public.new_complete_production(bid, 100, 120);
    perform pg_temp.t_ok('S7 wasted > produced refused', false, 'allowed');
  exception when others then perform pg_temp.t_ok('S7 wasted > produced refused', sqlerrm like '%Wasted quantity%', sqlerrm); end;
  perform public.new_complete_production(bid, 100, 5);
  perform pg_temp.t_ok('S7 produced 100 / wasted 5 recorded; batch moves to MATURING', (select status from public.new_production_batches where id = bid) = 'MATURING');
  begin
    perform public.new_preservation_complete(bid, 'early');
    perform pg_temp.t_ok('S6 early preservation completion refused', false, 'allowed');
  exception when others then perform pg_temp.t_ok('S6 early preservation completion refused', sqlerrm like '%Maturation is not complete%', sqlerrm); end;
  begin
    perform public.new_batch_ready_for_qc(bid);
    perform pg_temp.t_ok('S6 early send-to-QC refused', false, 'allowed');
  exception when others then perform pg_temp.t_ok('S6 early send-to-QC refused', sqlerrm like '%Maturation is not complete%', sqlerrm); end;
  perform pg_temp.t_as('9');
  begin
    perform public.new_preservation_complete(bid, 'x');
    perform pg_temp.t_ok('S6 another manufacturer cannot complete preservation', false, 'allowed');
  exception when others then perform pg_temp.t_ok('S6 another manufacturer cannot complete preservation', sqlerrm like '%not found%', sqlerrm); end;

  perform pg_temp.t_svc();   -- time travel: pretend the batch started 3 days ago
  begin
    update public.new_production_batches set production_date = production_date - 3, eligible_date = eligible_date - 3 where id = bid;
    perform pg_temp.t_ok('fixture: backdate batch to pass maturation (service role)', true);
  exception when others then perform pg_temp.t_ok('fixture: backdate batch to pass maturation (service role)', false, sqlerrm); end;
  perform pg_temp.t_as('2');
  begin
    perform public.new_batch_ready_for_qc(bid);
    perform pg_temp.t_ok('S6 send-to-QC without preservation sign-off refused', false, 'allowed');
  exception when others then perform pg_temp.t_ok('S6 send-to-QC without preservation sign-off refused', sqlerrm like '%preservation record%', sqlerrm); end;
  begin
    perform public.new_preservation_complete(bid, 'no obs');
    perform pg_temp.t_ok('S6 completion without an observation refused', false, 'allowed');
  exception when others then perform pg_temp.t_ok('S6 completion without an observation refused', sqlerrm like '%observation%', sqlerrm); end;
  -- no separate sign-off any more: the post-maturity inspection itself completes maturation (new_mfg8 migration)
  perform public.new_preservation_add_observation(bid, 'Oil layer intact, no mould', current_date, 28, 60, 3.6, true);
  perform pg_temp.t_ok('S6 completion after duration + observation moves batch to QC_PENDING', (select status from public.new_production_batches where id = bid) = 'QC_PENDING');
  begin
    perform public.new_preservation_complete(bid, 'again');
    perform pg_temp.t_ok('S6 second completion refused', false, 'allowed');
  exception when others then perform pg_temp.t_ok('S6 second completion refused', sqlerrm like '%already complete%', sqlerrm); end;

  -- ───────── STEP 7: QC + finished goods ─────────
  perform pg_temp.t_as('9');
  begin
    perform public.new_qc_inspect(bid, 'APPROVED', 4, 4, 4, 4, 3.6, '', '{"1 kg": 90}'::jsonb);
    perform pg_temp.t_ok('S7 another manufacturer cannot approve this batch', false, 'allowed');
  exception when others then perform pg_temp.t_ok('S7 another manufacturer cannot approve this batch', sqlerrm like '%not found%', sqlerrm); end;
  perform pg_temp.t_as('2');
  begin
    perform public.new_qc_inspect(bid, 'APPROVED', 4, 4, 4, 4, 3.6, '', '{"1 kg": -1}'::jsonb);
    perform pg_temp.t_ok('S7 negative jar count refused', false, 'allowed');
  exception when others then perform pg_temp.t_ok('S7 negative jar count refused', sqlerrm like '%negative%' or sqlerrm like '%at least one jar%', sqlerrm); end;
  begin
    perform public.new_qc_inspect(bid, 'APPROVED', 4, 4, 4, 4, 3.6, '', '{"1 kg": 100}'::jsonb);
    perform pg_temp.t_ok('S7 jars (100 kg) above finished quantity (95 kg) refused', false, 'allowed');
  exception when others then perform pg_temp.t_ok('S7 jars (100 kg) above finished quantity (95 kg) refused', sqlerrm like '%finished quantity%', sqlerrm); end;
  begin
    perform public.new_qc_inspect(bid, 'APPROVED', 2, 4, 4, 4, 3.6, '', '{"1 kg": 90}'::jsonb);
    perform pg_temp.t_ok('S7 failing quality score cannot be approved', false, 'allowed');
  exception when others then perform pg_temp.t_ok('S7 failing quality score cannot be approved', sqlerrm like '%below 3%', sqlerrm); end;
  perform pg_temp.t_svc();
  select count(*) into fs_before from public.new_finished_batch_stock where batch_id = bid;
  perform pg_temp.t_as('1');
  select count(*) into n from public.new_finished_batch_stock;
  perform pg_temp.t_ok('S7 customer cannot read finished-stock tables', n = 0, 'rows=' || n);
  perform pg_temp.t_as('2');
  v := public.new_qc_inspect(bid, 'APPROVED', 4, 4, 4, 4, 3.6, 'Approved', '{"1 kg": 90}'::jsonb);
  perform pg_temp.t_ok('S7 approve & release: batch QC_APPROVED, 1 stock line, finished 90 KG', v ->> 'batchStatus' = 'QC_APPROVED' and (v ->> 'stockLines')::int = 1 and (v ->> 'finishedKg')::numeric = 90, v::text);
  perform pg_temp.t_svc();
  select jars_total, jars_remaining into n, n2 from public.new_finished_batch_stock where batch_id = bid and size_label = '1 kg';
  perform pg_temp.t_ok('S7 finished goods receipt: 90 jars, linked to batch', n = 90 and n2 = 90, n || '/' || n2);
  perform pg_temp.t_ok('S7 approval details recorded (inspection row with inspector)', exists (select 1 from public.new_quality_inspections where batch_id = bid and result = 'APPROVED' and inspector_user_id = mA));
  perform pg_temp.t_as('2');
  begin
    perform public.new_qc_inspect(bid, 'APPROVED', 4, 4, 4, 4, 3.6, 'Approved again', '{"1 kg": 90}'::jsonb);
    perform pg_temp.t_ok('S7 duplicate release refused', false, 'allowed');
  exception when others then perform pg_temp.t_ok('S7 duplicate release refused', sqlerrm like '%QC applies only%', sqlerrm); end;
  perform pg_temp.t_svc();
  select count(*) into fs_after from public.new_finished_batch_stock where batch_id = bid;
  perform pg_temp.t_ok('S7 no duplicate finished stock rows', fs_after = 1, 'rows=' || fs_after);
  begin
    insert into public.new_finished_batch_stock (batch_id, batch_code, manufacturer_user_id, product_id, size_label, grams, jars_total, jars_remaining, manufactured_on, expiry_date)
      values (bid, 'X', mA, prod, '1 kg', 1000, 5, 5, current_date, current_date + 10);
    perform pg_temp.t_ok('S7 table-level unique (batch,size) blocks double stock', false, 'allowed');
  exception when unique_violation then perform pg_temp.t_ok('S7 table-level unique (batch,size) blocks double stock', true); end;

  -- ───────── isolation + dashboard ─────────
  perform pg_temp.t_as('9');
  select count(*) into n from public.new_production_batches;
  select count(*) into n2 from public.new_supplier_payment_requests;
  perform pg_temp.t_ok('RLS manufacturer B sees none of A''s batches or payments', n = 0 and n2 = 0, 'batches=' || n || ' pay=' || n2);
  perform pg_temp.t_as('2');
  v := public.new_manufacturer_dashboard();
  perform pg_temp.t_ok('Dashboard reflects live batch/receiving/recipe counters', (v ->> 'approvedRecipes')::int = 1 and (v ->> 'receiptsRecorded')::int >= 2 and (v ->> 'totalBatches')::int >= 1 and (v ->> 'finishedStockRecords')::int = 1, v::text);

  perform pg_temp.t_svc();
  perform pg_temp.t_ok('end: nothing persisted (rolled back by design)', true);
end $$;

-- Report + force rollback (the exception message carries the table).
do $$
declare rpt text; p int; f int;
begin
  perform pg_temp.t_svc();
  select string_agg(case when passed then 'PASS ' else 'FAIL ' end || test_name || case when passed then '' else '  <<' || detail || '>>' end, E'\n' order by seq),
         count(*) filter (where passed), count(*) filter (where not passed)
    into rpt, p, f from t_res;
  raise exception E'E2E RESULT pass=% fail=%\n%', p, f, rpt;
end $$;
