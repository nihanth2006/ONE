-- Rolled-back test: Gongura 300 kg (HEMAVATHI SUPPLIERS), fulfilled by the supplier, no PO yet.
-- Creates the PO twice (one PO), rejects bad receipts, receives 300 kg = 290 accepted + 10 rejected (twice with the same key = one receipt, 290 kg of stock).
do $$
declare mfg uuid := '179865f4-0840-435f-bba2-12f9e72fa51a'; req uuid := '87bbb0fb-8b2e-4802-9b78-f734dfc46bb8'; out text := ''; v jsonb; v2 jsonb; po uuid; cnt int; lot numeric; pr record;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', mfg, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', mfg::text, true); set local role authenticated;
  v := public.new_po_from_requirement(req); v2 := public.new_po_from_requirement(req); po := (v->>'purchaseOrderId')::uuid;
  select count(*) into cnt from public.new_purchase_orders where requirement_id = req;
  out := concat(out, E'\nPO1 ', v::text, E'\nPO2 ', v2::text, E'\nPOs for requirement: ', cnt, ' (expect 1)');
  select * into pr from public.new_purchase_orders where id = po;
  out := concat(out, E'\nPO status ', pr.status, ' qty ', pr.quantity, ' received ', pr.received_quantity, ' accepted ', pr.accepted_quantity);
  begin perform public.new_receive_goods(po, 300, 290, 5, 0, 'x', null, null, 'Godown', '', null, 'k1'); out := concat(out, E'\nFAIL mismatch'); exception when others then out := concat(out, E'\npass: ', sqlerrm); end;
  begin perform public.new_receive_goods(po, 300, 290, 10, 0, null, null, null, 'Godown', '', null, 'k1'); out := concat(out, E'\nFAIL no reason'); exception when others then out := concat(out, E'\npass: ', sqlerrm); end;
  v := public.new_receive_goods(po, 300, 290, 10, 0, 'Wilted leaves', null, '2027-03-01', 'Godown A', 'test', null, 'k1');
  v2 := public.new_receive_goods(po, 300, 290, 10, 0, 'Wilted leaves', null, '2027-03-01', 'Godown A', 'test', null, 'k1');
  out := concat(out, E'\nRECEIPT ', v::text, E'\nREPLAY idempotentReplay=', v2->>'idempotentReplay');
  select coalesce(sum(received_quantity),0) into lot from public.new_raw_material_lots where purchase_order_id = po;
  select count(*) into cnt from public.new_raw_material_ledger l join public.new_raw_material_lots x on x.id = l.lot_id where x.purchase_order_id = po and l.entry_type = 'RECEIVED';
  select * into pr from public.new_purchase_orders where id = po;
  out := concat(out, E'\nraw stock added ', lot, ' kg (expect 290); RECEIVED ledger rows ', cnt, ' (expect 1)');
  out := concat(out, E'\nPO now ', pr.status, ' received ', pr.received_quantity, ' accepted ', pr.accepted_quantity, ' rejected ', pr.rejected_quantity, ' pending ', pr.quantity - pr.accepted_quantity);
  reset role; raise exception E'RESULT%', out;
end $$;
