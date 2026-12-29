-- Privacy-preserving storefront event storage for the analytics dashboard.
-- Events are inserted only through the server analytics endpoint.

create table if not exists public.analytics_events (
  id uuid primary key default gen_random_uuid(),
  event_name text not null check (event_name in (
    'page_view','product_view','add_to_cart','remove_from_cart',
    'checkout_initiated','payment_initiated','purchase'
 )),
  session_id text,
  page_path text,
  product_id uuid references public.products(id) on delete set null,
  order_id uuid references public.orders(id) on delete set null,
  category_id uuid references public.categories(id) on delete set null,
  payment_method text,
  value integer,
  quantity integer,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_analytics_events_created_name
  on public.analytics_events(created_at desc, event_name);
create index if not exists idx_analytics_events_product
  on public.analytics_events(product_id, created_at desc);
create index if not exists idx_analytics_events_session
  on public.analytics_events(session_id, created_at desc);

alter table public.analytics_events enable row level security;

-- No browser or API client should read or write this table directly.
-- The public tracking endpoint uses the server service client, and the analytics API
-- performs administrator authorization before reading aggregates.
