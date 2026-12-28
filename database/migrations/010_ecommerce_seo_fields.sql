-- Add optional SEO content without changing existing slugs or records.
alter table public.products
  add column if not exists seo_title text,
  add column if not exists meta_description text,
  add column if not exists focus_keyword text,
  add column if not exists image_alt text,
  add column if not exists canonical_url text,
  add column if not exists og_image_url text;

alter table public.categories
  add column if not exists seo_title text,
  add column if not exists meta_description text,
  add column if not exists focus_keyword text,
  add column if not exists og_image_url text;

create index if not exists idx_products_active_slug on public.products (slug) where is_active = true;
create index if not exists idx_categories_active_slug on public.categories (slug) where is_active = true;
