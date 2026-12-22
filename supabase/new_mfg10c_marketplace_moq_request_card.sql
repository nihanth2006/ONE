-- PicklePro · new_mfg10c · supplier marketplace minimum order quantity + material-request card in the business chat.
-- Additive. No existing column, policy or grant is weakened. Every quantity in the marketplace is already kilograms
-- (total/available/reserved/sold_quantity_kg, price_per_kg), so the unit is always "kg"; no second unit column is added
-- (that would allow a quantity and a unit that disagree).

alter table public.new_supplier_ingredients
  add column if not exists min_order_quantity_kg numeric(14,3);
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'new_supplier_ingredients_moq_check') then
    alter table public.new_supplier_ingredients
      add constraint new_supplier_ingredients_moq_check check (min_order_quantity_kg is null or min_order_quantity_kg > 0);
  end if;
end $$;

-- Server-side MOQ enforcement on the requirement insert (the UI also checks, but the server decides).
do $$
declare d text; n text;
begin
  d := pg_get_functiondef('public.new_requirement_guard()'::regprocedure);
  if d like '%Minimum order quantity%' then return; end if;
  n := replace(d, E'if not found then raise exception ''Selected ingredient listing not found.''; end if;',
    E'if not found then raise exception ''Selected ingredient listing not found.''; end if;\n' ||
    E'if v_l.min_order_quantity_kg is not null and new.required_quantity_kg < v_l.min_order_quantity_kg then\n' ||
    E'raise exception ''Minimum order quantity for % is % kg; you requested % kg.'', v_l.ingredient_name, v_l.min_order_quantity_kg, new.required_quantity_kg;\n' ||
    E'end if;');
  if n = d then raise exception 'patch moq failed'; end if;
  execute n;
end $$;

-- Every material request creates (or links) its private conversation and drops a request card into it.
create or replace function public.new_requirement_chat_card()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_conv text; v_l public.new_supplier_ingredients%rowtype; v_prev text;
begin
  select * into v_l from public.new_supplier_ingredients where id = new.ingredient_listing_id;
  select id into v_conv from public.new_business_conversations
    where manufacturer_user_id = new.manufacturer_user_id and supplier_user_id = new.supplier_user_id and request_id = new.id::text limit 1;
  -- server-internal write: the chat guards generate ids and allow system cards only for the server (flag restored afterwards)
  v_prev := coalesce(current_setting('app.new_mfg_internal', true), '');
  perform set_config('app.new_mfg_internal', 'on', true);
  if v_conv is null then
    insert into public.new_business_conversations (id, manufacturer_user_id, manufacturer_name, supplier_user_id, supplier_name, request_id,
        ingredient_name, required_quantity, unit, delivery_location, ingredient_listing_id, requirement_id, desired_purchase_date, desired_delivery_date,
        godown_name, supplier_city, supplier_state)
      values ('x', new.manufacturer_user_id, new.manufacturer_business_name, new.supplier_user_id, coalesce(new.supplier_business_name, 'Supplier'), new.id::text,
        new.ingredient_name, new.required_quantity_kg, 'kg', new.manufacturer_delivery_location, new.ingredient_listing_id::text, new.id::text,
        new.desired_purchase_date, new.desired_delivery_date, new.godown_name, new.supplier_city, new.supplier_state)
      returning id into v_conv;
  end if;
  insert into public.new_business_messages (id, conversation_id, sender_id, sender_role, message_type, content, metadata)
    values ('x', v_conv, new.manufacturer_user_id, 'system', 'system',
      'Material request: ' || new.required_quantity_kg || ' kg of ' || new.ingredient_name ||
        case when new.desired_delivery_date is not null then ' by ' || new.desired_delivery_date else '' end,
      jsonb_build_object('cardType', 'material_request', 'requirementId', new.id, 'ingredientName', new.ingredient_name,
        'quantity', new.required_quantity_kg, 'unit', 'kg', 'desiredPurchaseDate', new.desired_purchase_date, 'desiredDeliveryDate', new.desired_delivery_date,
        'listedPricePerKg', v_l.price_per_kg, 'minOrderQuantityKg', v_l.min_order_quantity_kg, 'qualityGrade', new.required_quality_grade));
  perform set_config('app.new_mfg_internal', v_prev, true);
  return null;
end; $$;
revoke all on function public.new_requirement_chat_card() from public, anon, authenticated;
drop trigger if exists new_requirement_chat_card on public.new_manufacturer_requirements;
create trigger new_requirement_chat_card after insert on public.new_manufacturer_requirements
  for each row execute function public.new_requirement_chat_card();
