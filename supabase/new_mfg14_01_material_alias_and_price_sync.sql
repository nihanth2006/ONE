-- new_mfg14_01: (1) received supplier materials resolve to the ingredient-master key recipes use; (2) catalogue price always equals the default-size price.
-- Found by end-to-end testing: a PO receipt created lots keyed by the supplier's spelling ("gongura", "lemons"), so recipes (exact key match) never saw procured stock.
-- And 16 of 56 customer_products had price <> default size price, so Explore showed one price while the product page and checkout used another.

create table if not exists public.new_ingredient_aliases (
  alias text primary key check (alias = lower(btrim(alias)) and length(alias) >= 2),
  material_key text not null references public.new_ingredient_master(material_key),
  created_at timestamptz not null default now()
);
alter table public.new_ingredient_aliases enable row level security;
drop policy if exists new_ingredient_aliases_read on public.new_ingredient_aliases;
create policy new_ingredient_aliases_read on public.new_ingredient_aliases for select to authenticated using (true);
revoke all on public.new_ingredient_aliases from public, anon;
grant select on public.new_ingredient_aliases to authenticated;
grant select, insert, update, delete on public.new_ingredient_aliases to service_role;

-- Only unambiguous synonyms. Deliberately NOT mapped: "mango" (raw vs ripe vs mango ginger), generic "oil", "chilli".
insert into public.new_ingredient_aliases (alias, material_key) values
  ('gongura', 'gongura leaves (red-stem)'),
  ('gongura leaves', 'gongura leaves (red-stem)'),
  ('gongura leaf', 'gongura leaves (red-stem)'),
  ('salt', 'salt (iodised/non-iodised, food grade)'),
  ('garlic', 'garlic cloves')
on conflict (alias) do nothing;

-- exact master key/name -> alias -> plural->singular exact -> the supplier's own (normalised) name. Never guesses.
create or replace function public.new_material_key_resolve(p_name text)
returns text language plpgsql stable security definer set search_path = '' as $$
declare v_k text := lower(btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'))); v_m text; v_s text;
begin
  if v_k = '' then return v_k; end if;
  select material_key into v_m from public.new_ingredient_master where material_key = v_k or lower(material_name) = v_k limit 1;
  if v_m is not null then return v_m; end if;
  select material_key into v_m from public.new_ingredient_aliases where alias = v_k;
  if v_m is not null then return v_m; end if;
  if v_k ~ '[^s]s$' then
    v_s := regexp_replace(v_k, 's$', '');
    select material_key into v_m from public.new_ingredient_master where material_key = v_s or lower(material_name) = v_s limit 1;
    if v_m is not null then return v_m; end if;
    select material_key into v_m from public.new_ingredient_aliases where alias = v_s;
    if v_m is not null then return v_m; end if;
  end if;
  return v_k;
end $$;
revoke all on function public.new_material_key_resolve(text) from public, anon, authenticated;

do $$
declare d text; n int;
begin
  select pg_get_functiondef(p.oid) into d from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'public' and p.proname = 'new_receive_material';
  n := (length(d) - length(replace(d, 'lower(btrim(p.material_name))', ''))) / length('lower(btrim(p.material_name))');
  if n <> 1 then raise exception 'expected exactly one material key expression in new_receive_material, found %', n; end if;
  execute replace(d, 'lower(btrim(p.material_name))', 'public.new_material_key_resolve(p.material_name)');
end $$;

-- Catalogue price must equal the price of the default size (what the product page shows and checkout charges).
create or replace function public.new_product_price_sync()
returns trigger language plpgsql set search_path = '' as $$
declare v numeric;
begin
  select (s ->> 'price')::numeric into v from jsonb_array_elements(coalesce(new.sizes, '[]'::jsonb)) s where s ->> 'label' = new.weight_label limit 1;
  if v is not null and v > 0 then new.price := round(v)::integer; end if;
  return new;
end $$;
drop trigger if exists new_product_price_sync on public.customer_products;
create trigger new_product_price_sync before insert or update of price, sizes, weight_label on public.customer_products
  for each row execute function public.new_product_price_sync();
-- Bring the 16 drifted rows in line with the size price customers are actually charged.
update public.customer_products set sizes = sizes
 where price::numeric is distinct from (select (s ->> 'price')::numeric from jsonb_array_elements(sizes) s where s ->> 'label' = weight_label limit 1);
