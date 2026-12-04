# Arquitetura

## Visão geral

Monorepo único (front + Supabase), organizado por **features** (pacotes verticais) e, dentro de cada feature com lógica, em **camadas hexagonais** (ports & adapters).

```
src/
  app/                 raiz de composição: config, DI (composition-root), registro de features, rotas
  shared/
    kernel/            tipos sem dependência (Result, contrato de FeatureManifest)
    infrastructure/    cliente Supabase (único ponto que o cria)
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
    workspace/         casca da área logada (menu por permissão, dashboard)
    landing/           página principal pública (conteúdo da Apresentação Comercial)
    business-lines/    Consulting/Solutions/Academy/Products (placeholders com permissão)
supabase/
  migrations/          schema: perfis, registro de features/permissões, auditoria, quadros
  functions/users/     Edge Function de gestão de usuários (+ rules.ts puro e testado)
  tests/               pgTAP: controle de acesso e quadros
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
