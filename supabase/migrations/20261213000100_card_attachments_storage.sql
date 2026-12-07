-- Armazenamento dos anexos dos cards (ver 20261213000000): o bucket privado e quem pode ler, enviar e apagar.
--
-- O Storage cria as próprias tabelas depois de o banco subir. No projeto hospedado elas já existem; no banco
-- local (supabase start / db reset) as migrations rodam ANTES, então este arquivo não faz nada lá e avisa.
-- Local: `npm run db:reset` já reaplica depois (`npm run db:storage`). Pode rodar de novo à vontade.

do $$
begin
  if to_regclass('storage.buckets') is null or to_regclass('storage.objects') is null then
    raise notice 'Storage ainda não inicializado: bucket e políticas dos anexos NÃO foram criados. Rode "npm run db:storage".';
    return;
  end if;

  -- 50 MB por arquivo (limite padrão do Supabase). Sem restrição de tipo: o pedido é aceitar "outros arquivos";
  -- como o bucket é privado e servido de outro domínio, um HTML enviado não roda dentro do aplicativo.
  insert into storage.buckets (id, name, public, file_size_limit)
  values ('card-attachments', 'card-attachments', false, 52428800)
  on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit;

  execute 'drop policy if exists "Anexos: ver arquivo" on storage.objects';
  execute $p$create policy "Anexos: ver arquivo" on storage.objects for select to authenticated
    using (bucket_id = 'card-attachments' and public.attachment_path_level(name) >= 1)$p$;

  execute 'drop policy if exists "Anexos: enviar arquivo" on storage.objects';
  execute $p$create policy "Anexos: enviar arquivo" on storage.objects for insert to authenticated
    with check (bucket_id = 'card-attachments' and public.attachment_path_level(name) >= 2)$p$;

  execute 'drop policy if exists "Anexos: remover arquivo" on storage.objects';
  execute $p$create policy "Anexos: remover arquivo" on storage.objects for delete to authenticated
    using (bucket_id = 'card-attachments' and public.attachment_path_level(name) >= 2)$p$;
end;
$$;
