-- Proposta a partir de modelo, com planos alternativos.
--
-- proposals.body          texto da proposta (seções: condições, limites, contratação…), gerado de um modelo com
--                         {{variáveis}} e congelado ao salvar — como o contrato
-- proposal_items.alternative   item é um PLANO ALTERNATIVO: o cliente escolhe um; não entra na soma até a escolha
-- proposals.chosen_item_id     o plano escolhido, definido ao aprovar (obrigatório se houver alternativas)
-- proposal_templates      modelos de proposta (permissão `propostas`)

alter table public.proposals
  add column body text not null default '' check (char_length(body) <= 100000),
  add column chosen_item_id uuid references public.proposal_items (id) on delete set null;

alter table public.proposal_items
  add column alternative boolean not null default false;

create table public.proposal_templates (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  description text not null default '' check (char_length(description) <= 500),
  body text not null check (char_length(btrim(body)) between 1 and 100000),
  is_active boolean not null default true,
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger proposal_templates_touch before update on public.proposal_templates
  for each row execute function public.touch_updated_at();

-- Transições e congelamento da proposta (agora com o texto e a escolha do plano).
create or replace function public.proposals_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.status <> 'rascunho' and
     (new.client_id, new.title, new.summary, new.body, new.delivery_notes, new.payment_terms, new.valid_until, new.discount_cents)
       is distinct from
     (old.client_id, old.title, old.summary, old.body, old.delivery_notes, old.payment_terms, old.valid_until, old.discount_cents)
  then
    raise exception 'Só propostas em rascunho podem ser editadas. Reabra a proposta para alterar.' using errcode = 'P0001';
  end if;

  -- O plano escolhido só se define ao aprovar (apagá-lo — reabrir, ou item removido — é livre).
  if new.chosen_item_id is not null and new.chosen_item_id is distinct from old.chosen_item_id
     and not (old.status = 'enviada' and new.status = 'aprovada') then
    raise exception 'O plano escolhido só é definido ao aprovar a proposta.' using errcode = 'P0001';
  end if;

  if new.status is distinct from old.status then
    if (old.status, new.status) not in
       (('rascunho', 'enviada'), ('enviada', 'aprovada'), ('enviada', 'recusada'),
        ('enviada', 'rascunho'), ('recusada', 'rascunho')) then
      raise exception 'Esta mudança de situação da proposta não é permitida.' using errcode = 'P0001';
    end if;
    if new.status = 'enviada' then
      if not exists (select 1 from public.proposal_items where proposal_id = new.id) then
        raise exception 'Inclua ao menos um item antes de enviar a proposta.' using errcode = 'P0001';
      end if;
      new.sent_at := now();
      new.decided_at := null;
      new.chosen_item_id := null;
    elsif new.status = 'aprovada' then
      if exists (select 1 from public.proposal_items where proposal_id = new.id and alternative) then
        if new.chosen_item_id is null or not exists (
          select 1 from public.proposal_items
          where id = new.chosen_item_id and proposal_id = new.id and alternative) then
          raise exception 'Escolha qual plano o cliente aprovou.' using errcode = 'P0001';
        end if;
      else
        new.chosen_item_id := null;
      end if;
      new.decided_at := now();
    elsif new.status = 'recusada' then
      new.decided_at := now();
      new.chosen_item_id := null;
    else
      new.sent_at := null;
      new.decided_at := null;
      new.chosen_item_id := null;
    end if;
  end if;
  return new;
end;
$$;

-- Salva a proposta inteira (cabeçalho, texto e itens) de uma vez. `p_id` nulo cria.
create or replace function public.proposal_save(p_id uuid, p_fields jsonb, p_items jsonb)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  v_id uuid := coalesce(p_id, gen_random_uuid());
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
    delete from public.proposal_items where proposal_id = p_id;
  end if;

  insert into public.proposal_items (proposal_id, position, line, billing, title, description, quantity, unit_cents, alternative)
  select v_id, (t.idx)::integer, t.item ->> 'line', t.item ->> 'billing', t.item ->> 'title',
         coalesce(t.item ->> 'description', ''), (t.item ->> 'quantity')::numeric, (t.item ->> 'unit_cents')::integer,
         coalesce((t.item ->> 'alternative')::boolean, false)
  from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) with ordinality as t (item, idx);

  return v_id;
end;
$$;

-- Tudo de uma proposta aprovada que o contrato precisa. Com planos alternativos, só o escolhido entra nos
-- itens (os outros eram opções, não compromisso).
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
    'items', coalesce((select jsonb_agg(jsonb_build_object(
        'line', i.line, 'billing', i.billing, 'title', i.title, 'description', i.description,
        'quantity', i.quantity, 'unit_cents', i.unit_cents) order by i.position)
      from public.proposal_items i
      where i.proposal_id = v_proposal.id and (not i.alternative or i.id = v_proposal.chosen_item_id)), '[]'::jsonb),
    'client', public.contract_client(v_proposal.client_id));
end;
$$;

-- Permissões -------------------------------------------------------------------------------------

alter table public.proposal_templates enable row level security;

grant select on public.proposal_templates to authenticated;
grant insert (id, name, description, body, is_active) on public.proposal_templates to authenticated;
grant update (name, description, body, is_active) on public.proposal_templates to authenticated;
grant delete on public.proposal_templates to authenticated;
grant all on public.proposal_templates to service_role;

grant insert (body) on public.proposals to authenticated;
grant update (body, chosen_item_id) on public.proposals to authenticated;
grant insert (alternative) on public.proposal_items to authenticated;
grant update (alternative) on public.proposal_items to authenticated;

create policy "Modelos de proposta: ver" on public.proposal_templates for select to authenticated
  using (public.has_perm('propostas', 1));
create policy "Modelos de proposta: criar" on public.proposal_templates for insert to authenticated
  with check (public.has_perm('propostas', 2));
create policy "Modelos de proposta: editar" on public.proposal_templates for update to authenticated
  using (public.has_perm('propostas', 2)) with check (public.has_perm('propostas', 2));
create policy "Modelos de proposta: excluir" on public.proposal_templates for delete to authenticated
  using (public.has_perm('propostas', 2));
