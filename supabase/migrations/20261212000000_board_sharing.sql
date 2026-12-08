-- Quadros compartilhados: uma pessoa de fora da equipe (cliente, sócio, parceiro) entra no sistema com login
-- próprio e vê SOMENTE os quadros em que foi incluída — nada das outras funcionalidades. Ela acompanha o
-- quadro (cards, colunas, rótulos, histórico) e COMENTA nos cards; não cria, move nem edita nada.
--
-- Quem compartilhou é avisado de tudo o que ela faz: cada entrada no quadro e cada comentário viram uma
-- notificação (tabela `notifications`, mostrada no painel).
--
-- Como funciona:
--   * papel novo `collaborator`: nenhuma funcionalidade do painel (o padrão do papel é 0 e a constraint
--     abaixo impede ajuste individual), e sem acesso a /painel — a área dele é /quadros;
--   * `board_members` liga a pessoa ao quadro e guarda quando ela entrou (primeira e última visita);
--   * as políticas de LEITURA dos quadros passam a olhar `board_level(quadro)` = o maior entre a permissão
--     global `quadros` e a participação no quadro. Escrita continua só com a permissão global (nível 2);
--   * quem cria o login e inclui a pessoa é a Edge Function `board-share` (chave de serviço).

-- 1) Papel -----------------------------------------------------------------------------------------------
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles
  add constraint profiles_role_check check (role in ('superadmin', 'admin', 'staff', 'collaborator'));

-- Convidado nunca tem funcionalidade do painel, nem por ajuste individual.
alter table public.profiles
  add constraint profiles_collaborator_no_permissions
  check (role <> 'collaborator' or permissions = '{}'::jsonb);

alter table public.access_audit_log drop constraint if exists access_audit_log_action_check;
alter table public.access_audit_log add constraint access_audit_log_action_check check (action in (
  'user.created', 'user.invited', 'user.role_changed', 'user.permissions_changed',
  'user.name_changed', 'user.deactivated', 'user.reactivated', 'user.password_reset_sent',
  'board.shared', 'board.unshared', 'board.password_set'
));

-- 2) Quem participa de cada quadro -------------------------------------------------------------------------
create table public.board_members (
  board_id uuid not null references public.boards (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  -- Quem compartilhou: é quem recebe as notificações da pessoa.
  added_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  first_seen_at timestamptz,
  last_seen_at timestamptz,
  -- Quantas vezes entrou (visitas separadas por mais de 30 minutos).
  visits integer not null default 0 check (visits >= 0),
  primary key (board_id, user_id)
);

create index board_members_user_idx on public.board_members (user_id);

alter table public.board_members enable row level security;

-- Cada pessoa vê as próprias participações; quem vê os quadros vê todas. Só a função board-share (chave de
-- serviço) cria e remove; `board_visit` (abaixo) é o único caminho que o navegador tem para marcar entrada.
create policy "Participantes: ver" on public.board_members for select to authenticated
  using (user_id = (select auth.uid()) or public.has_perm('quadros', 1));
grant select on public.board_members to authenticated;
grant all on public.board_members to service_role;

-- 3) Nível de acesso a um quadro -----------------------------------------------------------------------------
-- 0 nenhum · 1 ver (e comentar) · 2 editar. Participante inativo ou que não é colaborador não conta.
create or replace function public.board_level(p_board uuid)
returns integer language sql stable security definer set search_path = '' as $$
  select greatest(
    public.perm_level('quadros'),
    case when exists (
      select 1
      from public.board_members m
      join public.profiles p on p.id = m.user_id
      where m.board_id = p_board and m.user_id = (select auth.uid()) and p.active and p.role = 'collaborator'
    ) then 1 else 0 end
  );
$$;

create or replace function public.card_board_level(p_card uuid)
returns integer language sql stable security definer set search_path = '' as $$
  select coalesce((select public.board_level(c.board_id) from public.cards c where c.id = p_card), 0);
$$;

revoke execute on function public.board_level(uuid), public.card_board_level(uuid) from public, anon, authenticated;
grant execute on function public.board_level(uuid), public.card_board_level(uuid) to authenticated, service_role;

-- 4) Leitura: "permissão global" passa a ser "acesso ao quadro" ---------------------------------------------
drop policy "Quadros: ver" on public.boards;
create policy "Quadros: ver" on public.boards for select to authenticated using (public.board_level(id) >= 1);

drop policy "Colunas: ver" on public.board_columns;
create policy "Colunas: ver" on public.board_columns for select to authenticated
  using (public.board_level(board_id) >= 1);

drop policy "Rótulos: ver" on public.board_labels;
create policy "Rótulos: ver" on public.board_labels for select to authenticated
  using (public.board_level(board_id) >= 1);

drop policy "Cards: ver" on public.cards;
create policy "Cards: ver" on public.cards for select to authenticated using (public.board_level(board_id) >= 1);

drop policy "Rótulos do card: ver" on public.card_labels;
create policy "Rótulos do card: ver" on public.card_labels for select to authenticated
  using (public.card_board_level(card_id) >= 1);

drop policy "Responsáveis: ver" on public.card_assignees;
create policy "Responsáveis: ver" on public.card_assignees for select to authenticated
  using (public.card_board_level(card_id) >= 1);

drop policy "Checklist: ver" on public.card_checklist_items;
create policy "Checklist: ver" on public.card_checklist_items for select to authenticated
  using (public.card_board_level(card_id) >= 1);

drop policy "Comentários: ver" on public.card_comments;
create policy "Comentários: ver" on public.card_comments for select to authenticated
  using (public.card_board_level(card_id) >= 1);
drop policy "Comentários: comentar" on public.card_comments;
create policy "Comentários: comentar" on public.card_comments for insert to authenticated
  with check (public.card_board_level(card_id) >= 1 and user_id = (select auth.uid()));

drop policy "Histórico: ver" on public.card_activity_log;
create policy "Histórico: ver" on public.card_activity_log for select to authenticated
  using (public.board_level(board_id) >= 1);

-- 5) Pessoas de um quadro --------------------------------------------------------------------------------------
-- `board_people()` (sem argumento) segue igual: a equipe que enxerga os quadros. Esta versão é a de UM quadro:
-- a equipe de sempre + quem participa dele (para mostrar o nome de quem comentou). Não abre `profiles`.
create or replace function public.board_people(p_board uuid)
returns table (id uuid, full_name text, role text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.full_name, p.role
  from public.profiles p
  where public.board_level(p_board) >= 1
    and p.active
    and (
      p.id in (select m.user_id from public.board_members m where m.board_id = p_board)
      or (p.role in ('superadmin', 'admin', 'staff') and public.perm_level_of(p.id, 'quadros') >= 1)
    )
  order by p.full_name nulls last, p.id;
$$;

revoke execute on function public.board_people(uuid) from public, anon, authenticated;
grant execute on function public.board_people(uuid) to authenticated;

-- 6) Notificações ----------------------------------------------------------------------------------------------
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  -- Quem recebe.
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('board_visit', 'card_comment')),
  actor_id uuid references public.profiles (id) on delete set null,
  board_id uuid references public.boards (id) on delete cascade,
  card_id uuid references public.cards (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  body text not null default '' check (char_length(body) <= 400),
  -- Caminho interno para abrir o que aconteceu (montado pelo banco, nunca vindo do navegador).
  link text check (link is null or link like '/painel/%'),
  created_at timestamptz not null default now(),
  read_at timestamptz
);

create index notifications_user_idx on public.notifications (user_id, created_at desc);
create index notifications_unread_idx on public.notifications (user_id) where read_at is null;

alter table public.notifications enable row level security;

create policy "Notificações: ver as próprias" on public.notifications for select to authenticated
  using (user_id = (select auth.uid()));
create policy "Notificações: marcar como lida" on public.notifications for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "Notificações: apagar as próprias" on public.notifications for delete to authenticated
  using (user_id = (select auth.uid()));

-- O navegador só marca como lida; quem cria notificação são as funções abaixo (e a chave de serviço).
grant select, delete on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;
grant all on public.notifications to service_role;

-- Quem é avisado do que um convidado faz: quem o incluiu no quadro; se essa pessoa não existe mais ou foi
-- desativada, os superadmins ativos (para o aviso nunca se perder).
create or replace function public.board_notify(
  p_board uuid, p_member uuid, p_kind text, p_card uuid, p_title text, p_body text, p_link text
) returns void language plpgsql security definer set search_path = '' as $$
declare
  v_owner uuid;
begin
  select m.added_by into v_owner
  from public.board_members m join public.profiles p on p.id = m.added_by and p.active
  where m.board_id = p_board and m.user_id = p_member;

  if v_owner is not null then
    insert into public.notifications (user_id, kind, actor_id, board_id, card_id, title, body, link)
    values (v_owner, p_kind, p_member, p_board, p_card, p_title, left(p_body, 400), p_link);
  else
    insert into public.notifications (user_id, kind, actor_id, board_id, card_id, title, body, link)
    select p.id, p_kind, p_member, p_board, p_card, p_title, left(p_body, 400), p_link
    from public.profiles p where p.role = 'superadmin' and p.active;
  end if;
end;
$$;

-- Entrada no quadro. O navegador do convidado chama ao abrir o quadro; só vale para quem é participante.
-- Registra primeira/última visita e avisa quem compartilhou na primeira vez e a cada volta depois de 3 horas
-- (recarregar a página não gera aviso).
create or replace function public.board_visit(p_board uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := (select auth.uid());
  v_member public.board_members;
  v_name text;
  v_title text;
begin
  select m.* into v_member
  from public.board_members m
  join public.profiles p on p.id = m.user_id and p.active and p.role = 'collaborator'
  where m.board_id = p_board and m.user_id = v_me
  for update of m;
  if not found then return; end if;

  update public.board_members m set
    first_seen_at = coalesce(m.first_seen_at, now()),
    last_seen_at = now(),
    visits = case
      when m.last_seen_at is null or m.last_seen_at < now() - interval '30 minutes' then m.visits + 1
      else m.visits
    end
  where m.board_id = p_board and m.user_id = v_me;

  if v_member.last_seen_at is null or v_member.last_seen_at < now() - interval '3 hours' then
    select coalesce(p.full_name, p.email, 'Alguém') into v_name from public.profiles p where p.id = v_me;
    select b.title into v_title from public.boards b where b.id = p_board;
    perform public.board_notify(
      p_board, v_me, 'board_visit', null,
      v_name || case when v_member.first_seen_at is null then ' entrou no quadro pela primeira vez' else ' voltou ao quadro' end,
      'Quadro: ' || v_title,
      '/painel/quadros/' || p_board
    );
  end if;
end;
$$;

-- Comentário de convidado → aviso para quem compartilhou. Comentário da equipe não gera aviso.
create or replace function public.card_comments_notify()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_name text;
  v_card record;
begin
  if new.user_id is null
     or not exists (select 1 from public.profiles p where p.id = new.user_id and p.role = 'collaborator') then
    return new;
  end if;
  select c.board_id, c.card_number, c.title, b.title as board_title into v_card
  from public.cards c join public.boards b on b.id = c.board_id where c.id = new.card_id;
  if not found then return new; end if;
  select coalesce(p.full_name, p.email, 'Alguém') into v_name from public.profiles p where p.id = new.user_id;

  perform public.board_notify(
    v_card.board_id, new.user_id, 'card_comment', new.card_id,
    v_name || ' comentou em #' || v_card.card_number || ' · ' || v_card.title,
    v_card.board_title || ': ' || new.content,
    '/painel/quadros/' || v_card.board_id || '?card=' || new.card_id
  );
  return new;
end;
$$;

create trigger card_comments_notify after insert on public.card_comments
  for each row execute function public.card_comments_notify();

revoke execute on function
  public.board_notify(uuid, uuid, text, uuid, text, text, text), public.board_visit(uuid),
  public.card_comments_notify()
from public, anon, authenticated;
grant execute on function public.board_visit(uuid) to authenticated;
