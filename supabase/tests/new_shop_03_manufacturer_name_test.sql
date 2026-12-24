-- Shop Owner role · migration 03 check: the request row carries the manufacturer's name (rolled back; result is returned in the error text).
create function pg_temp.act(u uuid) returns void language plpgsql as $f$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', u::text, true);
  set local role authenticated;
end $f$;
do $$
declare mfg uuid := '179865f4-0840-435f-bba2-12f9e72fa51a'; sa uuid := '53e4598d-5f0d-47a2-a236-907439df54b3'; fsid uuid := 'bd94d2aa-3f28-4c16-82bf-7af96391d2c6';
  v jsonb; lid uuid; nm text; own text;
begin
  perform pg_temp.act(sa);
  perform public.new_shop_save_profile('Sri Lakshmi Stores', 'S-101', 'Test Owner A', '9876500001', '12 Main Road', 'Hyderabad', '500001', 'KIRANA');
  reset role;
  perform pg_temp.act(mfg);
  v := public.new_mfg_outlet_list_stock(fsid, 5, 200, '', null);
  reset role; lid := (v ->> 'listingId')::uuid;
  perform pg_temp.act(sa);
  v := public.new_shop_submit_request(jsonb_build_array(jsonb_build_object('listingId', lid, 'packetGrams', 500, 'packets', 2)), null, '', 'k1');
  select manufacturer_name into nm from public.new_shop_requests where id = (v ->> 'requestId')::uuid;
  reset role;
  select company_name into own from public.manufacturer_profiles where id = mfg;
  raise exception E'RESULT\n% request.manufacturer_name=[%] manufacturer_profiles.company_name=[%]', case when nm is not null and nm = own then 'pass' else 'FAIL' end, nm, own;
end $$;
