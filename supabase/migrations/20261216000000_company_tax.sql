-- Regime tributário (Simples Nacional) em Finanças e dados fiscais da empresa.
--
-- A Domínia é ME/EPP optante pelo Simples Nacional e emite NFS-e (São José dos Campos/SP; ISS no DAS). Por isso:
--   * Finanças troca o "limite MEI" pelo regime tributário: Simples Nacional, anexo pelo Fator R (CNAE 6204-0/00,
--     consultoria em TI: Anexo V, ou III com folha ≥ 28% da receita), início de atividade (para o RBT12 dos
--     primeiros meses) e, se o contador informar, a alíquota efetiva exata. O limite MEI continua para quem for MEI.
--   * Categorias de saída podem entrar na FOLHA do Fator R (salários, pró-labore, encargos — não terceiros PJ).
--   * O perfil da empresa ganha inscrição municipal, CNAE e o serviço da NFS-e, e é preenchido com os dados da
--     NFS-e nº 2/E (06/2026) onde ainda estiver vazio (nada já preenchido é sobrescrito).

-- Finanças -----------------------------------------------------------------------------------------

alter table public.fin_settings
  add column tax_regime text not null default 'simples' check (tax_regime in ('simples', 'mei', 'presumido', 'real')),
  add column simples_annex text not null default 'fator_r' check (simples_annex in ('III', 'V', 'fator_r')),
  add column activity_start date,
  add column simples_rate_bps integer check (simples_rate_bps between 1 and 10000);

update public.fin_settings set tax_regime = 'simples', simples_annex = 'fator_r' where id;

alter table public.fin_categories
  add column counts_payroll boolean not null default false,
  add constraint fin_categories_payroll_saida check (not counts_payroll or kind = 'saida');

-- Saídas que já existem com nome de folha (salário, pró-labore, encargos, INSS, FGTS) entram no Fator R.
update public.fin_categories
   set counts_payroll = true
 where kind = 'saida' and name ~* '(sal[áa]rio|pr[óo].?labore|encargo|folha|inss|fgts)';

-- Empresa ------------------------------------------------------------------------------------------

alter table public.company_profile
  add column municipal_registration text not null default '' check (char_length(municipal_registration) <= 30),
  add column cnae text not null default '' check (cnae = '' or cnae ~ '^[0-9]{7}$'),
  add column service_code text not null default '' check (char_length(service_code) <= 10),
  add column service_description text not null default '' check (char_length(service_description) <= 160);
grant update (municipal_registration, cnae, service_code, service_description) on public.company_profile to authenticated;

update public.company_profile set
  legal_name = coalesce(nullif(legal_name, ''), 'DOMINIA CONSULTORIA EM TECNOLOGIA DA INFORMACAO LTDA'),
  document = coalesce(nullif(document, ''), '66780518000101'),
  municipal_registration = coalesce(nullif(municipal_registration, ''), '481357'),
  cnae = coalesce(nullif(cnae, ''), '6204000'),
  service_code = coalesce(nullif(service_code, ''), '01.06'),
  service_description = coalesce(nullif(service_description, ''), 'Assessoria e consultoria em informática'),
  address_street = coalesce(nullif(address_street, ''), 'Rua Jesus Garcia'),
  address_number = coalesce(nullif(address_number, ''), '151'),
  address_complement = coalesce(nullif(address_complement, ''), 'Apartamento 82, Condomínio Royal Park'),
  zip = coalesce(nullif(zip, ''), '12246875'),
  city = coalesce(nullif(city, ''), 'São José dos Campos'),
  state = coalesce(nullif(state, ''), 'SP'),
  phone = coalesce(nullif(phone, ''), '(12) 3929-3361')
where id;

-- Os campos novos também valem como variáveis de propostas e contratos.
create or replace function public.company_for_documents()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not (public.has_perm('propostas', 2) or public.has_perm('contratos', 2) or public.has_perm('empresa', 1)) then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  return (
    select jsonb_build_object(
      'legal_name', c.legal_name, 'document', c.document,
      'street', c.address_street, 'number', c.address_number, 'complement', c.address_complement,
      'district', c.address_district, 'zip', c.zip, 'city', c.city, 'state', c.state,
      'phone', c.phone, 'email', c.email,
      'rep_name', c.rep_name, 'rep_document', c.rep_document, 'rep_role', c.rep_role,
      'pix_key', c.pix_key, 'bank', c.bank, 'beneficiary', c.beneficiary,
      'municipal_registration', c.municipal_registration, 'cnae', c.cnae,
      'service_code', c.service_code, 'service_description', c.service_description)
    from public.company_profile c where c.id);
end;
$$;
revoke execute on function public.company_for_documents() from public, anon;
grant execute on function public.company_for_documents() to authenticated;
