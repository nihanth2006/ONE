-- new_mfg14 E2E part 1 (MFG-001..MFG-027): supplier request -> quotation -> PO -> TEST MODE payment bypass -> dispatch -> goods receipt.
-- Run in the Supabase SQL editor. One transaction, ROLLED BACK by the final RAISE: read the RESULT text. Uses the real manufacturer/supplier/customer accounts under RLS.
-- TEST MODE: payment is bypassed by marking the PO CONFIRMED/PAID inside the rolled-back transaction. No Razorpay call, no payment request row, no transaction id.
create temp table t_res (seq serial primary key, id text, module text, scenario text, expected text, actual text, passed boolean) on commit drop;
grant all on t_res to authenticated; grant all on t_res_seq_seq to authenticated;
create function pg_temp.t_as(p uuid) returns void language plpgsql as $$ begin execute 'reset role'; perform set_config('request.jwt.claims', json_build_object('sub', p, 'role','authenticated')::text, true); perform set_config('request.jwt.claim.sub', p::text, true); execute 'set local role authenticated'; end $$;
create function pg_temp.t_ok(i text, m text, s text, e text, a text, ok boolean) returns void language sql as $$ insert into t_res(id,module,scenario,expected,actual,passed) values (i,m,s,e,coalesce(a,'<null>'),coalesce(ok,false)); $$;
do $$
declare
  mfg uuid := '179865f4-0840-435f-bba2-12f9e72fa51a'; sup uuid := '40e58cb6-308d-4370-bc2b-adfb2ee71cea'; cust uuid := '53e4598d-5f0d-47a2-a236-907439df54b3';
  lid uuid := 'caec32c7-7315-4f85-8803-24c202c73fed'; -- real GONGURA listing of HEMAVATHI SUPPLIERS
  rid uuid; rid2 uuid; conv text; qid text; po uuid; r record; l record; n int; v jsonb; v2 jsonb; msg text; lot_before numeric; lot_after numeric;
begin
  perform pg_temp.t_as(mfg);
  begin insert into public.new_manufacturer_requirements (ingredient_listing_id, required_quantity_kg, manufacturer_delivery_location, desired_delivery_date) values (lid, 40, 'E2E Plant, Hyderabad', current_date + 7) returning id into rid;
    select * into r from public.new_manufacturer_requirements where id = rid;
    perform pg_temp.t_ok('MFG-001','Supplier Request','Manufacturer creates a request from a Supplier Hub listing (GONGURA 40 kg)','Request created, pending, supplier + ingredient resolved', format('status=%s supplier_ok=%s ingredient=%s qty=%s', r.status, r.supplier_user_id = sup, r.ingredient_name, r.required_quantity_kg), r.status='pending' and r.supplier_user_id = sup and r.required_quantity_kg = 40);
  exception when others then perform pg_temp.t_ok('MFG-001','Supplier Request','Manufacturer creates a request','Request created','ERROR: '||sqlerrm, false); end;
  select id into conv from public.new_business_conversations where request_id = rid::text;
  select count(*) into n from public.new_business_messages where conversation_id = conv and metadata ->> 'cardType' = 'material_request';
  perform pg_temp.t_ok('MFG-002','Supplier Request','Request opens a chat with a material-request card','1 conversation, 1 card', format('conversation=%s cards=%s', conv is not null, n), conv is not null and n = 1);
  select * into r from public.new_manufacturer_requirements where id = rid;
  perform pg_temp.t_ok('MFG-003','Supplier Request','Manufacturer sees ingredient, quantity, delivery date, location','All present', format('%s %s kg %s %s', r.ingredient_name, r.required_quantity_kg, r.desired_delivery_date, r.manufacturer_delivery_location), r.ingredient_name is not null and r.desired_delivery_date is not null);
  perform pg_temp.t_ok('MFG-004','Supplier Request','Manufacturer sees supplier details on the request','Supplier name, city, godown', format('%s %s %s', r.supplier_business_name, r.supplier_city, r.godown_name), r.supplier_business_name is not null and r.supplier_city is not null);
  perform pg_temp.t_as(sup); select count(*) into n from public.new_manufacturer_requirements where id = rid;
  perform pg_temp.t_ok('MFG-005','Supplier Request','Supplier receives the request (RLS)','Visible', n::text, n = 1);
  perform pg_temp.t_as(cust); select count(*) into n from public.new_manufacturer_requirements where id = rid;
  perform pg_temp.t_ok('MFG-006','Permissions','Unrelated customer cannot read the request','0 rows', n::text, n = 0);
  perform pg_temp.t_as(mfg);
  begin insert into public.new_manufacturer_requirements (ingredient_listing_id, required_quantity_kg, manufacturer_delivery_location) values (lid, 500, 'E2E Plant') returning id into rid2;
    perform pg_temp.t_as(sup);
    begin perform public.new_confirm_requirement_and_reserve_stock(rid2, 'confirm', ''); perform pg_temp.t_ok('MFG-007','Supplier Request','Supplier cannot confirm more than listing stock (500 > 150 kg)','Refused','Confirmed (BUG)', false);
    exception when others then perform pg_temp.t_ok('MFG-007','Supplier Request','Supplier cannot confirm more than listing stock (500 > 150 kg)','Refused', sqlerrm, sqlerrm ilike '%Insufficient listing stock%'); end;
  exception when others then perform pg_temp.t_ok('MFG-007','Supplier Request','Over-stock request','Refused','Refused at insert: '||sqlerrm, true); end;
  perform pg_temp.t_as(sup);
  begin perform public.new_confirm_requirement_and_reserve_stock(rid, 'in_discussion', 'Discussing price'); select status into msg from public.new_manufacturer_requirements where id = rid;
    perform pg_temp.t_ok('MFG-008','Supplier Request','Supplier moves the request to in_discussion','in_discussion', msg, msg = 'in_discussion');
  exception when others then perform pg_temp.t_ok('MFG-008','Supplier Request','in_discussion','in_discussion','ERROR: '||sqlerrm,false); end;
  perform pg_temp.t_as(mfg);
  begin insert into public.new_business_chat_quotations (id, conversation_id, requirement_id, manufacturer_user_id, supplier_user_id, material_name, required_quantity, unit, status, expected_delivery_date)
      values ('quo-e2etest0001', conv, rid::text, mfg, sup, 'GONGURA', 40, 'kg', 'Sent', current_date + 5) returning id into qid;   -- the table assigns its own id
    perform pg_temp.t_ok('MFG-009','Quotation','Manufacturer requests a quotation (status Sent)','Row inserted under RLS','id '||qid, qid is not null);
  exception when others then perform pg_temp.t_ok('MFG-009','Quotation','Manufacturer requests a quotation','Inserted','ERROR: '||sqlerrm,false); end;
  perform pg_temp.t_as(sup);
  begin update public.new_business_chat_quotations set status='Quoted', quoted_price_per_unit=10, available_quantity=40, quoted_grade='A', delivery_commitment='3 days', responded_at=now() where id = qid;
    select status into msg from public.new_business_chat_quotations where id = qid; perform pg_temp.t_ok('MFG-010','Quotation','Supplier quotes ₹10/kg for 40 kg','Quoted', msg, msg = 'Quoted');
  exception when others then perform pg_temp.t_ok('MFG-010','Quotation','Supplier quotes','Quoted','ERROR: '||sqlerrm,false); end;
  perform pg_temp.t_as(mfg);
  begin update public.new_business_chat_quotations set status='Accepted', decided_at=now() where id = qid;
    select * into r from public.new_business_chat_quotations where id = qid; po := r.linked_purchase_order_id; select * into l from public.new_purchase_orders where id = po;
    perform pg_temp.t_ok('MFG-011','Quotation','Accepting the quotation creates one Purchase Order','PO qty 40, ₹10/kg, supplier, requirement id kept', format('po=%s status=%s/%s qty=%s price=%s total=%s', l.po_number, l.status, l.payment_status, l.quantity, l.price_per_unit, l.total_amount), po is not null and l.quantity = 40 and l.price_per_unit = 10 and l.supplier_user_id = sup and l.requirement_id = rid);
  exception when others then perform pg_temp.t_ok('MFG-011','Quotation','Accept quotation','PO created','ERROR: '||sqlerrm,false); end;
  select count(*) into n from public.new_purchase_orders where quotation_id = qid;
  perform pg_temp.t_ok('MFG-012','Quotation','No duplicate PO for one quotation','1', n::text, n = 1);
  perform pg_temp.t_ok('MFG-013','Procurement ID','Same requirement ID on requirement, quotation and PO','identical', format('quotation=%s po=%s', r.requirement_id = rid::text, l.requirement_id = rid), r.requirement_id = rid::text and l.requirement_id = rid);
  perform pg_temp.t_as(sup);
  begin select available_quantity_kg into lot_before from public.new_supplier_ingredients where id = lid; perform public.new_confirm_requirement_and_reserve_stock(rid, 'confirm', 'ok');
    select available_quantity_kg, reserved_quantity_kg into l from public.new_supplier_ingredients where id = lid;
    perform pg_temp.t_ok('MFG-014','Supplier Request','Supplier confirms -> listing stock reserved 40 kg','available -40, reserved +40', format('available %s->%s reserved=%s', lot_before, l.available_quantity_kg, l.reserved_quantity_kg), l.available_quantity_kg = lot_before - 40);
  exception when others then perform pg_temp.t_ok('MFG-014','Supplier Request','Supplier confirms','Reserved','ERROR: '||sqlerrm,false); end;
  begin perform public.new_po_update_status(po, 'DISPATCHED', '', 'TRUCK-E2E'); perform pg_temp.t_ok('MFG-015','Fulfilment','Supplier cannot dispatch an unpaid PO','Refused','Dispatched (BUG)',false);
  exception when others then perform pg_temp.t_ok('MFG-015','Fulfilment','Supplier cannot dispatch an unpaid PO','Refused', sqlerrm, true); end;
  reset role; perform set_config('app.new_mfg_internal','on',true);
  begin update public.new_purchase_orders set status='CONFIRMED', payment_status='PAID', confirmed_at=now() where id = po; select status||'/'||payment_status into msg from public.new_purchase_orders where id = po;
    perform pg_temp.t_ok('MFG-016','Payment (TEST MODE)','Test-mode bypass: PO payment marked settled; no Razorpay call, no transaction id','CONFIRMED/PAID; 0 payment requests', format('%s; payment_requests=%s', msg, (select count(*) from public.new_supplier_payment_requests where purchase_order_id = po)), msg='CONFIRMED/PAID');
  exception when others then perform pg_temp.t_ok('MFG-016','Payment (TEST MODE)','Test-mode bypass','CONFIRMED/PAID','ERROR: '||sqlerrm,false); end;
  perform set_config('app.new_mfg_internal','',true);
  perform pg_temp.t_as(mfg);
  begin perform public.new_po_update_status(po, 'DISPATCHED', '', 'TRUCK-E2E'); perform pg_temp.t_ok('MFG-017','Permissions','Manufacturer cannot mark dispatch','Refused','Allowed (BUG)',false);
  exception when others then perform pg_temp.t_ok('MFG-017','Permissions','Manufacturer cannot mark dispatch','Refused', sqlerrm, true); end;
  perform pg_temp.t_as(sup);
  begin perform public.new_po_update_status(po, 'DISPATCHED', '', ''); perform pg_temp.t_ok('MFG-018','Fulfilment','Dispatch needs a dispatch reference','Refused','Allowed (BUG)',false);
  exception when others then perform pg_temp.t_ok('MFG-018','Fulfilment','Dispatch needs a dispatch reference','Refused', sqlerrm, true); end;
  begin perform public.new_po_update_status(po, 'DISPATCHED', 'E2E', 'TRUCK-E2E'); select status into msg from public.new_purchase_orders where id = po; perform pg_temp.t_ok('MFG-019','Fulfilment','Supplier marks dispatched','DISPATCHED', msg, msg='DISPATCHED');
  exception when others then perform pg_temp.t_ok('MFG-019','Fulfilment','Supplier marks dispatched','DISPATCHED','ERROR: '||sqlerrm,false); end;
  perform pg_temp.t_as(cust);
  begin perform public.new_receive_goods(po, 40, 40, 0, 0, null, null, null, 'X', '', null, 'e2e-cust'); perform pg_temp.t_ok('MFG-020','Permissions','A customer cannot receive goods','Refused','Allowed (BUG)',false);
  exception when others then perform pg_temp.t_ok('MFG-020','Permissions','A customer cannot receive goods','Refused', sqlerrm, true); end;
  perform pg_temp.t_as(mfg);
  begin perform public.new_receive_goods(po, 40, 35, 0, 0, null, null, null, 'X', '', null, 'e2e-bad'); perform pg_temp.t_ok('MFG-021','Receipt','accepted+rejected+damaged must equal received','Refused','Allowed (BUG)',false);
  exception when others then perform pg_temp.t_ok('MFG-021','Receipt','accepted+rejected+damaged must equal received','Refused', sqlerrm, true); end;
  begin v := public.new_receive_goods(po, 40, 40, 0, 0, null, 'SUP-BATCH-E2E', current_date + 20, 'Godown E2E', 'E2E delivery', null, 'e2e-ok-1');
    v2 := public.new_receive_goods(po, 40, 40, 0, 0, null, 'SUP-BATCH-E2E', current_date + 20, 'Godown E2E', 'E2E delivery', null, 'e2e-ok-1');
    perform pg_temp.t_ok('MFG-022','Receipt','Manufacturer confirms receipt of 40 kg','PO RECEIVED, accepted 40', format('%s %s', v->>'poStatus', v->>'poAcceptedQuantity'), v->>'poStatus' = 'RECEIVED' and (v->>'poAcceptedQuantity')::numeric = 40);
    perform pg_temp.t_ok('MFG-023','Receipt','Same receipt twice (same key) is not duplicated','idempotentReplay true', v2->>'idempotentReplay', (v2->>'idempotentReplay')::boolean);
  exception when others then perform pg_temp.t_ok('MFG-022','Receipt','Manufacturer confirms receipt','RECEIVED','ERROR: '||sqlerrm,false); end;
  select count(*), coalesce(sum(received_quantity),0), max(material_key) into n, lot_after, msg from public.new_raw_material_lots where purchase_order_id = po;
  perform pg_temp.t_ok('MFG-024','Inventory','Received ingredient added to raw inventory exactly once','1 lot, 40 kg', format('lots=%s kg=%s key=%s', n, lot_after, msg), n = 1 and lot_after = 40);
  select count(*) into n from public.new_raw_material_ledger g join public.new_raw_material_lots x on x.id = g.lot_id where x.purchase_order_id = po and g.entry_type = 'RECEIVED';
  perform pg_temp.t_ok('MFG-025','Inventory','One RECEIVED ledger entry','1', n::text, n = 1);
  select * into r from public.new_raw_material_lots where purchase_order_id = po limit 1;
  perform pg_temp.t_ok('MFG-026','Inventory','Lot carries supplier, PO and price','supplier + PO + ₹10', format('%s po_linked=%s cost=%s', r.supplier_name, r.purchase_order_id = po, r.unit_cost), r.purchase_order_id = po and r.unit_cost = 10);
  begin perform public.new_po_update_status(po, 'CLOSED', 'done', null); select status into msg from public.new_manufacturer_requirements where id = rid;
    perform pg_temp.t_ok('MFG-027','Fulfilment','Closing the PO fulfils the request','fulfilled', msg, msg = 'fulfilled');
  exception when others then perform pg_temp.t_ok('MFG-027','Fulfilment','Close PO','fulfilled','ERROR: '||sqlerrm,false); end;
  reset role;
  raise exception E'RESULT\n%', (select string_agg(id||' | '||module||' | '||scenario||' | EXP: '||expected||' | ACT: '||actual||' | '||case when passed then 'PASS' else 'FAIL' end, E'\n' order by seq) from t_res);
end $$;
