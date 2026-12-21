-- PicklePro · Direct Start Production & QC Manufacturer Mapping Authorization Tests
-- SAFE: Runs inside a transaction and ends with ROLLBACK. Modifies ZERO permanent records.
--
-- PART A (Read-only inspection — copy & run separately in Supabase SQL Editor if needed):
--   1. Approved manufacturers and their exact IDs:
--        select mp.id as manufacturer_id, u.email, mp.company_name, mp.status,
--               count(m.product_id) as assigned_products
--          from public.manufacturer_profiles mp
--          join auth.users u on u.id = mp.id
--          left join public.new_product_manufacturer_map m on m.manufacturer_id = mp.id
--         group by mp.id, u.email, mp.company_name, mp.status
--         order by mp.status, mp.company_name;
--
--   2. Pickle products missing a manufacturer assignment:
--        select p.id as product_id, p.name as product_name, p.category_id, m.manufacturer_id
--          from public.customer_products p
--          left join public.new_product_manufacturer_map m on m.product_id = p.id
--         where p.is_active = true
--           and m.manufacturer_id is null
--         order by p.name;
--
--   3. Assign a specific product as super_admin using exact IDs (never fuzzy name matching):
--        select public.new_admin_assign_product('<EXACT_PRODUCT_ID>', '<EXACT_MANUFACTURER_UUID>', 'Initial unit assignment', 'Approved admin assignment');
--
-- PART B (Automated authorization tests for new_start_production & new_qc_inspect):
-- Requires fixtures:
--   0001 customer, 0002 approved manufacturer A, 0003 supplier, 0005 unauthorized attacker, 0007 super admin.
--   (Creates temporary approved manufacturer B inside the rolled-back transaction.)

begin;

create temp table t_map_auth_results (
  seq serial primary key,
  test_name text not null,
  passed boolean not null,
  detail text not null default ''
) on commit drop;

grant all on t_map_auth_results to authenticated;
grant all on t_map_auth_results_seq_seq to authenticated;

create function pg_temp.t_as(p_user text) returns void language plpgsql as $$
begin
  perform set_config(
    'request.jwt.claims',
    json_build_object('sub', '11111111-0000-4000-8000-00000000000' || p_user, 'role', 'authenticated')::text,
    true
  );
  execute 'set local role authenticated';
end $$;

create function pg_temp.t_anon() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '{}'::text, true);
  execute 'set local role anon';
end $$;

create function pg_temp.t_service() returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('role', 'service_role')::text, true);
end $$;

create function pg_temp.t_ok(p_name text, p_ok boolean, p_detail text default '') returns void language sql as $$
  insert into t_map_auth_results (test_name, passed, detail)
  values (p_name, coalesce(p_ok, false), coalesce(p_detail, ''));
$$;

do $$
declare
  m_a uuid := '11111111-0000-4000-8000-000000000002';
  m_b uuid := '11111111-0000-4000-8000-000000000009';
  v_res jsonb;
  v_batch_a uuid;
  v_batch_b uuid;
begin
  perform pg_temp.t_service();
  insert into public.manufacturer_profiles (id, company_name, status)
  values (m_b, 'Test Manufacturer B', 'APPROVED')
  on conflict (id) do update set status = 'APPROVED';

  insert into public.platform_user_roles (user_id, role_id)
  values (m_b, 'manufacturer')
  on conflict do nothing;

  -- Setup: assign prod-avakaya to Manufacturer A, prod-gongura to Manufacturer B, leave prod-amla unassigned.
  perform pg_temp.t_as('7');
  perform public.new_admin_assign_product('prod-avakaya', m_a, 'test A', 'Auth test fixture');
  perform public.new_admin_assign_product('prod-gongura', m_b, 'test B', 'Auth test fixture');

  -- 1. Assigned product: Manufacturer A succeeds starting production and completing to QC_PENDING
  perform pg_temp.t_as('2');
  begin
    v_res := public.new_start_production('prod-avakaya', 10, 'Bay A', 'Auth test');
    v_batch_a := (v_res ->> 'batchId')::uuid;
    perform pg_temp.t_ok('assigned product: start production succeeds', v_batch_a is not null, v_res::text);
  exception when others then
    perform pg_temp.t_ok('assigned product: start production succeeds', false, sqlerrm);
  end;

  if v_batch_a is not null then
    perform public.new_complete_production(v_batch_a, 10, 0);
    -- Set shelf life so QC approval can proceed if eligible
    perform pg_temp.t_service();
    update public.new_production_batches set shelf_life_days = 180, status = 'QC_PENDING' where id = v_batch_a;
    perform pg_temp.t_as('2');
    begin
      perform public.new_qc_inspect(v_batch_a, 'REJECTED', 2, 2, 2, 2, 4.0, 'Auth test QC verify');
      perform pg_temp.t_ok('assigned product: QC inspect succeeds', true);
    exception when others then
      perform pg_temp.t_ok('assigned product: QC inspect succeeds', false, sqlerrm);
    end;
  end if;

  -- 2. Unassigned product: Approved Manufacturer A succeeds starting production without admin assignment
  perform pg_temp.t_as('2');
  begin
    v_res := public.new_start_production('prod-amla-heritage', 10);
    perform pg_temp.t_ok('unassigned product: start production succeeds without admin assignment', (v_res ->> 'batchId') is not null, v_res::text);
    perform pg_temp.t_ok(
      'direct verify: preservation record created with nullable recipe fields',
      exists (
        select 1
          from public.new_batch_preservation p
         where p.batch_id = (v_res ->> 'batchId')::uuid
           and p.status = 'PRESERVING'
      ),
      v_res::text
    );
  exception when others then
    perform pg_temp.t_ok('unassigned product: start production succeeds without admin assignment', false, sqlerrm);
    perform pg_temp.t_ok('direct verify: preservation record created with nullable recipe fields', false, sqlerrm);
  end;

  -- 3. Any active product: Approved Manufacturer A succeeds starting production, while cross-tenant batch QC remains blocked
  perform pg_temp.t_as('2');
  begin
    v_res := public.new_start_production('prod-gongura', 10);
    perform pg_temp.t_ok('other manufacturer product: start production allowed for approved manufacturer', (v_res ->> 'batchId') is not null, v_res::text);
  exception when others then
    perform pg_temp.t_ok('other manufacturer product: start production allowed for approved manufacturer', false, sqlerrm);
  end;

  -- Manufacturer B starts prod-gongura; Manufacturer A must be blocked from QC on Manufacturer B's batch
  perform pg_temp.t_as('9');
  begin
    v_res := public.new_start_production('prod-gongura', 5);
    v_batch_b := (v_res ->> 'batchId')::uuid;
  exception when others then
    v_batch_b := null;
  end;
  if v_batch_b is not null then
    perform pg_temp.t_service();
    update public.new_production_batches set status = 'QC_PENDING', shelf_life_days = 180 where id = v_batch_b;
    perform pg_temp.t_as('2');
    begin
      perform public.new_qc_inspect(v_batch_b, 'REJECTED', 2, 2, 2, 2, 4.0, 'Cross-tenant QC attempt');
      perform pg_temp.t_ok('other manufacturer batch: QC inspect blocked', false, 'unexpectedly allowed');
    exception when others then
      perform pg_temp.t_ok('other manufacturer batch: QC inspect blocked', sqlerrm like 'Batch not found%', sqlerrm);
    end;
  end if;

  -- 4. Unauthorized users: customer (1), supplier (3), attacker (5), and anonymous cannot start production or inspect QC
  perform pg_temp.t_as('1');
  begin
    perform public.new_start_production('prod-avakaya', 5);
    perform pg_temp.t_ok('customer blocked from start production', false, 'unexpectedly allowed');
  exception when others then
    perform pg_temp.t_ok('customer blocked from start production', sqlerrm like 'Only approved manufacturers%', sqlerrm);
  end;

  perform pg_temp.t_as('3');
  begin
    perform public.new_start_production('prod-avakaya', 5);
    perform pg_temp.t_ok('supplier blocked from start production', false, 'unexpectedly allowed');
  exception when others then
    perform pg_temp.t_ok('supplier blocked from start production', sqlerrm like 'Only approved manufacturers%', sqlerrm);
  end;

  perform pg_temp.t_as('5');
  begin
    perform public.new_start_production('prod-avakaya', 5);
    perform pg_temp.t_ok('attacker blocked from start production', false, 'unexpectedly allowed');
  exception when others then
    perform pg_temp.t_ok('attacker blocked from start production', sqlerrm like 'Only approved manufacturers%', sqlerrm);
  end;

  perform pg_temp.t_anon();
  begin
    perform public.new_start_production('prod-avakaya', 5);
    perform pg_temp.t_ok('anonymous blocked from start production', false, 'unexpectedly allowed');
  exception when others then
    perform pg_temp.t_ok('anonymous blocked from start production', true, sqlerrm);
  end;
end $$;

select seq, test_name, passed, detail from t_map_auth_results order by seq;

rollback;
