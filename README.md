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
npm run functions:serve # (outro terminal) Edge Functions `users` e `ai-settings`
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

**Visão geral — Todos os cards.** Em **Quadros → Todos os cards** você vê os cards de todos os quadros juntos (colunas de mesmo nome reunidas), com filtros por quadro, responsável, tipo e rótulo e o andamento/atrasos de cada quadro. Clicar num card abre o quadro dele com o card aberto.

**Compartilhar um quadro.** No quadro, **Compartilhar**: informe o e-mail (e o nome, se a pessoa ainda não tem conta) e escolha **convidar por e-mail** ou **definir uma senha** (há "Gerar senha"). A pessoa entra em `/login` e cai só nos quadros dela (`/quadros`): vê os cards em modo leitura e **comenta**; não vê nada do resto do sistema e não edita nada. Na lista "Quem tem acesso" você vê se ela já entrou, quando entrou pela primeira vez, o último acesso e quantas vezes, e pode redefinir a senha ou remover o acesso (sem nenhum quadro, o login dela é bloqueado). **Você é avisado** a cada entrada e a cada comentário dela, em **Notificações** (contador no menu). Precisa da função `board-share` publicada (`supabase functions deploy board-share`); o convite por e-mail só chega se o envio de e-mails do projeto Supabase estiver configurado — sem isso, use "definir senha" e passe o link e a senha à pessoa.

**Importar lista (IA).** No quadro, **Importar lista**: cole as pendências (uma por linha, anotações de reunião, mensagens…) e escolha **Separar com IA** ou **Separar sem IA** (por linha; reconhece “Nome:”, “@nome”, prazos como 25/11 e “urgente”). Você **revisa** cada item — título, descrição, prioridade, coluna, prazo e responsáveis (reconhecidos pelos nomes das pessoas do quadro; nome ambíguo vira aviso, nunca palpite) —, desmarca ou remove o que não quiser, e só então **Criar N cards**; a criação é atômica (tudo ou nada). Pendência parecida com um card em aberto vem desmarcada, com aviso. Precisa de um modelo escolhido na Central de IA para o uso _Quadros: importar lista de pendências_ (ou no uso padrão) e da função `ai-board-import` publicada (`supabase functions deploy ai-board-import`); sem isso, “Separar sem IA” continua funcionando. Só os nomes das pessoas e os títulos dos cards em aberto vão para a IA.

## Comercial

Menu **Comercial** (permissões `clientes`, `propostas`, `contratos` e `empresa`). O fluxo é **cadastro → proposta → contrato**, e cada etapa reaproveita os dados da anterior:

1. **Empresa** (`/painel/empresa`): os dados da Domínia (razão social, CNPJ, endereço, representante legal, PIX e banco). Entram como variáveis `{{empresa_*}}` na proposta e no contrato — nenhum dado real fica no código.
2. **Clientes**: empresa ou pessoa (CNPJ/CPF validados), endereço, representante legal, situação, contatos, busca e arquivamento. O cadastro pode ser **direto** (equipe) ou chegar pela **ficha cadastral pública**: o link `/ficha-cadastral` (sem login) recebe os dados do cliente e cai na fila **Fichas recebidas**, onde a equipe revisa, **converte em cliente** ou descarta. A porta pública é só uma função do banco (`submit_client_intake`), com campo isca, limite de tamanho e limite global de envios; ninguém sem login lê nada.
3. **Propostas**: itens por linha de negócio com cobrança única, mensal ou por hora; **planos alternativos** (o cliente escolhe um na aprovação); texto a partir de **modelos** (`propostas/modelos`) com variáveis e parâmetros; rascunho → enviada → aprovada/recusada; documento imprimível (PDF).
4. **Contratos**: modelos com variáveis, contrato gerado de uma proposta aprovada (ou avulso) com **preenchimento dinâmico** — dados do cliente e da Domínia, valores por extenso, **parâmetros** (prazos, garantia, foro…), **marcos** de entrega e **parcelas** (cronograma gerado do valor total). Dado que falta vira `[preencher: …]`, destacado, e bloqueia o envio. Há dois textos de partida (desenvolvimento com anexos e manutenção); revise-os com o jurídico antes de usar. Envio, registro de assinatura, cancelamento e impressão/PDF.

Sintaxe dos textos dos modelos: `# ` título, `- ` lista, `**negrito**`, `---` quebra de página, `{{variavel}}`.

**Criar o modelo a partir de um PDF (IA).** Na tela de um modelo (contrato ou proposta), **Criar a partir de um PDF com IA**: envie o documento que você já usa (ou cole o texto), a IA troca o que muda de cliente para cliente pelas variáveis certas e você revisa o resultado — com a lista de trechos trocados e o que ficou para conferir — antes de **Usar este modelo no editor**. O texto do PDF é extraído no navegador (só o texto vai para a IA, não o arquivo). Precisa de um modelo escolhido na Central de IA para os usos _Contratos: criar modelo a partir de um PDF_ e _Propostas: criar modelo a partir de um PDF_ (ou no uso padrão), e da função `ai-template` publicada (`supabase functions deploy ai-template`). PDF escaneado (imagem) não tem texto: cole o texto.

**Destacar marcações.** O botão **Destacar marcações** (no editor do modelo) pinta o que é variável no texto: verde = preenchida sozinha, azul = informada ao gerar o documento, amarelo = `[preencher: …]` (dado manual), vermelho = marcação que não existe (o salvamento a recusa). Mostra também a lista das marcações usadas.

Decisões em [docs/arquitetura.md](docs/arquitetura.md#comercial-clientes-propostas-e-contratos-features-clients-proposals-contracts).

## Central de IA

Menu **Administração → Central de IA** (permissão `ia`, exclusiva do superadmin), em cinco abas:

- **Provedores e chaves**: cole a chave de API da Anthropic, OpenAI, Google Gemini, Groq ou NVIDIA. A chave é validada no provedor, guardada **cifrada no Supabase Vault** (o navegador só vê os 4 últimos caracteres) e os modelos de texto que ela libera viram o catálogo. Dá para atualizar o catálogo, trocar a chave, desconectar e testar a transcrição de áudio.
- **Modelos**: escolha o **modelo padrão** e, se quiser, um modelo próprio para cada **uso** da IA no sistema; habilite/desabilite modelos do catálogo (com o preço de cada um); teste o modelo que responde por cada uso (**Testar**) e se ele lê imagens (**Testar imagem**).
- **Prompts**: o prompt de sistema de cada uso, editável, com histórico (“usar este texto”) e “voltar ao padrão”. Vale na próxima chamada.
- **Consumo**: gasto **estimado** de hoje, da semana, do mês e do mês passado (em US$ e R$), projeção do mês, quebra por uso e por modelo, extrato das chamadas e o **orçamento mensal** — só avisa (a partir de 80%) ou também **bloqueia** as chamadas ao atingir o limite.
- **Preços**: tabela em US$ por 1 milhão de tokens, por prefixo do código do modelo. Os provedores não informam preço pela API: a tabela vem semeada (valores do projeto de referência, conferidos em 05/11/2026) e deve ser revisada na página de cada provedor. O custo mostrado é estimativa; a cobrança oficial é a fatura do provedor.

O resto da aplicação nunca escolhe provedor, modelo ou prompt — pede pelo **uso**:

```sql
-- 1. migration da funcionalidade (o prompt padrão é opcional e editável depois na Central)
select public.register_ai_purpose('propostas.resumo', 'Resumo de propostas', 'Resume a proposta para o e-mail',
  100, 'Resuma a proposta em até 5 linhas, em português, para um e-mail ao cliente.');
```

```ts
// 2. Edge Function (servidor): supabase/functions/_shared/ai
const ai = createAi(auth.admin)
const { text } = await ai.complete({ purpose: 'propostas.resumo', actorId: auth.userId }, { user })

// 3. Tela: mostra o recurso só se houver modelo para o uso (de '@/features/ai-center')
const ia = useAiAvailable('propostas.resumo')

// 4. Fala → texto, de qualquer tela (Edge Function `ai-transcribe`)
<DictationButton purpose="reunioes.ata" onText={(t) => setNotas((n) => `${n} ${t}`)} />
const transcribe = useAiTranscription('reunioes.ata') // transcribe(audioBlob)

// 5. Imagens para a IA olhar (prints, fotos de documentos): reduza no navegador…
const image = await prepareImageForAi(file) // Result<{ mime, data }> — JPEG de até 1600px
// …e repasse na sua Edge Function (leia o corpo com readJsonBody(req, IMAGE_BODY_BYTES))
await ai.complete({ purpose, actorId }, { user: 'Liste os lançamentos da Imagem 1.', images: [image] })
```

Uso sem modelo próprio cai no padrão; trocar modelo, prompt ou preço na Central vale na hora, sem mudar código. Toda chamada fica em `ai_usage_log` (com tokens e custo estimado); toda mudança de configuração, em `ai_audit_log`; toda mudança de prompt, em `ai_prompt_history`. Detalhes em [docs/arquitetura.md](docs/arquitetura.md#central-de-ia-feature-ai-center).

## Finanças

Caixa da empresa, trazido do módulo Finanças do projeto de referência (milenacavichi) com todas as funções:

- **Visão geral** do mês: saldo no dia 1, entradas e saídas (recebidas/a receber, pagas/em aberto), do saldo de hoje (para bater com o banco) ao último dia, fluxo de caixa do ano, fechamento, contratos fechados por segmento, entradas por segmento e distribuição de custos (fatura de cartão repartida pelas categorias dos itens), próximos vencimentos e alerta de aporte de capital.
- **Lançamentos**: entradas e saídas com status, forma de pagamento, nota fiscal, parcelas e repetição, separação para fundos a partir de uma venda, filtros e soma do filtro.
- **Extratos e conciliação**: OFX, CSV, PDF (texto ou páginas lidas pela IA), prints do app do banco (IA com visão, conferindo pelo "saldo do dia"; sem IA, OCR no navegador) ou texto colado. Triagem por confiança (prontas, conferir, classificar) aprendendo com as decisões anteriores, sugestão por IA, aprovação em lote com desfazer, regras automáticas por contraparte e indicador de acerto.
- **Cartões**: faturas por mês (fechamento e vencimento), importação de fatura, compras pessoais, estornos e cor de cada cartão.
- **Fundos e reservas**: regras de separação (% e/ou valor fixo), reservado × enviado à caixinha, resgates (também programados), rendimento, ajuste e saldo de abertura; fechamento do mês por fundo.
- **Custos**: natureza de cada gasto (fixo, variável ou misto), custo fixo previsto e ponto de equilíbrio do mês.
- **Metas e regime tributário**: meta de faturamento, ponto de equilíbrio, custo operacional, mix de serviços planejado por mês e o regime da empresa. No **Simples Nacional** (padrão): receita bruta dos 12 meses (proporcional nos primeiros meses), Fator R pelas categorias marcadas como folha, anexo (V ou III), alíquota efetiva e DAS estimado do mês pelas tabelas da LC 155/2016 (ou a alíquota informada pelo contador), teto de R$ 4,8 mi e receitas sem nota fiscal. MEI, Lucro Presumido e Real também podem ser escolhidos.
- **Balanço do ano**: demonstrativo mês a mês, filtros e grupos de análise, contratos fechados, comparação com o ano anterior e **análise por IA**.
- **Cadastros**: contas e cartões, categorias (receita, aporte, venda extra, pagamento de fatura), histórico de cargas com "desfazer lote".
- **Início do painel**: "A pagar no mês", pagamentos pendentes com "Marcar pago" e pagamentos realizados.

A IA passa pela Central de IA: três usos com prompt editável — `financas.classificar`, `financas.analise` e `financas.leitura` (este precisa de um modelo que leia imagens: confira com **Testar imagem**). O que a Domínia ainda não tem — recebimentos de clientes vindos de outro módulo e catálogo de produtos com preço — fica atrás de portas sem fonte: as telas escondem essas importações até existir o módulo.

## Supabase (produção)

1. Crie o projeto (conta própria da Domínia — não reutilize o do `milenacavichi`).
2. `supabase link --project-ref <ref>` e `supabase db push` (aplica as migrations).
3. **Authentication → Providers**: mantenha **Email habilitado** e desative **Allow new users to sign up**. ⚠️ Não desative o provedor de e-mail: isso impede o login de todos. (No `config.toml` local, `[auth.email] enable_signup` é o liga/desliga do _provedor_; o cadastro público é `[auth] enable_signup`.)
4. **Authentication → URL Configuration**: cadastre a URL de produção (e `http://localhost:5173`) em Site URL / Redirect URLs — o convite e a recuperação de senha voltam para `/definir-senha`.
5. Política de senha: mínimo de 10 caracteres (alinhado a `PASSWORD_MIN_LENGTH` no front e às regras da função).
6. `supabase secrets set ALLOWED_ORIGINS=https://<dominio-de-producao>` e `supabase functions deploy users ai-settings ai-transcribe ai-template ai-board-import board-share finance-ai finance-read-image`.
7. SMTP próprio (o e-mail padrão do Supabase é limitado e só serve para testes).
8. Crie o primeiro superadmin (acima) e **ative 2FA** quando a feature existir (ver "Próximos passos").

## Vercel

Importe o repositório; cadastre `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` e (opcional) `VITE_CONTACT_URL`. O `vercel.json` já traz cabeçalhos de segurança (CSP, HSTS, X-Frame-Options…) e o rewrite da SPA. A anon key é pública por desenho; **nunca** use a `service_role` no front.

## Scripts

| Comando                      | O que faz                                                               |
| ---------------------------- | ----------------------------------------------------------------------- |
| `npm run verify`             | formatação + lint + tipos + arquitetura + registro de features + testes |
| `npm test`                   | Vitest (domínio, casos de uso, telas, Edge Functions e gateway de IA)   |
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
5. Usa IA? Registre o uso (`register_ai_purpose`) e chame `createAi(admin).complete(...)` — ver [Central de IA](#central-de-ia).

## Próximos passos (fora desta base)

- **2FA (TOTP) obrigatório para superadmin/admin** — o reference tem `mfa_blocked()` em `perm_level`; não foi portado aqui.
- Tela de leitura da trilha de auditoria (os dados já são gravados).
- Comercial: área do cliente (aprovar proposta e assinar online), assinatura eletrônica, editor rico/importação de .docx, cobrança/pagamentos e ficha pública com anexos (ver docs/arquitetura.md).
- Quadros: anexos e imagem de fundo (ver docs/arquitetura.md). Compartilhamento: acesso de edição para convidados e avisos por e-mail.
- Substituir `provisional` pelo pacote do design system e o logo pelo vetorial.
- Canais oficiais de contato: defina `VITE_CONTACT_URL` (o portfólio marca como pendente "inserir antes da distribuição comercial").
- O bundle inicial (~150 kB gzip) inclui o cliente Supabase mesmo na página pública; se o desempenho da landing virar prioridade, carregue `AuthProvider`/composição sob demanda nas rotas não públicas.
