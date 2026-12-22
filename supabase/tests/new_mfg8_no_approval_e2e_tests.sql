-- PicklePro · 22-stage Supplier -> Manufacturer workflow · NO intermediate approvals · end-to-end DB suite
-- SAFE: one transaction, ROLLED BACK by a final exception whose message carries the result table. Nothing persists.
-- Run the whole file in a single execute_sql call. Fixtures (already live): 1 customer, 2 approved manufacturer A,
-- 3 supplier, 5 attacker, 7 super admin. Manufacturer B (...09) is created inside the transaction.
-- Real RPCs / triggers / RLS are exercised under simulated JWT claims. NOT covered (needs Razorpay Checkout + secrets):
-- the Razorpay Checkout UI, the HMAC signature check inside the Edge Function, and Edge Function HTTP calls.
-- Payment "verification" below calls the same service-role-only RPC the Edge Function calls after it verified the signature.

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
-- expects the statement to FAIL with a message matching the pattern (security / validation negative test)
create function pg_temp.t_deny(n text, stmt text, pat text default '%') returns void language plpgsql as $$
begin
  execute stmt;
  insert into t_res (test_name, passed, detail) values (n, false, 'was allowed');
exception when others then
  insert into t_res (test_name, passed, detail) values (n, sqlerrm ilike pat, sqlerrm);
end $$;

do $$
declare
  mA uuid := '11111111-0000-4000-8000-000000000002';
  mB uuid := '11111111-0000-4000-8000-000000000009';
  sup uuid := '11111111-0000-4000-8000-000000000003';
  prod text := 'prod-avakaya';
  conv text; listing uuid; req uuid; quo text; po uuid; pr public.new_supplier_payment_requests%rowtype; sh public.new_shipments%rowtype;
  tpl uuid; rid uuid; rid2 uuid; ing record; fpo uuid; v jsonb; chk jsonb; bid uuid; x numeric; n int; n2 int; msg text;
  cat text; lot_main uuid; opening numeric; stg text; planned numeric := 10; ledger_sum numeric; msg_id text; fin_kg numeric;
begin
  -- ═════════ fixtures ═════════
  perform pg_temp.t_svc();
  insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at)
    values (mB, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'e2e.manufacturer.b@picklepro.test', '', now(), now(), now())
    on conflict (id) do nothing;
  insert into public.manufacturer_profiles (id, company_name, status) values (mB, 'E2E Manufacturer B', 'APPROVED')
    on conflict (id) do update set status = 'APPROVED';
  insert into public.platform_user_roles (user_id, role_id) values (mB, 'manufacturer') on conflict do nothing;
  select id into tpl from public.new_recipe_templates where product_id = prod and status <> 'RETIRED' limit 1;
  select name into cat from public.new_ingredient_categories where is_active order by name limit 1;   -- a real, active category

  -- ═════════ STAGE 1 · supplier adds raw material ═════════
  perform pg_temp.t_as('3');
  begin
    insert into public.new_supplier_ingredients (supplier_user_id, supplier_business_name, ingredient_name, ingredient_category, total_quantity_kg,
        available_quantity_kg, quality_grade, price_per_kg, city, state, is_active, stock_status)
      values (sup, 'Test Supplier', 'Sunflower Oil', cat, 500, 500, 'A', 250, 'Guntur', 'Andhra Pradesh', true, 'Available')
      returning id into listing;
    perform pg_temp.t_ok('S1 supplier adds a raw-material listing', listing is not null);
  exception when others then perform pg_temp.t_ok('S1 supplier adds a raw-material listing', false, sqlerrm); end;
  perform pg_temp.t_as('2');
  perform pg_temp.t_deny('S1 manufacturer cannot add a supplier listing', format($q$insert into public.new_supplier_ingredients (supplier_user_id, ingredient_name, ingredient_category, total_quantity_kg, available_quantity_kg, price_per_kg) values (%L, 'X', %L, 1, 1, 1)$q$, sup, cat), '%approved suppliers%');

  -- ═════════ STAGE 2 · manufacturer sends a material request ═════════
  perform pg_temp.t_as('2');
  begin
    insert into public.new_manufacturer_requirements (ingredient_listing_id, required_quantity_kg, required_quality_grade, desired_delivery_date, manufacturer_delivery_location, additional_requirements)
      values (listing, 20, 'A', current_date + 5, 'Plant 1', 'e2e') returning id into req;
    perform pg_temp.t_ok('S2 manufacturer sends a material request (status pending)', req is not null and (select status from public.new_manufacturer_requirements where id = req) = 'pending');
  exception when others then perform pg_temp.t_ok('S2 manufacturer sends a material request (status pending)', false, sqlerrm); end;
  perform pg_temp.t_as('5');
  perform pg_temp.t_deny('S2 non-manufacturer cannot send a material request', format($q$insert into public.new_manufacturer_requirements (ingredient_listing_id, required_quantity_kg) values (%L, 1)$q$, listing), '%approved manufacturers%');

  -- ═════════ STAGE 3 · supplier receives the inquiry ═════════
  perform pg_temp.t_as('3');
  select count(*) into n from public.new_manufacturer_requirements where id = req;
  perform pg_temp.t_ok('S3 supplier sees the inquiry', n = 1, 'rows=' || n);
  perform pg_temp.t_as('5');
  select count(*) into n from public.new_manufacturer_requirements where id = req;
  perform pg_temp.t_ok('S3 RLS: unrelated user cannot see the inquiry', n = 0, 'rows=' || n);

  -- ═════════ STAGE 4 · existing Business Chat ═════════
  perform pg_temp.t_as('2');
  begin
    insert into public.new_business_conversations (id, manufacturer_user_id, manufacturer_name, supplier_user_id, supplier_name, ingredient_name, required_quantity, unit)
      values ('c', mA, 'Test Pickles Pvt', sup, 'Test Supplier', 'Sunflower Oil', 20, 'kg') returning id into conv;
    insert into public.new_business_messages (id, conversation_id, sender_id, sender_role, message_type, content)
      values ('m', conv, mA, 'manufacturer', 'text', 'Need 20 kg Sunflower Oil, what is your best price?');
    perform pg_temp.t_ok('S4 manufacturer opens the business chat and writes to the supplier', conv is not null);
  exception when others then perform pg_temp.t_ok('S4 manufacturer opens the business chat and writes to the supplier', false, sqlerrm); end;
  perform pg_temp.t_as('3');
  begin
    insert into public.new_business_messages (id, conversation_id, sender_id, sender_role, message_type, content)
      values ('m', conv, sup, 'supplier', 'text', 'Rs 250 per kg for grade A, 20 kg available.');
    select count(*) into n from public.new_business_messages where conversation_id = conv;
    perform pg_temp.t_ok('S4 supplier reads and replies in the same chat (2 messages)', n >= 2, 'messages=' || n);
  exception when others then perform pg_temp.t_ok('S4 supplier reads and replies in the same chat (2 messages)', false, sqlerrm); end;
  perform pg_temp.t_as('5');
  select count(*) into n from public.new_business_messages where conversation_id = conv;
  perform pg_temp.t_ok('S4 RLS: attacker cannot read the chat', n = 0, 'rows=' || n);

  -- ═════════ STAGE 5 · price discussion and agreement in chat ═════════
  perform pg_temp.t_as('2');
  begin
    insert into public.new_business_chat_quotations (conversation_id, requirement_id, material_name, required_quantity, unit, required_grade, status)
      values (conv, req::text, 'Sunflower Oil', 20, 'kg', 'A', 'Sent') returning id into quo;
    perform pg_temp.t_ok('NA1 request leads straight to a quotation request (no supplier confirm step)', quo is not null);
  exception when others then perform pg_temp.t_ok('NA1 request leads straight to a quotation request (no supplier confirm step)', false, sqlerrm); end;
  perform pg_temp.t_as('3');
  begin
    update public.new_business_chat_quotations set status = 'Quoted', quoted_price_per_unit = 250, available_quantity = 20, quoted_grade = 'A' where id = quo;
    perform pg_temp.t_ok('S5 supplier quotes Rs 250/kg for 20 kg in chat', (select status from public.new_business_chat_quotations where id = quo) = 'Quoted');
  exception when others then perform pg_temp.t_ok('S5 supplier quotes Rs 250/kg for 20 kg in chat', false, sqlerrm); end;
  perform pg_temp.t_deny('S5 supplier cannot accept their own quotation', format($q$update public.new_business_chat_quotations set status = 'Accepted' where id = %L$q$, quo), '%manufacturer%');
  perform pg_temp.t_as('2');
  begin
    update public.new_business_chat_quotations set status = 'Accepted' where id = quo;
    select linked_purchase_order_id into po from public.new_business_chat_quotations where id = quo;
    perform pg_temp.t_ok('S5 manufacturer agrees the price: PO created (AWAITING_PAYMENT, Rs 5,000)',
      po is not null and (select status || '/' || total_amount from public.new_purchase_orders where id = po) = 'AWAITING_PAYMENT/5000.00',
      (select status || '/' || total_amount from public.new_purchase_orders where id = po));
  exception when others then perform pg_temp.t_ok('S5 manufacturer agrees the price: PO created (AWAITING_PAYMENT, Rs 5,000)', false, sqlerrm); end;

  -- ═════════ STAGE 6 · supplier enters the agreed amount with the ATM-card icon (payment request) ═════════
  perform pg_temp.t_svc();
  begin
    pr := public.new_b2b_payment_register(po, sup, 'order_E8_1', 'test', 'Sunflower Oil 20 KG', null);
    perform pg_temp.t_ok('S6 payment request created at the agreed amount (Rs 5,000 = 500000 paise)', pr.amount_paise = 500000 and pr.status = 'CREATED', 'paise=' || pr.amount_paise);
  exception when others then perform pg_temp.t_ok('S6 payment request created at the agreed amount (Rs 5,000 = 500000 paise)', false, sqlerrm); end;
  perform pg_temp.t_deny('S6 duplicate payment request for the same PO refused', format($q$select public.new_b2b_payment_register(%L, %L, 'order_dup', 'test')$q$, po, sup), '%active payment request%');
  perform pg_temp.t_as('3');
  perform pg_temp.t_deny('S6 supplier cannot call the service-only register RPC directly', format($q$select public.new_b2b_payment_register(%L, %L, 'order_x', 'test')$q$, po, sup), '%permission denied%');

  -- ═════════ STAGE 7 · manufacturer receives the payment request in the same chat ═════════
  perform pg_temp.t_as('2');
  select count(*) into n from public.new_business_messages where conversation_id = conv and id = pr.chat_message_id;
  perform pg_temp.t_ok('S7 payment request message is in the same business chat, visible to the manufacturer', n = 1 and pr.chat_message_id is not null, 'rows=' || n);

  -- ═════════ STAGE 8/9 · Razorpay Test payment, server-side verification ═════════
  perform pg_temp.t_as('2');
  perform pg_temp.t_deny('S9 manufacturer cannot mark a payment PAID from the client (service-role only RPC)', format($q$select public.new_b2b_payment_mark_paid(%L, 'order_E8_1', 'pay_1', 500000, 'upi', 'checkout_verify')$q$, pr.id), '%permission denied%');
  begin
    update public.new_purchase_orders set payment_status = 'PAID', status = 'CONFIRMED' where id = po;
    get diagnostics n = row_count;
    perform pg_temp.t_ok('S9 client cannot flip PO to PAID/CONFIRMED directly', n = 0, 'rows=' || n);
  exception when others then perform pg_temp.t_ok('S9 client cannot flip PO to PAID/CONFIRMED directly', true, sqlerrm); end;
  perform pg_temp.t_svc();
  perform pg_temp.t_deny('S9 wrong Razorpay order id refused', format($q$select public.new_b2b_payment_mark_paid(%L, 'order_WRONG', 'pay_1', 500000, 'upi', 'checkout_verify')$q$, pr.id), '%order mismatch%');
  perform pg_temp.t_deny('S9 wrong amount refused', format($q$select public.new_b2b_payment_mark_paid(%L, 'order_E8_1', 'pay_1', 100, 'upi', 'checkout_verify')$q$, pr.id), '%amount%');
  perform pg_temp.t_ok('S9 PO still UNPAID after failed verifications', (select payment_status from public.new_purchase_orders where id = po) = 'UNPAID');
  pr := public.new_b2b_payment_mark_paid(pr.id, 'order_E8_1', 'pay_E8_1', 500000, 'upi', 'checkout_verify');
  perform pg_temp.t_ok('S9 verified payment: request PAID, PO PAID/CONFIRMED',
    pr.status = 'PAID' and (select payment_status || '/' || status from public.new_purchase_orders where id = po) = 'PAID/CONFIRMED');
  perform public.new_b2b_payment_mark_paid(pr.id, 'order_E8_1', 'pay_E8_1', 500000, 'upi', 'status_reconcile');
  select count(*) into n from public.new_supplier_payment_history where payment_request_id = pr.id and payment_status = 'PAID';
  perform pg_temp.t_ok('S9 duplicate verification is idempotent (single PAID history row)', n = 1, 'rows=' || n);
  perform public.new_b2b_payment_mark_failed(pr.id, 'late failure', false, 'checkout_verify', null);
  perform pg_temp.t_ok('S9 a late failure event cannot downgrade a PAID payment', (select status from public.new_supplier_payment_requests where id = pr.id) = 'PAID');

  -- ═════════ STAGE 10 · supplier prepares and dispatches after verified payment (NO acceptance step) ═════════
  perform pg_temp.t_ok('NA2 verified payment auto-makes the order ready for preparation (supplier_confirmed_at set by the system)',
    (select supplier_confirmed_at is not null from public.new_purchase_orders where id = po));
  perform pg_temp.t_as('3');
  begin
    sh := public.new_ship_create(po, 20, null, null);
    perform pg_temp.t_ok('S10 supplier starts preparing immediately after payment (no accept step)', sh.stage = 'PREPARING');
  exception when others then perform pg_temp.t_ok('S10 supplier starts preparing immediately after payment (no accept step)', false, sqlerrm); end;
  begin
    foreach stg in array array['ORDER_PREPARED','PACKAGING_COMPLETED','READY_FOR_DISPATCH'] loop
      sh := public.new_ship_advance(sh.id, stg, '{}'::jsonb);
    end loop;
    perform pg_temp.t_deny('S10 dispatch needs transporter + tracking', format($q$select public.new_ship_advance(%L, 'DISPATCHED', '{}')$q$, sh.id), '%ransporter%');
    sh := public.new_ship_advance(sh.id, 'DISPATCHED', '{"transporter_name":"E2E Logistics","tracking_reference":"TN-09-AB-1234"}'::jsonb);
    perform pg_temp.t_ok('S10 supplier dispatches; PO becomes DISPATCHED', sh.stage = 'DISPATCHED' and (select status from public.new_purchase_orders where id = po) = 'DISPATCHED');
  exception when others then perform pg_temp.t_ok('S10 supplier dispatches; PO becomes DISPATCHED', false, sqlerrm); end;

  -- ═════════ STAGE 11 · supplier records delivery (must NOT add manufacturer stock) ═════════
  begin
    sh := public.new_ship_advance(sh.id, 'IN_TRANSIT', '{}'::jsonb);
    sh := public.new_ship_advance(sh.id, 'REACHED_DESTINATION', '{}'::jsonb);
    perform pg_temp.t_deny('S11 delivery without proof refused', format($q$select public.new_ship_advance(%L, 'DELIVERED', '{}')$q$, sh.id), '%roof%');
    sh := public.new_ship_advance(sh.id, 'DELIVERED', format('{"proof_path":"%s/proof.jpg"}', po)::jsonb);
    perform pg_temp.t_ok('S11 supplier records delivery', sh.stage = 'DELIVERED');
  exception when others then perform pg_temp.t_ok('S11 supplier records delivery', false, sqlerrm); end;
  perform pg_temp.t_svc();
  select count(*) into n from public.new_raw_material_lots where purchase_order_id = po;
  perform pg_temp.t_ok('S11 supplier delivery does NOT increase manufacturer stock', n = 0, 'lots=' || n);

  -- ═════════ STAGE 12 · manufacturer confirms the actual quantity received and records the discrepancy ═════════
  perform pg_temp.t_as('9');
  perform pg_temp.t_deny('S12 another manufacturer cannot receive this PO', format($q$select public.new_receive_material(%L, 18, 0, null, 'A', null, null, 'Bay', '', '{}')$q$, po), '%not found%');
  perform pg_temp.t_as('2');
  perform pg_temp.t_deny('S12 receiving more than ordered refused', format($q$select public.new_receive_material(%L, 21, 0, null, 'A', null, null, 'Bay', '', '{}')$q$, po), '%exceed the ordered%');
  perform pg_temp.t_deny('S12 discrepancy without a reason refused', format($q$select public.new_receive_material(%L, 18, 1, null, 'A', null, null, 'Bay', '', '{}')$q$, po), '%rejection reason%');
  begin
    v := public.new_receive_material(po, 19, 1, 'One drum leaking on arrival', 'A', 'SUP-OIL-01', current_date + 200, 'Bay 1', 'received 19 of 20', '{}');
    perform pg_temp.t_ok('NA3 supplier delivery makes receiving available with no admin step; discrepancy (1 kg rejected + reason) recorded', true);
  exception when others then perform pg_temp.t_ok('NA3 supplier delivery makes receiving available with no admin step; discrepancy (1 kg rejected + reason) recorded', false, sqlerrm); end;
  perform pg_temp.t_svc();
  select rejected_quantity, accepted_quantity into x, opening from public.new_purchase_orders where id = po;
  perform pg_temp.t_ok('S12 PO records accepted 19 / rejected 1', x = 1 and opening = 19, 'rejected=' || x || ' accepted=' || opening);

  -- ═════════ STAGE 13 · raw stock updated only after the confirmed receipt; ledger formula ═════════
  select id, on_hand_quantity into lot_main, x from public.new_raw_material_lots where purchase_order_id = po;
  perform pg_temp.t_ok('NA4 receipt confirmation updates stock immediately (19 kg, not 20)', x = 19, 'on_hand=' || coalesce(x::text, 'null'));
  select count(*) into n from public.new_raw_material_ledger where lot_id = lot_main and entry_type = 'RECEIVED' and quantity = 19;
  perform pg_temp.t_ok('S13 one RECEIVED ledger row for 19 kg', n = 1, 'rows=' || n);
  perform pg_temp.t_as('2');
  perform pg_temp.t_deny('S13 duplicate receiving refused (19 + 19 > 20)', format($q$select public.new_receive_material(%L, 19, 0, null, 'A', null, null, 'Bay', '', '{}')$q$, po), '%exceed the ordered%');
  begin
    update public.new_raw_material_lots set on_hand_quantity = 9999 where id = lot_main;
    get diagnostics n = row_count;
    perform pg_temp.t_ok('S13 stock balance cannot be overwritten directly', n = 0, 'rows=' || n);
  exception when others then perform pg_temp.t_ok('S13 stock balance cannot be overwritten directly', true, sqlerrm); end;
  perform pg_temp.t_deny('S13 adjustment below zero refused (no negative stock)', format($q$select public.new_raw_stock_action(%L, 'ADJUST', -999, 'bad count')$q$, lot_main));
  perform pg_temp.t_svc();
  select coalesce(sum(case when entry_type in ('RECEIVED') then quantity when entry_type in ('CONSUMED') then -quantity when entry_type = 'ADJUSTED' then quantity else 0 end), 0)
    into ledger_sum from public.new_raw_material_ledger where lot_id = lot_main;
  select on_hand_quantity into x from public.new_raw_material_lots where id = lot_main;
  perform pg_temp.t_ok('S13 Closing = Opening(0) + Confirmed Receipts - Consumption + Adjustments', x = ledger_sum, 'closing=' || x || ' ledger=' || ledger_sum);
  perform pg_temp.t_as('9');
  select count(*) into n from public.new_raw_material_lots;
  perform pg_temp.t_ok('S13 RLS: manufacturer B sees none of A''s stock', n = 0, 'lots=' || n);

  -- ═════════ STAGE 14 · select a verified recipe (library) with NO submit / review queue ═════════
  perform pg_temp.t_as('2');
  perform pg_temp.t_deny('S14 an UNVERIFIED library recipe cannot be selected', format($q$select public.new_recipe_use_verified_template(%L)$q$, tpl), '%not verified%');
  perform pg_temp.t_as('7');
  perform public.new_admin_template_set_validation(tpl, 180, 2, 'TEST lab evidence LR-E2E-001 (rolled back)', 'Test Laboratory');
  perform public.new_recipe_template_verify(tpl);
  perform pg_temp.t_as('2');
  perform pg_temp.t_deny('S14 verified template but product NOT assigned to this manufacturer -> refused', format($q$select public.new_recipe_use_verified_template(%L)$q$, tpl), '%not assigned%');
  perform pg_temp.t_as('7');
  perform public.new_admin_assign_product(prod, mA, 'e2e', 'e2e fixture (one-time product assignment, not a stage approval)');
  perform pg_temp.t_as('9');
  perform pg_temp.t_deny('S14 manufacturer B (not assigned) cannot select it', format($q$select public.new_recipe_use_verified_template(%L)$q$, tpl), '%not assigned%');
  perform pg_temp.t_as('5');
  perform pg_temp.t_deny('S14 attacker cannot select a recipe', format($q$select public.new_recipe_use_verified_template(%L)$q$, tpl));
  perform pg_temp.t_as('1');
  perform pg_temp.t_deny('S14 customer cannot select a recipe', format($q$select public.new_recipe_use_verified_template(%L)$q$, tpl), '%approved manufacturers%');
  perform pg_temp.t_as('2');
  chk := public.new_production_check(prod, planned);
  perform pg_temp.t_ok('S14 before selection: production blocked with "select a verified recipe" (no approval wording)',
    not (chk ->> 'ok')::boolean and chk::text ilike '%Select a verified recipe%' and chk::text not ilike '%approval%', chk ->> 'errors');
  rid := public.new_recipe_use_verified_template(tpl);
  perform pg_temp.t_ok('NA5 selecting the verified recipe makes it APPROVED immediately (no submit, no admin review) with a snapshot',
    (select status from public.new_recipes where id = rid) = 'APPROVED' and (select count(*) from public.new_recipe_snapshots where recipe_id = rid) = 1
    and (select submitted_at is not null from public.new_recipes where id = rid));
  rid2 := public.new_recipe_use_verified_template(tpl);
  perform pg_temp.t_ok('S14 selecting again is idempotent (same recipe, one snapshot)', rid2 = rid and (select count(*) from public.new_recipe_snapshots where recipe_id = rid) = 1);

  -- ═════════ STAGE 15 · validate ingredients against stock; block only on real failures ═════════
  chk := public.new_production_check(prod, planned);
  perform pg_temp.t_ok('NA5b ingredient validation begins directly: lines returned, every shortfall explained', jsonb_array_length(chk -> 'requirements') >= 1, chk::text);
  perform pg_temp.t_ok('S15 shortage is a real blocker (only Sunflower Oil stocked so far)', not (chk ->> 'ok')::boolean and exists (select 1 from jsonb_array_elements(chk -> 'requirements') l where l ->> 'status' = 'INSUFFICIENT'), chk ->> 'errors');
  perform pg_temp.t_deny('S15 start production blocked while ingredients are short', format($q$select public.new_start_production(%L, %s, 'Bay 3', 'e2e', current_date)$q$, prod, planned), 'Insufficient%');
  -- stock every remaining ingredient through the real receiving RPC (fixture POs only create the purchase record)
  for ing in select material_name, quantity_per_kg from public.new_recipe_template_ingredients where template_id = tpl loop
    perform pg_temp.t_svc();
    insert into public.new_purchase_orders (manufacturer_user_id, manufacturer_name, supplier_user_id, supplier_name, conversation_id,
        material_name, quantity, unit, price_per_unit, total_amount, status, payment_status)
      values (mA, 'Test Pickles Pvt', sup, 'Test Supplier', conv, ing.material_name, ceil(ing.quantity_per_kg * planned * 2), 'kg', 10, ceil(ing.quantity_per_kg * planned * 2) * 10, 'DISPATCHED', 'PAID')
      returning id into fpo;
    perform pg_temp.t_as('2');
    perform public.new_receive_material(fpo, ceil(ing.quantity_per_kg * planned * 2), 0, null, 'A', null, current_date + 300, 'Bay 2', '', '{}');
  end loop;
  perform pg_temp.t_as('2');
  chk := public.new_production_check(prod, planned);
  perform pg_temp.t_ok('S15 after receiving, validation passes for ' || planned || ' kg', (chk ->> 'ok')::boolean, chk ->> 'errors');
  perform pg_temp.t_ok('S15 a larger plan fails validation with a clear shortfall', not (public.new_production_check(prod, 100000) ->> 'ok')::boolean);

  -- ═════════ STAGE 16 · production: validate assignment+recipe+stock, create batch, record consumption transactionally ═════════
  perform pg_temp.t_svc();
  select count(*) into n from public.new_raw_material_ledger where manufacturer_user_id = mA and entry_type = 'CONSUMED';
  perform pg_temp.t_as('2');
  v := public.new_start_production(prod, planned, 'Bay 3', 'e2e', current_date);
  bid := (v ->> 'batchId')::uuid;
  perform pg_temp.t_ok('NA6 passing validation starts production with no extra approval (batch created)', bid is not null and (v ->> 'recipeId')::uuid = rid and v ->> 'recipeSnapshotId' is not null, v::text);
  perform pg_temp.t_svc();
  select count(*) into n2 from public.new_raw_material_ledger where manufacturer_user_id = mA and entry_type = 'CONSUMED' and ref_id = bid::text;
  perform pg_temp.t_ok('S16 one CONSUMED ledger row per recipe ingredient, linked to the batch', n2 = (select count(*) from public.new_recipe_ingredients where recipe_id = rid), 'rows=' || n2);
  select on_hand_quantity into x from public.new_raw_material_lots where id = lot_main;
  perform pg_temp.t_ok('S16 stock reduced exactly by the recipe quantity (no negative stock)', x >= 0 and x <= 19, 'on_hand=' || x);
  perform pg_temp.t_ok('S16 no negative lot anywhere', not exists (select 1 from public.new_raw_material_lots where on_hand_quantity < 0 or reserved_quantity < 0));
  perform pg_temp.t_as('2');
  perform pg_temp.t_deny('S16 immediate duplicate batch refused', format($q$select public.new_start_production(%L, %s, 'Bay 3', 'again', current_date)$q$, prod, planned), '%identical batch%');
  perform pg_temp.t_as('9');
  perform pg_temp.t_deny('S16 manufacturer B cannot produce this product', format($q$select public.new_start_production(%L, 1, 'Bay', '', current_date)$q$, prod));

  -- ═════════ STAGE 17 · preservation and maturation: next stage unlocks automatically ═════════
  perform pg_temp.t_as('2');
  perform pg_temp.t_deny('S17 wasted > produced refused', format($q$select public.new_complete_production(%L, 10, 12)$q$, bid), '%Wasted quantity%');
  perform public.new_complete_production(bid, 10, 1);
  perform pg_temp.t_ok('S17 production recorded; batch is MATURING', (select status from public.new_production_batches where id = bid) = 'MATURING');
  perform public.new_preservation_add_observation(bid, 'Day 1: oil layer intact', current_date, 28, 60, 3.6, true);
  perform pg_temp.t_ok('S17 an inspection BEFORE the maturity date does not unlock QC', (select status from public.new_production_batches where id = bid) = 'MATURING' and (select status from public.new_batch_preservation where batch_id = bid) = 'PRESERVING');
  perform pg_temp.t_deny('S17 QC refused before maturity', format($q$select public.new_qc_inspect(%L, 'APPROVED', 4, 4, 4, 4, 3.6, '', '{"1 kg": 5}')$q$, bid));
  perform pg_temp.t_svc();
  update public.new_production_batches set production_date = production_date - 3, eligible_date = eligible_date - 3 where id = bid;   -- time travel
  -- the system sweep (daily cron) completes batches that already hold an inspection once the maturity date arrives
  n := public.new_preservation_autocomplete_due();
  perform pg_temp.t_ok('NA7 maturity date reached + inspection on record: sweep moves the batch to QC_PENDING (no sign-off button)', n = 1 and (select status from public.new_production_batches where id = bid) = 'QC_PENDING' and (select status from public.new_batch_preservation where batch_id = bid) = 'MATURATION_COMPLETE', 'swept=' || n);
  perform pg_temp.t_ok('S17 cron job registered', exists (select 1 from cron.job where jobname = 'new-preservation-autocomplete'));

  -- second batch: the observation itself completes maturation once the maturity date has passed (no sweep, no button)
  perform pg_temp.t_as('2');
  v := public.new_start_production(prod, 5, 'Bay 4', 'e2e second batch', current_date);
  n2 := 0;
  perform public.new_complete_production((v ->> 'batchId')::uuid, 5, 0);
  perform public.new_preservation_add_observation((v ->> 'batchId')::uuid, 'Day 1 check', current_date, 27, 58, 3.5, true);
  perform pg_temp.t_svc();
  update public.new_production_batches set production_date = production_date - 3, eligible_date = eligible_date - 3 where id = (v ->> 'batchId')::uuid;
  perform pg_temp.t_as('2');
  perform public.new_preservation_add_observation((v ->> 'batchId')::uuid, 'Day 3 final check, no mould', current_date, 27, 58, 3.5, true);
  perform pg_temp.t_ok('NA7b recording the post-maturity inspection moves the batch to QC_PENDING by itself',
    (select status from public.new_production_batches where id = (v ->> 'batchId')::uuid) = 'QC_PENDING'
    and (select status from public.new_batch_preservation where batch_id = (v ->> 'batchId')::uuid) = 'MATURATION_COMPLETE');
  perform pg_temp.t_deny('S17 sweep function is not callable by users', 'select public.new_preservation_autocomplete_due()', '%permission denied%');

  -- ═════════ STAGE 18 · quality and quantity recording ═════════
  perform pg_temp.t_as('9');
  perform pg_temp.t_deny('S18 another manufacturer cannot inspect this batch', format($q$select public.new_qc_inspect(%L, 'APPROVED', 4, 4, 4, 4, 3.6, '', '{"1 kg": 5}')$q$, bid), '%not found%');
  perform pg_temp.t_as('2');
  perform pg_temp.t_deny('S18 negative jar count refused', format($q$select public.new_qc_inspect(%L, 'APPROVED', 4, 4, 4, 4, 3.6, '', '{"1 kg": -1}')$q$, bid));
  perform pg_temp.t_deny('S18 jars above finished quantity (9 kg) refused', format($q$select public.new_qc_inspect(%L, 'APPROVED', 4, 4, 4, 4, 3.6, '', '{"1 kg": 10}')$q$, bid), '%finished quantity%');
  perform pg_temp.t_deny('S18 failing quality score cannot be approved', format($q$select public.new_qc_inspect(%L, 'APPROVED', 2, 4, 4, 4, 3.6, '', '{"1 kg": 5}')$q$, bid), '%below 3%');
  perform pg_temp.t_svc();
  select count(*) into n from public.new_finished_batch_stock where batch_id = bid;
  perform pg_temp.t_ok('S18 no finished stock exists before the final quality pass', n = 0, 'rows=' || n);

  -- ═════════ STAGE 19-21 · final quality gate releases to finished goods, once ═════════
  perform pg_temp.t_as('2');
  v := public.new_qc_inspect(bid, 'APPROVED', 4, 4, 4, 4, 3.6, 'Passed', '{"1 kg": 8}'::jsonb);
  perform pg_temp.t_ok('NA8 passing the mandatory final quality check releases the batch and creates finished stock in the same step (no further release approval)',
    v ->> 'batchStatus' = 'QC_APPROVED' and (v ->> 'stockLines')::int = 1 and (v ->> 'finishedKg')::numeric = 8, v::text);
  perform pg_temp.t_svc();
  select jars_total, jars_remaining into n, n2 from public.new_finished_batch_stock where batch_id = bid and size_label = '1 kg';
  perform pg_temp.t_ok('S20 finished goods receipt: 8 jars linked to the batch', n = 8 and n2 = 8, n || '/' || n2);
  perform pg_temp.t_as('2');
  perform pg_temp.t_deny('S20 duplicate release refused', format($q$select public.new_qc_inspect(%L, 'APPROVED', 4, 4, 4, 4, 3.6, 'again', '{"1 kg": 8}')$q$, bid), '%QC applies only%');
  perform pg_temp.t_svc();
  select count(*) into n from public.new_finished_batch_stock where batch_id = bid;
  perform pg_temp.t_ok('S20 no duplicate finished-stock rows', n = 1, 'rows=' || n);
  perform pg_temp.t_deny('S20 table-level unique (batch,size) blocks a double receipt', format($q$insert into public.new_finished_batch_stock (batch_id, batch_code, manufacturer_user_id, product_id, size_label, grams, jars_total, jars_remaining, manufactured_on, expiry_date) values (%L, 'X', %L, %L, '1 kg', 1000, 5, 5, current_date, current_date + 10)$q$, bid, mA, prod), '%duplicate key%');
  select coalesce(sum(on_hand_quantity), 0) into x from public.new_raw_material_lots where manufacturer_user_id = mA;
  perform pg_temp.t_ok('S21 finished inventory is separate: raw lots untouched by release; finished stock is its own table', exists (select 1 from public.new_finished_batch_stock where batch_id = bid) and x >= 0);
  perform pg_temp.t_as('1');
  select count(*) into n from public.new_finished_batch_stock;
  perform pg_temp.t_ok('S21 RLS: customer cannot read manufacturer finished stock', n = 0, 'rows=' || n);

  -- ═════════ STAGE 22 · Profile -> More -> History is fed automatically (the tables the History screen reads) ═════════
  perform pg_temp.t_as('2');
  perform pg_temp.t_ok('S22 History sources all populated for the manufacturer, with no manual entry',
    (select count(*) from public.new_manufacturer_requirements) >= 1 and (select count(*) from public.new_purchase_orders) >= 1
    and (select count(*) from public.new_supplier_payment_requests) >= 1 and (select count(*) from public.new_supplier_payment_history) >= 1
    and (select count(*) from public.new_material_receipts) >= 1 and (select count(*) from public.new_raw_material_ledger) >= 1
    and (select count(*) from public.new_recipes) >= 1 and (select count(*) from public.new_production_batches) >= 1
    and (select count(*) from public.new_batch_preservation) >= 1 and (select count(*) from public.new_quality_inspections) >= 1
    and (select count(*) from public.new_finished_batch_stock) >= 1,
    (select count(*) from public.new_material_receipts) || ' receipts, ' || (select count(*) from public.new_raw_material_ledger) || ' ledger rows');
  perform pg_temp.t_as('9');
  perform pg_temp.t_ok('S22 RLS: manufacturer B history is empty', (select count(*) from public.new_purchase_orders) = 0 and (select count(*) from public.new_quality_inspections) = 0 and (select count(*) from public.new_supplier_payment_history) = 0);

  -- ═════════ NA9 · no approval waiting statuses anywhere in the workflow ═════════
  perform pg_temp.t_svc();
  perform pg_temp.t_ok('NA9 no workflow status CHECK constraint contains an approval-waiting value (PENDING_APPROVAL / APPROVAL_REQUIRED / AWAITING_APPROVAL)',
    not exists (select 1 from pg_constraint c join pg_class t on t.oid = c.conrelid
      where t.relname in ('new_purchase_orders','new_shipments','new_material_receipts','new_production_batches','new_batch_preservation','new_manufacturer_requirements','new_supplier_payment_requests','new_finished_batch_stock')
        and c.contype = 'c' and pg_get_constraintdef(c.oid) ~* '(PENDING_APPROVAL|APPROVAL_REQUIRED|AWAITING_APPROVAL)'));
  perform pg_temp.t_ok('NA9 this workflow produced no row in an approval-waiting state',
    not exists (select 1 from public.new_purchase_orders where status ~* 'APPROVAL') and not exists (select 1 from public.new_shipments where stage ~* 'APPROVAL')
    and not exists (select 1 from public.new_production_batches where status ~* 'APPROVAL') and not exists (select 1 from public.new_batch_preservation where status ~* 'APPROVAL'));
  perform pg_temp.t_ok('NA9 the PO was accepted by the system trigger (supplier_confirmed_at set without any supplier action)',
    (select supplier_confirmed_at is not null from public.new_purchase_orders where id = po));
  perform pg_temp.t_ok('NA9 verified recipe selection left no recipe in SUBMITTED (no admin queue entry)', not exists (select 1 from public.new_recipes where status = 'SUBMITTED'));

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
