-- new_mfg10c: marketplace MOQ + material-request chat card. One transaction, rolled back by the final exception.
create temp table t_res (seq serial primary key, test_name text, passed boolean, detail text) on commit drop;
grant all on t_res to authenticated, anon; grant all on t_res_seq_seq to authenticated, anon;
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
declare mA uuid := '11111111-0000-4000-8000-000000000002'; sup uuid := '11111111-0000-4000-8000-000000000003';
  lid uuid; rid uuid; n int; msg record; v_conv text; v_r jsonb;
begin
  perform pg_temp.t_svc();
  insert into public.new_supplier_ingredients (supplier_user_id, supplier_business_name, ingredient_name, ingredient_category, total_quantity_kg, available_quantity_kg,
      quality_grade, price_per_kg, available_from_date, godown_name, godown_address, city, state, postal_code, description, min_order_quantity_kg)
    values (sup, 'Test Supplier', 'E2E Red Chilli', 'Spices & Chillies', 500, 500, 'A', 120, current_date, 'G1', 'addr', 'Hyderabad', 'Telangana', '500001', 'e2e', 50)
    returning id into lid;
  perform pg_temp.t_deny('MOQ 0 is refused by the table', format($q$update public.new_supplier_ingredients set min_order_quantity_kg = 0 where id = %L$q$, lid), '%moq_check%');
  perform pg_temp.t_as('2');
  perform pg_temp.t_deny('request below the minimum order quantity is refused with the reason',
    format($q$insert into public.new_manufacturer_requirements (ingredient_listing_id, required_quantity_kg, manufacturer_delivery_location) values (%L, 10, 'Plant')$q$, lid), '%Minimum order quantity for E2E Red Chilli is 50.000 kg%');
  perform pg_temp.t_ok('refused request left nothing behind', (select count(*) from public.new_manufacturer_requirements where ingredient_listing_id = lid) = 0);
  insert into public.new_manufacturer_requirements (ingredient_listing_id, required_quantity_kg, manufacturer_delivery_location) values (lid, 50, 'Plant') returning id into rid;
  perform pg_temp.t_ok('request exactly at the minimum is accepted', rid is not null);
  select id into v_conv from public.new_business_conversations where request_id = rid::text;
  perform pg_temp.t_ok('the request created/linked its private conversation', v_conv is not null and (select supplier_user_id from public.new_business_conversations where id = v_conv) = sup);
  select * into msg from public.new_business_messages where conversation_id = v_conv and metadata ->> 'cardType' = 'material_request';
  perform pg_temp.t_ok('a material-request card is in the chat with ingredient, quantity, unit and the listed price (no invented price)',
    msg.id is not null and msg.metadata ->> 'ingredientName' = 'E2E Red Chilli' and (msg.metadata ->> 'quantity')::numeric = 50 and msg.metadata ->> 'unit' = 'kg' and (msg.metadata ->> 'listedPricePerKg')::numeric = 120, msg.metadata::text);
  perform pg_temp.t_as('3');
  perform pg_temp.t_ok('the supplier sees the same card', exists (select 1 from public.new_business_messages where conversation_id = v_conv and metadata ->> 'cardType' = 'material_request'));
  perform pg_temp.t_as('5');
  perform pg_temp.t_ok('an unrelated user cannot read the conversation or card', not exists (select 1 from public.new_business_messages where conversation_id = v_conv) and not exists (select 1 from public.new_business_conversations where id = v_conv));
  perform pg_temp.t_as('2');
  perform pg_temp.t_ok('the existing chat lookup (mfg, supplier, request_id) finds this same conversation, so none is duplicated',
    (select count(*) from public.new_business_conversations where manufacturer_user_id = mA and supplier_user_id = sup and request_id = rid::text) = 1);
  perform pg_temp.t_svc();
  update public.new_supplier_ingredients set min_order_quantity_kg = null where id = lid;
  perform pg_temp.t_as('2');
  insert into public.new_manufacturer_requirements (ingredient_listing_id, required_quantity_kg, manufacturer_delivery_location) values (lid, 5, 'Plant');
  perform pg_temp.t_ok('a listing without an MOQ has no minimum (nothing is defaulted)', true);
  -- MOQ is set through an owner-checked RPC
  perform pg_temp.t_as('3');
  v_r := public.new_supplier_set_min_order(lid, 25);
  perform pg_temp.t_ok('supplier sets the MOQ on their own listing', (v_r ->> 'minOrderQuantityKg')::numeric = 25 and (select min_order_quantity_kg from public.new_supplier_ingredients where id = lid) = 25, v_r::text);
  perform pg_temp.t_deny('MOQ must be positive', format($q$select public.new_supplier_set_min_order(%L, -1)$q$, lid), '%greater than zero%');
  perform pg_temp.t_deny('MOQ allows at most 3 decimals (no silent rounding)', format($q$select public.new_supplier_set_min_order(%L, 1.2345)$q$, lid), '%3 decimal%');
  perform pg_temp.t_as('2');
  perform pg_temp.t_deny('a manufacturer cannot change a supplier listing MOQ', format($q$select public.new_supplier_set_min_order(%L, 1)$q$, lid), '%not found%');
  perform pg_temp.t_as('5');
  perform pg_temp.t_deny('an unrelated user cannot change the MOQ', format($q$select public.new_supplier_set_min_order(%L, 1)$q$, lid), '%not found%');
  perform pg_temp.t_as('3');
  perform public.new_supplier_set_min_order(lid, null);
  perform pg_temp.t_ok('clearing the MOQ stores NULL (no default)', (select min_order_quantity_kg from public.new_supplier_ingredients where id = lid) is null);
end $$;
do $$ declare rpt text; p int; f int; begin
  perform pg_temp.t_svc();
  select string_agg(case when passed then 'PASS ' else 'FAIL ' end || test_name || case when passed then '' else '  <<' || detail || '>>' end, E'\n' order by seq),
    count(*) filter (where passed), count(*) filter (where not passed) into rpt, p, f from t_res;
  raise exception E'E2E RESULT pass=% fail=%\n%', p, f, rpt; end $$;
