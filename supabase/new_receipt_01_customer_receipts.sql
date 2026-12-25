-- MA INTI PACHALLU - customer receipt (printed after a verified Razorpay payment, saved against the order).
-- Receipt data is always built from the existing customer_orders, order_items and new_payments rows.
-- Nothing here creates, changes or cancels an order or a payment.

create table if not exists public.new_order_receipts (
  order_id      text primary key references public.customer_orders(id),
  user_id       uuid not null,
  receipt       jsonb not null,
  saved_at      timestamptz not null default now(),
  saved_via     text not null default 'CUSTOMER_CONFIRMED'
);

alter table public.new_order_receipts enable row level security;

drop policy if exists new_order_receipts_read on public.new_order_receipts;
create policy new_order_receipts_read on public.new_order_receipts for select to authenticated
  using (user_id = (select auth.uid()) or public.is_admin());

revoke all on public.new_order_receipts from public, anon;
grant select on public.new_order_receipts to authenticated;
grant select, insert, update on public.new_order_receipts to service_role;

-- Builds the receipt for the CALLER's own order. Refuses anything that is not a verified, captured payment.
create or replace function public.new_receipt_build(p_order_id text)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_uid uuid := auth.uid();
  o public.customer_orders%rowtype;
  p public.new_payments%rowtype;
  v_items jsonb;
begin
  if v_uid is null then
    raise exception 'Please sign in to view your receipt.' using errcode = '28000';
  end if;

  select * into o from public.customer_orders where id = p_order_id and user_id = v_uid;
  if not found then
    raise exception 'Order not found.' using errcode = 'P0002';
  end if;

  if o.payment_status is distinct from 'PAID' then
    raise exception 'A receipt is available only after the payment is verified.' using errcode = 'P0001';
  end if;

  select * into p from public.new_payments
   where order_id = o.id
     and status in ('CAPTURED', 'PARTIALLY_REFUNDED')
     and razorpay_payment_id is not null
   order by captured_at desc nulls last, created_at desc
   limit 1;
  if not found then
    raise exception 'No verified payment was found for this order.' using errcode = 'P0001';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
           'name', i.product_name,
           'sizeLabel', i.size_label,
           'quantity', i.quantity,
           'unitPrice', i.unit_price,
           'lineTotal', i.item_subtotal
         ) order by i.created_at, i.id), '[]'::jsonb)
    into v_items
    from public.order_items i
   where i.order_id = o.id;

  if jsonb_array_length(v_items) = 0 then
    raise exception 'This order has no items to print.' using errcode = 'P0001';
  end if;

  return jsonb_build_object(
    'orderId', o.id,
    'orderNumber', o.order_number,
    'invoiceNumber', o.invoice_number,
    'orderDate', o.created_at,
    'paidAt', coalesce(p.captured_at, o.updated_at),
    'items', v_items,
    'subtotal', o.subtotal,
    'deliveryCharge', o.delivery_charge,
    'discount', o.discount,
    'tax', o.tax,
    'total', o.total,
    'promoCode', o.promo_code,
    'paymentMethod', coalesce(nullif(p.method, ''), o.payment_method),
    'paymentStatus', 'PAID',
    'transactionId', p.razorpay_payment_id
  );
end;
$$;

-- Returns the saved receipt if the customer already saved it, else a live-built one. Read only.
create or replace function public.new_receipt_get(p_order_id text)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_uid uuid := auth.uid();
  s public.new_order_receipts%rowtype;
  v_receipt jsonb;
begin
  if v_uid is null then
    raise exception 'Please sign in to view your receipt.' using errcode = '28000';
  end if;

  select * into s from public.new_order_receipts where order_id = p_order_id and user_id = v_uid;
  if found then
    return s.receipt || jsonb_build_object('saved', true, 'savedAt', s.saved_at);
  end if;

  v_receipt := public.new_receipt_build(p_order_id);
  return v_receipt || jsonb_build_object('saved', false, 'savedAt', null);
end;
$$;

-- Saves the receipt against the existing paid order. Idempotent: a repeat call returns the first saved receipt.
-- It never creates an order, never touches the payment.
create or replace function public.new_receipt_save(p_order_id text)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_uid uuid := auth.uid();
  v_receipt jsonb;
  s public.new_order_receipts%rowtype;
begin
  if v_uid is null then
    raise exception 'Please sign in to save your receipt.' using errcode = '28000';
  end if;

  v_receipt := public.new_receipt_build(p_order_id);

  insert into public.new_order_receipts (order_id, user_id, receipt)
  values (p_order_id, v_uid, v_receipt)
  on conflict (order_id) do nothing;

  select * into s from public.new_order_receipts where order_id = p_order_id and user_id = v_uid;
  return s.receipt || jsonb_build_object('saved', true, 'savedAt', s.saved_at);
end;
$$;

revoke all on function public.new_receipt_build(text) from public, anon, authenticated;
revoke all on function public.new_receipt_get(text) from public, anon;
revoke all on function public.new_receipt_save(text) from public, anon;
grant execute on function public.new_receipt_get(text) to authenticated;
grant execute on function public.new_receipt_save(text) to authenticated;
