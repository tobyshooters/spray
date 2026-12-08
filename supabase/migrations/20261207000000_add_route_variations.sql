alter table public.routes
  add column variation_of bigint references public.routes(id) on delete set null,
  add column variation_source_name text;

create index routes_variation_of_idx on public.routes (variation_of)
  where variation_of is not null;
