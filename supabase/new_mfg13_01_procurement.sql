-- new_mfg13_01_procurement: purchase order for a supplier-fulfilled requirement (idempotent) + goods receipt with an idempotency key.
-- Root cause fixed: requirements created from a supplier listing never had a purchase order (POs were only created by the quotation trigger),
-- and the new-procurement function answered "No purchase order exists ..." instead of creating one.
-- Supplier fulfilment (requirement status) and actual goods receipt (PO + receipts + raw stock) stay separate.

create unique index if not exists new_po_one_active_per_requirement
  on public.new_purchase_orders (requirement_id) where requirement_id is not null and status <> 'CANCELLED';

create or replace function public.new_po_from_requirement(p_requirement_id uuid)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare
  v_uid uuid := auth.uid(); v_info record; r public.new_manufacturer_requirements%rowtype;
  l public.new_supplier_ingredients%rowtype; p public.new_purchase_orders%rowtype; v_status text; v_total numeric;
begin
  if v_uid is null then raise exception 'Please sign in.' using errcode = '28000'; end if;
  select * into v_info from public.new_mfg_manufacturer_info_i(v_uid);
  if not coalesce(v_info.approved, false) then raise exception 'Only approved manufacturers can create purchase orders.' using errcode = '42501'; end if;
  -- the row lock serialises repeated clicks / refreshes; the partial unique index is the second line of defence
  select * into r from public.new_manufacturer_requirements where id = p_requirement_id and manufacturer_user_id = v_uid for update;
  if not found then raise exception 'Requirement not found.' using errcode = 'P0002'; end if;
  select * into p from public.new_purchase_orders where requirement_id = r.id and status <> 'CANCELLED' order by created_at limit 1;
  if found then
    return jsonb_build_object('purchaseOrderId', p.id, 'poNumber', p.po_number, 'status', p.status, 'alreadyExisted', true);
  end if;
  if r.status not in ('confirmed', 'fulfilled') then
    raise exception 'The supplier has not confirmed this requirement yet, so no purchase order can be created.' using errcode = 'P0001';
  end if;
  select * into l from public.new_supplier_ingredients where id = r.ingredient_listing_id;
  if not found or l.price_per_kg is null or l.price_per_kg <= 0 then
    raise exception 'The supplier has no price on record for % . Ask the supplier for a quotation instead.', r.ingredient_name using errcode = 'P0001';
  end if;
  v_total := round(r.required_quantity_kg * l.price_per_kg, 2);
  -- A supplier-fulfilled requirement is a dispatched order awaiting YOUR receipt; a confirmed one waits for dispatch.
  v_status := case when r.status = 'fulfilled' then 'DISPATCHED' else 'CONFIRMED' end;
  perform set_config('app.new_po_note', 'Created from supplier requirement ' || r.id, true);
  insert into public.new_purchase_orders (manufacturer_user_id, manufacturer_name, supplier_user_id, supplier_name, requirement_id,
    material_name, quality_grade, quantity, unit, price_per_unit, total_amount, material_total, expected_delivery_date, delivery_location,
    status, dispatch_reference, dispatched_at, supplier_confirmed_at, confirmed_at)
  values (v_uid, coalesce(r.manufacturer_business_name, ''), r.supplier_user_id, coalesce(r.supplier_business_name, ''), r.id,
    r.ingredient_name, coalesce(r.required_quality_grade, ''), r.required_quantity_kg, 'kg', l.price_per_kg, v_total, v_total,
    r.desired_delivery_date, coalesce(r.manufacturer_delivery_location, ''), v_status,
    case when v_status = 'DISPATCHED' then 'Supplier marked the requirement fulfilled' end,
    case when v_status = 'DISPATCHED' then now() end, now(), now())
  returning * into p;
  perform set_config('app.new_po_note', '', true);
  return jsonb_build_object('purchaseOrderId', p.id, 'poNumber', p.po_number, 'status', p.status, 'alreadyExisted', false);
end $$;
revoke all on function public.new_po_from_requirement(uuid) from public, anon;
grant execute on function public.new_po_from_requirement(uuid) to authenticated;

alter table public.new_material_receipts add column if not exists idempotency_key text;
create unique index if not exists new_receipts_idempotency on public.new_material_receipts (manufacturer_user_id, idempotency_key) where idempotency_key is not null;

-- Goods receipt: received = accepted + rejected + damaged. Only the ACCEPTED quantity becomes a raw-material lot (and a RECEIVED ledger entry).
create or replace function public.new_receive_goods(
  p_purchase_order_id uuid, p_received_quantity numeric, p_accepted_quantity numeric, p_rejected_quantity numeric,
  p_damaged_quantity numeric default 0, p_rejection_reason text default null, p_supplier_batch_ref text default null,
  p_expiry_date date default null, p_storage_location text default '', p_delivery_note text default '',
  p_receipt_date date default null, p_idempotency_key text default null)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare
  v_uid uuid := auth.uid(); v_acc numeric := coalesce(p_accepted_quantity, 0); v_rej numeric := coalesce(p_rejected_quantity, 0);
  v_dam numeric := coalesce(p_damaged_quantity, 0); v_rc public.new_material_receipts%rowtype; v_res jsonb; po public.new_purchase_orders%rowtype;
begin
  if v_uid is null then raise exception 'Please sign in.' using errcode = '28000'; end if;
  if p_idempotency_key is not null then
    perform pg_advisory_xact_lock(hashtextextended(v_uid::text || ':' || p_idempotency_key, 0));
    select * into v_rc from public.new_material_receipts where manufacturer_user_id = v_uid and idempotency_key = p_idempotency_key;
    if found then
      select * into po from public.new_purchase_orders where id = v_rc.purchase_order_id;
      return jsonb_build_object('receiptId', v_rc.id, 'receiptNo', v_rc.receipt_no, 'acceptedQuantity', v_rc.accepted_quantity,
        'rejectedQuantity', v_rc.rejected_quantity, 'damagedQuantity', v_rc.damaged_quantity, 'poStatus', po.status, 'idempotentReplay', true);
    end if;
  end if;
  if v_acc < 0 or v_rej < 0 or v_dam < 0 then raise exception 'Accepted, rejected and damaged quantities cannot be negative.' using errcode = '22023'; end if;
  if abs(coalesce(p_received_quantity, 0) - (v_acc + v_rej + v_dam)) > 0.0005 then
    raise exception 'Accepted + rejected + damaged must equal the received quantity.' using errcode = '22023';
  end if;
  v_res := public.new_receive_material_v2(p_purchase_order_id, v_acc, v_rej, v_dam, p_rejection_reason, null, '', p_supplier_batch_ref,
                                          p_expiry_date, p_storage_location, p_delivery_note, p_receipt_date, '{}'::text[]);
  if p_idempotency_key is not null then
    update public.new_material_receipts set idempotency_key = p_idempotency_key
     where id = (v_res ->> 'receiptId')::uuid and manufacturer_user_id = v_uid;
  end if;
  select * into po from public.new_purchase_orders where id = p_purchase_order_id;
  return v_res || jsonb_build_object('receivedQuantity', p_received_quantity, 'poStatus', po.status,
    'orderedQuantity', po.quantity, 'poReceivedQuantity', po.received_quantity, 'poAcceptedQuantity', po.accepted_quantity,
    'pendingBalance', greatest(po.quantity - po.accepted_quantity, 0), 'idempotentReplay', false);
end $$;
revoke all on function public.new_receive_goods(uuid, numeric, numeric, numeric, numeric, text, text, date, text, text, date, text) from public, anon;
grant execute on function public.new_receive_goods(uuid, numeric, numeric, numeric, numeric, text, text, date, text, text, date, text) to authenticated;
