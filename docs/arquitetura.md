# Arquitetura

## Visão geral

Monorepo único (front + Supabase), organizado por **features** (pacotes verticais) e, dentro de cada feature com lógica, em **camadas hexagonais** (ports & adapters).

```
src/
  app/                 raiz de composição: config, DI (composition-root), registro de features, rotas
  shared/
    kernel/            tipos e utilitários sem dependência (Result, FeatureManifest, dinheiro/datas, useLoad)
    infrastructure/    cliente Supabase (único ponto que o cria) e tradução de erros do PostgREST
    ui/                FRONTEIRA do design system (index.ts) + provisional/ (a ser substituído)
  features/
    access-control/    login, sessão, permissões, gestão de usuários  ← feature "de verdade"
      domain/          regras puras: Role, AccessLevel, AccessPolicy, credenciais, regras de equipe
      application/     portas (AuthGateway, AccessRepository, TeamGateway) e casos de uso
      infrastructure/  adaptadores Supabase das portas
      presentation/    React: AuthProvider, ProtectedRoute, RequirePermission, telas
      testing/         fakes em memória das portas
    boards/            quadros Kanban/Scrum: colunas, cards, rótulos, checklist, comentários, histórico
      domain/          regras puras: posição fracionária, plano de arrastar (planMove), filtros, hierarquia história/filho, validações
      application/     portas (BoardRepository, CardRepository) e casos de uso
      infrastructure/  adaptadores Supabase (PostgREST + RLS), com tradução de erros do banco
      presentation/    React: lista, quadro (dnd-kit), painel do card; hooks de estado
      testing/         fakes em memória das portas
    clients/           clientes (empresa ou pessoa) e contatos
    proposals/         propostas comerciais com itens por linha de negócio (Consulting/Solutions/Academy/Products)
    contracts/         modelos de contrato com variáveis/parâmetros, contratos gerados da proposta, marcos e parcelas, impressão/PDF
    company/           perfil da Domínia (contratada), usado como variáveis nos documentos
    workspace/         casca da área logada (menu por permissão, dashboard)
    landing/           página principal pública (conteúdo da Apresentação Comercial)
    business-lines/    Consulting/Solutions/Academy/Products (placeholders com permissão)
supabase/
  migrations/          schema: perfis, registro de features/permissões, auditoria, quadros, comercial
  functions/users/     Edge Function de gestão de usuários (+ rules.ts puro e testado)
  tests/               pgTAP: controle de acesso, quadros e comercial
```

## Regra de dependência (verificada por `npm run check:architecture`)

```
presentation ─┐
              ├─▶ application ─▶ domain ─▶ (nada)
infrastructure┘
```

- `domain`: sem React, sem Supabase, sem outras camadas.
- `application`: define **portas** (interfaces) e **casos de uso**; só conhece `domain`.
- `infrastructure`: implementa as portas (hoje, Supabase). Trocar o backend = reescrever só esta camada e a composição.
- `presentation`: React; nunca importa `infrastructure`.
- Uma feature só importa outra pelo `index.ts` público.
- Só `src/app` (composition root) conhece os adaptadores concretos.
- `@/shared/ui` é o único caminho para componentes visuais.

Benefício prático: os casos de uso e as telas de acesso são testados com fakes em memória (`testing/fakes.ts`), sem Docker nem rede.

## Permissões — fonte única no banco

```
profiles.role + profiles.permissions (jsonb)       features (key, admin_level, staff_level, superadmin_only…)
            └──────────── perm_level_of(profile, feature) ────────────┘
                              │
          ┌───────────────────┼─────────────────────────┐
     RLS (has_perm)   Edge Functions (requirePerm)   my_permissions() → AccessPolicy → menu/rotas
```

Lições do projeto de referência aplicadas aqui:

1. **Registro em tabela, não em função.** Lá, cada feature nova reescrevia `feature_list()`/`role_default()` (15 e 11 vezes) e uma regressão apagou permissões de outras features. Aqui `register_feature()` é aditivo e idempotente; `check:features` bloqueia a reescrita das funções de regra.
2. **Menor privilégio desde a primeira migration** (default privileges revogados; `EXECUTE` explícito). O teste pgTAP pegou um caso em que `ALTER DEFAULT PRIVILEGES … IN SCHEMA` não remove o `EXECUTE` de `PUBLIC`.
3. **Conta desativada** zera permissões no banco (`profiles.active`), além de banir no Auth.
4. **Papel nunca vem de metadados do usuário** (o gatilho `handle_new_user` sempre cria `staff`).

## Quadros (feature `boards`)

Segue o recurso "Atividades" do projeto de referência, com estas decisões:

- **Permissão `quadros`** (ver = 1, editar = 2), aplicada por RLS em todas as tabelas. Admin e equipe editam por padrão; o superadmin restringe por pessoa. Comentar só exige poder _ver_.
- **O banco faz o que não pode ser esquecido nem forjado**: numeração `#N` por quadro, `completed_at` ao entrar em coluna "concluído", regras de hierarquia (só _história_ tem filhos, 2 níveis, mesmo quadro), coluna/rótulo do mesmo quadro do card e o **histórico** (gatilhos; o navegador não escreve em `card_activity_log`). No projeto de referência o histórico era gravado pelo cliente, "melhor esforço".
- **Privilégios por coluna**: `created_by`/`user_id` vêm de `auth.uid()`; `card_number` e `completed_at` não são graváveis pelo navegador.
- **Responsáveis** numa única tabela (`card_assignees`); o projeto de referência mantinha também `cards.assignee_id` sincronizado por compatibilidade de publicação, que aqui não existe. A lista de pessoas vem de `board_people()` (só id/nome/papel de quem vê os quadros).
- **Escritas sem permissão não dão erro no RLS** (afetam 0 linhas). O adaptador trata "nenhuma linha afetada" como falha (`fromWrite`), em vez de mostrar sucesso falso.
- **Arrastar**: `domain/drag.ts` calcula coluna e posição (subindo entra antes do alvo; descendo, depois). A tela aplica a mudança na hora e reverte (`reload`) se o servidor recusar. Quem só vê recebe cards comuns (sem atributos de arrastável).
- **Fora desta rodada** (existem na referência): compartilhar quadro com colaboradores externos (papel `collaborator`, tabela `board_members` e Edge Function `board-share`), importar pendências em lote, visão "Todos os cards", anexos de imagem e imagem de fundo (dependem de Storage).

## Comercial: clientes, propostas e contratos (features `clients`, `proposals`, `contracts`)

Três features independentes (cada uma com a própria permissão: `clientes`, `propostas`, `contratos`; admin edita, equipe vê clientes e propostas), no grupo de menu **Comercial**. Decisões:

- **Sem dependência entre elas.** Uma feature não importa a outra. Proposta e contrato precisam do nome do cliente, e o contrato precisa de dados da proposta: isso entra por portas próprias (`ClientDirectory`, `ContractSources`), implementadas na infraestrutura por **funções do banco** que devolvem só o necessário (`client_options`, `contract_sources`, `contract_source`, `contract_client`). Assim quem tem só `propostas` não abre a tabela de clientes, e um contrato não depende do código das propostas. Os links entre telas são só URLs (`/painel/contratos/novo?proposta=…`).
- **Nada se apaga por engano.** Cliente é arquivado; só proposta em rascunho se exclui; contrato não se exclui (cancela-se, com motivo).
- **A situação é regida por gatilhos** (o navegador pode tentar qualquer `PATCH`): transições válidas (`rascunho → enviada → aprovada | recusada`; contrato `rascunho → enviado → assinado`, cancelável), carimbos de data feitos pelo servidor e **congelamento**: proposta/contrato fora do rascunho não mudam de conteúdo (é preciso reabrir). Contrato assinado ou cancelado é definitivo. Só proposta _aprovada_ gera contrato, e para o mesmo cliente.
- **Proposta salva por inteiro** na função `proposal_save` (cabeçalho + itens numa transação, `SECURITY INVOKER`: RLS e grants valem como se o navegador escrevesse direto). Numeração (`PROP-0001`, `CONT-0001`) e autor vêm do servidor.
- **Itens por linha de negócio** com cobrança `unico`, `mensal` ou `hora`. O domínio (`pricing.ts`) separa o _valor inicial_ (único + horas, menos desconto) da _recorrência mensal_; valores trafegam em **centavos inteiros**.
- **Contrato = texto congelado.** O modelo (`contract_templates`) usa variáveis `{{cliente_nome}}`, `{{proposta_valor_total}}`…; ao gerar, o texto é preenchido e salvo, e dali em diante não depende mais do modelo nem da proposta. Dado que falta vira `[preencher: …]`, destacado no documento, e **bloqueia o envio** até ser resolvido. Variável desconhecida no modelo é recusada ao salvar o modelo (erro de digitação). O texto usa uma sintaxe mínima (`# ` título, `- ` lista), renderizada como React — nada de HTML de entrada, sem sanitização a manter.
- **PDF = impressão do navegador** (`@media print` esconde menu e cabeçalho; `Paper` do design system é a folha clara; `---` no texto quebra a página). Assinatura é _registrada_ (quem, quando) — não há assinatura eletrônica nem área do cliente.
- Os **modelos de partida** (`starter-template.ts`) são pontos de partida, não aconselhamento jurídico: revisar com quem responde juridicamente pela Domínia. Cláusulas específicas de um projeto (IA, capacidades…) entram no texto do modelo ou no escopo da proposta.

### Preenchimento dinâmico (proposta e contrato)

- **Motor único no kernel** (`shared/kernel/template.ts`): `{{variavel}}` com catálogo por documento. Variável _conhecida mas vazia_ vira `[preencher: …]` e bloqueia o envio; variável _desconhecida_ é recusada ao salvar o modelo. Renderiza como React (`RichText`), nunca como HTML de entrada.
- **Parâmetros** (`ParamDef`: texto, quantidade, valor, texto longo) são variáveis que a pessoa preenche ao gerar o documento, com padrão (o foro assume a cidade da Domínia). Quantidade sai "60 (sessenta)" e valor, "R$ 150,00"; valores monetários também saem por extenso (`shared/kernel/words.ts`).
- **Marcos e parcelas** (`contracts/domain/schedule.ts`): o cronograma divide o valor total em parcelas mensais; os centavos que sobram vão para a última.
- **Dados das partes** (`shared/kernel/party-values.ts`): cliente e Domínia viram variáveis a partir de um instantâneo; proposta e contrato não dependem do código um do outro, só do que o banco devolve (`proposal_client`, `contract_client`, `company_for_documents`).
- **Planos alternativos**: itens marcados como alternativa não somam no total; a aprovação exige escolher um plano (o gatilho do banco confere) e só o plano escolhido segue para o contrato.

### Ficha cadastral pública

- Única escrita sem login: a função `submit_client_intake(p jsonb, p_website text)`. Nada de acesso direto às tabelas para `anon`. Proteções: campo isca (`website`), limite de 10 000 bytes no payload e por campo, limite global (60 envios/hora e 500 pendentes) e leitura apenas por quem tem `clientes` ≥ 2.
- A equipe revisa a fila e **converte** (`intake_convert` cria o cliente como lead e o contato principal; documento duplicado é recusado) ou **descarta** com motivo.
- Não há CAPTCHA nem e-mail de confirmação; se houver abuso, o próximo passo é um desafio (Turnstile) na frente da função.

- **Fora desta rodada**: área do cliente (aprovar proposta e assinar online), assinatura eletrônica, editor rico e importação de .docx, cobrança/pagamentos, anexos na ficha pública, parcelas desiguais.

## Governança de usuários

Decidida no servidor (`supabase/functions/users/rules.ts`, pura e testada) e espelhada no front (`domain/team-rules.ts`) só para esconder o que seria recusado:

- só superadmin cria/altera/desativa/redefine senha de admin e superadmin;
- ninguém altera o próprio papel nem desativa a si mesmo;
- sempre ≥ 1 superadmin ativo (função + gatilho `protect_last_superadmin`);
- permissões enviadas são filtradas por `features` e níveis válidos;
- tudo vai para `access_audit_log` (append-only; ninguém, nem a chave de serviço, altera/apaga).

## Testes

| Camada                            | Ferramenta                 | Onde                                     |
| --------------------------------- | -------------------------- | ---------------------------------------- |
| domínio, casos de uso, telas      | Vitest (+ Testing Library) | `src/**/*.test.ts(x)`                    |
| regras da Edge Function           | Vitest                     | `supabase/functions/users/rules.test.ts` |
| banco (RLS, permissões, gatilhos) | pgTAP                      | `supabase/tests/*.sql`                   |
| fronteiras de arquitetura         | script                     | `scripts/check-architecture.mjs`         |
