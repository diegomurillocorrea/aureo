-- Canales de pago (tarjeta: últimos 4 dígitos; banca móvil: nombre de banca)
-- + vínculo opcional en payments

create table if not exists public.payment_channels (
  id uuid primary key default gen_random_uuid(),
  type text not null,
  last_four text,
  bank_name text,
  created_at timestamptz not null default now(),
  constraint payment_channels_type_check
    check (type in ('card', 'mobile_banking')),
  constraint payment_channels_fields_check
    check (
      (
        type = 'card'
        and last_four ~ '^[0-9]{4}$'
        and bank_name is null
      )
      or (
        type = 'mobile_banking'
        and last_four is null
        and bank_name is not null
        and bank_name = btrim(bank_name)
        and char_length(bank_name) between 1 and 25
      )
    )
);

create unique index if not exists payment_channels_card_last_four_key
  on public.payment_channels (last_four)
  where type = 'card';

create unique index if not exists payment_channels_bank_name_lower_key
  on public.payment_channels (lower(bank_name))
  where type = 'mobile_banking';

alter table public.payments
  add column if not exists payment_channel_id uuid
    references public.payment_channels (id) on delete restrict;

create index if not exists payments_payment_channel_id_idx
  on public.payments (payment_channel_id);

grant select, insert, update, delete on public.payment_channels to authenticated;
grant select, insert, update, delete on public.payment_channels to service_role;

alter table public.payment_channels enable row level security;

drop policy if exists "payment_channels_select_all" on public.payment_channels;
create policy "payment_channels_select_all"
  on public.payment_channels for select
  to authenticated
  using (true);

drop policy if exists "payment_channels_insert_all" on public.payment_channels;
create policy "payment_channels_insert_all"
  on public.payment_channels for insert
  to authenticated
  with check (true);

drop policy if exists "payment_channels_update_all" on public.payment_channels;
create policy "payment_channels_update_all"
  on public.payment_channels for update
  to authenticated
  using (true)
  with check (true);

drop policy if exists "payment_channels_delete_all" on public.payment_channels;
create policy "payment_channels_delete_all"
  on public.payment_channels for delete
  to authenticated
  using (true);

-- Seed permisos de canales de pago para Administrador
do $$
declare
  admin_role_id uuid;
  perm record;
begin
  select id into admin_role_id from public.roles where name = 'Administrador' limit 1;

  if admin_role_id is null then
    return;
  end if;

  for perm in
    select * from (values
      ('payment_channels', 'view'),
      ('payment_channels', 'create'),
      ('payment_channels', 'edit'),
      ('payment_channels', 'delete')
    ) as t(resource, action)
  loop
    insert into public.role_permissions (role_id, resource, action)
    values (admin_role_id, perm.resource, perm.action)
    on conflict do nothing;
  end loop;
end $$;
