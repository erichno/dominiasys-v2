-- Anexos nos cards: imagens, vídeos, documentos, planilhas e qualquer outro arquivo.
--
--   * os arquivos ficam no bucket PRIVADO `card-attachments` (Supabase Storage), em `<card_id>/<anexo>-<nome>`
--     (o bucket e as políticas do Storage estão na migration 20261213000100);
--   * `card_attachments` guarda o que a tela mostra (nome original, tipo, tamanho, quem enviou);
--   * quem EDITA os quadros (nível 2) envia e remove; quem só VÊ (equipe com nível 1 ou convidado de um
--     quadro compartilhado) abre e baixa — a mesma regra dos demais dados do card (`board_level`);
--   * o histórico do card registra cada anexo incluído ou removido.
--
-- O navegador nunca recebe um endereço público: abre e baixa por link assinado e de curta duração, gerado
-- só depois de o banco confirmar que a pessoa enxerga o card.

-- 1) Tabela ---------------------------------------------------------------------------------------------
create table public.card_attachments (
  id uuid primary key default gen_random_uuid(),
  card_id uuid not null references public.cards (id) on delete cascade,
  file_name text not null check (char_length(btrim(file_name)) between 1 and 255),
  mime_type text not null default 'application/octet-stream' check (char_length(mime_type) <= 150),
  size_bytes bigint not null check (size_bytes > 0 and size_bytes <= 52428800),
  -- Sempre dentro da "pasta" do próprio card: é isso que as políticas do Storage conferem.
  storage_path text not null unique check (storage_path like card_id::text || '/%' and char_length(storage_path) <= 400),
  uploaded_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create index card_attachments_card_idx on public.card_attachments (card_id, created_at);

alter table public.card_attachments enable row level security;

grant select, delete on public.card_attachments to authenticated;
grant insert (id, card_id, file_name, mime_type, size_bytes, storage_path) on public.card_attachments to authenticated;
grant all on public.card_attachments to service_role;

create policy "Anexos: ver" on public.card_attachments for select to authenticated
  using (public.card_board_level(card_id) >= 1);
create policy "Anexos: enviar" on public.card_attachments for insert to authenticated
  with check (public.card_board_level(card_id) >= 2);
create policy "Anexos: remover" on public.card_attachments for delete to authenticated
  using (public.card_board_level(card_id) >= 2);

-- Um card não vira depósito: no máximo 30 anexos.
create or replace function public.card_attachments_limit()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.card_attachments where card_id = new.card_id) >= 30 then
    raise exception 'Cada card aceita até 30 anexos. Remova algum para enviar outro.';
  end if;
  return new;
end;
$$;

create trigger card_attachments_limit before insert on public.card_attachments
  for each row execute function public.card_attachments_limit();

-- Histórico: quem anexou ou removeu o quê.
create or replace function public.card_attachments_log()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_card uuid := coalesce(new.card_id, old.card_id);
  v_board uuid;
begin
  -- Apagar o card apaga os anexos em cascata: nada a registrar.
  select board_id into v_board from public.cards where id = v_card;
  if v_board is null then
    return null;
  end if;
  perform public.log_card_event(
    v_card, v_board,
    case tg_op when 'INSERT' then 'attachment_added' else 'attachment_removed' end,
    null, coalesce(new.file_name, old.file_name));
  return null;
end;
$$;

create trigger card_attachments_log after insert or delete on public.card_attachments
  for each row execute function public.card_attachments_log();

-- 2) Caminho do arquivo no Storage: a "pasta" é o id do card (bucket e políticas: migration seguinte)
-- Nível de acesso ao card dono do caminho (0 se o caminho não começa por um id de card válido).
create or replace function public.attachment_path_level(p_name text)
returns integer language sql stable security definer set search_path = '' as $$
  select case
    when split_part(p_name, '/', 1) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then public.card_board_level(split_part(p_name, '/', 1)::uuid)
    else 0
  end;
$$;

revoke execute on function
  public.attachment_path_level(text), public.card_attachments_limit(), public.card_attachments_log()
from public, anon, authenticated;
grant execute on function public.attachment_path_level(text) to authenticated;
