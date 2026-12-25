-- PicklePro · new_mfg10a · delivery tracking sync · DB suite (single transaction, rolled back by the final exception)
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
  conv text; po uuid; sh public.new_shipments%rowtype; n int; x numeric; stg text; v jsonb; lots int;
begin
  perform pg_temp.t_svc();
  insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at)
    values (mB, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'e2e.manufacturer.b@picklepro.test', '', now(), now(), now()) on conflict (id) do nothing;
  insert into public.manufacturer_profiles (id, company_name, status) values (mB, 'E2E Manufacturer B', 'APPROVED') on conflict (id) do update set status = 'APPROVED';
  insert into public.platform_user_roles (user_id, role_id) values (mB, 'manufacturer') on conflict do nothing;
  perform pg_temp.t_as('2');
  insert into public.new_business_conversations (id, manufacturer_user_id, manufacturer_name, supplier_user_id, supplier_name, ingredient_name, required_quantity, unit)
    values ('c', mA, 'Test Pickles Pvt', sup, 'Test Supplier', 'Red Chilli', 100, 'kg') returning id into conv;
  perform pg_temp.t_svc();
  insert into public.new_purchase_orders (manufacturer_user_id, manufacturer_name, supplier_user_id, supplier_name, conversation_id, material_name, quantity, unit, price_per_unit, total_amount, status, payment_status)
    values (mA, 'Test Pickles Pvt', sup, 'Test Supplier', conv, 'Red Chilli', 100, 'kg', 10, 1000, 'CONFIRMED', 'PAID') returning id into po;

  perform pg_temp.t_ok('D0 stage order places OUT_FOR_DELIVERY between IN_TRANSIT and REACHED_DESTINATION',
    public.new_ship_stage_order('IN_TRANSIT') = 5 and public.new_ship_stage_order('OUT_FOR_DELIVERY') = 6 and public.new_ship_stage_order('REACHED_DESTINATION') = 7 and public.new_ship_stage_order('DELIVERED') = 8);
  perform pg_temp.t_as('3');
  sh := public.new_ship_create(po, 100, null, null);
  foreach stg in array array['ORDER_PREPARED','PACKAGING_COMPLETED','READY_FOR_DISPATCH'] loop sh := public.new_ship_advance(sh.id, stg, '{}'::jsonb); end loop;
  sh := public.new_ship_advance(sh.id, 'DISPATCHED', '{"transporter_name":"E2E Logistics","tracking_reference":"TN-01"}'::jsonb);
  perform pg_temp.t_deny('D1 stages cannot be skipped (IN_TRANSIT -> REACHED_DESTINATION without OUT_FOR_DELIVERY)', format($q$select public.new_ship_advance(%L, 'REACHED_DESTINATION', '{}')$q$, sh.id), '%Invalid transition%');
  sh := public.new_ship_advance(sh.id, 'IN_TRANSIT', '{}'::jsonb);
  perform pg_temp.t_deny('D1 cannot skip OUT_FOR_DELIVERY', format($q$select public.new_ship_advance(%L, 'REACHED_DESTINATION', '{}')$q$, sh.id), '%Invalid transition%');
  sh := public.new_ship_advance(sh.id, 'OUT_FOR_DELIVERY', '{}'::jsonb);
  perform pg_temp.t_ok('D1 OUT_FOR_DELIVERY stage accepted', sh.stage = 'OUT_FOR_DELIVERY');
  sh := public.new_ship_advance(sh.id, 'REACHED_DESTINATION', '{}'::jsonb);

  perform pg_temp.t_deny('D2 DELIVERED without the delivered quantity refused', format($q$select public.new_ship_advance(%L, 'DELIVERED', '{"proof_path":"p/proof.jpg"}')$q$, sh.id), '%actual delivered quantity%');
  perform pg_temp.t_deny('D2 delivered quantity above the shipment quantity refused', format($q$select public.new_ship_advance(%L, 'DELIVERED', '{"proof_path":"p/proof.jpg","delivered_quantity":"101"}')$q$, sh.id), '%cannot exceed%');
  perform pg_temp.t_deny('D2 zero delivered quantity refused', format($q$select public.new_ship_advance(%L, 'DELIVERED', '{"proof_path":"p/proof.jpg","delivered_quantity":"0"}')$q$, sh.id), '%actual delivered quantity%');
  perform pg_temp.t_as('2');
  perform pg_temp.t_deny('D2 the manufacturer cannot advance the supplier''s shipment', format($q$select public.new_ship_advance(%L, 'DELIVERED', '{"proof_path":"p/x.jpg","delivered_quantity":"100"}')$q$, sh.id), '%not found%');
  perform pg_temp.t_as('3');
  sh := public.new_ship_advance(sh.id, 'DELIVERED', '{"proof_path":"p/proof.jpg","delivered_quantity":"98"}'::jsonb);
  perform pg_temp.t_ok('TEST 5/6 delivered with supplier-reported quantity 98 (shipment quantity 100) stored', sh.stage = 'DELIVERED' and sh.delivered_quantity = 98, sh.stage || ' ' || coalesce(sh.delivered_quantity::text, 'null'));

  -- the manufacturer sees every update through RLS (what Realtime delivers)
  perform pg_temp.t_as('2');
  select count(*) into n from public.new_shipments where id = sh.id and stage = 'DELIVERED' and delivered_quantity = 98;
  perform pg_temp.t_ok('D3 manufacturer reads the authoritative shipment record (DELIVERED, 98) via RLS', n = 1);
  select count(*) into n from public.new_shipment_stage_history where shipment_id = sh.id;
  perform pg_temp.t_ok('D3 manufacturer reads the full stage history (PREPARING..DELIVERED = 9 transitions)', n = 9, 'rows=' || n);
  select count(*) into n from public.new_business_messages where conversation_id = conv and metadata ->> 'cardType' = 'delivery_update';
  perform pg_temp.t_ok('D4 every supplier stage advance (8) was posted into the EXISTING business chat, visible to the manufacturer', n = 8, 'rows=' || n);
  select count(*) into n from public.new_business_messages where conversation_id = conv and metadata ->> 'stage' = 'OUT_FOR_DELIVERY';
  perform pg_temp.t_ok('D4 OUT_FOR_DELIVERY message present exactly once (no duplicates)', n = 1, 'rows=' || n);
  select count(*) into n from public.new_business_messages where conversation_id = conv and metadata ->> 'stage' = 'DELIVERED' and content ilike '%receiving can now start%' and content ilike '%98%';
  perform pg_temp.t_ok('D4 the DELIVERED chat message states the delivered quantity and that receiving can start', n = 1);
  perform pg_temp.t_svc();
  select count(*) into n from public.notifications where user_id = mA and event_key = 'ship:' || sh.id || ':DELIVERED';
  perform pg_temp.t_ok('D5 manufacturer notification for DELIVERED exists', n >= 1, 'rows=' || n);

  -- no leakage
  perform pg_temp.t_as('9');
  perform pg_temp.t_ok('D6 another manufacturer cannot read the shipment, its history or the chat messages',
    (select count(*) from public.new_shipments) = 0 and (select count(*) from public.new_shipment_stage_history) = 0 and (select count(*) from public.new_business_messages where conversation_id = conv) = 0);
  perform pg_temp.t_as('5');
  perform pg_temp.t_ok('D6 an unrelated user cannot read them either',
    (select count(*) from public.new_shipments) = 0 and (select count(*) from public.new_shipment_stage_history) = 0 and (select count(*) from public.new_business_messages where conversation_id = conv) = 0);

  -- delivered != received
  perform pg_temp.t_svc();
  select count(*) into lots from public.new_raw_material_lots where purchase_order_id = po;
  perform pg_temp.t_ok('D7 marking DELIVERED does NOT put anything into raw-material stock', lots = 0 and (select status from public.new_purchase_orders where id = po) = 'DISPATCHED');
  perform pg_temp.t_as('2');
  perform public.new_receive_material(po, 95, 3, 'Damp bags', 'A', 'LOT-1', current_date + 200, 'Bay 1', 'actual received 98', '{}');
  perform pg_temp.t_svc();
  select on_hand_quantity into x from public.new_raw_material_lots where purchase_order_id = po;
  perform pg_temp.t_ok('TEST 7 manufacturer records accepted 95 / rejected 3 of 98 delivered -> only 95 kg enters stock', x = 95, 'on_hand=' || coalesce(x::text, 'null'));
  perform pg_temp.t_ok('TEST 7 PO shows received 98 / accepted 95 / rejected 3', (select received_quantity || '/' || accepted_quantity || '/' || rejected_quantity from public.new_purchase_orders where id = po) in ('98.000/95.000/3.000', '98/95/3'),
    (select received_quantity || '/' || accepted_quantity || '/' || rejected_quantity from public.new_purchase_orders where id = po));

  perform pg_temp.t_ok('D8 Realtime publication carries the tables the manufacturer screens subscribe to',
    (select count(*) from pg_publication_tables where pubname = 'supabase_realtime' and tablename in ('new_shipments','new_shipment_stage_history','new_purchase_orders','new_business_messages')) = 4);
  perform pg_temp.t_ok('end: nothing persisted (rolled back by design)', true);
end $$;

do $$
declare rpt text; p int; f int;
begin
  perform pg_temp.t_svc();
  select string_agg(case when passed then 'PASS ' else 'FAIL ' end || test_name || case when passed then '' else '  <<' || detail || '>>' end, E'\n' order by seq),
         count(*) filter (where passed), count(*) filter (where not passed) into rpt, p, f from t_res;
  raise exception E'E2E RESULT pass=% fail=%\n%', p, f, rpt;
end $$;
