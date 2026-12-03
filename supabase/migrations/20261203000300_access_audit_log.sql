-- Trilha de auditoria da gestão de acessos: quem criou, convidou, mudou papel/permissão ou
-- desativou quem. Append-only: ninguém (nem a chave de serviço) altera ou apaga linhas.

create table public.access_audit_log (
  id bigint generated always as identity primary key,
  occurred_at timestamptz not null default now(),
  actor_id uuid,
  actor_email text,
  action text not null check (action in (
    'user.created', 'user.invited', 'user.role_changed', 'user.permissions_changed',
    'user.name_changed', 'user.deactivated', 'user.reactivated', 'user.password_reset_sent'
  )),
  target_id uuid,
  target_email text,
  details jsonb not null default '{}'::jsonb
);

create index access_audit_log_occurred_at_idx on public.access_audit_log (occurred_at desc);

alter table public.access_audit_log enable row level security;

grant select on public.access_audit_log to authenticated;
grant select, insert on public.access_audit_log to service_role;

create policy "Auditoria: ver" on public.access_audit_log
  for select to authenticated using (public.has_perm('usuarios', 1));
