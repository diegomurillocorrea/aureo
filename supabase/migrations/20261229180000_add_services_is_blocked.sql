-- Flag para bloquear un servicio: no aparece en el Centro de pagos ni admite pagos nuevos.

alter table public.services
  add column if not exists is_blocked boolean not null default false;

comment on column public.services.is_blocked is
  'Si es true, el servicio no aparece en el Centro de pagos ni admite pagos nuevos.';
