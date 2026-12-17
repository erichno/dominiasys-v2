-- Etapas dos itens da proposta.
--
-- Propostas grandes têm 2 ou 3 variações (planos), cada uma com várias etapas, e cada etapa com a sua
-- explicação e a sua cotação (horas × valor, valor único ou mensal).
--
-- proposal_steps   etapa de um item. Havendo etapas, o valor do item é a soma delas
-- (o item guarda quantidade 1 e valor 0; quem calcula é a soma das etapas)
-- Também amplia a descrição do item (2.000 → 8.000 caracteres), pois um plano grande não cabia.
-- O contrato recebe as etapas do que foi aprovado como itens próprios ("Plano — Etapa").

alter table public.proposal_items drop constraint proposal_items_description_check;
alter table public.proposal_items
  add constraint proposal_items_description_check check (char_length(description) <= 8000);

create table public.proposal_steps (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.proposal_items (id) on delete cascade,
  position integer not null default 0,
  title text not null check (char_length(btrim(title)) between 1 and 160),
  description text not null default '' check (char_length(description) <= 4000),
  billing text not null default 'hora' check (billing in ('unico', 'mensal', 'hora')),
  quantity numeric(10, 2) not null default 1 check (quantity > 0),
  unit_cents integer not null default 0 check (unit_cents >= 0)
);

create index proposal_steps_item_idx on public.proposal_steps (item_id, position);

-- Etapas só mudam com a proposta em rascunho (como os itens). Na exclusão em cascata o item já não
-- existe: libera.
create or replace function public.proposal_steps_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_status text;
begin
  select p.status into v_status
  from public.proposal_items i
  join public.proposals p on p.id = i.proposal_id
  where i.id = coalesce(new.item_id, old.item_id);
  if v_status is not null and v_status <> 'rascunho' then
    raise exception 'Só propostas em rascunho podem ser editadas. Reabra a proposta para alterar.' using errcode = 'P0001';
  end if;
  return coalesce(new, old);
end;
$$;

create trigger proposal_steps_guard before insert or update or delete on public.proposal_steps
  for each row execute function public.proposal_steps_guard();

-- Salva a proposta inteira (cabeçalho, texto, itens e etapas) de uma vez. `p_id` nulo cria.
create or replace function public.proposal_save(p_id uuid, p_fields jsonb, p_items jsonb)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  v_id uuid := coalesce(p_id, gen_random_uuid());
  v_row record;
  v_item_id uuid;
begin
  if p_id is null then
    insert into public.proposals (id, client_id, title, summary, body, delivery_notes, payment_terms, valid_until, discount_cents)
    values (
      v_id, (p_fields ->> 'client_id')::uuid, p_fields ->> 'title', coalesce(p_fields ->> 'summary', ''),
      coalesce(p_fields ->> 'body', ''), coalesce(p_fields ->> 'delivery_notes', ''),
      coalesce(p_fields ->> 'payment_terms', ''),
      nullif(p_fields ->> 'valid_until', '')::date, coalesce((p_fields ->> 'discount_cents')::integer, 0));
  else
    update public.proposals set
      client_id = (p_fields ->> 'client_id')::uuid,
      title = p_fields ->> 'title',
      summary = coalesce(p_fields ->> 'summary', ''),
      body = coalesce(p_fields ->> 'body', ''),
      delivery_notes = coalesce(p_fields ->> 'delivery_notes', ''),
      payment_terms = coalesce(p_fields ->> 'payment_terms', ''),
      valid_until = nullif(p_fields ->> 'valid_until', '')::date,
      discount_cents = coalesce((p_fields ->> 'discount_cents')::integer, 0)
    where id = p_id;
    if not found then
      raise exception 'Proposta não encontrada ou sem permissão para editá-la.' using errcode = 'P0001';
    end if;
    -- As etapas saem junto (cascata).
    delete from public.proposal_items where proposal_id = p_id;
  end if;

  for v_row in
    select t.item, t.idx
    from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) with ordinality as t (item, idx)
    order by t.idx
  loop
    insert into public.proposal_items (proposal_id, position, line, billing, title, description, quantity, unit_cents, alternative)
    values (
      v_id, v_row.idx::integer, v_row.item ->> 'line', v_row.item ->> 'billing', v_row.item ->> 'title',
      coalesce(v_row.item ->> 'description', ''), (v_row.item ->> 'quantity')::numeric,
      (v_row.item ->> 'unit_cents')::integer, coalesce((v_row.item ->> 'alternative')::boolean, false))
    returning id into v_item_id;

    insert into public.proposal_steps (item_id, position, title, description, billing, quantity, unit_cents)
    select v_item_id, s.idx::integer, s.step ->> 'title', coalesce(s.step ->> 'description', ''),
           s.step ->> 'billing', (s.step ->> 'quantity')::numeric, (s.step ->> 'unit_cents')::integer
    from jsonb_array_elements(coalesce(v_row.item -> 'steps', '[]'::jsonb)) with ordinality as s (step, idx);
  end loop;

  return v_id;
end;
$$;

-- Tudo de uma proposta aprovada que o contrato precisa. Com planos alternativos, só o escolhido entra nos
-- itens. Item com etapas entra como uma linha por etapa ("Plano — Etapa"), cada uma com a sua cobrança.
create or replace function public.contract_source(p_proposal uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_proposal public.proposals;
begin
  if not public.has_perm('contratos', 2) then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  select * into v_proposal from public.proposals where id = p_proposal and status = 'aprovada';
  if not found then
    raise exception 'Proposta aprovada não encontrada.' using errcode = 'P0001';
  end if;
  return jsonb_build_object(
    'proposal', jsonb_build_object(
      'id', v_proposal.id, 'number', v_proposal.number, 'title', v_proposal.title, 'summary', v_proposal.summary,
      'delivery_notes', v_proposal.delivery_notes, 'payment_terms', v_proposal.payment_terms,
      'valid_until', v_proposal.valid_until, 'discount_cents', v_proposal.discount_cents),
    'items', coalesce((
      select jsonb_agg(x.entry order by x.item_pos, x.step_pos)
      from (
        select i.position as item_pos, 0 as step_pos, jsonb_build_object(
          'line', i.line, 'billing', i.billing, 'title', i.title, 'description', i.description,
          'quantity', i.quantity, 'unit_cents', i.unit_cents) as entry
        from public.proposal_items i
        where i.proposal_id = v_proposal.id and (not i.alternative or i.id = v_proposal.chosen_item_id)
          and not exists (select 1 from public.proposal_steps s where s.item_id = i.id)
        union all
        select i.position, s.position, jsonb_build_object(
          'line', i.line, 'billing', s.billing, 'title', left(i.title || ' — ' || s.title, 300),
          'description', s.description, 'quantity', s.quantity, 'unit_cents', s.unit_cents)
        from public.proposal_items i
        join public.proposal_steps s on s.item_id = i.id
        where i.proposal_id = v_proposal.id and (not i.alternative or i.id = v_proposal.chosen_item_id)
      ) x), '[]'::jsonb),
    'client', public.contract_client(v_proposal.client_id));
end;
$$;

-- Permissões -------------------------------------------------------------------------------------

alter table public.proposal_steps enable row level security;

grant select on public.proposal_steps to authenticated;
grant insert (id, item_id, position, title, description, billing, quantity, unit_cents)
  on public.proposal_steps to authenticated;
grant update (position, title, description, billing, quantity, unit_cents) on public.proposal_steps to authenticated;
grant delete on public.proposal_steps to authenticated;
grant all on public.proposal_steps to service_role;

create policy "Etapas: ver" on public.proposal_steps for select to authenticated using (public.has_perm('propostas', 1));
create policy "Etapas: criar" on public.proposal_steps for insert to authenticated with check (public.has_perm('propostas', 2));
create policy "Etapas: editar" on public.proposal_steps for update to authenticated
  using (public.has_perm('propostas', 2)) with check (public.has_perm('propostas', 2));
create policy "Etapas: excluir" on public.proposal_steps for delete to authenticated using (public.has_perm('propostas', 2));

revoke execute on function public.proposal_steps_guard() from public, anon, authenticated;
