-- PicklePro · new_mfg10a · Delivery tracking sync
-- Fixes: (1) a supplier's stage update never reached the manufacturer (screens read only the purchase order, no Realtime),
--        (2) no supplier-reported delivered quantity, (3) no message in the existing business chat, (4) no "Out for delivery" stage.
-- Receiving is NOT triggered by "delivered": stock still changes only through new_receive_material.

alter table public.new_shipments add column if not exists delivered_quantity numeric;
alter table public.new_shipments drop constraint if exists new_shipments_delivered_quantity_check;
alter table public.new_shipments add constraint new_shipments_delivered_quantity_check
  check (delivered_quantity is null or (delivered_quantity >= 0 and delivered_quantity <= quantity));

alter table public.new_shipments drop constraint if exists new_shipments_stage_check;
alter table public.new_shipments add constraint new_shipments_stage_check check (stage = any (array[
  'PREPARING','ORDER_PREPARED','PACKAGING_COMPLETED','READY_FOR_DISPATCH','DISPATCHED','IN_TRANSIT','OUT_FOR_DELIVERY','REACHED_DESTINATION','DELIVERED','CANCELLED']));

create or replace function public.new_ship_stage_order(p_stage text) returns integer language sql immutable set search_path = '' as $$
  select case p_stage when 'PREPARING' then 0 when 'ORDER_PREPARED' then 1 when 'PACKAGING_COMPLETED' then 2
    when 'READY_FOR_DISPATCH' then 3 when 'DISPATCHED' then 4 when 'IN_TRANSIT' then 5 when 'OUT_FOR_DELIVERY' then 6
    when 'REACHED_DESTINATION' then 7 when 'DELIVERED' then 8 else null end;
$$;

-- Patch new_ship_advance from its live definition (every replacement is asserted).
do $$
declare d text; n text;
begin
  d := pg_get_functiondef('public.new_ship_advance(uuid,text,jsonb)'::regprocedure);
  n := replace(d, '  l public.new_supplier_ingredients%rowtype;' || chr(10) || 'begin', '  l public.new_supplier_ingredients%rowtype; v_dq numeric; v_label text; v_conv text;' || chr(10) || 'begin');
  if n = d then raise exception 'patch declare failed'; end if; d := n;

  n := replace(d, '''IN_TRANSIT'',''REACHED_DESTINATION'',''DELIVERED'']) with ordinality', '''IN_TRANSIT'',''OUT_FOR_DELIVERY'',''REACHED_DESTINATION'',''DELIVERED'']) with ordinality');
  if n = d then raise exception 'patch history array failed'; end if; d := n;

  n := replace(d, '  update public.new_shipments set' || chr(10) || '    stage = p_to_stage,',
    '  if p_to_stage = ''DELIVERED'' then' || chr(10) ||
    '    v_dq := nullif(btrim(coalesce(d->>''delivered_quantity'', '''')), '''')::numeric;' || chr(10) ||
    '    if v_dq is null or v_dq <= 0 then raise exception ''Enter the actual delivered quantity before marking the shipment delivered.'' using errcode = ''22023''; end if;' || chr(10) ||
    '    if v_dq > sh.quantity then raise exception ''Delivered quantity (%) cannot exceed the shipment quantity (%).'', v_dq, sh.quantity using errcode = ''22023''; end if;' || chr(10) ||
    '  end if;' || chr(10) ||
    '  update public.new_shipments set' || chr(10) || '    delivered_quantity = case when p_to_stage = ''DELIVERED'' then v_dq else delivered_quantity end,' || chr(10) || '    stage = p_to_stage,');
  if n = d then raise exception 'patch update failed'; end if; d := n;

  n := replace(d, '  perform public.new_supplier_audit(v_uid, ''SHIPMENT_'' || p_to_stage, null, sh.shipment_ref, p.po_number);',
    '  v_label := replace(initcap(lower(p_to_stage)), ''_'', '' '');' || chr(10) ||
    '  if p.conversation_id is not null then' || chr(10) ||
    '    insert into public.new_business_messages (id, conversation_id, sender_id, sender_role, message_type, content, metadata)' || chr(10) ||
    '    values (''x'', p.conversation_id, v_uid, ''supplier'', ''system'',' || chr(10) ||
    '      ''Delivery update for '' || p.po_number || '': '' || v_label || case when p_to_stage = ''DELIVERED'' then '' (delivered '' || v_dq || '' '' || sh.unit || '' - receiving can now start)'' else '''' end,' || chr(10) ||
    '      jsonb_build_object(''cardType'', ''delivery_update'', ''shipmentId'', sh.id, ''purchaseOrderId'', p.id, ''poNumber'', p.po_number, ''stage'', p_to_stage,' || chr(10) ||
    '        ''deliveredQuantity'', sh.delivered_quantity));' || chr(10) ||
    '  end if;' || chr(10) ||
    '  perform public.new_supplier_audit(v_uid, ''SHIPMENT_'' || p_to_stage, null, sh.shipment_ref, p.po_number);');
  if n = d then raise exception 'patch chat failed'; end if;
  execute n;
end $$;

-- Realtime: the tables the manufacturer screens subscribe to (RLS still applies to every delivered event).
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'new_shipment_stage_history') then
    alter publication supabase_realtime add table public.new_shipment_stage_history;
  end if;
end $$;
