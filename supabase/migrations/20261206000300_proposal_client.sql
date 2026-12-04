-- Dados do cliente para preencher o texto da proposta (como `contract_client`, mas para quem edita propostas:
-- cada funcionalidade lê só o que precisa, sem abrir a tabela de clientes).
create or replace function public.proposal_client(p_client uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.has_perm('propostas', 2) then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  return (
    select jsonb_build_object(
      'id', c.id, 'name', c.name, 'kind', c.kind, 'document', c.document, 'email', c.email, 'phone', c.phone,
      'city', c.city, 'state', c.state,
      'street', c.address_street, 'number', c.address_number, 'complement', c.address_complement,
      'district', c.address_district, 'zip', c.zip,
      'rep_name', c.rep_name, 'rep_document', c.rep_document, 'rep_role', c.rep_role,
      'contact', (select jsonb_build_object('name', k.name, 'role', k.role, 'email', k.email, 'phone', k.phone)
                  from public.client_contacts k where k.client_id = c.id
                  order by k.is_primary desc, k.created_at limit 1))
    from public.clients c where c.id = p_client);
end;
$$;

revoke execute on function public.proposal_client(uuid) from public, anon, authenticated;
grant execute on function public.proposal_client(uuid) to authenticated;
