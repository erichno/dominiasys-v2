-- Regime tributário em Finanças e dados fiscais da empresa (pgTAP): npm run db:test
begin;
select plan(9);

select is((select tax_regime from public.fin_settings where id), 'simples', 'Finanças começa no Simples Nacional');
select is((select simples_annex from public.fin_settings where id), 'fator_r', 'anexo decidido pelo Fator R');
select throws_ok($$update public.fin_settings set tax_regime = 'xpto' where id$$, '23514', null, 'regime desconhecido é recusado');
select throws_ok($$update public.fin_settings set simples_rate_bps = 0 where id$$, '23514', null, 'alíquota informada precisa ser positiva');
select throws_ok($$insert into public.fin_categories (kind, name, counts_payroll) values ('entrada', 'Folha?', true)$$,
  '23514', null, 'só saída entra na folha do Fator R');
select lives_ok($$insert into public.fin_categories (kind, name, counts_payroll) values ('saida', 'Salários teste', true)$$,
  'saída de folha é aceita');
select throws_ok($$update public.company_profile set cnae = '62040' where id$$, '23514', null, 'CNAE tem 7 dígitos');
select ok(pg_get_functiondef('public.company_for_documents()'::regprocedure) like '%municipal_registration%',
  'documentos recebem a inscrição municipal');
select ok((select count(*) from public.company_profile where id and cnae ~ '^([0-9]{7})?$') = 1, 'perfil da empresa segue válido');

select * from finish();
rollback;
