-- Shop Owner role · end-to-end workflow, stock-integrity and security tests.
-- EVERYTHING runs inside one transaction that is rolled back by the final RAISE EXCEPTION, so no data is kept.
-- The error text returned is the RESULT list: one "pass"/"FAIL" line per check (a "pass" for an expected error shows the database message).
-- Test identities: approved manufacturer 179865f4-... (owns one ELIGIBLE finished-stock lot), a second approved manufacturer 11111111-...0002,
-- and three plain customer accounts used as Shop Owner A, Shop Owner B and an unregistered user.
create function pg_temp.act(u uuid) returns void language plpgsql as $f$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', u::text, true);
  set local role authenticated;
end $f$;

do $$
declare
  mfg uuid := '179865f4-0840-435f-bba2-12f9e72fa51a'; mfg2 uuid := '11111111-0000-4000-8000-000000000002';
  sa uuid := '53e4598d-5f0d-47a2-a236-907439df54b3'; sb uuid := '65f8d3a2-e898-4689-bca7-20c20fe03ec4'; nb uuid := '6e48fc4b-93fd-4b02-91bf-60f74c3e8afc';
  fsid uuid := 'bd94d2aa-3f28-4c16-82bf-7af96391d2c6';
  out text := ''; v jsonb; v2 jsonb; n int; x numeric; y numeric; z numeric; s text; jars_before int; lid uuid;
  r1 uuid; r2 uuid; r3 uuid; r4 uuid; r5 uuid; r6 uuid; i1 uuid; i3 uuid; i6 uuid; inv uuid; rec record;
begin
  select jars_remaining into jars_before from public.new_finished_batch_stock where id = fsid;

  -- ===== 1. registration, unique shop id / shop number / mobile =====
  perform pg_temp.act(sa);
  v := public.new_shop_save_profile('Sri Lakshmi Stores', 'S-101', 'Test Owner A', '9876500001', '12 Main Road', 'Hyderabad', '500001', 'KIRANA', 'Telangana', 'Near bus stand', 17.385, 78.4867, 'a@example.test');
  reset role;
  out := out || case when v ->> 'ok' = 'true' and (v ->> 'shopOwnerCode') like 'SO-%' then E'\npass shop A registered, Shop Owner ID ' || (v ->> 'shopOwnerCode') else E'\nFAIL shop A registration' end;
  out := out || case when exists (select 1 from public.platform_user_roles where user_id = sa and role_id = 'shop_owner' and revoked_at is null) then E'\npass shop_owner role granted server-side' else E'\nFAIL role not granted' end;
  perform pg_temp.act(sb);
  begin perform public.new_shop_save_profile('Copy Store', ' s-101 ', 'Test Owner B', '9876500002', '5 Market Road', 'Warangal', '506002', 'KIRANA'); reset role; out := out || E'\nFAIL duplicate shop number accepted';
  exception when others then reset role; out := out || E'\npass duplicate shop number (different case/spaces) blocked: ' || left(sqlerrm, 60); end;
  perform pg_temp.act(sb);
  begin perform public.new_shop_save_profile('Copy Store 2', 'S-900', 'Test Owner B', '+91 98765 00001', '5 Market Road', 'Warangal', '506002', 'KIRANA'); reset role; out := out || E'\nFAIL duplicate mobile accepted';
  exception when others then reset role; out := out || E'\npass duplicate mobile number blocked: ' || left(sqlerrm, 60); end;
  perform pg_temp.act(sb);
  begin perform public.new_shop_save_profile('Bad Pin', 'S-901', 'Test Owner B', '9876500002', '5 Market Road', 'Warangal', '5060', 'KIRANA'); reset role; out := out || E'\nFAIL bad PIN accepted';
  exception when others then reset role; out := out || E'\npass invalid PIN code blocked: ' || left(sqlerrm, 60); end;
  perform pg_temp.act(sb);
  v := public.new_shop_save_profile('Annapurna Provisions', 'S-102', 'Test Owner B', '9876500002', '5 Market Road', 'Warangal', '506002', 'SUPERMARKET');
  reset role;
  out := out || case when v ->> 'ok' = 'true' and v ->> 'shopOwnerCode' <> '' then E'\npass shop B registered with a different Shop Owner ID' else E'\nFAIL shop B registration' end;

  -- ===== 2. manufacturer publishes 20 kg; shop owners see it, others cannot =====
  perform pg_temp.act(mfg);
  v := public.new_mfg_outlet_list_stock(fsid, 20, 200, 'workflow test listing', array[250, 500, 1000]);
  reset role;
  lid := (v ->> 'listingId')::uuid;
  select remaining_kg into x from public.new_outlet_stock_listings where id = lid;
  out := out || case when x = 20 then E'\npass manufacturer published 20 kg' else E'\nFAIL listing quantity ' || x end;
  select jars_remaining into n from public.new_finished_batch_stock where id = fsid;
  out := out || case when n = jars_before - 20 then E'\npass 20 jars were taken out of customer stock when listed (customer stock cannot be double-sold)' else E'\nFAIL customer stock after listing ' || n end;
  perform pg_temp.act(sa);
  select count(*) into n from public.new_shop_browse_listings() where listing_id = lid and allowed_packet_grams = array[250, 500, 1000] and remaining_kg = 20 and price_per_kg = 200;
  reset role;
  out := out || case when n = 1 then E'\npass shop owner sees the 20 kg listing with price and packet options' else E'\nFAIL browse ' || n end;
  perform pg_temp.act(nb);
  begin perform * from public.new_shop_browse_listings(); reset role; out := out || E'\nFAIL unregistered user browsed stock';
  exception when others then reset role; out := out || E'\npass unregistered user cannot browse: ' || left(sqlerrm, 40); end;
  perform pg_temp.act(mfg);
  begin perform * from public.new_shop_browse_listings(); reset role; out := out || E'\nFAIL manufacturer browsed as shop owner';
  exception when others then reset role; out := out || E'\npass manufacturer account cannot use shop marketplace: ' || left(sqlerrm, 40); end;

  -- ===== 3. request 5 kg; idempotency; stock NOT deducted by a request =====
  perform pg_temp.act(sa);
  v := public.new_shop_submit_request(jsonb_build_array(jsonb_build_object('listingId', lid, 'packetGrams', 500, 'packets', 10)), null, 'first request', 'key-1');
  v2 := public.new_shop_submit_request(jsonb_build_array(jsonb_build_object('listingId', lid, 'packetGrams', 500, 'packets', 10)), null, 'first request', 'key-1');
  reset role;
  r1 := (v ->> 'requestId')::uuid;
  out := out || case when (v ->> 'total')::numeric = 1000 and v ->> 'duplicate' = 'false' then E'\npass request R1 for 5 kg created, total Rs. 1000 = 5 kg x Rs. 200' else E'\nFAIL R1 ' || v::text end;
  out := out || case when v2 ->> 'duplicate' = 'true' and (v2 ->> 'requestId')::uuid = r1 then E'\npass repeated click with the same key returned the same request' else E'\nFAIL duplicate click ' || v2::text end;
  select count(*) into n from public.new_shop_requests where shop_owner_id = sa;
  out := out || case when n = 1 then E'\npass only one request row exists after a repeated click' else E'\nFAIL request rows ' || n end;
  select remaining_kg into x from public.new_outlet_stock_listings where id = lid;
  out := out || case when x = 20 then E'\npass submitting a request did not reduce manufacturer stock' else E'\nFAIL stock changed on submit ' || x end;
  select id into i1 from public.new_shop_request_items where request_id = r1;

  -- ===== 4. insufficient stock, packet sizes, bad input =====
  perform pg_temp.act(sa);
  begin perform public.new_shop_submit_request(jsonb_build_array(jsonb_build_object('listingId', lid, 'packetGrams', 1000, 'packets', 21))); reset role; out := out || E'\nFAIL 21 kg accepted';
  exception when others then reset role; out := out || E'\npass 21 kg of 20 kg blocked: ' || left(sqlerrm, 70); end;
  perform pg_temp.act(sa);
  begin perform public.new_shop_submit_request(jsonb_build_array(jsonb_build_object('listingId', lid, 'packetGrams', 500, 'packets', 30), jsonb_build_object('listingId', lid, 'packetGrams', 1000, 'packets', 6))); reset role; out := out || E'\nFAIL split lines exceeding stock accepted';
  exception when others then reset role; out := out || E'\npass mixed lines of the same pickle are summed (15 kg + 6 kg > 20 kg) and blocked: ' || left(sqlerrm, 40); end;
  perform pg_temp.act(sa);
  begin perform public.new_shop_submit_request(jsonb_build_array(jsonb_build_object('listingId', lid, 'packetGrams', 100, 'packets', 5))); reset role; out := out || E'\nFAIL 100 g accepted though manufacturer did not offer it';
  exception when others then reset role; out := out || E'\npass packet size not offered by the manufacturer blocked: ' || left(sqlerrm, 70); end;
  perform pg_temp.act(sa);
  begin perform public.new_shop_submit_request(jsonb_build_array(jsonb_build_object('listingId', lid, 'packetGrams', 300, 'packets', 5))); reset role; out := out || E'\nFAIL unsupported size accepted';
  exception when others then reset role; out := out || E'\npass unsupported packet size blocked'; end;
  perform pg_temp.act(sa);
  begin perform public.new_shop_submit_request(jsonb_build_array(jsonb_build_object('listingId', lid, 'packetGrams', 500, 'packets', 0))); reset role; out := out || E'\nFAIL zero packets accepted';
  exception when others then reset role; out := out || E'\npass zero packets blocked'; end;

  -- ===== 5. two shop owners compete for the same stock =====
  perform pg_temp.act(sa);
  v := public.new_shop_submit_request(jsonb_build_array(jsonb_build_object('listingId', lid, 'packetGrams', 1000, 'packets', 15)), null, '', 'key-2');
  reset role; r2 := (v ->> 'requestId')::uuid;
  perform pg_temp.act(sb);
  v := public.new_shop_submit_request(jsonb_build_array(jsonb_build_object('listingId', lid, 'packetGrams', 1000, 'packets', 10)), '5 Market Road, Warangal', 'B wants 10 kg', 'key-b1');
  reset role; r3 := (v ->> 'requestId')::uuid;
  select id into i3 from public.new_shop_request_items where request_id = r3;
  perform pg_temp.act(mfg);
  v := public.new_mfg_shop_request_review(r1, 'APPROVE');
  reset role;
  select remaining_kg into x from public.new_outlet_stock_listings where id = lid;
  out := out || case when v ->> 'status' = 'APPROVED' and x = 15 then E'\npass approving R1 reserved 5 kg (20 -> 15)' else E'\nFAIL approve R1 ' || x end;
  perform pg_temp.act(mfg);
  v := public.new_mfg_shop_request_review(r2, 'APPROVE');
  reset role;
  select remaining_kg into x from public.new_outlet_stock_listings where id = lid;
  out := out || case when x = 0 then E'\npass approving R2 reserved the remaining 15 kg (15 -> 0)' else E'\nFAIL approve R2 ' || x end;
  perform pg_temp.act(mfg);
  begin perform public.new_mfg_shop_request_review(r3, 'APPROVE'); reset role; out := out || E'\nFAIL shop B approved against stock already reserved';
  exception when others then reset role; out := out || E'\npass shop B cannot be allocated stock that is already reserved: ' || left(sqlerrm, 70); end;
  select remaining_kg into x from public.new_outlet_stock_listings where id = lid;
  out := out || case when x = 0 then E'\npass stock stayed at 0, never negative' else E'\nFAIL stock ' || x end;

  -- ===== 6. quantity revision =====
  perform pg_temp.act(mfg);
  begin perform public.new_mfg_shop_request_review(r3, 'REVISE', 'x', jsonb_build_object(i3::text, 5)); reset role; out := out || E'\nFAIL revision without a proper reason accepted';
  exception when others then reset role; out := out || E'\npass revision needs a reason: ' || left(sqlerrm, 50); end;
  perform pg_temp.act(mfg);
  v := public.new_mfg_shop_request_review(r3, 'REVISE', 'Only 5 kg can be supplied', jsonb_build_object(i3::text, 5));
  reset role;
  out := out || case when v ->> 'status' = 'REVISION_REQUESTED' then E'\npass manufacturer requested a quantity revision (10 kg -> 5 kg)' else E'\nFAIL revise ' || v::text end;
  perform pg_temp.act(sb);
  v := public.new_shop_respond_revision(r3, true);
  reset role;
  select packets_requested, line_amount into rec from public.new_shop_request_items where id = i3;
  out := out || case when v ->> 'status' = 'SUBMITTED' and rec.packets_requested = 5 and rec.line_amount = 1000 then E'\npass shop B accepted the revision: 5 packets, Rs. 1000, back to Pending' else E'\nFAIL respond revision ' || v::text end;
  perform pg_temp.act(sb);
  v := public.new_shop_cancel_request(r3, 'Not needed any more');
  v2 := public.new_shop_cancel_request(r3);
  reset role;
  out := out || case when v ->> 'status' = 'CANCELLED' and v2 ->> 'duplicate' = 'true' then E'\npass shop B cancelled a pending request; a repeated cancel is harmless' else E'\nFAIL cancel pending ' || v::text end;

  -- ===== 7. cancellation of an approved request releases the reservation =====
  perform pg_temp.act(sa);
  v := public.new_shop_cancel_request(r2, 'Changed my mind');
  reset role;
  select remaining_kg into x from public.new_outlet_stock_listings where id = lid;
  select count(*) into n from public.new_outlet_stock_ledger where listing_id = lid and request_id = r2 and entry_type = 'RELEASED' and kg = 15;
  out := out || case when v ->> 'status' = 'CANCELLED' and x = 15 and n = 1 then E'\npass shop cancelling an approved request released 15 kg with a RELEASED ledger row (0 -> 15)' else E'\nFAIL release on cancel ' || x end;

  -- ===== 8. reject path =====
  perform pg_temp.act(sb);
  v := public.new_shop_submit_request(jsonb_build_array(jsonb_build_object('listingId', lid, 'packetGrams', 1000, 'packets', 5)), null, '', 'key-b2');
  reset role; r4 := (v ->> 'requestId')::uuid;
  perform pg_temp.act(mfg);
  v := public.new_mfg_shop_request_review(r4, 'ACCEPT');
  reset role;
  select remaining_kg into x from public.new_outlet_stock_listings where id = lid;
  out := out || case when v ->> 'status' = 'ACCEPTED' and x = 15 then E'\npass Accept moves the request to Accepted without reserving stock' else E'\nFAIL accept ' || v::text end;
  perform pg_temp.act(mfg);
  begin perform public.new_mfg_shop_request_review(r4, 'REJECT'); reset role; out := out || E'\nFAIL reject without reason accepted';
  exception when others then reset role; out := out || E'\npass reject needs a reason: ' || left(sqlerrm, 40); end;
  perform pg_temp.act(mfg);
  v := public.new_mfg_shop_request_review(r4, 'REJECT', 'Batch reserved for another customer');
  reset role;
  select count(*) into n from public.new_shop_request_items where request_id = r4 and item_status = 'REJECTED';
  out := out || case when v ->> 'status' = 'REJECTED' and n = 1 then E'\npass rejected request closed with a reason' else E'\nFAIL reject ' || v::text end;

  -- ===== 9. manufacturer cancels after approving: reservation released =====
  perform pg_temp.act(sb);
  v := public.new_shop_submit_request(jsonb_build_array(jsonb_build_object('listingId', lid, 'packetGrams', 1000, 'packets', 5)), null, '', 'key-b3');
  reset role; r5 := (v ->> 'requestId')::uuid;
  perform pg_temp.act(mfg);
  perform public.new_mfg_shop_request_review(r5, 'APPROVE');
  perform public.new_mfg_shop_request_advance(r5, 'PREPARING');
  reset role;
  select remaining_kg into x from public.new_outlet_stock_listings where id = lid;
  out := out || case when x = 10 then E'\npass R5 approved: 5 kg reserved (15 -> 10)' else E'\nFAIL R5 approve ' || x end;
  perform pg_temp.act(mfg);
  v := public.new_mfg_shop_request_review(r5, 'CANCEL', 'Pickle batch recalled for inspection');
  reset role;
  select remaining_kg into x from public.new_outlet_stock_listings where id = lid;
  out := out || case when v ->> 'status' = 'CANCELLED' and x = 15 then E'\npass manufacturer cancelling a preparing request released its 5 kg (10 -> 15)' else E'\nFAIL mfg cancel ' || x end;

  -- ===== 10. dispatch: partial fulfilment; delivery cannot be marked by the manufacturer =====
  perform pg_temp.act(mfg);
  v := public.new_mfg_shop_request_advance(r1, 'PREPARING');
  reset role;
  perform pg_temp.act(sa);
  begin perform public.new_shop_cancel_request(r1); reset role; out := out || E'\nFAIL shop cancelled a request already being prepared';
  exception when others then reset role; out := out || E'\npass shop cannot cancel once the manufacturer is preparing: ' || left(sqlerrm, 60); end;
  perform pg_temp.act(mfg);
  begin perform public.new_mfg_shop_request_advance(r1, 'DISPATCHED'); reset role; out := out || E'\nFAIL dispatch without courier';
  exception when others then reset role; out := out || E'\npass dispatch needs a courier or vehicle: ' || left(sqlerrm, 50); end;
  perform pg_temp.act(mfg);
  begin perform public.new_mfg_shop_request_advance(r1, 'DELIVERED'); reset role; out := out || E'\nFAIL manufacturer marked delivered';
  exception when others then reset role; out := out || E'\npass manufacturer cannot mark Delivered: ' || left(sqlerrm, 70); end;
  perform pg_temp.act(mfg);
  begin perform public.new_mfg_shop_request_advance(r1, 'DISPATCHED', jsonb_build_object('courierPartner', 'TSRTC bus', 'dispatched', jsonb_build_object(i1::text, 11))); reset role; out := out || E'\nFAIL dispatched more than approved';
  exception when others then reset role; out := out || E'\npass cannot dispatch more than approved: ' || left(sqlerrm, 60); end;
  perform pg_temp.act(mfg);
  v := public.new_mfg_shop_request_advance(r1, 'DISPATCHED', jsonb_build_object('courierPartner', 'TSRTC bus', 'trackingReference', 'TRK-1', 'dispatched', jsonb_build_object(i1::text, 8)));
  reset role;
  select remaining_kg into x from public.new_outlet_stock_listings where id = lid;
  select packets_dispatched, line_amount, item_status into rec from public.new_shop_request_items where id = i1;
  out := out || case when v ->> 'status' = 'DISPATCHED' and v ->> 'partial' = 'true' and rec.packets_dispatched = 8 and rec.line_amount = 800 and x = 16 then E'\npass partial dispatch: 8 of 10 packets sent, bill Rs. 800, the 1 kg not sent returned to the listing (15 -> 16)' else E'\nFAIL partial dispatch ' || v::text || ' remaining ' || x end;
  select status into s from public.new_shop_requests where id = r1;
  out := out || case when s = 'DISPATCHED' then E'\npass request is Dispatched, not Fulfilled: dispatch and receipt are separate statuses' else E'\nFAIL status after dispatch ' || s end;
  select count(*) into n from public.new_shop_inventory where request_id = r1;
  out := out || case when n = 0 then E'\npass nothing was added to the shop stock by dispatch' else E'\nFAIL shop stock created on dispatch' end;

  -- ===== 11. receipt with discrepancy =====
  perform pg_temp.act(sb);
  begin perform public.new_shop_confirm_receipt(r1, jsonb_build_array(jsonb_build_object('itemId', i1, 'packetsReceived', 8))); reset role; out := out || E'\nFAIL another shop confirmed receipt';
  exception when others then reset role; out := out || E'\npass another shop cannot confirm receipt: ' || left(sqlerrm, 40); end;
  perform pg_temp.act(sa);
  begin perform public.new_shop_confirm_receipt(r1, jsonb_build_array(jsonb_build_object('itemId', i1, 'packetsReceived', 9))); reset role; out := out || E'\nFAIL received more than dispatched';
  exception when others then reset role; out := out || E'\npass cannot receive more than dispatched: ' || left(sqlerrm, 60); end;
  perform pg_temp.act(sa);
  begin perform public.new_shop_confirm_receipt(r1, jsonb_build_array(jsonb_build_object('itemId', i1, 'packetsReceived', 7))); reset role; out := out || E'\nFAIL shortage accepted without a note';
  exception when others then reset role; out := out || E'\npass shortage needs a note: ' || left(sqlerrm, 60); end;
  perform pg_temp.act(sa);
  v := public.new_shop_confirm_receipt(r1, jsonb_build_array(jsonb_build_object('itemId', i1, 'packetsReceived', 7, 'note', '1 packet leaked in transit')));
  v2 := public.new_shop_confirm_receipt(r1, jsonb_build_array(jsonb_build_object('itemId', i1, 'packetsReceived', 7)));
  reset role;
  select * into rec from public.new_shop_inventory where request_id = r1;
  inv := rec.id;
  out := out || case when v ->> 'status' = 'FULFILLED' and v ->> 'discrepancy' = 'true' then E'\npass shop confirmed receipt of 7 of 8 dispatched packets: Fulfilled with a discrepancy' else E'\nFAIL confirm ' || v::text end;
  out := out || case when rec.received_packets = 7 and rec.available_packets = 7 and rec.packet_grams = 500 and rec.batch_code = 'PB-261221-1017' then E'\npass My Shop Stock shows 7 x 500 g (3.5 kg) with batch PB-261221-1017' else E'\nFAIL shop inventory ' || rec::text end;
  select count(*) into n from public.new_shop_inventory where request_id = r1;
  out := out || case when v2 ->> 'duplicate' = 'true' and n = 1 then E'\npass second confirm click did not duplicate the stock' else E'\nFAIL duplicate receipt ' || n end;
  select count(*) into n from public.new_shop_inventory_ledger where inventory_id = inv and entry_type = 'RECEIVED' and packets = 7 and kg = 3.5;
  out := out || case when n = 1 then E'\npass shop stock ledger has the RECEIVED entry' else E'\nFAIL shop ledger ' || n end;
  select item_status, packets_received into rec from public.new_shop_request_items where id = i1;
  out := out || case when rec.item_status = 'DISCREPANCY' and rec.packets_received = 7 then E'\npass dispatched (8) and received (7) are stored separately with a DISCREPANCY flag' else E'\nFAIL item receipt fields' end;
  select count(*) into n from public.new_outlet_stock_ledger where request_id = r1 and entry_type = 'DELIVERED' and kg = 3.5;
  out := out || case when n = 1 then E'\npass manufacturer ledger records DELIVERED 3.5 kg (what the shop confirmed)' else E'\nFAIL manufacturer delivered ledger ' || n end;

  -- receipt before dispatch
  perform pg_temp.act(sa);
  v := public.new_shop_submit_request(jsonb_build_array(jsonb_build_object('listingId', lid, 'packetGrams', 250, 'packets', 4)), null, '', 'key-3');
  reset role; r6 := (v ->> 'requestId')::uuid;
  select id into i6 from public.new_shop_request_items where request_id = r6;
  perform pg_temp.act(mfg); perform public.new_mfg_shop_request_review(r6, 'APPROVE'); reset role;
  perform pg_temp.act(sa);
  begin perform public.new_shop_confirm_receipt(r6, jsonb_build_array(jsonb_build_object('itemId', i6, 'packetsReceived', 4))); reset role; out := out || E'\nFAIL receipt confirmed before dispatch';
  exception when others then reset role; out := out || E'\npass receipt cannot be confirmed before the manufacturer dispatches: ' || left(sqlerrm, 70); end;

  -- ===== 12. shop stock movements =====
  perform pg_temp.act(sa);
  v := public.new_shop_record_stock_movement(inv, 'SOLD', 3, 'sold at counter');
  reset role;
  out := out || case when (v ->> 'available')::int = 4 then E'\npass sold 3 packets: 4 left' else E'\nFAIL sale ' || v::text end;
  perform pg_temp.act(sa);
  begin perform public.new_shop_record_stock_movement(inv, 'SOLD', 5); reset role; out := out || E'\nFAIL oversold';
  exception when others then reset role; out := out || E'\npass cannot sell more than available: ' || left(sqlerrm, 40); end;
  perform pg_temp.act(sa);
  begin perform public.new_shop_record_stock_movement(inv, 'WRITTEN_OFF', 1); reset role; out := out || E'\nFAIL write-off without reason';
  exception when others then reset role; out := out || E'\npass write-off needs a reason'; end;
  perform pg_temp.act(sa);
  v := public.new_shop_record_stock_movement(inv, 'WRITTEN_OFF', 1, 'damaged jar');
  reset role;
  select * into rec from public.new_shop_inventory where id = inv;
  select count(*) into n from public.new_shop_inventory_ledger where inventory_id = inv;
  out := out || case when rec.available_packets = 3 and rec.sold_packets = 3 and rec.written_off_packets = 1 and rec.received_packets = 7 and n = 3 then E'\npass balance 7 received = 3 available + 3 sold + 1 written off, 3 ledger rows' else E'\nFAIL stock balance ' || rec::text end;
  perform pg_temp.act(sb);
  begin perform public.new_shop_record_stock_movement(inv, 'SOLD', 1); reset role; out := out || E'\nFAIL another shop sold my stock';
  exception when others then reset role; out := out || E'\npass another shop cannot touch my stock: ' || left(sqlerrm, 40); end;

  -- ===== 13. RLS and authority =====
  perform pg_temp.act(sb);
  select count(*) into n from public.new_shop_requests where shop_owner_id = sa;
  select count(*) into y from public.new_shop_inventory;
  select count(*) into x from public.new_shop_inventory_ledger;
  reset role;
  out := out || case when n = 0 and y = 0 and x = 0 then E'\npass shop B cannot read shop A requests, stock or ledger' else E'\nFAIL shop B reads A data ' || n || '/' || y || '/' || x end;
  perform pg_temp.act(sb);
  select count(*) into n from public.new_shop_request_events where request_id = r1;
  reset role;
  out := out || case when n = 0 then E'\npass shop B cannot read request history of A' else E'\nFAIL history leak ' || n end;
  perform pg_temp.act(nb);
  select count(*) into n from public.new_shop_requests; select count(*) into y from public.new_outlet_stock_listings;
  reset role;
  out := out || case when n = 0 and y = 0 then E'\npass unregistered user sees no requests or listings' else E'\nFAIL unregistered sees ' || n || '/' || y end;
  perform pg_temp.act(mfg2);
  select count(*) into n from public.new_shop_requests where id = r1;
  begin perform public.new_mfg_shop_request_review(r1, 'REJECT', 'not mine to reject'); reset role; out := out || E'\nFAIL other manufacturer reviewed request';
  exception when others then reset role; out := out || case when n = 0 then E'\npass another manufacturer cannot see or review the request: ' || left(sqlerrm, 40) else E'\nFAIL other manufacturer reads request' end; end;
  perform pg_temp.act(mfg);
  select count(*) into n from public.new_shop_inventory;
  reset role;
  out := out || case when n = 0 then E'\npass manufacturer cannot read the shop owner stock table' else E'\nFAIL manufacturer reads shop stock ' || n end;
  perform pg_temp.act(sa);
  begin perform public.new_mfg_shop_request_review(r6, 'APPROVE'); reset role; out := out || E'\nFAIL shop owner approved a request';
  exception when others then reset role; out := out || E'\npass shop owner cannot use manufacturer approval: ' || left(sqlerrm, 50); end;
  perform pg_temp.act(sa);
  begin perform public.new_mfg_outlet_list_stock(fsid, 1, 100); reset role; out := out || E'\nFAIL shop owner published manufacturer stock';
  exception when others then reset role; out := out || E'\npass shop owner cannot publish manufacturer stock: ' || left(sqlerrm, 50); end;
  perform pg_temp.act(sa);
  begin update public.new_outlet_stock_listings set remaining_kg = 999 where id = lid; get diagnostics n = row_count; reset role; out := out || case when n = 0 then E'\npass shop owner update of manufacturer stock changed 0 rows' else E'\nFAIL shop owner edited stock' end;
  exception when others then reset role; out := out || E'\npass shop owner cannot edit manufacturer stock: ' || left(sqlerrm, 40); end;
  perform pg_temp.act(sa);
  begin insert into public.new_shop_inventory (shop_owner_id, request_id, request_item_id, manufacturer_user_id, manufacturer_name, product_id, product_name, batch_code, expiry_date, packet_grams, price_per_kg, received_packets, available_packets)
        values (sa, r1, i6, mfg, 'x', 'p', 'p', 'b', current_date + 30, 500, 100, 100, 100); reset role; out := out || E'\nFAIL direct insert into shop stock';
  exception when others then reset role; out := out || E'\npass direct insert into shop stock denied: ' || left(sqlerrm, 40); end;
  perform pg_temp.act(sa);
  begin update public.new_shop_requests set status = 'FULFILLED' where id = r6; get diagnostics n = row_count; reset role; out := out || case when n = 0 then E'\npass direct status update changed 0 rows' else E'\nFAIL direct status update' end;
  exception when others then reset role; out := out || E'\npass direct update of requests denied: ' || left(sqlerrm, 40); end;
  perform pg_temp.act(sa);
  begin delete from public.new_shop_inventory_ledger; get diagnostics n = row_count; reset role; out := out || case when n = 0 then E'\npass ledger delete changed 0 rows' else E'\nFAIL ledger delete' end;
  exception when others then reset role; out := out || E'\npass ledger delete denied: ' || left(sqlerrm, 40); end;
  begin update public.new_shop_inventory_ledger set packets = 99 where id = (select id from public.new_shop_inventory_ledger limit 1); out := out || E'\nFAIL ledger edited';
  exception when others then out := out || E'\npass shop ledger is append-only even for the table owner: ' || left(sqlerrm, 50); end;

  -- ===== 14. stock integrity and audit trail =====
  select initial_kg into x from public.new_outlet_stock_listings where id = lid;
  select remaining_kg into y from public.new_outlet_stock_listings where id = lid;
  select coalesce(sum(kg) filter (where entry_type = 'ALLOCATED'), 0) - coalesce(sum(kg) filter (where entry_type = 'RELEASED'), 0) into z from public.new_outlet_stock_ledger where listing_id = lid;
  out := out || case when x = y + z and y >= 0 then E'\npass invariant holds: initial ' || x || ' kg = remaining ' || y || ' + allocated minus released ' || z else E'\nFAIL stock invariant ' || x || '/' || y || '/' || z end;
  begin update public.new_outlet_stock_listings set remaining_kg = -1 where id = lid; out := out || E'\nFAIL negative stock allowed';
  exception when others then out := out || E'\npass stock can never go negative (database constraint)'; end;
  select jars_remaining into n from public.new_finished_batch_stock where id = fsid;
  out := out || case when n = jars_before - 20 then E'\npass customer stock was never touched by shop requests (only the 20-jar listing)' else E'\nFAIL customer stock ' || n end;
  select string_agg(to_status, ' > ' order by created_at, id) into s from public.new_shop_request_events where request_id = r1;
  out := out || case when s = 'SUBMITTED > APPROVED > PREPARING > DISPATCHED > FULFILLED' then E'\npass request history recorded: ' || s else E'\nFAIL history ' || coalesce(s, 'none') end;
  select count(*) into n from public.notifications where event_key like 'shopreq:' || r1 || '%' and role = 'manufacturer';
  select count(*) into y from public.notifications where event_key like 'shopreq:' || r1 || '%' and role = 'shop_owner';
  out := out || case when n >= 2 and y >= 4 then E'\npass notifications written: manufacturer ' || n || ', shop owner ' || y || ' for request R1' else E'\nFAIL notifications ' || n || '/' || y end;
  select count(*) into n from public.notifications where event_key = 'shopreq:' || r1 || ':RECEIVED' and role = 'manufacturer' and title like 'Delivery discrepancy%';
  out := out || case when n = 1 then E'\npass manufacturer was told about the delivery discrepancy' else E'\nFAIL discrepancy notification' end;
  perform pg_temp.act(sa);
  v := public.new_shop_home_overview();
  reset role;
  out := out || case when (v -> 'requests' ->> 'fulfilled')::int = 1 and (v -> 'stock' ->> 'packets')::int = 3 and (v -> 'market' ->> 'listings')::int >= 1 then E'\npass dashboard overview computed from live rows (fulfilled 1, stock 3 packets)' else E'\nFAIL overview ' || v::text end;

  raise exception E'RESULT%', out;
end $$;
