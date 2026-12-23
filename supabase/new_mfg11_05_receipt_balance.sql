-- PicklePro · Manufacturer redesign · migration 05
-- Goods receipt balance now includes the separate damaged quantity: accepted + rejected + damaged = delivered.
-- Existing rows have damaged_quantity = 0, so they still satisfy the new rule. Only accepted quantity enters raw stock.
alter table public.new_material_receipts drop constraint if exists new_receipt_qty_balance;
alter table public.new_material_receipts
  add constraint new_receipt_qty_balance check (accepted_quantity + rejected_quantity + damaged_quantity = delivered_quantity);
