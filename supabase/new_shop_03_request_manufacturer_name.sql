-- Shop Owner role · migration 03: show the manufacturer's name on every request (shop owners cannot read manufacturer profiles directly).
-- The name is copied onto the request row by a trigger, so submit/review functions did not need to change.
alter table public.new_shop_requests add column if not exists manufacturer_name text;

create or replace function public.new_shop_request_fill_manufacturer_name() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.manufacturer_name is null then
    select i.company_name into new.manufacturer_name from public.new_mfg_manufacturer_info_i(new.manufacturer_user_id) i limit 1;
  end if;
  return new;
end $$;
revoke all on function public.new_shop_request_fill_manufacturer_name() from public, anon, authenticated;

drop trigger if exists new_shop_request_fill_mfg_name_trg on public.new_shop_requests;
create trigger new_shop_request_fill_mfg_name_trg before insert on public.new_shop_requests
  for each row execute function public.new_shop_request_fill_manufacturer_name();

update public.new_shop_requests r set manufacturer_name = (select i.company_name from public.new_mfg_manufacturer_info_i(r.manufacturer_user_id) i limit 1)
 where r.manufacturer_name is null;
