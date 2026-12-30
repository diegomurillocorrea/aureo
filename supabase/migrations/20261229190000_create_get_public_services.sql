-- Lectura pública para la landing: solo nombre, logo y categoría de los servicios
-- no bloqueados. Las tablas siguen cerradas para usuarios sin sesión.

create or replace function public.get_public_services()
returns table (
  id uuid,
  name text,
  category_name text,
  image_bucket text,
  image_path text
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    s.id::uuid,
    s.name::text,
    c.name::text,
    s.image_bucket::text,
    s.image_path::text
  from public.services s
  left join public.categories c on c.id = s.category_id
  where s.is_blocked = false
  order by lower(c.name) nulls last, lower(s.name);
$$;

revoke all on function public.get_public_services() from public;
grant execute on function public.get_public_services() to anon, authenticated;

comment on function public.get_public_services() is
  'Servicios no bloqueados para la landing pública (nombre, logo y categoría).';
