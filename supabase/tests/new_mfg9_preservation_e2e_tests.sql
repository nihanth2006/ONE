-- PicklePro · Manual preservation verification · recipe / shelf-life / QC consistency · end-to-end DB suite (new_mfg9)
-- SAFE: one transaction, ROLLED BACK by a final exception whose message carries the result table. Nothing persists.
-- Run the whole file in ONE execute_sql call (after supabase/new_mfg9_manual_preservation_verification.sql is applied).
-- Fixtures (already live): 1 customer, 2 approved manufacturer A, 3 supplier, 5 attacker, 7 super admin. Manufacturer B (...09) is created inside the txn.
-- Real RPCs, triggers and RLS run under simulated JWT claims. Legacy batches (no recipe) are inserted by the service role to reproduce the
-- production state of batch PB-261221-1017; every other batch goes through the real new_start_production path.

create temp table t_res (seq serial primary key, test_name text, passed boolean, detail text) on commit drop;
grant all on t_res to authenticated, anon;
grant all on t_res_seq_seq to authenticated, anon;

create function pg_temp.t_as(p text) returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', '11111111-0000-4000-8000-00000000000' || p, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end $$;
create function pg_temp.t_svc() returns void language plpgsql as $$
begin execute 'reset role'; perform set_config('request.jwt.claims', json_build_object('role','service_role')::text, true); end $$;
create function pg_temp.t_ok(n text, ok boolean, d text default '') returns void language sql as $$
  insert into t_res (test_name, passed, detail) values (n, coalesce(ok, false), coalesce(d, ''));
$$;
create function pg_temp.t_deny(n text, stmt text, pat text default '%') returns void language plpgsql as $$
begin
  execute stmt;
  insert into t_res (test_name, passed, detail) values (n, false, 'was allowed');
exception when others then
  insert into t_res (test_name, passed, detail) values (n, sqlerrm ilike pat, sqlerrm);
end $$;

do $$
declare
  mA uuid := '11111111-0000-4000-8000-000000000002';
  mB uuid := '11111111-0000-4000-8000-000000000009';
  sup uuid := '11111111-0000-4000-8000-000000000003';
  prod text := 'prod-avakaya';
  conv text; tpl uuid; rid uuid; snap uuid; ing record; fpo uuid; v jsonb; bid uuid; l1 uuid; l2 uuid; l3 uuid;
  n int; x numeric; p public.new_batch_preservation%rowtype; b public.new_production_batches%rowtype; dash jsonb; msg text; planned numeric := 10;
  live_batch uuid;
begin
  -- ═════════ fixtures: real verified recipe + stocked ingredients (same path as production) ═════════
  perform pg_temp.t_svc();
  insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at)
    values (mB, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'e2e.manufacturer.b@picklepro.test', '', now(), now(), now())
    on conflict (id) do nothing;
  insert into public.manufacturer_profiles (id, company_name, status) values (mB, 'E2E Manufacturer B', 'APPROVED') on conflict (id) do update set status = 'APPROVED';
  insert into public.platform_user_roles (user_id, role_id) values (mB, 'manufacturer') on conflict do nothing;
  select id into tpl from public.new_recipe_templates where product_id = prod and status <> 'RETIRED' limit 1;

  -- the real production batch that exposed the bug (read only; present only on the live project)
  select id into live_batch from public.new_production_batches where batch_code = 'PB-261221-1017';
  if live_batch is not null then
    select * into p from public.new_batch_preservation where batch_id = live_batch;
    perform pg_temp.t_ok('T0 live batch PB-261221-1017: preservation COMPLETED with the manufacturer''s own 15 days / 33 °C, verified by them, with a timestamp',
      p.status = 'COMPLETED' and p.actual_duration_days = 15 and p.actual_temperature_c = 33 and p.completed_by is not null and p.verified_at is not null,
      p.status || ' ' || coalesce(p.actual_duration_days::text, 'null') || 'd ' || coalesce(p.actual_temperature_c::text, 'null') || 'C');
    select * into b from public.new_production_batches where id = live_batch;
    perform pg_temp.t_ok('T0 live batch: no shelf life invented (still null: it has no recipe) and no recipe attached', b.shelf_life_days is null and b.recipe_id is null and b.maturation_days = 0,
      'shelf=' || coalesce(b.shelf_life_days::text, 'null') || ' recipe=' || coalesce(b.recipe_id::text, 'null'));
    perform pg_temp.t_ok('T0 live batch: batch QC_PENDING agrees with preservation COMPLETED', b.status = 'QC_PENDING', b.status);
  end if;

  perform pg_temp.t_as('2');
  insert into public.new_business_conversations (id, manufacturer_user_id, manufacturer_name, supplier_user_id, supplier_name, ingredient_name, required_quantity, unit)
    values ('c', mA, 'Test Pickles Pvt', sup, 'Test Supplier', 'Stock', 1, 'kg') returning id into conv;
  perform pg_temp.t_as('7');
  perform public.new_admin_template_set_validation(tpl, 180, 2, 'TEST lab evidence LR-E2E-009 (rolled back)', 'Test Laboratory');
  perform public.new_recipe_template_verify(tpl);
  perform public.new_admin_assign_product(prod, mA, 'e2e', 'e2e fixture (one-time product assignment)');
  perform pg_temp.t_as('2');
  rid := public.new_recipe_use_verified_template(tpl);
  select id into snap from public.new_recipe_snapshots where recipe_id = rid order by created_at desc limit 1;
  for ing in select material_name, quantity_per_kg from public.new_recipe_template_ingredients where template_id = tpl loop
    perform pg_temp.t_svc();
    insert into public.new_purchase_orders (manufacturer_user_id, manufacturer_name, supplier_user_id, supplier_name, conversation_id,
        material_name, quantity, unit, price_per_unit, total_amount, status, payment_status)
      values (mA, 'Test Pickles Pvt', sup, 'Test Supplier', conv, ing.material_name, ceil(ing.quantity_per_kg * planned * 4), 'kg', 10, ceil(ing.quantity_per_kg * planned * 4) * 10, 'DISPATCHED', 'PAID')
      returning id into fpo;
    perform pg_temp.t_as('2');
    perform public.new_receive_material(fpo, ceil(ing.quantity_per_kg * planned * 4), 0, null, 'A', null, current_date + 300, 'Bay 2', '', '{}');
  end loop;

  -- ═════════ batch A1: real production path, recipe maturation = 2 days (its eligible_date is in the FUTURE) ═════════
  perform pg_temp.t_as('2');
  v := public.new_start_production(prod, planned, 'Bay 3', 'e2e', current_date);
  bid := (v ->> 'batchId')::uuid;
  perform public.new_complete_production(bid, 10, 1);
  select * into b from public.new_production_batches where id = bid;
  perform pg_temp.t_ok('A1 batch is MATURING with its verified recipe, snapshot and validated shelf life (180) copied at production start',
    b.status = 'MATURING' and b.recipe_id = rid and b.recipe_snapshot_id is not null and b.shelf_life_days = 180 and b.maturation_days = 2 and b.eligible_date > current_date,
    b.status || ' shelf=' || coalesce(b.shelf_life_days::text, 'null') || ' mat=' || b.maturation_days || ' eligible=' || b.eligible_date);
  select * into p from public.new_batch_preservation where batch_id = bid;
  perform pg_temp.t_ok('A1 preservation record exists once, PRESERVING, with no duration/temperature/verification yet',
    p.status = 'PRESERVING' and p.actual_duration_days is null and p.actual_temperature_c is null and p.verified_at is null and p.completed_by is null
    and (select count(*) from public.new_batch_preservation where batch_id = bid) = 1);

  -- ═════════ TEST 1: manual verification ═════════
  perform pg_temp.t_deny('T1 completion without the duration is refused', format($q$select public.new_preservation_verify_complete(%L, null, 33)$q$, bid), '%actual preservation duration%');
  perform pg_temp.t_deny('T1 a duration of 0 days is refused', format($q$select public.new_preservation_verify_complete(%L, 0, 33)$q$, bid), '%actual preservation duration%');
  perform pg_temp.t_deny('T1 completion without the temperature is refused', format($q$select public.new_preservation_verify_complete(%L, 15, null)$q$, bid), '%actual preservation temperature%');
  perform pg_temp.t_deny('T1 an impossible temperature (200 C) is refused', format($q$select public.new_preservation_verify_complete(%L, 15, 200)$q$, bid), '%actual preservation temperature%');
  perform pg_temp.t_deny('T1 a start date before the production date is refused', format($q$select public.new_preservation_verify_complete(%L, 15, 33, current_date - 30)$q$, bid), '%before the production date%');
  perform pg_temp.t_deny('T1 the old sign-off RPC (no duration/temperature) can no longer complete preservation', format($q$select public.new_preservation_complete(%L, 'x')$q$, bid), '%actual preservation duration%');
  perform pg_temp.t_ok('T1 failed attempts changed nothing', (select status from public.new_batch_preservation where batch_id = bid) = 'PRESERVING' and (select status from public.new_production_batches where id = bid) = 'MATURING');
  perform pg_temp.t_as('9');
  perform pg_temp.t_deny('T1 another manufacturer cannot verify this batch', format($q$select public.new_preservation_verify_complete(%L, 15, 33)$q$, bid), '%not found%');
  perform pg_temp.t_as('5');
  perform pg_temp.t_deny('T1 an unrelated user cannot verify this batch', format($q$select public.new_preservation_verify_complete(%L, 15, 33)$q$, bid));
  perform pg_temp.t_as('1');
  perform pg_temp.t_deny('T1 a customer cannot verify this batch', format($q$select public.new_preservation_verify_complete(%L, 15, 33)$q$, bid));

  perform pg_temp.t_as('2');
  perform public.new_preservation_add_observation(bid, 'Day 7: oil layer intact', current_date, 33, 60, 3.6, true);
  perform pg_temp.t_ok('T1 an inspection observation is only a log: it does NOT complete preservation', (select status from public.new_batch_preservation where batch_id = bid) = 'PRESERVING'
    and (select status from public.new_production_batches where id = bid) = 'MATURING');
  v := public.new_preservation_verify_complete(bid, 15, 33, null, 'Verified by manufacturer');
  select * into p from public.new_batch_preservation where batch_id = bid;
  perform pg_temp.t_ok('TEST 1 manufacturer enters 15 days + 33 C and confirms -> preservation COMPLETED, verified by the manufacturer with a timestamp',
    p.status = 'COMPLETED' and p.actual_duration_days = 15 and p.actual_temperature_c = 33 and p.completed_by = mA and p.verified_at is not null, v::text);
  select * into b from public.new_production_batches where id = bid;
  perform pg_temp.t_ok('TEST 1 no calendar gating: verified immediately although the recipe maturity date (' || b.eligible_date || ') is still in the future -> batch QC_PENDING',
    b.status = 'QC_PENDING' and b.eligible_date > current_date, b.status);
  perform pg_temp.t_ok('T1 audit trail records the manual verification (user, source, duration, temperature)',
    exists (select 1 from public.new_batch_preservation_audit a where a.batch_id = bid and a.event = 'COMPLETED' and a.actor_user_id = mA
            and a.detail ->> 'source' = 'manual_verification' and (a.detail ->> 'durationDays')::int = 15 and (a.detail ->> 'temperatureC')::numeric = 33));
  perform pg_temp.t_deny('T1 verifying twice is refused', format($q$select public.new_preservation_verify_complete(%L, 20, 30)$q$, bid), '%already COMPLETED%');
  perform pg_temp.t_deny('T1 observations cannot be added after completion', format($q$select public.new_preservation_add_observation(%L, 'late', current_date)$q$, bid), '%already COMPLETED%');

  -- ═════════ TEST 2: recorded values are separate from the recipe requirements ═════════
  perform pg_temp.t_ok('TEST 2 recorded duration (15) and temperature (33) are stored on the preservation record, NOT 0',
    (select actual_duration_days from public.new_batch_preservation where batch_id = bid) = 15 and (select actual_temperature_c from public.new_batch_preservation where batch_id = bid) = 33);
  perform pg_temp.t_ok('TEST 2 recipe maturation (2), recorded preservation (15) and validated shelf life (180) are three independent values',
    b.maturation_days = 2 and p.actual_duration_days = 15 and b.shelf_life_days = 180);

  -- ═════════ TEST 3: refresh = re-read from the database through RLS ═════════
  perform pg_temp.t_as('2');
  select * into p from public.new_batch_preservation where batch_id = bid;
  perform pg_temp.t_ok('TEST 3 re-reading the same batch (as the manufacturer, via RLS) still shows COMPLETED, 15 days, 33 C', p.status = 'COMPLETED' and p.actual_duration_days = 15 and p.actual_temperature_c = 33);
  begin
    update public.new_batch_preservation set actual_duration_days = 1 where batch_id = bid;
    get diagnostics n = row_count;
    perform pg_temp.t_ok('T3 a client cannot overwrite the verified values', n = 0, 'rows=' || n);
  exception when others then perform pg_temp.t_ok('T3 a client cannot overwrite the verified values', true, sqlerrm); end;
  perform pg_temp.t_svc();
  perform pg_temp.t_deny('T3 not even the service role can change a completed record (guard)', format($q$update public.new_batch_preservation set actual_duration_days = 1 where batch_id = %L$q$, bid), '%cannot be changed%');

  -- ═════════ TEST 4: QC eligibility uses the same verified record ═════════
  perform pg_temp.t_as('2');
  dash := public.new_manufacturer_dashboard();
  perform pg_temp.t_ok('TEST 4 QC screen data: batch QC_PENDING and preservation COMPLETED for the same batch id; dashboard counts it as awaiting QC and no longer as preserving',
    (select status from public.new_production_batches where id = bid) = 'QC_PENDING' and (select status from public.new_batch_preservation where batch_id = bid) = 'COMPLETED'
    and (dash ->> 'qcPending')::int >= 1 and (dash ->> 'preservationReady')::int = 0, dash::text);
  perform pg_temp.t_deny('T4 QC still needs the real inspection fields (no automatic pass): approving without scores is refused', format($q$select public.new_qc_inspect(%L, 'APPROVED', null, null, null, null, null, '')$q$, bid), '%required to approve%');
  perform pg_temp.t_deny('T4 a failing score cannot be approved', format($q$select public.new_qc_inspect(%L, 'APPROVED', 2, 4, 4, 4, 3.6, '')$q$, bid), '%below 3%');

  -- ═════════ TEST 7 (recipe path): validated shelf life + successful QC -> release ═════════
  v := public.new_qc_inspect(bid, 'APPROVED', 4, 4, 4, 4, 3.6, 'Passed');
  perform pg_temp.t_ok('TEST 7 verified recipe + validated shelf life + passed QC -> QC_APPROVED (stock is created only by Make Available, new_mfg10b)', v ->> 'batchStatus' = 'QC_APPROVED' and (select count(*) from public.new_finished_batch_stock where batch_id = bid) = 0, v::text);
  perform public.new_batch_packing_save(bid, 9, '{"1000":8}'::jsonb);
  perform public.new_batch_publish(bid);
  perform pg_temp.t_svc();
  select expiry_date - manufactured_on into n from public.new_finished_batch_stock where batch_id = bid and size_label = '1 kg';
  perform pg_temp.t_ok('TEST 7 jar expiry = production date + the VALIDATED shelf life (180 days), not the 15 recorded preservation days', n = 180, 'days=' || coalesce(n::text, 'null'));

  -- ═════════ TEST 5 / 6: legacy batch (no recipe) ═════════
  perform pg_temp.t_svc();
  insert into public.new_production_batches (manufacturer_user_id, product_id, product_name, planned_output_kg, produced_kg, wastage_kg, status, production_date, maturation_days, eligible_date, started_by)
    values (mA, 'prod-amla', 'Amla Heritage Pickle', 45, 45, 2, 'MATURING', current_date, 0, current_date, mA) returning id into l1;
  perform pg_temp.t_ok('T5 legacy batch starts PRESERVING with ONE preservation record (trigger), no shelf life, no recipe', (select count(*) from public.new_batch_preservation where batch_id = l1) = 1
    and (select shelf_life_days from public.new_production_batches where id = l1) is null);
  perform pg_temp.t_as('2');
  perform pg_temp.t_deny('T5 QC is not available while preservation is not verified (batch is still MATURING)', format($q$select public.new_qc_inspect(%L, 'APPROVED', 4, 4, 4, 4, 3.6, '')$q$, l1), '%preservation has been verified%');
  perform public.new_preservation_verify_complete(l1, 15, 33, null, 'legacy Amla batch');
  perform pg_temp.t_ok('T5 legacy batch: preservation verified -> COMPLETED and batch QC_PENDING (same record everywhere)',
    (select status from public.new_batch_preservation where batch_id = l1) = 'COMPLETED' and (select status from public.new_production_batches where id = l1) = 'QC_PENDING');
  perform pg_temp.t_deny('TEST 5 linking is refused while the manufacturer has no verified recipe for the product, and says so',
    format($q$select public.new_batch_link_verified_recipe(%L, 'This batch was produced to the verified recipe')$q$, l1), '%No verified recipe exists for this product%');
  perform pg_temp.t_ok('T5 the batch is still unreleased (QC_PENDING), nothing was defaulted', (select status from public.new_production_batches where id = l1) = 'QC_PENDING' and (select shelf_life_days from public.new_production_batches where id = l1) is null);
  perform pg_temp.t_ok('TEST 5 dashboard flags the batch: batchesWithoutShelfLife >= 1', (public.new_manufacturer_dashboard() ->> 'batchesWithoutShelfLife')::int >= 1);
  perform pg_temp.t_ok('T5 an inspection that is NOT an approval can still be recorded (REJECTED needs notes only)', (public.new_qc_inspect(l1, 'NEEDS_REVIEW', 3, 3, 3, 3, 3.6, 'Waiting for recipe validation') ->> 'batchStatus') = 'NEEDS_REVIEW');
  perform pg_temp.t_ok('TEST 5 missing recipe verification: Make Available is blocked and names the missing verified recipe and the missing validated shelf life',
    (public.new_batch_publish_check(l1) ->> 'blockers') ilike '%No approved recipe is linked%' and (public.new_batch_publish_check(l1) ->> 'blockers') ilike '%No validated shelf life: this batch has no verified recipe%');

  -- recipe linked but without validated shelf life (cannot normally exist: approved recipes are validated; simulated by the service role)
  perform pg_temp.t_svc();
  insert into public.new_production_batches (manufacturer_user_id, product_id, product_name, planned_output_kg, produced_kg, wastage_kg, status, production_date, maturation_days, eligible_date, started_by, recipe_id, recipe_snapshot_id)
    values (mA, prod, 'Avakaya', 6, 6, 0, 'MATURING', current_date, 0, current_date, mA, rid, snap) returning id into l2;
  perform pg_temp.t_as('2');
  perform public.new_preservation_verify_complete(l2, 10, 30);
  perform public.new_qc_inspect(l2, 'APPROVED', 4, 4, 4, 4, 3.6, '');
  perform pg_temp.t_ok('TEST 6 recipe linked but its shelf life is missing on the batch -> Make Available blocked with a specific shelf-life message',
    (public.new_batch_publish_check(l2) ->> 'blockers') ilike '%No validated shelf life: the linked recipe has no validated shelf life%', (public.new_batch_publish_check(l2) ->> 'blockers'));

  -- ═════════ TEST 7 (link path): a batch started without a recipe is linked to the VERIFIED recipe; shelf life comes from it ═════════
  perform pg_temp.t_svc();
  insert into public.new_production_batches (manufacturer_user_id, product_id, product_name, planned_output_kg, produced_kg, wastage_kg, status, production_date, maturation_days, eligible_date, started_by)
    values (mA, prod, 'Avakaya', 5, 5, 0, 'MATURING', current_date, 0, current_date, mA) returning id into l3;
  perform pg_temp.t_as('2');
  perform public.new_preservation_verify_complete(l3, 15, 33);
  perform pg_temp.t_deny('T7 linking needs a written confirmation', format($q$select public.new_batch_link_verified_recipe(%L, 'ok')$q$, l3), '%Confirm in writing%');
  perform pg_temp.t_as('9');
  perform pg_temp.t_deny('T7 another manufacturer cannot link it', format($q$select public.new_batch_link_verified_recipe(%L, 'This batch was produced to the verified recipe')$q$, l3), '%not found%');
  perform pg_temp.t_as('2');
  v := public.new_batch_link_verified_recipe(l3, 'This batch was produced to the verified Avakaya recipe');
  select * into b from public.new_production_batches where id = l3;
  perform pg_temp.t_ok('TEST 7 link: recipe + snapshot attached and shelf life copied from the VALIDATED recipe (180); recipe maturation untouched (0)',
    b.recipe_id = rid and b.recipe_snapshot_id = snap and b.shelf_life_days = 180 and b.maturation_days = 0, v::text);
  perform pg_temp.t_ok('T7 the link is audited with the confirmation text', exists (select 1 from public.new_batch_preservation_audit a where a.batch_id = l3 and a.event = 'RECIPE_LINKED' and a.detail ->> 'confirmation' like 'This batch was produced%'));
  perform pg_temp.t_deny('T7 linking twice is refused', format($q$select public.new_batch_link_verified_recipe(%L, 'This batch was produced to the verified Avakaya recipe')$q$, l3), '%already linked%');
  v := public.new_qc_inspect(l3, 'APPROVED', 5, 4, 4, 4, 3.5, 'Passed after recipe link');
  perform pg_temp.t_ok('TEST 7 after the link: QC approves the formerly blocked batch and Make Available no longer reports a recipe or shelf-life blocker',
    v ->> 'batchStatus' = 'QC_APPROVED' and (public.new_batch_publish_check(l3) ->> 'blockers') not ilike '%recipe%' and (public.new_batch_publish_check(l3) ->> 'blockers') not ilike '%shelf life%', v::text);
  perform pg_temp.t_deny('T7 a released batch can no longer be re-linked', format($q$select public.new_batch_link_verified_recipe(%L, 'This batch was produced to the verified recipe')$q$, l3), '%already linked%');

  -- ═════════ TEST 8: no contradictory statuses anywhere (all rows, all manufacturers) ═════════
  perform pg_temp.t_svc();
  perform pg_temp.t_ok('TEST 8 no batch is QC_PENDING / NEEDS_REVIEW / QC_APPROVED while its preservation is still PRESERVING',
    not exists (select 1 from public.new_production_batches xb join public.new_batch_preservation xp on xp.batch_id = xb.id where xb.status in ('QC_PENDING','NEEDS_REVIEW','QC_APPROVED') and xp.status = 'PRESERVING'));
  perform pg_temp.t_ok('TEST 8 no batch is MATURING while its preservation is already COMPLETED',
    not exists (select 1 from public.new_production_batches xb join public.new_batch_preservation xp on xp.batch_id = xb.id where xb.status = 'MATURING' and xp.status = 'COMPLETED'));
  perform pg_temp.t_ok('TEST 8 every COMPLETED record has duration, temperature, verifier and timestamp',
    not exists (select 1 from public.new_batch_preservation where status = 'COMPLETED' and (actual_duration_days is null or actual_temperature_c is null or completed_by is null or verified_at is null)));
  perform pg_temp.t_ok('TEST 8 exactly one preservation record per batch',
    not exists (select 1 from public.new_production_batches xb where (select count(*) from public.new_batch_preservation xp where xp.batch_id = xb.id) <> 1));
  perform pg_temp.t_ok('TEST 8 only the statuses PRESERVING / COMPLETED exist (no leftover MATURATION_COMPLETE)', not exists (select 1 from public.new_batch_preservation where status not in ('PRESERVING','COMPLETED')));
  perform pg_temp.t_ok('TEST 8 no released stock without a preservation record that is COMPLETED',
    not exists (select 1 from public.new_finished_batch_stock xs left join public.new_batch_preservation xp on xp.batch_id = xs.batch_id where xp.status is distinct from 'COMPLETED'));
  insert into public.new_production_batches (manufacturer_user_id, product_id, product_name, planned_output_kg, produced_kg, wastage_kg, status, production_date, maturation_days, eligible_date, started_by)
    values (mA, prod, 'Avakaya', 3, 3, 0, 'MATURING', current_date, 0, current_date, mA) returning id into l1;
  perform pg_temp.t_deny('T8 the database refuses a COMPLETED record without duration/temperature',
    format($q$update public.new_batch_preservation set status = 'COMPLETED', completed_on = current_date, completed_by = %L, verified_at = now() where batch_id = %L$q$, mA, l1), '%new_batch_preservation_check%');

  perform pg_temp.t_ok('NC1 the daily auto-completion job is gone and its functions are dropped',
    not exists (select 1 from cron.job where jobname = 'new-preservation-autocomplete')
    and not exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname in ('new_preservation_try_complete','new_preservation_autocomplete_due')));
  perform pg_temp.t_ok('NC2 preservation verification, observation, ready-for-QC, release gate and QC contain no current-date / eligible-date logic',
    not exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace
      and proname in ('new_preservation_verify_complete','new_preservation_add_observation','new_batch_ready_for_qc','new_fs_release_gate','new_qc_inspect','new_batch_link_verified_recipe')
      and prosrc ~* '(current_date|eligible_date|current_timestamp)'));
  perform pg_temp.t_ok('NC3 the dashboard no longer derives "preservation ready" from the calendar', pg_get_functiondef('public.new_manufacturer_dashboard()'::regprocedure) !~* 'eligible_date');
  perform pg_temp.t_ok('NC4 the new RPCs are callable by signed-in users only (not anon)',
    has_function_privilege('authenticated', 'public.new_preservation_verify_complete(uuid,integer,numeric,date,text)', 'execute')
    and not has_function_privilege('anon', 'public.new_preservation_verify_complete(uuid,integer,numeric,date,text)', 'execute')
    and has_function_privilege('authenticated', 'public.new_batch_link_verified_recipe(uuid,text)', 'execute')
    and not has_function_privilege('anon', 'public.new_batch_link_verified_recipe(uuid,text)', 'execute'));

  perform pg_temp.t_ok('end: nothing persisted (rolled back by design)', true);
end $$;

do $$
declare rpt text; p int; f int;
begin
  perform pg_temp.t_svc();
  select string_agg(case when passed then 'PASS ' else 'FAIL ' end || test_name || case when passed then '' else '  <<' || detail || '>>' end, E'\n' order by seq),
         count(*) filter (where passed), count(*) filter (where not passed)
    into rpt, p, f from t_res;
  raise exception E'E2E RESULT pass=% fail=%\n%', p, f, rpt;
end $$;
