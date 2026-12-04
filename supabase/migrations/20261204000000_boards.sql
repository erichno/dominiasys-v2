-- Quadros (Kanban/Scrum) para gestão de tarefas da equipe.
--
-- boards                quadro; "Scrum" só muda o conjunto de colunas sugerido na criação
-- board_columns         colunas do quadro, posição fracionária (arrastar sem reindexar)
-- board_labels          rótulos coloridos do quadro
-- cards                 cards numerados por quadro (#12); história pode ter cards filhos
-- card_labels           rótulos aplicados a um card
-- card_assignees        responsáveis do card (vários) — fonte única da verdade
-- card_checklist_items  itens de checklist
-- card_comments         comentários
-- card_activity_log     histórico (somente leitura para o navegador: gravado por gatilhos)
--
-- Acesso: tudo atrás da funcionalidade `quadros` (ver = nível 1, editar = nível 2), via RLS.
-- Diferenças deliberadas em relação ao projeto de referência:
--   * o histórico é gravado por gatilhos — o navegador não escreve nele (não dá para forjar nem esquecer);
--   * created_by/user_id vêm de auth.uid(), nunca do navegador;
--   * a coluna do card tem de pertencer ao quadro do card; o rótulo e o card pai também.

-- Tabelas -------------------------------------------------------------------------------------

create table public.boards (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 80),
  description text not null default '' check (char_length(description) <= 500),
  board_type text not null default 'kanban' check (board_type in ('kanban', 'scrum')),
  color text not null default '#2563eb' check (color ~ '^#[0-9a-fA-F]{6}$'),
  access_link text check (access_link is null or access_link ~* '^https?://[^\s]+$'),
  is_archived boolean not null default false,
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger boards_touch before update on public.boards
  for each row execute function public.touch_updated_at();

create table public.board_columns (
  id uuid primary key default gen_random_uuid(),
  board_id uuid not null references public.boards (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 60),
  color text not null default '#9ca3af' check (color ~ '^#[0-9a-fA-F]{6}$'),
  position numeric not null default 0,
  is_done_column boolean not null default false,
  created_at timestamptz not null default now()
);

create index board_columns_board_idx on public.board_columns (board_id, position);

create table public.board_labels (
  id uuid primary key default gen_random_uuid(),
  board_id uuid not null references public.boards (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 40),
  color text not null default '#9ca3af' check (color ~ '^#[0-9a-fA-F]{6}$'),
  created_at timestamptz not null default now()
);

create index board_labels_board_idx on public.board_labels (board_id);

create table public.cards (
  id uuid primary key default gen_random_uuid(),
  board_id uuid not null references public.boards (id) on delete cascade,
  column_id uuid not null references public.board_columns (id) on delete cascade,
  card_number integer not null,
  title text not null check (char_length(btrim(title)) between 1 and 200),
  description text not null default '' check (char_length(description) <= 10000),
  card_type text not null default 'tarefa' check (card_type in ('tarefa', 'bug', 'melhoria', 'historia')),
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high', 'urgent')),
  due_date date,
  position numeric not null default 0,
  completed_at timestamptz,
  parent_card_id uuid references public.cards (id) on delete set null,
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (board_id, card_number)
);

create index cards_board_column_idx on public.cards (board_id, column_id, position);
create index cards_column_idx on public.cards (column_id);
create index cards_parent_idx on public.cards (parent_card_id) where parent_card_id is not null;

create trigger cards_touch before update on public.cards
  for each row execute function public.touch_updated_at();

create table public.card_labels (
  card_id uuid not null references public.cards (id) on delete cascade,
  label_id uuid not null references public.board_labels (id) on delete cascade,
  primary key (card_id, label_id)
);

create index card_labels_label_idx on public.card_labels (label_id);

create table public.card_assignees (
  card_id uuid not null references public.cards (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (card_id, user_id)
);

create index card_assignees_user_idx on public.card_assignees (user_id);

create table public.card_checklist_items (
  id uuid primary key default gen_random_uuid(),
  card_id uuid not null references public.cards (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 200),
  is_completed boolean not null default false,
  position numeric not null default 0,
  created_at timestamptz not null default now()
);

create index card_checklist_items_card_idx on public.card_checklist_items (card_id, position);

create table public.card_comments (
  id uuid primary key default gen_random_uuid(),
  card_id uuid not null references public.cards (id) on delete cascade,
  user_id uuid default auth.uid() references public.profiles (id) on delete set null,
  content text not null check (char_length(btrim(content)) between 1 and 2000),
  created_at timestamptz not null default now()
);

create index card_comments_card_idx on public.card_comments (card_id, created_at);

create table public.card_activity_log (
  id uuid primary key default gen_random_uuid(),
  card_id uuid not null references public.cards (id) on delete cascade,
  board_id uuid not null references public.boards (id) on delete cascade,
  user_id uuid references public.profiles (id) on delete set null,
  -- created | moved | priority_changed | type_changed | due_date_changed | assignee_added | assignee_removed
  action text not null,
  old_value text,
  new_value text,
  created_at timestamptz not null default now()
);

create index card_activity_log_card_idx on public.card_activity_log (card_id, created_at desc);

-- Integridade e regras (gatilhos) -----------------------------------------------------------

-- Numeração sequencial por quadro (#12): trava a linha do quadro para serializar inserts concorrentes.
create or replace function public.cards_set_number()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.boards where id = new.board_id for update;
  select coalesce(max(card_number), 0) + 1 into new.card_number from public.cards where board_id = new.board_id;
  return new;
end;
$$;

create trigger cards_number before insert on public.cards
  for each row execute function public.cards_set_number();

-- A coluna tem de ser do mesmo quadro do card; entrar/sair de coluna "concluído" marca/limpa completed_at.
create or replace function public.cards_check_column()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_board uuid;
  v_done boolean;
begin
  if tg_op = 'UPDATE' and new.column_id is not distinct from old.column_id then
    return new;
  end if;
  select c.board_id, c.is_done_column into v_board, v_done from public.board_columns c where c.id = new.column_id;
  if v_board is distinct from new.board_id then
    raise exception 'A coluna não pertence ao quadro do card.';
  end if;
  new.completed_at := case when v_done then now() else null end;
  return new;
end;
$$;

create trigger cards_column_check before insert or update of column_id on public.cards
  for each row execute function public.cards_check_column();

-- Hierarquia de 2 níveis: só uma "história" é pai, do mesmo quadro, sem autorreferência nem aninhar história.
create or replace function public.cards_check_parent()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_parent public.cards;
begin
  -- Uma história que ainda tem filhos não pode deixar de ser história (os filhos ficariam sem pai válido).
  if tg_op = 'UPDATE' and old.card_type = 'historia' and new.card_type <> 'historia'
     and exists (select 1 from public.cards where parent_card_id = new.id) then
    raise exception 'Esta história ainda tem cards filhos; desvincule-os antes de mudar o tipo.';
  end if;
  if new.parent_card_id is null then
    return new;
  end if;
  if new.parent_card_id = new.id then
    raise exception 'Um card não pode ser pai de si mesmo.';
  end if;
  select * into v_parent from public.cards where id = new.parent_card_id;
  if v_parent.board_id is distinct from new.board_id then
    raise exception 'O card pai precisa ser do mesmo quadro.';
  end if;
  if v_parent.card_type is distinct from 'historia' then
    raise exception 'Só um card do tipo história pode ter cards filhos.';
  end if;
  if v_parent.parent_card_id is not null then
    raise exception 'Uma história não pode ser filha de outra história.';
  end if;
  if new.card_type = 'historia' then
    raise exception 'Uma história não pode ser filha de outra história.';
  end if;
  return new;
end;
$$;

create trigger cards_parent_check before insert or update of parent_card_id, card_type on public.cards
  for each row execute function public.cards_check_parent();

-- O rótulo aplicado tem de ser do quadro do card.
create or replace function public.card_labels_check()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select board_id from public.cards where id = new.card_id)
     is distinct from (select board_id from public.board_labels where id = new.label_id) then
    raise exception 'O rótulo não pertence ao quadro do card.';
  end if;
  return new;
end;
$$;

create trigger card_labels_check before insert on public.card_labels
  for each row execute function public.card_labels_check();

-- Histórico ---------------------------------------------------------------------------------------

create or replace function public.log_card_event(
  p_card uuid, p_board uuid, p_action text, p_old text, p_new text
) returns void language sql security definer set search_path = '' as $$
  insert into public.card_activity_log (card_id, board_id, user_id, action, old_value, new_value)
  values (p_card, p_board, (select auth.uid()), p_action, p_old, p_new);
$$;

create or replace function public.cards_log_created()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform public.log_card_event(new.id, new.board_id, 'created', null, null);
  return null;
end;
$$;

create trigger cards_log_created after insert on public.cards
  for each row execute function public.cards_log_created();

create or replace function public.cards_log_changes()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.column_id is distinct from old.column_id then
    perform public.log_card_event(new.id, new.board_id, 'moved',
      (select title from public.board_columns where id = old.column_id),
      (select title from public.board_columns where id = new.column_id));
  end if;
  if new.priority is distinct from old.priority then
    perform public.log_card_event(new.id, new.board_id, 'priority_changed', old.priority, new.priority);
  end if;
  if new.card_type is distinct from old.card_type then
    perform public.log_card_event(new.id, new.board_id, 'type_changed', old.card_type, new.card_type);
  end if;
  if new.due_date is distinct from old.due_date then
    perform public.log_card_event(new.id, new.board_id, 'due_date_changed', old.due_date::text, new.due_date::text);
  end if;
  return null;
end;
$$;

create trigger cards_log_changes after update on public.cards
  for each row execute function public.cards_log_changes();

create or replace function public.card_assignees_log()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_card uuid := coalesce(new.card_id, old.card_id);
  v_user uuid := coalesce(new.user_id, old.user_id);
  v_board uuid;
begin
  -- Apagar o card (ou o quadro) apaga os responsáveis em cascata: nada a registrar.
  select board_id into v_board from public.cards where id = v_card;
  if v_board is null then
    return null;
  end if;
  perform public.log_card_event(
    v_card, v_board,
    case tg_op when 'INSERT' then 'assignee_added' else 'assignee_removed' end,
    null, (select coalesce(full_name, email) from public.profiles where id = v_user));
  return null;
end;
$$;

create trigger card_assignees_log after insert or delete on public.card_assignees
  for each row execute function public.card_assignees_log();

-- Pessoas que podem ser responsáveis: quem vê os quadros. Não abre a tabela profiles (que só permite ler
-- o próprio perfil a quem não administra usuários): devolve só id, nome e papel.
create or replace function public.board_people()
returns table (id uuid, full_name text, role text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.full_name, p.role
  from public.profiles p
  where public.has_perm('quadros', 1)
    and p.active
    and public.perm_level_of(p.id, 'quadros') >= 1
  order by p.full_name nulls last, p.id;
$$;

-- Permissões ------------------------------------------------------------------------------------------

-- Admin e equipe editam por padrão (ferramenta de trabalho diário); o superadmin pode restringir por pessoa.
select public.register_feature('quadros', 'Quadros', 'Kanban e Scrum para organizar o trabalho da equipe', 30, 2, 2, false);

alter table public.boards enable row level security;
alter table public.board_columns enable row level security;
alter table public.board_labels enable row level security;
alter table public.cards enable row level security;
alter table public.card_labels enable row level security;
alter table public.card_assignees enable row level security;
alter table public.card_checklist_items enable row level security;
alter table public.card_comments enable row level security;
alter table public.card_activity_log enable row level security;

-- Privilégios mínimos: colunas controladas pelo servidor (numeração, autor, conclusão) ficam fora dos grants.
grant select on
  public.boards, public.board_columns, public.board_labels, public.cards, public.card_labels,
  public.card_assignees, public.card_checklist_items, public.card_comments, public.card_activity_log
  to authenticated;

grant insert (id, title, description, board_type, color, access_link) on public.boards to authenticated;
grant update (title, description, board_type, color, access_link, is_archived) on public.boards to authenticated;
grant delete on public.boards to authenticated;

grant insert (id, board_id, title, color, position, is_done_column) on public.board_columns to authenticated;
grant update (title, color, position, is_done_column) on public.board_columns to authenticated;
grant delete on public.board_columns to authenticated;

grant insert (id, board_id, name, color) on public.board_labels to authenticated;
grant update (name, color) on public.board_labels to authenticated;
grant delete on public.board_labels to authenticated;

grant insert (id, board_id, column_id, title, description, card_type, priority, due_date, position, parent_card_id)
  on public.cards to authenticated;
grant update (column_id, title, description, card_type, priority, due_date, position, parent_card_id)
  on public.cards to authenticated;
grant delete on public.cards to authenticated;

grant insert, delete on public.card_labels to authenticated;
grant insert, delete on public.card_assignees to authenticated;

grant insert (id, card_id, title, position) on public.card_checklist_items to authenticated;
grant update (title, is_completed, position) on public.card_checklist_items to authenticated;
grant delete on public.card_checklist_items to authenticated;

grant insert (id, card_id, content) on public.card_comments to authenticated;
grant delete on public.card_comments to authenticated;

grant all on
  public.boards, public.board_columns, public.board_labels, public.cards, public.card_labels,
  public.card_assignees, public.card_checklist_items, public.card_comments, public.card_activity_log
  to service_role;

create policy "Quadros: ver" on public.boards for select to authenticated using (public.has_perm('quadros', 1));
create policy "Quadros: criar" on public.boards for insert to authenticated with check (public.has_perm('quadros', 2));
create policy "Quadros: editar" on public.boards for update to authenticated
  using (public.has_perm('quadros', 2)) with check (public.has_perm('quadros', 2));
create policy "Quadros: excluir" on public.boards for delete to authenticated using (public.has_perm('quadros', 2));

-- Tabelas filhas: mesma regra (ver = 1; mexer = 2). Comentar só exige poder ver.
create policy "Colunas: ver" on public.board_columns for select to authenticated using (public.has_perm('quadros', 1));
create policy "Colunas: criar" on public.board_columns for insert to authenticated with check (public.has_perm('quadros', 2));
create policy "Colunas: editar" on public.board_columns for update to authenticated
  using (public.has_perm('quadros', 2)) with check (public.has_perm('quadros', 2));
create policy "Colunas: excluir" on public.board_columns for delete to authenticated using (public.has_perm('quadros', 2));

create policy "Rótulos: ver" on public.board_labels for select to authenticated using (public.has_perm('quadros', 1));
create policy "Rótulos: criar" on public.board_labels for insert to authenticated with check (public.has_perm('quadros', 2));
create policy "Rótulos: editar" on public.board_labels for update to authenticated
  using (public.has_perm('quadros', 2)) with check (public.has_perm('quadros', 2));
create policy "Rótulos: excluir" on public.board_labels for delete to authenticated using (public.has_perm('quadros', 2));

create policy "Cards: ver" on public.cards for select to authenticated using (public.has_perm('quadros', 1));
create policy "Cards: criar" on public.cards for insert to authenticated with check (public.has_perm('quadros', 2));
create policy "Cards: editar" on public.cards for update to authenticated
  using (public.has_perm('quadros', 2)) with check (public.has_perm('quadros', 2));
create policy "Cards: excluir" on public.cards for delete to authenticated using (public.has_perm('quadros', 2));

create policy "Rótulos do card: ver" on public.card_labels for select to authenticated using (public.has_perm('quadros', 1));
create policy "Rótulos do card: aplicar" on public.card_labels for insert to authenticated with check (public.has_perm('quadros', 2));
create policy "Rótulos do card: tirar" on public.card_labels for delete to authenticated using (public.has_perm('quadros', 2));

create policy "Responsáveis: ver" on public.card_assignees for select to authenticated using (public.has_perm('quadros', 1));
create policy "Responsáveis: incluir" on public.card_assignees for insert to authenticated with check (public.has_perm('quadros', 2));
create policy "Responsáveis: tirar" on public.card_assignees for delete to authenticated using (public.has_perm('quadros', 2));

create policy "Checklist: ver" on public.card_checklist_items for select to authenticated using (public.has_perm('quadros', 1));
create policy "Checklist: criar" on public.card_checklist_items for insert to authenticated with check (public.has_perm('quadros', 2));
create policy "Checklist: editar" on public.card_checklist_items for update to authenticated
  using (public.has_perm('quadros', 2)) with check (public.has_perm('quadros', 2));
create policy "Checklist: excluir" on public.card_checklist_items for delete to authenticated using (public.has_perm('quadros', 2));

create policy "Comentários: ver" on public.card_comments for select to authenticated using (public.has_perm('quadros', 1));
create policy "Comentários: comentar" on public.card_comments for insert to authenticated
  with check (public.has_perm('quadros', 1) and user_id = (select auth.uid()));
-- Apagar comentário: o autor, ou quem edita os quadros.
create policy "Comentários: excluir" on public.card_comments for delete to authenticated
  using (user_id = (select auth.uid()) or public.has_perm('quadros', 2));

create policy "Histórico: ver" on public.card_activity_log for select to authenticated using (public.has_perm('quadros', 1));

-- Funções: só o necessário para o navegador. Os gatilhos rodam como o dono da função (security definer).
revoke execute on function
  public.cards_set_number(), public.cards_check_column(), public.cards_check_parent(), public.card_labels_check(),
  public.log_card_event(uuid, uuid, text, text, text), public.cards_log_created(), public.cards_log_changes(),
  public.card_assignees_log(), public.board_people()
from public, anon, authenticated;
grant execute on function public.board_people() to authenticated;
