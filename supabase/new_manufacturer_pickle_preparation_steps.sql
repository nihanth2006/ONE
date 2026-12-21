-- PicklePro Intelligence · Dynamic Pickle Preparation Library (All 56 Pickles · 224 Steps)
-- STATUS: PROPOSED — Apply in Supabase SQL Editor (DDL cannot be run via PostgREST anon/service_role from app container).
-- Additive only: does NOT drop, truncate, or modify any existing customer, supplier, recipe, batch, or ingredient table.
-- SECURITY: Informational steps only; NEVER replaces approved recipe versions, ingredient quantities, maturation, or shelf life.

create table if not exists public.new_manufacturer_pickle_preparation_steps (
  id uuid primary key default gen_random_uuid(),
  product_id text not null references public.customer_products(id) on delete restrict,
  product_name text not null check (length(btrim(product_name)) > 0),
  step_number smallint not null check (step_number between 1 and 4),
  step_description text not null check (length(btrim(step_description)) > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint new_mfg_prep_steps_unique_product_step unique (product_id, step_number)
);

create index if not exists new_mfg_prep_steps_product_idx
  on public.new_manufacturer_pickle_preparation_steps (product_id, step_number);

create or replace function public.new_mfg_prep_steps_touch_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end; $$;
revoke all on function public.new_mfg_prep_steps_touch_updated_at() from public, anon, authenticated;

drop trigger if exists new_mfg_prep_steps_updated_at_trg on public.new_manufacturer_pickle_preparation_steps;
create trigger new_mfg_prep_steps_updated_at_trg
  before update on public.new_manufacturer_pickle_preparation_steps
  for each row execute function public.new_mfg_prep_steps_touch_updated_at();

-- Row Level Security: only approved manufacturers and admins can read; only admins/service_role can modify.
alter table public.new_manufacturer_pickle_preparation_steps enable row level security;

drop policy if exists new_mfg_prep_steps_read on public.new_manufacturer_pickle_preparation_steps;
create policy new_mfg_prep_steps_read
  on public.new_manufacturer_pickle_preparation_steps
  for select to authenticated
  using (
    (select public.is_admin())
    or coalesce((select a.approved from public.new_mfg_manufacturer_info((select auth.uid())) a), false)
  );

drop policy if exists new_mfg_prep_steps_admin_insert on public.new_manufacturer_pickle_preparation_steps;
create policy new_mfg_prep_steps_admin_insert
  on public.new_manufacturer_pickle_preparation_steps
  for insert to authenticated
  with check ((select public.is_admin()));

drop policy if exists new_mfg_prep_steps_admin_update on public.new_manufacturer_pickle_preparation_steps;
create policy new_mfg_prep_steps_admin_update
  on public.new_manufacturer_pickle_preparation_steps
  for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

drop policy if exists new_mfg_prep_steps_admin_delete on public.new_manufacturer_pickle_preparation_steps;
create policy new_mfg_prep_steps_admin_delete
  on public.new_manufacturer_pickle_preparation_steps
  for delete to authenticated
  using ((select public.is_admin()));

revoke all on table public.new_manufacturer_pickle_preparation_steps from public, anon;
grant select, insert, update, delete on table public.new_manufacturer_pickle_preparation_steps to authenticated;
grant all on table public.new_manufacturer_pickle_preparation_steps to service_role;

-- Authoritative seed: exactly 56 products × 4 preparation steps = 224 records (exact verbatim text).
insert into public.new_manufacturer_pickle_preparation_steps (product_id, product_name, step_number, step_description)
values
  ('prod-amla', 'Amla Heritage Pickle', 1, 'Wash fresh amla thoroughly and dry completely.'),
  ('prod-amla', 'Amla Heritage Pickle', 2, 'Steam until slightly tender and separate into segments.'),
  ('prod-amla', 'Amla Heritage Pickle', 3, 'Mix with mustard powder, chilli powder, turmeric, fenugreek and salt. Add sesame oil tempering.'),
  ('prod-amla', 'Amla Heritage Pickle', 4, 'Mix well, cool and transfer into clean jars.'),
  ('prod-avakaya', 'Andhra Avakaya', 1, 'Wash raw mangoes and dry completely.'),
  ('prod-avakaya', 'Andhra Avakaya', 2, 'Cut mangoes into medium-sized pieces.'),
  ('prod-avakaya', 'Andhra Avakaya', 3, 'Mix Guntur chilli powder, mustard powder, fenugreek, turmeric, salt and sesame oil.'),
  ('prod-avakaya', 'Andhra Avakaya', 4, 'Coat mango pieces thoroughly with the spice mixture and transfer into clean jars.'),
  ('prod-tomato', 'Andhra Tomato Pickle', 1, 'Wash ripe tomatoes and chop into small pieces.'),
  ('prod-tomato', 'Andhra Tomato Pickle', 2, 'Cook tomatoes until excess moisture evaporates.'),
  ('prod-tomato', 'Andhra Tomato Pickle', 3, 'Add tamarind, garlic, chilli powder, mustard and sesame oil tempering.'),
  ('prod-tomato', 'Andhra Tomato Pickle', 4, 'Cook until thick, cool and pack into clean jars.'),
  ('prod-beetroot', 'Beetroot Pickle', 1, 'Wash, peel and cut beetroot into small cubes.'),
  ('prod-beetroot', 'Beetroot Pickle', 2, 'Cook beetroot until slightly tender.'),
  ('prod-beetroot', 'Beetroot Pickle', 3, 'Add black pepper, chilli powder, mustard, turmeric and salt.'),
  ('prod-beetroot', 'Beetroot Pickle', 4, 'Mix with sesame oil seasoning, cool and pack.'),
  ('prod-boneless-chicken', 'Boneless Chicken Pickle', 1, 'Clean boneless chicken and cut into bite-sized pieces.'),
  ('prod-boneless-chicken', 'Boneless Chicken Pickle', 2, 'Cook chicken thoroughly with turmeric, salt and ginger-garlic paste.'),
  ('prod-boneless-chicken', 'Boneless Chicken Pickle', 3, 'Add chilli powder, spices, tamarind and heated oil.'),
  ('prod-boneless-chicken', 'Boneless Chicken Pickle', 4, 'Mix thoroughly, cool rapidly and pack hygienically. Refrigerate.'),
  ('prod-carrot', 'Carrot Pickle', 1, 'Wash, peel and cut carrots into small pieces.'),
  ('prod-carrot', 'Carrot Pickle', 2, 'Drain and dry the carrot pieces thoroughly.'),
  ('prod-carrot', 'Carrot Pickle', 3, 'Prepare mustard, chilli powder, turmeric and salt seasoning.'),
  ('prod-carrot', 'Carrot Pickle', 4, 'Mix carrots with sesame oil tempering, cool and pack.'),
  ('prod-cauliflower', 'Cauliflower Pickle', 1, 'Wash cauliflower and separate into small florets.'),
  ('prod-cauliflower', 'Cauliflower Pickle', 2, 'Blanch florets briefly and drain completely.'),
  ('prod-cauliflower', 'Cauliflower Pickle', 3, 'Add mustard powder, chilli powder, turmeric, fenugreek and salt.'),
  ('prod-cauliflower', 'Cauliflower Pickle', 4, 'Mix with sesame oil seasoning, cool and pack.'),
  ('prod-chicken', 'Chicken Pickle', 1, 'Clean country chicken and cut into small pieces.'),
  ('prod-chicken', 'Chicken Pickle', 2, 'Cook chicken thoroughly with turmeric, salt and ginger-garlic paste.'),
  ('prod-chicken', 'Chicken Pickle', 3, 'Prepare spicy masala using chilli, garlic, tamarind and sesame oil.'),
  ('prod-chicken', 'Chicken Pickle', 4, 'Combine chicken with masala, cool rapidly and refrigerate after hygienic packing.'),
  ('prod-citron', 'Citron Pickle', 1, 'Wash citron thoroughly and dry completely.'),
  ('prod-citron', 'Citron Pickle', 2, 'Cut citron into small pieces and remove unwanted seeds.'),
  ('prod-citron', 'Citron Pickle', 3, 'Add salt, turmeric, mustard powder and chilli powder.'),
  ('prod-citron', 'Citron Pickle', 4, 'Mix with sesame oil tempering and transfer into clean jars.'),
  ('prod-lemon', 'Classic Lemon Pickle', 1, 'Wash fresh lemons and dry completely.'),
  ('prod-lemon', 'Classic Lemon Pickle', 2, 'Cut lemons into small wedges.'),
  ('prod-lemon', 'Classic Lemon Pickle', 3, 'Mix with salt, turmeric, chilli powder and fenugreek powder.'),
  ('prod-lemon', 'Classic Lemon Pickle', 4, 'Add mustard tempering, mix well and transfer into clean jars.'),
  ('prod-coriander', 'Coriander Pickle', 1, 'Wash fresh coriander leaves and drain excess water.'),
  ('prod-coriander', 'Coriander Pickle', 2, 'Grind coriander with green chillies, garlic and tamarind.'),
  ('prod-coriander', 'Coriander Pickle', 3, 'Add salt and prepare mustard tempering in sesame oil.'),
  ('prod-coriander', 'Coriander Pickle', 4, 'Mix everything thoroughly, cool and pack in clean containers.'),
  ('prod-cucumber', 'Cucumber Pickle', 1, 'Wash fresh cucumbers and cut into uniform pieces.'),
  ('prod-cucumber', 'Cucumber Pickle', 2, 'Drain excess moisture from the cucumber pieces.'),
  ('prod-cucumber', 'Cucumber Pickle', 3, 'Prepare seasoning using dill, mustard, salt and vinegar.'),
  ('prod-cucumber', 'Cucumber Pickle', 4, 'Mix thoroughly and pack in clean jars. Refrigerate.'),
  ('prod-curd-chilli', 'Curd Chilli Pickle', 1, 'Wash fresh green chillies and dry completely.'),
  ('prod-curd-chilli', 'Curd Chilli Pickle', 2, 'Slit the chillies lengthwise.'),
  ('prod-curd-chilli', 'Curd Chilli Pickle', 3, 'Coat with sour curd, turmeric and salt mixture.'),
  ('prod-curd-chilli', 'Curd Chilli Pickle', 4, 'Dry under controlled hygienic conditions, prepare the seasoning and pack.'),
  ('prod-curry-leaves', 'Curry Leaves Pickle', 1, 'Wash fresh curry leaves and dry thoroughly.'),
  ('prod-curry-leaves', 'Curry Leaves Pickle', 2, 'Lightly roast curry leaves with dried chillies.'),
  ('prod-curry-leaves', 'Curry Leaves Pickle', 3, 'Grind with tamarind, garlic and salt.'),
  ('prod-curry-leaves', 'Curry Leaves Pickle', 4, 'Add sesame oil tempering, cool and pack.'),
  ('prod-cut-mango', 'Cut Mango Pickle', 1, 'Wash raw mangoes and dry completely.'),
  ('prod-cut-mango', 'Cut Mango Pickle', 2, 'Cut mangoes into medium-sized pieces.'),
  ('prod-cut-mango', 'Cut Mango Pickle', 3, 'Mix chilli powder, mustard powder, fenugreek, turmeric and salt.'),
  ('prod-cut-mango', 'Cut Mango Pickle', 4, 'Add sesame oil, coat mango pieces thoroughly and transfer into clean jars.'),
  ('prod-dosakaya', 'Dosakaya Pickle', 1, 'Wash yellow cucumber and remove seeds if necessary.'),
  ('prod-dosakaya', 'Dosakaya Pickle', 2, 'Cut cucumber into small cubes.'),
  ('prod-dosakaya', 'Dosakaya Pickle', 3, 'Mix mustard powder, chilli powder, turmeric and salt.'),
  ('prod-dosakaya', 'Dosakaya Pickle', 4, 'Add sesame oil tempering, mix well and pack hygienically.'),
  ('prod-drumstick', 'Drumstick Pickle', 1, 'Wash tender drumstick pods and cut into small sections.'),
  ('prod-drumstick', 'Drumstick Pickle', 2, 'Steam or blanch until slightly tender.'),
  ('prod-drumstick', 'Drumstick Pickle', 3, 'Prepare masala using chilli, mustard, fenugreek, tamarind and salt.'),
  ('prod-drumstick', 'Drumstick Pickle', 4, 'Combine with sesame oil seasoning, cool and pack.'),
  ('prod-fish', 'Fish Pickle', 1, 'Clean fresh boneless fish and cut into small pieces.'),
  ('prod-fish', 'Fish Pickle', 2, 'Cook fish thoroughly with turmeric and salt.'),
  ('prod-fish', 'Fish Pickle', 3, 'Prepare spicy masala using chilli powder, garlic, tamarind and sesame oil.'),
  ('prod-fish', 'Fish Pickle', 4, 'Combine fish with masala, cool rapidly and refrigerate after hygienic packing.'),
  ('prod-garlic-mango', 'Garlic Mango Pickle', 1, 'Wash raw mangoes and dry completely.'),
  ('prod-garlic-mango', 'Garlic Mango Pickle', 2, 'Cut mangoes into pieces and peel fresh garlic cloves.'),
  ('prod-garlic-mango', 'Garlic Mango Pickle', 3, 'Mix mustard powder, chilli powder, fenugreek, turmeric and salt.'),
  ('prod-garlic-mango', 'Garlic Mango Pickle', 4, 'Combine mango and garlic with sesame oil seasoning and pack.'),
  ('prod-garlic', 'Garlic Pickle', 1, 'Peel fresh garlic cloves and clean thoroughly.'),
  ('prod-garlic', 'Garlic Pickle', 2, 'Prepare chilli powder, mustard powder, tamarind and salt mixture.'),
  ('prod-garlic', 'Garlic Pickle', 3, 'Heat sesame oil and add mustard seeds and garlic.'),
  ('prod-garlic', 'Garlic Pickle', 4, 'Add prepared spices, cook until the desired texture is reached, cool and pack.'),
  ('prod-ginger', 'Ginger Pickle', 1, 'Wash and peel fresh ginger roots.'),
  ('prod-ginger', 'Ginger Pickle', 2, 'Chop or grate ginger into small pieces.'),
  ('prod-ginger', 'Ginger Pickle', 3, 'Prepare tamarind pulp with chilli powder, turmeric and salt.'),
  ('prod-ginger', 'Ginger Pickle', 4, 'Cook ginger with the mixture and sesame oil seasoning, then cool and pack.'),
  ('prod-gongura-chicken', 'Gongura Chicken Pickle', 1, 'Wash gongura leaves and clean chicken pieces.'),
  ('prod-gongura-chicken', 'Gongura Chicken Pickle', 2, 'Cook gongura leaves into a paste and cook chicken thoroughly.'),
  ('prod-gongura-chicken', 'Gongura Chicken Pickle', 3, 'Prepare spicy masala with garlic, chilli powder and sesame oil.'),
  ('prod-gongura-chicken', 'Gongura Chicken Pickle', 4, 'Combine chicken and gongura masala, cool rapidly and refrigerate after packing.'),
  ('prod-gongura-garlic', 'Gongura Garlic Pickle', 1, 'Wash gongura leaves and peel fresh garlic.'),
  ('prod-gongura-garlic', 'Gongura Garlic Pickle', 2, 'Cook gongura leaves until soft and grind into a paste.'),
  ('prod-gongura-garlic', 'Gongura Garlic Pickle', 3, 'Heat sesame oil and sauté garlic with chilli powder and spices.'),
  ('prod-gongura-garlic', 'Gongura Garlic Pickle', 4, 'Add gongura paste, cook until thick, cool and pack.'),
  ('prod-gongura-mango', 'Gongura Mango Pickle', 1, 'Wash gongura leaves and raw mangoes thoroughly.'),
  ('prod-gongura-mango', 'Gongura Mango Pickle', 2, 'Cook gongura leaves and cut mangoes into small pieces.'),
  ('prod-gongura-mango', 'Gongura Mango Pickle', 3, 'Prepare masala using chilli, mustard, fenugreek and salt.'),
  ('prod-gongura-mango', 'Gongura Mango Pickle', 4, 'Combine mango and gongura with sesame oil seasoning, cool and pack.'),
  ('prod-gongura', 'Gongura Pickle', 1, 'Wash fresh gongura leaves and remove tough stems.'),
  ('prod-gongura', 'Gongura Pickle', 2, 'Cook leaves until soft and grind into a coarse paste.'),
  ('prod-gongura', 'Gongura Pickle', 3, 'Prepare tempering with sesame oil, mustard, garlic and dried chillies.'),
  ('prod-gongura', 'Gongura Pickle', 4, 'Mix tempering with gongura paste, cook until thick, cool and pack.'),
  ('prod-gongura-prawn', 'Gongura Prawn Pickle', 1, 'Clean and devein fresh prawns thoroughly.'),
  ('prod-gongura-prawn', 'Gongura Prawn Pickle', 2, 'Cook prawns completely with turmeric and salt.'),
  ('prod-gongura-prawn', 'Gongura Prawn Pickle', 3, 'Prepare gongura paste with chilli, garlic, tamarind and sesame oil.'),
  ('prod-gongura-prawn', 'Gongura Prawn Pickle', 4, 'Combine prawns with gongura masala, cool rapidly and refrigerate after packing.'),
  ('prod-gooseberry', 'Gooseberry Pickle', 1, 'Wash fresh gooseberries thoroughly.'),
  ('prod-gooseberry', 'Gooseberry Pickle', 2, 'Steam or blanch until slightly tender.'),
  ('prod-gooseberry', 'Gooseberry Pickle', 3, 'Prepare seasoning using salt, turmeric, chilli powder and mustard.'),
  ('prod-gooseberry', 'Gooseberry Pickle', 4, 'Add sesame oil tempering, mix well, cool and pack.'),
  ('prod-chilli', 'Green Chilli Pickle', 1, 'Wash fresh Guntur green chillies and dry completely.'),
  ('prod-chilli', 'Green Chilli Pickle', 2, 'Slit the chillies lengthwise.'),
  ('prod-chilli', 'Green Chilli Pickle', 3, 'Prepare lemon juice, mustard powder, chilli seasoning and salt mixture.'),
  ('prod-chilli', 'Green Chilli Pickle', 4, 'Combine with sesame oil tempering, cool and pack.'),
  ('prod-green-mango-thokku', 'Green Mango Thokku', 1, 'Wash raw mangoes and peel if required.'),
  ('prod-green-mango-thokku', 'Green Mango Thokku', 2, 'Grate mangoes into fine shreds.'),
  ('prod-green-mango-thokku', 'Green Mango Thokku', 3, 'Add jaggery, chilli powder, turmeric, mustard and salt.'),
  ('prod-green-mango-thokku', 'Green Mango Thokku', 4, 'Cook with sesame oil until thick, cool and pack.'),
  ('prod-indian-olive', 'Indian Olive Pickle', 1, 'Wash fresh Indian olives and dry thoroughly.'),
  ('prod-indian-olive', 'Indian Olive Pickle', 2, 'Cut or score the olives to help seasoning penetrate.'),
  ('prod-indian-olive', 'Indian Olive Pickle', 3, 'Prepare mustard powder, chilli powder, turmeric and salt.'),
  ('prod-indian-olive', 'Indian Olive Pickle', 4, 'Mix with sesame oil seasoning, transfer into clean jars and cure under controlled conditions.'),
  ('prod-jackfruit', 'Jackfruit Pickle', 1, 'Select tender raw jackfruit and remove the outer skin.'),
  ('prod-jackfruit', 'Jackfruit Pickle', 2, 'Cut jackfruit into small cubes and blanch briefly.'),
  ('prod-jackfruit', 'Jackfruit Pickle', 3, 'Prepare masala using mustard, chilli powder, turmeric and tamarind.'),
  ('prod-jackfruit', 'Jackfruit Pickle', 4, 'Combine jackfruit with sesame oil seasoning, cool and pack.'),
  ('prod-kakarakaya', 'Kakarakaya Pickle', 1, 'Wash bitter gourds and cut into thin slices.'),
  ('prod-kakarakaya', 'Kakarakaya Pickle', 2, 'Salt the slices briefly and drain excess moisture.'),
  ('prod-kakarakaya', 'Kakarakaya Pickle', 3, 'Prepare tamarind pulp with chilli powder, mustard and turmeric.'),
  ('prod-kakarakaya', 'Kakarakaya Pickle', 4, 'Cook bitter gourd with the masala and sesame oil, cool and pack.'),
  ('prod-lime', 'Lime Pickle', 1, 'Wash fresh limes and dry completely.'),
  ('prod-lime', 'Lime Pickle', 2, 'Cut limes into small wedges.'),
  ('prod-lime', 'Lime Pickle', 3, 'Mix with salt, turmeric, chilli powder and fenugreek.'),
  ('prod-lime', 'Lime Pickle', 4, 'Add sesame oil tempering, mix well and transfer into clean jars.'),
  ('prod-magaya', 'Magaya Pickle', 1, 'Wash raw mangoes and peel if required.'),
  ('prod-magaya', 'Magaya Pickle', 2, 'Cut mangoes into thin strips or shavings.'),
  ('prod-magaya', 'Magaya Pickle', 3, 'Salt and dry the mango pieces under controlled hygienic conditions.'),
  ('prod-magaya', 'Magaya Pickle', 4, 'Mix with chilli, mustard, fenugreek and sesame oil seasoning, then pack.'),
  ('prod-mango-ginger', 'Mango Ginger Pickle', 1, 'Wash raw mangoes and fresh mango ginger thoroughly.'),
  ('prod-mango-ginger', 'Mango Ginger Pickle', 2, 'Cut mangoes into small pieces and slice mango ginger.'),
  ('prod-mango-ginger', 'Mango Ginger Pickle', 3, 'Prepare mustard, chilli, turmeric, fenugreek and salt seasoning.'),
  ('prod-mango-ginger', 'Mango Ginger Pickle', 4, 'Combine both ingredients with sesame oil tempering, cool and pack.'),
  ('prod-mango-thokku', 'Mango Thokku', 1, 'Wash fresh raw mangoes and peel if desired.'),
  ('prod-mango-thokku', 'Mango Thokku', 2, 'Grate mangoes into fine shreds.'),
  ('prod-mango-thokku', 'Mango Thokku', 3, 'Prepare chilli powder, mustard, fenugreek, turmeric and salt.'),
  ('prod-mango-thokku', 'Mango Thokku', 4, 'Cook grated mango with cold-pressed oil and spices until thick, cool and pack.'),
  ('prod-mint', 'Mint Pickle', 1, 'Wash fresh mint leaves and coriander thoroughly.'),
  ('prod-mint', 'Mint Pickle', 2, 'Grind mint with green chillies, tamarind and garlic.'),
  ('prod-mint', 'Mint Pickle', 3, 'Add salt and prepare mustard tempering in sesame oil.'),
  ('prod-mint', 'Mint Pickle', 4, 'Combine everything, cool and pack in refrigerated containers.'),
  ('prod-mixed-fruit', 'Mixed Fruit Pickle', 1, 'Select fresh fruits, wash thoroughly and cut into uniform pieces.'),
  ('prod-mixed-fruit', 'Mixed Fruit Pickle', 2, 'Prepare jaggery syrup with selected spices and salt.'),
  ('prod-mixed-fruit', 'Mixed Fruit Pickle', 3, 'Cook fruit pieces gently in the syrup until they absorb the flavours.'),
  ('prod-mixed-fruit', 'Mixed Fruit Pickle', 4, 'Cool and transfer into clean food-grade containers.'),
  ('prod-mixed-veg', 'Mixed Vegetable Pickle', 1, 'Wash carrots, cauliflower, peas and turnips thoroughly.'),
  ('prod-mixed-veg', 'Mixed Vegetable Pickle', 2, 'Cut vegetables into uniform pieces and blanch where appropriate.'),
  ('prod-mixed-veg', 'Mixed Vegetable Pickle', 3, 'Prepare mustard, chilli powder, turmeric, fenugreek and salt seasoning.'),
  ('prod-mixed-veg', 'Mixed Vegetable Pickle', 4, 'Combine vegetables with sesame oil tempering, cool and pack.'),
  ('prod-mutton', 'Mutton Pickle', 1, 'Clean fresh mutton and cut into small pieces.'),
  ('prod-mutton', 'Mutton Pickle', 2, 'Cook mutton thoroughly with turmeric, salt and ginger-garlic paste.'),
  ('prod-mutton', 'Mutton Pickle', 3, 'Prepare spicy masala using chilli powder, garlic, tamarind and sesame oil.'),
  ('prod-mutton', 'Mutton Pickle', 4, 'Combine mutton with masala, cool rapidly and refrigerate after hygienic packing.'),
  ('prod-nalla-karam', 'Nalla Karam Pickle', 1, 'Clean black gram, dried red chillies and selected spices.'),
  ('prod-nalla-karam', 'Nalla Karam Pickle', 2, 'Dry-roast lentils and chillies separately until aromatic.'),
  ('prod-nalla-karam', 'Nalla Karam Pickle', 3, 'Grind with salt, garlic and selected spices.'),
  ('prod-nalla-karam', 'Nalla Karam Pickle', 4, 'Add suitable oil seasoning, cool and pack in airtight containers.'),
  ('prod-onion', 'Onion Pickle', 1, 'Peel small shallots and clean thoroughly.'),
  ('prod-onion', 'Onion Pickle', 2, 'Dry the shallots completely.'),
  ('prod-onion', 'Onion Pickle', 3, 'Prepare vinegar dressing with chilli, mustard, turmeric and salt.'),
  ('prod-onion', 'Onion Pickle', 4, 'Combine shallots with dressing and seasoning, then pack in clean jars.'),
  ('prod-orange-peel', 'Orange Peel Pickle', 1, 'Wash fresh oranges and remove the peel.'),
  ('prod-orange-peel', 'Orange Peel Pickle', 2, 'Cut orange peel into thin strips and blanch until tender.'),
  ('prod-orange-peel', 'Orange Peel Pickle', 3, 'Cook with tamarind, jaggery, chilli powder and selected spices.'),
  ('prod-orange-peel', 'Orange Peel Pickle', 4, 'Cool and pack in clean food-grade containers.'),
  ('prod-pandu-mirchi', 'Pandu Mirchi Pickle', 1, 'Wash ripe red chillies and remove stems.'),
  ('prod-pandu-mirchi', 'Pandu Mirchi Pickle', 2, 'Dry chillies completely and grind with tamarind and garlic.'),
  ('prod-pandu-mirchi', 'Pandu Mirchi Pickle', 3, 'Prepare mustard and fenugreek tempering in sesame oil.'),
  ('prod-pandu-mirchi', 'Pandu Mirchi Pickle', 4, 'Combine with chilli paste, cook until thick, cool and pack.'),
  ('prod-prawn', 'Prawn Pickle', 1, 'Clean and devein fresh prawns thoroughly.'),
  ('prod-prawn', 'Prawn Pickle', 2, 'Cook prawns completely with turmeric and salt.'),
  ('prod-prawn', 'Prawn Pickle', 3, 'Prepare spicy masala using pepper, garlic, chilli and tamarind.'),
  ('prod-prawn', 'Prawn Pickle', 4, 'Combine prawns with sesame oil masala, cool rapidly and refrigerate after packing.'),
  ('prod-pulihora-gongura', 'Pulihora Gongura Pickle', 1, 'Wash fresh gongura leaves and remove tough stems.'),
  ('prod-pulihora-gongura', 'Pulihora Gongura Pickle', 2, 'Cook gongura leaves until soft.'),
  ('prod-pulihora-gongura', 'Pulihora Gongura Pickle', 3, 'Prepare tamarind pulp with chilli powder, turmeric and traditional spices.'),
  ('prod-pulihora-gongura', 'Pulihora Gongura Pickle', 4, 'Combine gongura with tamarind and sesame oil tempering, cool and pack.'),
  ('prod-radish', 'Radish Pickle', 1, 'Wash fresh white radishes and peel if necessary.'),
  ('prod-radish', 'Radish Pickle', 2, 'Cut radishes into thin slices.'),
  ('prod-radish', 'Radish Pickle', 3, 'Prepare mustard, chilli powder, turmeric and salt seasoning.'),
  ('prod-radish', 'Radish Pickle', 4, 'Combine radish with sesame oil tempering, cool and pack.'),
  ('prod-red-chilli', 'Red Chilli Pickle', 1, 'Wash fresh ripe red chillies and remove damaged portions.'),
  ('prod-red-chilli', 'Red Chilli Pickle', 2, 'Dry chillies thoroughly and prepare them for seasoning.'),
  ('prod-red-chilli', 'Red Chilli Pickle', 3, 'Mix with mustard powder, fenugreek, turmeric and salt.'),
  ('prod-red-chilli', 'Red Chilli Pickle', 4, 'Add sesame oil tempering, mix well, cool and pack.'),
  ('prod-ripe-mango', 'Ripe Mango Pickle', 1, 'Select firm semi-ripe mangoes and wash thoroughly.'),
  ('prod-ripe-mango', 'Ripe Mango Pickle', 2, 'Cut mangoes into uniform pieces.'),
  ('prod-ripe-mango', 'Ripe Mango Pickle', 3, 'Prepare chilli powder, mustard, fenugreek, turmeric and sweet-spicy seasoning.'),
  ('prod-ripe-mango', 'Ripe Mango Pickle', 4, 'Combine mango pieces with sesame oil and spices, then pack into clean jars.'),
  ('prod-spicy-lemon', 'Spicy Lemon Pickle', 1, 'Wash fresh lemons and dry completely.'),
  ('prod-spicy-lemon', 'Spicy Lemon Pickle', 2, 'Cut lemons into small wedges.'),
  ('prod-spicy-lemon', 'Spicy Lemon Pickle', 3, 'Mix with salt, turmeric, extra Guntur chilli powder and fenugreek.'),
  ('prod-spicy-lemon', 'Spicy Lemon Pickle', 4, 'Add mustard and garlic tempering, mix well and transfer into clean jars.'),
  ('prod-stuffed-chilli', 'Stuffed Chilli Pickle', 1, 'Wash long green chillies and dry completely.'),
  ('prod-stuffed-chilli', 'Stuffed Chilli Pickle', 2, 'Make a lengthwise slit in each chilli.'),
  ('prod-stuffed-chilli', 'Stuffed Chilli Pickle', 3, 'Prepare stuffing using roasted mustard, fenugreek, fennel, turmeric and salt.'),
  ('prod-stuffed-chilli', 'Stuffed Chilli Pickle', 4, 'Fill chillies with the spice mixture and arrange in clean containers with the prepared oil seasoning.'),
  ('prod-sweet-lemon', 'Sweet Lemon Pickle', 1, 'Wash fresh lemons and dry thoroughly.'),
  ('prod-sweet-lemon', 'Sweet Lemon Pickle', 2, 'Cut lemons into small wedges and remove unwanted seeds.'),
  ('prod-sweet-lemon', 'Sweet Lemon Pickle', 3, 'Prepare jaggery syrup with chilli powder, turmeric and selected spices.'),
  ('prod-sweet-lemon', 'Sweet Lemon Pickle', 4, 'Combine lemon pieces with syrup, cook until the desired consistency is reached, cool and pack.'),
  ('prod-sweet-mango', 'Sweet Mango Pickle', 1, 'Wash raw mangoes and cut into uniform chunks.'),
  ('prod-sweet-mango', 'Sweet Mango Pickle', 2, 'Prepare jaggery, cardamom, chilli powder and salt mixture.'),
  ('prod-sweet-mango', 'Sweet Mango Pickle', 3, 'Cook mango chunks gently with the jaggery mixture.'),
  ('prod-sweet-mango', 'Sweet Mango Pickle', 4, 'Cool completely and transfer into clean food-grade jars.'),
  ('prod-tamarind', 'Tamarind Pickle', 1, 'Remove tamarind shells, fibres and seeds.'),
  ('prod-tamarind', 'Tamarind Pickle', 2, 'Prepare tamarind pulp and combine with jaggery.'),
  ('prod-tamarind', 'Tamarind Pickle', 3, 'Add chilli powder, turmeric, salt and sesame oil tempering.'),
  ('prod-tamarind', 'Tamarind Pickle', 4, 'Cook until thick, cool and transfer into clean containers.'),
  ('prod-usirikaya-niluva', 'Usirikaya Niluva Pickle', 1, 'Wash fresh amla thoroughly and dry completely.'),
  ('prod-usirikaya-niluva', 'Usirikaya Niluva Pickle', 2, 'Steam or blanch amla until slightly tender.'),
  ('prod-usirikaya-niluva', 'Usirikaya Niluva Pickle', 3, 'Prepare mustard powder, chilli powder, fenugreek, turmeric and salt seasoning.'),
  ('prod-usirikaya-niluva', 'Usirikaya Niluva Pickle', 4, 'Combine amla with sesame oil tempering, cool and transfer into clean jars.'),
  ('prod-wood-apple', 'Wood Apple Pickle', 1, 'Break open ripe wood apples and collect the edible pulp.'),
  ('prod-wood-apple', 'Wood Apple Pickle', 2, 'Remove seeds and unwanted fibres.'),
  ('prod-wood-apple', 'Wood Apple Pickle', 3, 'Combine pulp with tamarind, jaggery, chilli powder and regional spices.'),
  ('prod-wood-apple', 'Wood Apple Pickle', 4, 'Add sesame oil tempering, cook until thick, cool and pack.')
on conflict (product_id, step_number) do update set
  product_name = excluded.product_name,
  step_description = excluded.step_description,
  updated_at = now();

-- Verification assertions
do $$
declare v_products integer; v_rows integer; v_bad integer;
begin
  select count(distinct product_id), count(*) into v_products, v_rows from public.new_manufacturer_pickle_preparation_steps;
  select count(*) into v_bad from (select product_id from public.new_manufacturer_pickle_preparation_steps group by product_id having count(*) <> 4) t;
  if v_products <> 56 or v_rows <> 224 or v_bad <> 0 then
    raise exception 'Preparation steps verification failed: products=%, rows=%, bad_products=%', v_products, v_rows, v_bad;
  end if;
end $$;
