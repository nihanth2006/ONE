-- Rolled-back test for the customer receipt functions (new_receipt_get / new_receipt_save).
-- Turns an existing order into a captured Razorpay payment INSIDE the block, checks the rules, then raises so everything rolls back.
-- Expected output lines (verified live):
--   1 unpaid get/save refused: A receipt is available only after the payment is verified.
--   2 other user refused: Order not found.
--   3 owner get: receipt JSON with items, totals, paymentMethod, transactionId, saved=false
--   4 save twice: saved=true, same savedAt, exactly one receipt row
--   5 get after save: saved=true
--   6 direct insert refused: permission denied for table new_order_receipts
--   7 orders before/after: equal (no order created)
do $$
declare
  out text := '';
  v_order text := 'PP-C-300016';
  v_owner uuid;
  v_other uuid := '65f8d3a2-e898-4689-bca7-20c20fe03ec4';
  r jsonb; r2 jsonb; n_orders_before int; n_orders_after int; n_rec int;
begin
  select user_id into v_owner from public.customer_orders where id = v_order;
  if v_owner = v_other then v_other := '53e4598d-5f0d-47a2-a236-907439df54b3'; end if;
  select count(*) into n_orders_before from public.customer_orders;

  perform set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role','authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', v_owner::text, true);
  set local role authenticated;

  begin perform public.new_receipt_get(v_order); out := out || E'1 unpaid get: NOT REFUSED\n';
  exception when others then out := out || E'1 unpaid get refused: ' || sqlerrm || E'\n'; end;
  begin perform public.new_receipt_save(v_order); out := out || E'1b unpaid save: NOT REFUSED\n';
  exception when others then out := out || E'1b unpaid save refused: ' || sqlerrm || E'\n'; end;

  reset role;
  update public.customer_orders set payment_status='PAID' where id = v_order;
  update public.new_payments set provider='RAZORPAY', status='CAPTURED', razorpay_payment_id='pay_TESTRECEIPT0001', method='upi', captured_at=now(), signature_verified=true where order_id = v_order;

  perform set_config('request.jwt.claims', json_build_object('sub', v_other, 'role','authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', v_other::text, true);
  set local role authenticated;
  begin perform public.new_receipt_get(v_order); out := out || E'2 other user get: NOT REFUSED\n';
  exception when others then out := out || E'2 other user refused: ' || sqlerrm || E'\n'; end;
  reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role','authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', v_owner::text, true);
  set local role authenticated;
  r := public.new_receipt_get(v_order);
  out := out || E'3 owner get: ' || r::text || E'\n';

  r := public.new_receipt_save(v_order);
  r2 := public.new_receipt_save(v_order);
  out := out || E'4 save1 saved=' || (r->>'saved') || E'\n';
  out := out || E'4 save2 same savedAt=' || ((r->>'savedAt') = (r2->>'savedAt'))::text || E'\n';
  select count(*) into n_rec from public.new_order_receipts where order_id = v_order;
  out := out || E'4 receipt rows=' || n_rec || E'\n';
  r := public.new_receipt_get(v_order);
  out := out || E'5 get after save saved=' || (r->>'saved') || E'\n';

  begin insert into public.new_order_receipts(order_id,user_id,receipt) values ('x', v_owner, '{}'); out := out || E'6 direct insert: NOT REFUSED\n';
  exception when others then out := out || E'6 direct insert refused: ' || sqlerrm || E'\n'; end;

  reset role;
  select count(*) into n_orders_after from public.customer_orders;
  out := out || E'7 orders before/after=' || n_orders_before || '/' || n_orders_after || E'\n';
  raise exception E'RESULT\n%', out;
end $$;
