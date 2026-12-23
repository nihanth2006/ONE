-- PicklePro · Manufacturer redesign · migration 01
-- Procurement: final-quotation charges + version history, payment <-> quotation version link,
-- DB-level duplicate-payment guard, goods receipt with damaged quantity and inspection result.
-- Additive only. Existing rows, RLS and RPCs are preserved.

-- 1. Final quotation money fields ------------------------------------------------------------
alter table public.new_business_chat_quotations
  add column if not exists delivery_charge numeric(12,2) not null default 0 check (delivery_charge >= 0),
  add column if not exists other_charge numeric(12,2) not null default 0 check (other_charge >= 0),
  add column if not exists validity_days integer not null default 15 check (validity_days between 1 and 90),
  add column if not exists revision_note text;

alter table public.new_purchase_orders
  add column if not exists delivery_charge numeric(12,2) not null default 0 check (delivery_charge >= 0),
  add column if not exists other_charge numeric(12,2) not null default 0 check (other_charge >= 0),
  add column if not exists material_total numeric(14,2),
  add column if not exists quotation_version integer;

-- 2. Immutable quotation version / event history ---------------------------------------------
create table if not exists public.new_quotation_versions (
  id uuid primary key default gen_random_uuid(),
  quotation_id text not null references public.new_business_chat_quotations(id) on delete cascade,
  version_no integer not null check (version_no >= 1),
  event text not null check (event in ('QUOTED','REVISION_REQUESTED','ACCEPTED','REJECTED')),
  quoted_price_per_unit numeric(14,4),
  quantity numeric(14,3),
  unit text,
  material_total numeric(14,2),
  delivery_charge numeric(12,2) not null default 0,
  other_charge numeric(12,2) not null default 0,
  final_payable numeric(14,2),
  valid_until timestamptz,
  terms text,
  note text,
  actor_user_id uuid,
  actor_role text,
  created_at timestamptz not null default now()
);
create index if not exists new_quotation_versions_q_idx on public.new_quotation_versions (quotation_id, created_at);
alter table public.new_quotation_versions enable row level security;

drop policy if exists qv_party_read on public.new_quotation_versions;
create policy qv_party_read on public.new_quotation_versions for select to authenticated using (
  exists (select 1 from public.new_business_chat_quotations q
          where q.id = quotation_id
            and ((select auth.uid()) in (q.manufacturer_user_id, q.supplier_user_id) or (select public.is_admin())))
);
-- no insert/update/delete policies: rows are written only by the trigger below (append-only)
revoke all on public.new_quotation_versions from anon;
revoke insert, update, delete on public.new_quotation_versions from authenticated;
grant select on public.new_quotation_versions to authenticated;

drop trigger if exists new_qv_append_only on public.new_quotation_versions;
create trigger new_qv_append_only before update or delete on public.new_quotation_versions
  for each row execute function public.new_immutable_row();

-- 3. Validity from the supplier (the base guard forces 15 days; run after it and honour validity_days)
create or replace function public.new_mfg11_quotation_terms()
returns trigger language plpgsql security definer set search_path to '' as $$
declare v_uid uuid := auth.uid();
begin
  if public.new_mfg_internal() then return new; end if;
  if tg_op = 'INSERT' then
    if v_uid = new.manufacturer_user_id then
      new.delivery_charge := 0; new.other_charge := 0; new.revision_note := null;
    end if;
  else
    -- only the supplier may change money terms; the manufacturer may only attach a revision note
    if v_uid = old.manufacturer_user_id and (
         new.delivery_charge is distinct from old.delivery_charge
      or new.other_charge is distinct from old.other_charge
      or new.validity_days is distinct from old.validity_days) then
      raise exception 'Only the supplier can change delivery charges, other charges or validity.' using errcode = '42501';
    end if;
    if v_uid = old.supplier_user_id and new.revision_note is distinct from old.revision_note then
      new.revision_note := old.revision_note;
    end if;
  end if;
  if new.status = 'Quoted' and v_uid = new.supplier_user_id then
    new.expires_at := now() + make_interval(days => new.validity_days);
  end if;
  return new;
end; $$;
revoke all on function public.new_mfg11_quotation_terms() from public, anon, authenticated;

drop trigger if exists new_zz_mfg11_quotation_terms on public.new_business_chat_quotations;
create trigger new_zz_mfg11_quotation_terms before insert or update on public.new_business_chat_quotations
  for each row execute function public.new_mfg11_quotation_terms();

-- 4. Version snapshots --------------------------------------------------------------------------
create or replace function public.new_mfg11_quotation_version()
returns trigger language plpgsql security definer set search_path to '' as $$
declare
  v_n integer; v_material numeric(14,2); v_event text; v_role text;
  v_uid uuid := auth.uid();
begin
  v_role := case when v_uid = new.manufacturer_user_id then 'manufacturer'
                 when v_uid = new.supplier_user_id then 'supplier' else 'system' end;
  select coalesce(max(version_no), 0) into v_n from public.new_quotation_versions where quotation_id = new.id;
  v_material := case when new.quoted_price_per_unit is null then null
    else round(least(new.required_quantity, coalesce(new.available_quantity, new.required_quantity)) * new.quoted_price_per_unit, 2) end;

  if new.status = 'Quoted' and new.quoted_price_per_unit is not null
     and (tg_op = 'INSERT' or old.status is distinct from 'Quoted'
          or new.quoted_price_per_unit is distinct from old.quoted_price_per_unit
          or new.available_quantity is distinct from old.available_quantity
          or new.delivery_charge is distinct from old.delivery_charge
          or new.other_charge is distinct from old.other_charge
          or new.additional_terms is distinct from old.additional_terms) then
    insert into public.new_quotation_versions (quotation_id, version_no, event, quoted_price_per_unit, quantity, unit,
      material_total, delivery_charge, other_charge, final_payable, valid_until, terms, actor_user_id, actor_role)
    values (new.id, v_n + 1, 'QUOTED', new.quoted_price_per_unit,
      least(new.required_quantity, coalesce(new.available_quantity, new.required_quantity)), new.unit,
      v_material, new.delivery_charge, new.other_charge, v_material + new.delivery_charge + new.other_charge,
      new.expires_at, new.additional_terms, v_uid, v_role);
  elsif tg_op = 'UPDATE' and new.status is distinct from old.status
        and new.status in ('Negotiating','Accepted','Rejected') and v_n > 0 then
    v_event := case new.status when 'Negotiating' then 'REVISION_REQUESTED' when 'Accepted' then 'ACCEPTED' else 'REJECTED' end;
    insert into public.new_quotation_versions (quotation_id, version_no, event, quoted_price_per_unit, quantity, unit,
      material_total, delivery_charge, other_charge, final_payable, valid_until, terms, note, actor_user_id, actor_role)
    values (new.id, v_n, v_event, new.quoted_price_per_unit,
      least(new.required_quantity, coalesce(new.available_quantity, new.required_quantity)), new.unit,
      v_material, new.delivery_charge, new.other_charge,
      case when v_material is null then null else v_material + new.delivery_charge + new.other_charge end,
      new.expires_at, new.additional_terms, new.revision_note, v_uid, v_role);
  end if;
  return null;
end; $$;
revoke all on function public.new_mfg11_quotation_version() from public, anon, authenticated;

drop trigger if exists new_zz_mfg11_quotation_version on public.new_business_chat_quotations;
create trigger new_zz_mfg11_quotation_version after insert or update on public.new_business_chat_quotations
  for each row execute function public.new_mfg11_quotation_version();

-- Backfill one QUOTED version for existing quotes that carry a price (history for current rows only)
insert into public.new_quotation_versions (quotation_id, version_no, event, quoted_price_per_unit, quantity, unit,
  material_total, delivery_charge, other_charge, final_payable, valid_until, terms, actor_role)
select q.id, 1, 'QUOTED', q.quoted_price_per_unit, least(q.required_quantity, coalesce(q.available_quantity, q.required_quantity)), q.unit,
  round(least(q.required_quantity, coalesce(q.available_quantity, q.required_quantity)) * q.quoted_price_per_unit, 2), 0, 0,
  round(least(q.required_quantity, coalesce(q.available_quantity, q.required_quantity)) * q.quoted_price_per_unit, 2),
  q.expires_at, q.additional_terms, 'supplier'
from public.new_business_chat_quotations q
where q.quoted_price_per_unit is not null
  and not exists (select 1 from public.new_quotation_versions v where v.quotation_id = q.id);

-- 5. Revision request with a note (manufacturer) ----------------------------------------------------
create or replace function public.new_quotation_request_revision(p_quotation_id text, p_note text)
returns void language plpgsql security definer set search_path to '' as $$
declare v_uid uuid := auth.uid(); q public.new_business_chat_quotations%rowtype;
begin
  if v_uid is null then raise exception 'Please sign in.' using errcode = '28000'; end if;
  select * into q from public.new_business_chat_quotations where id = p_quotation_id for update;
  if not found or q.manufacturer_user_id <> v_uid then raise exception 'Quotation not found.' using errcode = 'P0002'; end if;
  if q.status not in ('Quoted','Negotiating') then raise exception 'A revision can only be requested on a submitted quotation.' using errcode = 'P0001'; end if;
  if length(btrim(coalesce(p_note, ''))) < 3 then raise exception 'Tell the supplier what to revise.' using errcode = '22023'; end if;
  update public.new_business_chat_quotations set status = 'Negotiating', revision_note = left(btrim(p_note), 500) where id = q.id;
end; $$;
revoke all on function public.new_quotation_request_revision(text, text) from public, anon;
grant execute on function public.new_quotation_request_revision(text, text) to authenticated;

-- 6. PO total = material + delivery + other charges (final payable), with the accepted version -------
create or replace function public.new_po_from_quotation(p_quotation_id text)
returns uuid language plpgsql security definer set search_path to '' as $$
declare q public.new_business_chat_quotations%rowtype; c public.new_business_conversations%rowtype;
v_po uuid; v_qty numeric; v_req uuid; v_offer uuid; v_material numeric(14,2); v_ver integer;
begin
select * into q from public.new_business_chat_quotations where id = p_quotation_id;
select * into c from public.new_business_conversations where id = q.conversation_id;
if q.quoted_price_per_unit is null then raise exception 'Quotation has no price.'; end if;
v_qty := least(q.required_quantity, coalesce(q.available_quantity, q.required_quantity));
v_material := round(v_qty * q.quoted_price_per_unit, 2);
select coalesce(max(version_no), 1) into v_ver from public.new_quotation_versions where quotation_id = q.id and event = 'QUOTED';
begin v_req := nullif(q.requirement_id, '')::uuid; exception when others then v_req := null; end;
if v_req is not null and not exists (select 1 from public.new_manufacturer_requirements where id = v_req) then v_req := null; end if;
select o.id into v_offer from public.new_open_request_offers o
where o.request_id = q.open_request_id and o.supplier_user_id = q.supplier_user_id and o.status in ('submitted','accepted') limit 1;
perform set_config('app.new_po_note', 'Created from accepted quotation ' || q.id || ' (version ' || v_ver || ')', true);
insert into public.new_purchase_orders (manufacturer_user_id, manufacturer_name, supplier_user_id, supplier_name,
conversation_id, quotation_id, requirement_id, open_request_id, open_request_offer_id, material_name, quality_grade,
quantity, unit, price_per_unit, total_amount, material_total, delivery_charge, other_charge, quotation_version,
expected_delivery_date, delivery_location)
values (q.manufacturer_user_id, c.manufacturer_name, q.supplier_user_id, c.supplier_name,
q.conversation_id, q.id, v_req, q.open_request_id, v_offer, q.material_name, coalesce(q.quoted_grade, q.required_grade, ''),
v_qty, q.unit, q.quoted_price_per_unit, v_material + q.delivery_charge + q.other_charge, v_material, q.delivery_charge, q.other_charge, v_ver,
q.expected_delivery_date, c.delivery_location)
returning id into v_po;
perform set_config('app.new_po_note', '', true);
return v_po;
end; $$;

-- 7. Payment request <-> quotation version, and one live payment per PO at the database level ------------
alter table public.new_supplier_payment_requests
  add column if not exists quotation_id text,
  add column if not exists quotation_version integer;

create or replace function public.new_mfg11_payment_link()
returns trigger language plpgsql security definer set search_path to '' as $$
declare p public.new_purchase_orders%rowtype;
begin
  if new.purchase_order_id is not null then
    select * into p from public.new_purchase_orders where id = new.purchase_order_id;
    if found then new.quotation_id := p.quotation_id; new.quotation_version := p.quotation_version; end if;
  end if;
  return new;
end; $$;
revoke all on function public.new_mfg11_payment_link() from public, anon, authenticated;
drop trigger if exists new_mfg11_payment_link on public.new_supplier_payment_requests;
create trigger new_mfg11_payment_link before insert on public.new_supplier_payment_requests
  for each row execute function public.new_mfg11_payment_link();

update public.new_supplier_payment_requests r
   set quotation_id = p.quotation_id, quotation_version = p.quotation_version
  from public.new_purchase_orders p
 where p.id = r.purchase_order_id and r.quotation_id is null;

create unique index if not exists new_uq_live_payment_per_po
  on public.new_supplier_payment_requests (purchase_order_id)
  where status in ('CREATED','PENDING','AUTHORIZED','PAID') and purchase_order_id is not null;

-- 8. Goods receipt: damaged quantity + inspection result -------------------------------------------
alter table public.new_material_receipts
  add column if not exists damaged_quantity numeric(14,3) not null default 0 check (damaged_quantity >= 0),
  add column if not exists inspection_result text check (inspection_result in ('PASSED','PARTIAL','FAILED')),
  add column if not exists receipt_date date not null default current_date;

create or replace function public.new_receive_material_v2(
  p_purchase_order_id uuid, p_accepted_quantity numeric, p_rejected_quantity numeric, p_damaged_quantity numeric,
  p_rejection_reason text default null, p_inspection_result text default null, p_quality_grade text default '',
  p_supplier_batch_ref text default null, p_expiry_date date default null, p_storage_location text default '',
  p_delivery_note text default '', p_receipt_date date default null, p_photo_paths text[] default '{}')
returns jsonb language plpgsql security definer set search_path to '' as $$
declare
  v_uid uuid := auth.uid(); v_acc numeric := coalesce(p_accepted_quantity, 0); v_rej numeric := coalesce(p_rejected_quantity, 0);
  v_dam numeric := coalesce(p_damaged_quantity, 0); v_res jsonb; v_result text; v_rc uuid;
begin
  if v_uid is null then raise exception 'Please sign in.' using errcode = '28000'; end if;
  if v_dam < 0 then raise exception 'Damaged quantity cannot be negative.' using errcode = '22023'; end if;
  v_result := coalesce(nullif(p_inspection_result, ''),
    case when v_acc <= 0 then 'FAILED' when v_rej + v_dam > 0 then 'PARTIAL' else 'PASSED' end);
  if v_result not in ('PASSED','PARTIAL','FAILED') then raise exception 'Inspection result must be PASSED, PARTIAL or FAILED.' using errcode = '22023'; end if;
  -- damaged goods are not usable: they follow the existing rejected path so only accepted quantity enters stock
  v_res := public.new_receive_material(p_purchase_order_id, v_acc, v_rej + v_dam, p_rejection_reason, p_quality_grade,
    p_supplier_batch_ref, p_expiry_date, p_storage_location, p_delivery_note, p_photo_paths);
  v_rc := (v_res ->> 'receiptId')::uuid;
  update public.new_material_receipts
     set rejected_quantity = v_rej, damaged_quantity = v_dam, inspection_result = v_result,
         receipt_date = coalesce(p_receipt_date, current_date)
   where id = v_rc and manufacturer_user_id = v_uid;
  return v_res || jsonb_build_object('damagedQuantity', v_dam, 'rejectedQuantity', v_rej, 'inspectionResult', v_result);
end; $$;
revoke all on function public.new_receive_material_v2(uuid, numeric, numeric, numeric, text, text, text, text, date, text, text, date, text[]) from public, anon;
grant execute on function public.new_receive_material_v2(uuid, numeric, numeric, numeric, text, text, text, text, date, text, text, date, text[]) to authenticated;
