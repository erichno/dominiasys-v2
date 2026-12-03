-- Linhas de negócio da Domínia (Apresentação Comercial) como funcionalidades do painel.
-- Os módulos ainda são placeholders: aqui só nasce a permissão de cada um.
-- Padrão: admin edita, equipe não acessa até o superadmin liberar (menor privilégio).

select public.register_feature('consulting', 'Consulting', 'Diagnósticos, sessões de clareza e projetos viáveis', 100, 2, 0, false);
select public.register_feature('solutions', 'Solutions', 'Software sob medida, IA e automações', 110, 2, 0, false);
select public.register_feature('academy', 'Academy', 'Treinamentos de IA aplicada e carreira', 120, 2, 0, false);
select public.register_feature('products', 'Products', 'Produtos digitais próprios (ex.: RodaHub, em validação)', 130, 2, 0, false);
