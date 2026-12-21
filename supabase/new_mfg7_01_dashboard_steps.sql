-- PicklePro · Manufacturer 7-step redesign · Phase 2
-- Extends new_manufacturer_dashboard() with step-specific counters read from real tables.
-- ADDITIVE ONLY: every key returned before this migration is returned unchanged.
-- No tables, columns, policies or data are changed. Safe to re-run.

create or replace function public.new_manufacturer_dashboard()
returns jsonb
language plpgsql
stable
security definer
set search_path to ''
as $function$
declare v_uid uuid := auth.uid(); v_info record; j jsonb;
begin
if v_uid is null then raise exception 'Please sign in.' using errcode = '28000'; end if;
select * into v_info from public.new_mfg_manufacturer_info_i(v_uid);
if not coalesce(v_info.approved, false) then raise exception 'Only approved manufacturers have a dashboard.' using errcode = '42501'; end if;
select jsonb_build_object(
-- ── existing keys (unchanged) ─────────────────────────────────────────
'purchaseOrders', (select coalesce(jsonb_object_agg(status, c), '{}'::jsonb) from (select status, count(*) c from public.new_purchase_orders where manufacturer_user_id = v_uid group by 1) x),
'openRequests', (select count(*) from public.new_open_requests where manufacturer_user_id = v_uid and status in ('open','offers_received')),
'lowStockMaterials', (select count(*) from public.new_raw_material_stock where manufacturer_user_id = v_uid and is_low_stock),
'expiringRawLots', (select count(*) from public.new_raw_material_lots where manufacturer_user_id = v_uid and on_hand_quantity > 0 and expiry_date between current_date and current_date + 14),
'batches', (select coalesce(jsonb_object_agg(status, c), '{}'::jsonb) from (select status, count(*) c from public.new_production_batches where manufacturer_user_id = v_uid group by 1) x),
'qcPending', (select count(*) from public.new_production_batches where manufacturer_user_id = v_uid and status in ('QC_PENDING','NEEDS_REVIEW')),
'sellableJars', (select coalesce(sum(jars_remaining), 0) from public.new_finished_batch_stock where manufacturer_user_id = v_uid and status = 'ELIGIBLE' and expiry_date > current_date),
'jarsExpiringIn30Days', (select coalesce(sum(jars_remaining), 0) from public.new_finished_batch_stock where manufacturer_user_id = v_uid and status = 'ELIGIBLE' and expiry_date between current_date and current_date + 30),
'outOfStockProducts', (select count(*) from public.new_product_manufacturer_map m where m.manufacturer_id = v_uid and not exists
(select 1 from public.new_product_inventory i where i.product_id = m.product_id and i.manufacturer_id = v_uid and i.available_jars > 0)),
'customerOrders', (select coalesce(jsonb_object_agg(fulfillment_status, c), '{}'::jsonb) from (select fulfillment_status, count(*) c from public.new_manufacturer_order_fulfillments where manufacturer_id = v_uid group by 1) x),
'recipesAwaitingApproval', (select count(*) from public.new_recipes where manufacturer_user_id = v_uid and status = 'SUBMITTED'),
'salesPendingVerification', (select count(*) from public.new_sales_records where manufacturer_user_id = v_uid and status = 'PENDING_VERIFICATION'),
'documentAlerts', (select count(*) from public.new_document_alerts where manufacturer_id = v_uid),
'unreadChats', coalesce(public.new_chat_unread_total(), 0),
-- ── 7-step additions ──────────────────────────────────────────────────
-- Step 1: procurement
'pendingRequests', (select count(*) from public.new_manufacturer_requirements where manufacturer_user_id = v_uid and status in ('pending','in_discussion')),
'pendingPayments', (select count(*) from public.new_supplier_payment_requests where manufacturer_user_id = v_uid and status in ('CREATED','PENDING','AUTHORIZED')),
'paidAwaitingDispatch', (select count(*) from public.new_purchase_orders where manufacturer_user_id = v_uid and status = 'CONFIRMED' and payment_status in ('PAID','CREDIT')),
'totalPurchaseOrders', (select count(*) from public.new_purchase_orders where manufacturer_user_id = v_uid and status <> 'CANCELLED'),
-- Step 2: receiving
'awaitingReceiving', (select count(*) from public.new_purchase_orders where manufacturer_user_id = v_uid
  and (status = 'DISPATCHED' or (status = 'PARTIALLY_RECEIVED' and accepted_quantity < quantity))),
'receiptsRecorded', (select count(*) from public.new_material_receipts where manufacturer_user_id = v_uid),
-- Step 3: raw stock (ledger-backed lots)
'rawMaterialsInStock', (select count(distinct material_key) from public.new_raw_material_lots
  where manufacturer_user_id = v_uid and status = 'ACTIVE' and on_hand_quantity - reserved_quantity > 0),
'rawLotsRecorded', (select count(*) from public.new_raw_material_lots where manufacturer_user_id = v_uid),
-- Step 4: recipes
'approvedRecipes', (select count(*) from public.new_recipes where manufacturer_user_id = v_uid and status = 'APPROVED'),
'recipesMissingIngredients', (select count(*) from public.new_recipes r where r.manufacturer_user_id = v_uid and r.status = 'APPROVED'
  and exists (select 1 from public.new_recipe_ingredients i where i.recipe_id = r.id
    and coalesce((select sum(l.on_hand_quantity - l.reserved_quantity) from public.new_raw_material_lots l
      where l.manufacturer_user_id = v_uid and l.material_key = i.material_key and l.status = 'ACTIVE'
        and (l.expiry_date is null or l.expiry_date >= current_date)), 0) < i.quantity_per_kg)),
'assignedProducts', (select count(*) from public.new_product_manufacturer_map where manufacturer_id = v_uid),
-- Step 5: production
'totalBatches', (select count(*) from public.new_production_batches where manufacturer_user_id = v_uid),
'batchesWithoutRecipe', (select count(*) from public.new_production_batches where manufacturer_user_id = v_uid and recipe_id is null),
-- Step 6: preservation
'preservationReady', (select count(*) from public.new_production_batches where manufacturer_user_id = v_uid and status = 'MATURING' and eligible_date <= current_date),
-- Step 7: finished goods
'finishedStockRecords', (select count(*) from public.new_finished_batch_stock where manufacturer_user_id = v_uid)
) into j;
return j;
end; $function$;

-- Keep the same execution privileges as before (authenticated only; never anon/public).
revoke all on function public.new_manufacturer_dashboard() from public, anon;
grant execute on function public.new_manufacturer_dashboard() to authenticated;
