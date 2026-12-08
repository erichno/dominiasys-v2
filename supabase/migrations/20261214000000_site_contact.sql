-- Contato pela página principal: quem visita o site deixa nome, e-mail e o que quer transformar, e a mensagem
-- cai na MESMA fila das fichas cadastrais (Clientes > Fichas), de onde a equipe converte em lead ou descarta.
--
-- Mesma regra de segurança da ficha (única porta pública de escrita do sistema):
--   * `anon` não acessa a tabela; só a função `submit_site_contact` (security definer) escreve;
--   * campo-armadilha (honeypot) descarta robôs em silêncio; limites por campo e do envio inteiro;
--   * freio global: no máximo 30 contatos por hora e 500 fichas/contatos pendentes;
--   * quem recebe aviso: a equipe que edita clientes (notificação no painel).

-- 1) A ficha passa a ter origem e interesse ---------------------------------------------------------------
alter table public.client_intakes
  add column source text not null default 'ficha' check (source in ('ficha', 'site')),
  add column interest text not null default '' check (char_length(interest) <= 60);

alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications
  add constraint notifications_kind_check check (kind in ('board_visit', 'card_comment', 'site_contact'));

-- 2) Envio público ------------------------------------------------------------------------------------------
create or replace function public.submit_site_contact(p jsonb, p_website text default '')
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_person text;
  v_company text;
  v_email text;
  v_phone text;
  v_interest text;
  v_message text;
begin
  if btrim(coalesce(p_website, '')) <> '' then
    return;
  end if;
  if p is null or jsonb_typeof(p) <> 'object' or octet_length(p::text) > 6000 then
    raise exception 'Não foi possível enviar. Confira os dados e tente de novo.' using errcode = 'P0001';
  end if;
  if (select count(*) from public.client_intakes where source = 'site' and submitted_at > now() - interval '1 hour') >= 30
     or (select count(*) from public.client_intakes where status = 'pendente') >= 500 then
    raise exception 'Muitos envios no momento. Tente novamente mais tarde.' using errcode = 'P0001';
  end if;

  v_person := public.intake_text(p, 'name', 120);
  if v_person = '' then
    raise exception 'Informe seu nome.' using errcode = 'P0001';
  end if;
  v_email := lower(public.intake_text(p, 'email', 160));
  if v_email !~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    raise exception 'Informe um e-mail válido.' using errcode = 'P0001';
  end if;
  v_company := public.intake_text(p, 'company', 120);
  v_phone := public.intake_text(p, 'phone', 30);
  v_interest := public.intake_text(p, 'interest', 60);
  if v_interest not in ('', 'Consulting', 'Solutions', 'Academy', 'Ainda não sei') then
    v_interest := '';
  end if;
  v_message := public.intake_text(p, 'message', 2000);
  if v_message = '' then
    raise exception 'Conte o que você quer transformar.' using errcode = 'P0001';
  end if;

  -- Com empresa informada, o cliente é a empresa e a pessoa vira o contato dela.
  insert into public.client_intakes (
    source, kind, name, email, phone, contact_name, contact_email, contact_phone, interest, message)
  values (
    'site',
    case when v_company = '' then 'pessoa' else 'empresa' end,
    case when v_company = '' then v_person else v_company end,
    v_email, v_phone,
    case when v_company = '' then '' else v_person end,
    case when v_company = '' then '' else v_email end,
    case when v_company = '' then '' else v_phone end,
    v_interest, v_message);
end;
$$;

-- 3) Aviso para a equipe ------------------------------------------------------------------------------------
create or replace function public.site_contact_notify()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.source <> 'site' then
    return null;
  end if;
  insert into public.notifications (user_id, kind, title, body, link)
  select p.id, 'site_contact',
    'Novo contato pelo site: ' || coalesce(nullif(new.contact_name, ''), new.name),
    left(case when new.interest = '' then '' else new.interest || ' · ' end || new.message, 400),
    '/painel/clientes/fichas'
  from public.profiles p
  where p.active and p.role in ('superadmin', 'admin', 'staff') and public.perm_level_of(p.id, 'clientes') >= 2;
  return null;
end;
$$;

create trigger site_contact_notify after insert on public.client_intakes
  for each row execute function public.site_contact_notify();

-- 4) Converter em lead: contato do site não tem CNPJ/CPF ---------------------------------------------------
create or replace function public.intake_convert(p_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v public.client_intakes;
  v_client uuid;
begin
  if not public.has_perm('clientes', 2) then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  select * into v from public.client_intakes where id = p_id for update;
  if not found then
    raise exception 'Ficha não encontrada.' using errcode = 'P0001';
  end if;
  if v.status <> 'pendente' then
    raise exception 'Esta ficha já foi tratada.' using errcode = 'P0001';
  end if;
  if v.document <> '' and exists (select 1 from public.clients where document = v.document) then
    raise exception 'Já existe um cliente com este CNPJ/CPF. Descarte a ficha ou atualize o cliente existente.'
      using errcode = 'P0001';
  end if;

  insert into public.clients (
    kind, name, document, email, phone, stage, city, state,
    address_street, address_number, address_complement, address_district, zip,
    rep_name, rep_document, rep_role, notes)
  values (
    v.kind, v.name, nullif(v.document, ''), nullif(v.email, ''), nullif(v.phone, ''), 'lead', v.city, v.state,
    v.address_street, v.address_number, v.address_complement, v.address_district, v.zip,
    v.rep_name, v.rep_document, v.rep_role,
    case
      when v.message = '' and v.interest = '' then ''
      else (case when v.source = 'site' then 'Contato pelo site' else 'Mensagem enviada na ficha' end)
        || (case when v.interest = '' then '' else ' (interesse: ' || v.interest || ')' end)
        || (case when v.message = '' then '' else ': ' || v.message end)
    end)
  returning id into v_client;

  if v.contact_name <> '' then
    insert into public.client_contacts (client_id, name, role, email, phone, is_primary)
    values (v_client, v.contact_name, v.contact_role, nullif(v.contact_email, ''), nullif(v.contact_phone, ''), true);
  end if;

  update public.client_intakes
  set status = 'convertida', client_id = v_client, reviewed_by = auth.uid(), reviewed_at = now()
  where id = p_id;
  return v_client;
end;
$$;

revoke execute on function public.submit_site_contact(jsonb, text), public.site_contact_notify()
from public, anon, authenticated;
grant execute on function public.submit_site_contact(jsonb, text) to anon, authenticated;
grant execute on function public.intake_convert(uuid) to authenticated;
