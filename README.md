# Domínia — sistema

Base da aplicação da Domínia: **página principal pública**, **área logada** e **controle de acesso** com perfil de **superadmin**.

React 19 + Vite + TypeScript · Supabase (Auth, Postgres com RLS, Edge Functions) · deploy na Vercel.
Estrutura e padrão de acesso inspirados no repositório `milenacavichi`; identidade visual própria; banco Supabase próprio.

- Arquitetura (hexagonal, features, permissões): [docs/arquitetura.md](docs/arquitetura.md)
- Design system: esta aplicação **não** cria componentes de marca — ela consome o repositório do design system pela fronteira `src/shared/ui` (ver [Design system](#design-system)).

## Rodando localmente

Requer Node 22+, Docker e a [Supabase CLI](https://supabase.com/docs/guides/cli).

```bash
npm install
npm run db:start        # Supabase local no Docker (aplica as migrations)
npm run setup:local     # gera .env.local e supabase/functions/.env
npm run user:superadmin -- voce@dominia.com.br "Seu Nome"   # pede a senha (mín. 10 caracteres)
npm run functions:serve # (outro terminal) Edge Function `users`
npm run dev             # http://localhost:5173
```

| Serviço                                  | URL                                                       |
| ---------------------------------------- | --------------------------------------------------------- |
| API                                      | http://127.0.0.1:56421                                    |
| Studio                                   | http://127.0.0.1:56423                                    |
| Mailpit (e-mails de convite/recuperação) | http://127.0.0.1:56424                                    |
| Postgres                                 | `postgresql://postgres:postgres@127.0.0.1:56422/postgres` |

As portas usam a faixa 564xx para não colidir com outras stacks Supabase na máquina.

## Controle de acesso

- **Papéis** (`profiles.role`): `superadmin`, `admin`, `staff`. Cadastro público **desligado**; contas nascem só pelo painel (Usuários) ou pelo script de superadmin.
- **Funcionalidades** (tabela `features`): cada uma tem padrão por papel (`admin_level`, `staff_level`) e pode ser ajustada por pessoa (`profiles.permissions`). Níveis: 0 sem acesso · 1 ver · 2 editar.
- **A regra vale no banco** (`perm_level` / `has_perm`, usados no RLS e nas Edge Functions). O front só espelha para montar menu e rotas.
- **Superadmin**: acesso total; único que cria/altera/desativa administradores e superadmins; funcionalidades `superadmin_only` (ex.: Configurações) são só dele.
- **Governança**: ninguém altera o próprio papel nem se desativa; sempre resta ≥ 1 superadmin (Edge Function **e** gatilho no banco); conta desativada perde as permissões imediatamente (não espera o token expirar); toda mudança é gravada em `access_audit_log` (append-only).
- **Menor privilégio**: tabelas nascem sem acesso para `anon`/`authenticated`; o navegador só edita o próprio nome; papel/permissões só mudam pela chave de serviço.

### Primeiro superadmin

```bash
npm run user:superadmin -- <email> [nome]            # senha pedida no terminal, sem eco
SUPERADMIN_PASSWORD=... npm run user:superadmin -- <email> [nome] --yes   # automação
```

Para **produção**, defina `SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY` no terminal (nunca em `.env` do front nem no repositório). Fora do ambiente local o script mostra o destino e pede confirmação.

## Quadros

Menu **Trabalho → Quadros** (permissão `quadros`): quadros Kanban/Scrum com colunas editáveis, cards arrastáveis, tipos (tarefa, bug, melhoria, história com cards filhos), prioridade, prazo, vários responsáveis, rótulos, checklist, comentários e histórico, além de busca e filtros. Detalhes e decisões em [docs/arquitetura.md](docs/arquitetura.md#quadros-feature-boards).

## Comercial

Menu **Comercial** (permissões `clientes`, `propostas`, `contratos` e `empresa`). O fluxo é **cadastro → proposta → contrato**, e cada etapa reaproveita os dados da anterior:

1. **Empresa** (`/painel/empresa`): os dados da Domínia (razão social, CNPJ, endereço, representante legal, PIX e banco). Entram como variáveis `{{empresa_*}}` na proposta e no contrato — nenhum dado real fica no código.
2. **Clientes**: empresa ou pessoa (CNPJ/CPF validados), endereço, representante legal, situação, contatos, busca e arquivamento. O cadastro pode ser **direto** (equipe) ou chegar pela **ficha cadastral pública**: o link `/ficha-cadastral` (sem login) recebe os dados do cliente e cai na fila **Fichas recebidas**, onde a equipe revisa, **converte em cliente** ou descarta. A porta pública é só uma função do banco (`submit_client_intake`), com campo isca, limite de tamanho e limite global de envios; ninguém sem login lê nada.
3. **Propostas**: itens por linha de negócio com cobrança única, mensal ou por hora; **planos alternativos** (o cliente escolhe um na aprovação); texto a partir de **modelos** (`propostas/modelos`) com variáveis e parâmetros; rascunho → enviada → aprovada/recusada; documento imprimível (PDF).
4. **Contratos**: modelos com variáveis, contrato gerado de uma proposta aprovada (ou avulso) com **preenchimento dinâmico** — dados do cliente e da Domínia, valores por extenso, **parâmetros** (prazos, garantia, foro…), **marcos** de entrega e **parcelas** (cronograma gerado do valor total). Dado que falta vira `[preencher: …]`, destacado, e bloqueia o envio. Há dois textos de partida (desenvolvimento com anexos e manutenção); revise-os com o jurídico antes de usar. Envio, registro de assinatura, cancelamento e impressão/PDF.

Sintaxe dos textos dos modelos: `# ` título, `- ` lista, `**negrito**`, `---` quebra de página, `{{variavel}}`.

Decisões em [docs/arquitetura.md](docs/arquitetura.md#comercial-clientes-propostas-e-contratos-features-clients-proposals-contracts).

## Supabase (produção)

1. Crie o projeto (conta própria da Domínia — não reutilize o do `milenacavichi`).
2. `supabase link --project-ref <ref>` e `supabase db push` (aplica as migrations).
3. **Authentication → Providers**: mantenha **Email habilitado** e desative **Allow new users to sign up**. ⚠️ Não desative o provedor de e-mail: isso impede o login de todos. (No `config.toml` local, `[auth.email] enable_signup` é o liga/desliga do _provedor_; o cadastro público é `[auth] enable_signup`.)
4. **Authentication → URL Configuration**: cadastre a URL de produção (e `http://localhost:5173`) em Site URL / Redirect URLs — o convite e a recuperação de senha voltam para `/definir-senha`.
5. Política de senha: mínimo de 10 caracteres (alinhado a `PASSWORD_MIN_LENGTH` no front e às regras da função).
6. `supabase secrets set ALLOWED_ORIGINS=https://<dominio-de-producao>` e `supabase functions deploy users`.
7. SMTP próprio (o e-mail padrão do Supabase é limitado e só serve para testes).
8. Crie o primeiro superadmin (acima) e **ative 2FA** quando a feature existir (ver "Próximos passos").

## Vercel

Importe o repositório; cadastre `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` e (opcional) `VITE_CONTACT_URL`. O `vercel.json` já traz cabeçalhos de segurança (CSP, HSTS, X-Frame-Options…) e o rewrite da SPA. A anon key é pública por desenho; **nunca** use a `service_role` no front.

## Scripts

| Comando                      | O que faz                                                               |
| ---------------------------- | ----------------------------------------------------------------------- |
| `npm run verify`             | formatação + lint + tipos + arquitetura + registro de features + testes |
| `npm test`                   | Vitest (domínio, casos de uso, telas, regras da Edge Function)          |
| `npm run db:test`            | testes pgTAP do controle de acesso no banco (precisa do `db:start`)     |
| `npm run check:architecture` | falha se uma camada/feature violar a regra de dependência               |
| `npm run check:features`     | manifests × `register_feature`; bloqueia reescrita da regra de acesso   |

## Design system

Toda tela importa componentes visuais **somente** de `@/shared/ui`. A componentização da marca vive no repositório do design system da Domínia. Enquanto ele não existe, `src/shared/ui/provisional/` oferece primitivas mínimas (Button, TextField, Alert…) com os tokens da marca (extraídos do `dominia-landing` e da Apresentação Comercial) — **para serem substituídas**:

```ts
// src/shared/ui/index.ts
export * from '@dominia/design-system' // e apagar ./provisional
```

O `check:architecture` impede importar `provisional` de qualquer outro lugar, então a troca é de uma linha. O logo (`public/brand/dominia-mark.png`) é um bitmap pequeno extraído do PDF: substitua pelo vetorial do design system.

## Adicionando uma funcionalidade ao painel

1. Migration: `select public.register_feature('<chave>', 'Rótulo', 'Dica', <posição>, <admin 0-2>, <equipe 0-2>);` — **nunca** reescreva as funções de permissão.
2. `src/features/<chave>/` com `manifest.ts` (menu + rotas) e `index.ts` (API pública).
3. Acrescente o manifest em `src/app/feature-registry.ts`. Menu, dashboard e rotas se montam sozinhos, já protegidos por `RequirePermission`.
4. Servidor: `requirePerm(req, '<chave>', 2)` de `supabase/functions/_shared/auth.ts`.

## Próximos passos (fora desta base)

- **2FA (TOTP) obrigatório para superadmin/admin** — o reference tem `mfa_blocked()` em `perm_level`; não foi portado aqui.
- Tela de leitura da trilha de auditoria (os dados já são gravados).
- Comercial: área do cliente (aprovar proposta e assinar online), assinatura eletrônica, editor rico/importação de .docx, cobrança/pagamentos e ficha pública com anexos (ver docs/arquitetura.md).
- Quadros: compartilhar com colaboradores externos, importar pendências em lote, visão "Todos os cards", anexos e imagem de fundo (ver docs/arquitetura.md).
- Substituir `provisional` pelo pacote do design system e o logo pelo vetorial.
- Canais oficiais de contato: defina `VITE_CONTACT_URL` (o portfólio marca como pendente "inserir antes da distribuição comercial").
- O bundle inicial (~150 kB gzip) inclui o cliente Supabase mesmo na página pública; se o desempenho da landing virar prioridade, carregue `AuthProvider`/composição sob demanda nas rotas não públicas.
