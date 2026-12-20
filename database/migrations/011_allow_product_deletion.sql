-- Allow products with inventory activity to be deleted cleanly.
-- Inventory movements and reservations are derived records and should disappear
-- with the product instead of blocking product deletion.

alter table public.inventory_movements
  drop constraint if exists inventory_movements_product_id_fkey;
alter table public.inventory_movements
  add constraint inventory_movements_product_id_fkey
  foreign key (product_id) references public.products(id) on delete cascade;

alter table public.inventory_reservations
  drop constraint if exists inventory_reservations_product_id_fkey;
alter table public.inventory_reservations
  add constraint inventory_reservations_product_id_fkey
  foreign key (product_id) references public.products(id) on delete cascade;
