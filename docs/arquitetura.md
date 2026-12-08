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
    template-assistant/ importar PDF → modelo de proposta/contrato com a IA (usa a Central de IA)
    finance/           Finanças: caixa, extratos e conciliação, cartões, fundos, metas, custos e balanço do ano
    ai-center/         Central de IA: chaves dos provedores, catálogo de modelos, modelo de cada uso; useAiAvailable
    notifications/     avisos do que os convidados dos quadros fazem (entradas e comentários); contador no menu
    workspace/         casca da área logada (menu por permissão, dashboard) e da área do convidado
    landing/           página principal pública (conteúdo da Apresentação Comercial)
    business-lines/    Consulting/Solutions/Academy/Products (placeholders com permissão)
supabase/
  migrations/          schema: perfis, registro de features/permissões, auditoria, quadros, comercial
  functions/users/     Edge Function de gestão de usuários (+ rules.ts puro e testado)
  functions/ai-settings/  Edge Function da Central de IA: o que envolve a chave (conectar, catálogo, testar)
  functions/_shared/ai/   GATEWAY DE IA para todas as Edge Functions (hexagonal: domínio, portas, provedores)
  functions/board-share/  Edge Function do compartilhamento de quadros (+ rules.ts puro e testado)
  tests/               pgTAP: controle de acesso, quadros, compartilhamento, comercial e Central de IA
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

### Quadro compartilhado com alguém de fora da equipe

Uma pessoa (cliente, sócio, parceiro) entra com login próprio e vê **somente os quadros em que foi incluída**, em modo leitura, e **comenta** nos cards. Não cria, move nem edita nada. Quem compartilhou é avisado de tudo o que ela faz.

- **Papel `collaborator`**: nenhuma funcionalidade do painel (o padrão do papel é 0 e a constraint `profiles_collaborator_no_permissions` impede ajuste individual). Não aparece em Usuários (a função `users` só lista a equipe) e `/painel` o devolve para `/quadros` (`RequireAudience`); a equipe que cai em `/quadros` volta ao painel. Isso só organiza a navegação: **quem decide é o banco**.
- **`board_members`** liga pessoa e quadro e guarda `added_by`, `first_seen_at`, `last_seen_at` e `visits`. Só a função `board-share` (chave de serviço) cria e remove; o navegador marca a entrada pela RPC `board_visit` (única escrita que ele tem).
- **Leitura por `board_level(quadro)`** = o maior entre a permissão global `quadros` e a participação (1 = ver e comentar). As políticas de _ver_ de quadros, colunas, rótulos, cards, responsáveis, checklist, comentários e histórico usam isso; **escrever segue só com a permissão global (nível 2)**, que o convidado não tem. Convidado desativado perde o acesso na hora (`profiles.active`). `board_people(quadro)` devolve a equipe e os participantes (para mostrar quem comentou) e nada de quadros alheios.
- **Edge Function `board-share`** (exige `quadros` = editar; `rules.ts` puro e testado): `add` (convite por e-mail **ou** senha definida na hora), `list`, `remove`, `set_password`, `reset`. E-mail de quem é da equipe é recusado (ela já vê os quadros pelo painel). Tirar o último quadro bloqueia o login; incluir de novo reativa. Inclusão, remoção e troca de senha vão para `access_audit_log`. O perfil nasce `staff` (gatilho do Auth) e vira `collaborator` logo em seguida; se isso falhar, a conta é desfeita.
- **Saber se entrou e quando**: a lista de participantes mostra _Convite pendente_, _Ainda não entrou_ ou _Já entrou_ (primeira e última visita, número de acessos; visitas separadas por mais de 30 min contam como novas).
- **Notificações** (feature `notifications`, tabela `notifications`): o banco avisa **quem incluiu** o convidado (ou, se essa conta sumiu ou foi desativada, os superadmins) a cada **entrada** (na primeira vez e ao voltar depois de 3 h; recarregar não avisa) e a cada **comentário** do convidado. Comentário da equipe não gera aviso. O navegador só lê, marca como lida e apaga as próprias (`read_at` é a única coluna gravável); o link do aviso é montado no banco e a tela só segue caminhos `/painel/…`. O painel mostra o contador no menu (atualiza a cada minuto e ao voltar para a aba) e a lista em **Notificações**. Não há e-mail nem push: precisaria de um provedor de e-mail configurado.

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
- **Importar lista** (`ImportCardsPanel`, domínio `import-cards.ts` e `person-match.ts`): colar texto → separar com IA (Edge Function `ai-board-import`, uso `quadros.importar` na Central de IA) ou sem IA (`parseListLocal`, por linha) → **revisão obrigatória** → criar. A resposta da IA é JSON e nunca entra direto: `resolveAiItems` confere id de pessoa/coluna, prioridade, prazo (não aceita data passada) e título; nome escrito no lugar de id é reconhecido por aproximação e, se ambíguo, vira aviso. O servidor recebe só nomes das pessoas e títulos dos cards em aberto (para apontar repetidas). A criação usa a RPC `create_cards_bulk` (SECURITY INVOKER: RLS e os gatilhos de numeração/coluna/histórico valem; 1–100 itens; atômica). Corrige um defeito da referência: `resp` casava dentro de “resposta”.
- **Todos os cards** (`/painel/quadros/todos`, `domain/all-cards.ts`): os cards de todos os quadros (não arquivados) num só lugar, para a visão geral das ações. Os quadros não têm as mesmas colunas, então as de mesmo nome (sem acento/caixa) são **reunidas** e ordenadas pela posição relativa média ("Backlog" à esquerda, "Concluído" à direita). Filtros: quadro (chips com andamento e atrasados), responsável, tipo, rótulo (por nome, juntando quadros), busca e subtarefas. Clicar num card abre o quadro dele com o card aberto (`?card=<id>`): a edição continua num só lugar.
- **Compartilhar um quadro** (convidado de fora da equipe): ver abaixo.
- **Fora desta rodada** (existem na referência): anexos de imagem e imagem de fundo (dependem de Storage).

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

### Modelo a partir de um PDF (feature `template-assistant`)

- **Fluxo**: PDF → texto no navegador (`pdf.js`, carregado sob demanda; `domain/pdf-lines.ts` refaz linhas e parágrafos a partir dos pedaços posicionados) → Edge Function `ai-template` → modelo sugerido (nome, descrição, texto com `{{variáveis}}`, trechos trocados e itens a revisar) → a pessoa confere e só então aplica no editor. Nada é salvo nem aplicado sem confirmação.
- **O catálogo de variáveis mora no front** (ao lado de quem substitui os valores) e vai junto de cada pedido; o prompt (editável na Central de IA, usos `contratos.modelo` e `propostas.modelo`) não lista variáveis, então não envelhece quando o catálogo cresce.
- **A resposta da IA nunca entra direto** (`supabase/functions/ai-template/rules.ts`, puro e testado): formato em seções (`=== MODELO ===`…, não JSON, que quebra em textos longos), tamanho mínimo em relação ao original (barra resumo disfarçado), variável fora do catálogo vira `[preencher: …]` e é avisada, em vez de derrubar o pedido. O navegador confere de novo (`verifySuggestion`).
- **Permissão**: editar a funcionalidade do documento (`contratos`/`propostas` ≥ 2). Consumo e orçamento seguem a Central de IA. A proposta importada deixa de fora o que o sistema monta (capa, planos, tabela de investimento, totais, rodapé).
- **Destaque das marcações** (`TagTextArea` em `shared/ui`, `shared/kernel/template-tags.ts`): um espelho atrás do campo, com o mesmo texto e só as marcações com fundo; nada do destaque é salvo e o campo cresce com o texto.

### Ficha cadastral pública

- Única escrita sem login: a função `submit_client_intake(p jsonb, p_website text)`. Nada de acesso direto às tabelas para `anon`. Proteções: campo isca (`website`), limite de 10 000 bytes no payload e por campo, limite global (60 envios/hora e 500 pendentes) e leitura apenas por quem tem `clientes` ≥ 2.
- A equipe revisa a fila e **converte** (`intake_convert` cria o cliente como lead e o contato principal; documento duplicado é recusado) ou **descarta** com motivo.
- Não há CAPTCHA nem e-mail de confirmação; se houver abuso, o próximo passo é um desafio (Turnstile) na frente da função.

- **Fora desta rodada**: área do cliente (aprovar proposta e assinar online), assinatura eletrônica, editor rico e importação de .docx, cobrança/pagamentos, anexos na ficha pública, parcelas desiguais.

## Central de IA (feature `ai-center`)

Configura a IA **uma vez** e a entrega para a aplicação toda. Inspirada em "Configurações → Inteligência artificial" do projeto de referência, com estas decisões:

- **A aplicação fala em _usos_, não em modelos.** Cada funcionalidade registra o seu uso (`register_ai_purpose('propostas.resumo', …)`, aditivo e idempotente como `register_feature`). Na área **Modelos** o superadmin escolhe o modelo **padrão** e, se quiser, um modelo próprio por uso. Quem chama a IA nunca sabe o provedor: trocar de modelo não muda código. No projeto de referência isso se chamava "prompts com modelo por prompt" e o modelo em uso era um só.
- **Uma regra só para escolher o modelo**: `public.ai_model_for(uso)` — o modelo próprio, se habilitado e com o provedor conectado; senão o do `padrao`; senão nenhum (IA desligada para aquele uso). O gateway do servidor usa essa função; `public.ai_available(uso)` responde a qualquer pessoa ativa se há IA (sem revelar provedor/modelo); `domain/ai-center.ts` só espelha a regra para mostrar na tela.
- **Chave no Supabase Vault**, cifrada (`ai_provider:<id>`), lida só por `ai_provider_key()` com a chave de serviço. O navegador recebe os 4 últimos caracteres. No projeto de referência a chave ficava numa tabela sem política; o Vault a cifra em repouso.
- **A chave é validada antes de ser guardada**: a Edge Function `ai-settings` busca os modelos no provedor com a chave colada; se o provedor recusa, nada é salvo. Chave e catálogo são gravados numa transação (`ai_save_provider`).
- **Navegador × Edge Function**: o que envolve a chave (conectar, atualizar catálogo, desconectar, testar) passa pela função; o que não envolve (habilitar modelo, escolher o modelo de um uso) vai direto ao banco com RLS (`has_perm('ia', 2)`) e privilégios por coluna. Autor e data vêm do servidor (gatilho).
- **Nada aponta para o vazio**: escolha de uso referencia o modelo do catálogo (FK). Modelo que some do provedor (ou provedor desconectado) leva junto a escolha — o uso volta ao padrão e a tela avisa quais usos foram afetados. Desabilitar um modelo em uso é recusado (gatilho) e escolher modelo desabilitado também.
- **Rastro**: `ai_audit_log` (conectar, atualizar, desconectar, habilitar, escolher; append-only, nem a chave de serviço altera) e `ai_usage_log` (cada chamada: uso, modelo, tokens, tempo, erro). A tela de modelos mostra chamadas e tokens dos últimos 30 dias por uso.
- **Gateway hexagonal no servidor** (`supabase/functions/_shared/ai`): `domain.ts` (tipos, erros com mensagem de tela, regras puras) · `ports.ts` (ProviderAdapter, AiConfigStore, UsageRecorder, HttpTransport) · `gateway.ts` (casos de uso `complete`/`transcribe`/`isAvailable`) · `billing.ts` (custo e freio do orçamento) · `prompts.ts` (qual prompt vale) · `providers/` (Anthropic, Gemini e o protocolo compatível com OpenAI, usado por OpenAI, Groq e NVIDIA) · `supabase-store.ts` (adaptador do banco) · `index.ts` (composição: `createAi(admin)`). Tudo menos os dois últimos é puro e testado no Vitest com transporte HTTP falso; erros do provedor viram mensagens em português e a chave nunca aparece em erro.
- **Provedor novo** = linha em `ai_providers` (migration) + adaptador em `providers/` + id em `AI_PROVIDER_IDS`.
- **Teste local sem gastar**: `AI_MOCK_URL` (em `supabase/functions/.env`) aponta todos os provedores para um simulador (`<url>/<provedor>`).
- **Prompts editáveis**: o uso registra o seu prompt padrão (`register_ai_purpose(…, p_default_prompt)`); a Central grava um texto próprio em `ai_prompts` (gatilho registra cada mudança em `ai_prompt_history`). Na chamada vale, nesta ordem: o texto editado → o prompt padrão do uso → o `system` que o código enviar → o prompt do `padrao` (`ai_prompt_for` + `prompts.ts`). Assim o código pode ter um prompt de reserva sem impedir o ajuste pela tela.
- **Custo estimado**: os provedores não dizem preço pela API, então `ai_prices` guarda US$ por 1M de tokens por **prefixo** do id do modelo (vence o mais longo; `''` = provedor inteiro; gratuito = custo zero). A cada chamada o gateway grava `cost_usd` e `price_source` (`tabela`, `gratis`, `desconhecido`, `sem_estimativa`) em `ai_usage_log`; a tela mostra o que ficou sem estimativa. Preços entram na auditoria. A tabela inicial foi copiada do projeto de referência: é ponto de partida, não verdade.
- **Orçamento mensal** (`ai_settings`, uma linha): limite em US$, cotação só para exibir em R$ e a opção de **bloquear**. O gateway consulta `ai_budget_status()` antes de cada chamada (texto e transcrição) e recusa com 429 quando o gasto do mês (fuso de Brasília) atinge o limite com bloqueio ligado; o teste da Central (`completeWith`) não passa por esse freio. `ai_usage_report()` (SECURITY INVOKER, o RLS decide) entrega numa chamada os totais, a quebra por uso/modelo, a série diária e a projeção do mês.
- **Transcrição para a aplicação toda**: `AiGateway.transcribe` escolhe o provedor do modelo do uso se ele transcreve, senão o primeiro com chave na ordem OpenAI → Groq → Gemini (OpenAI/Groq: `/audio/transcriptions` multipart; Gemini: áudio em base64 no `generateContent`). A Edge Function `ai-transcribe` atende qualquer pessoa ativa (o uso precisa estar registrado; até 25 MB); no front, `DictationButton` e `useAiTranscription` (porta `AiTranscriptionGateway`). Minutos de áudio não são estimados em custo.
- **Imagens no pedido (visão)**: `CompletionRequest.images` leva até 6 imagens (JPG, PNG ou WebP, até 5 MB cada, em base64), conferidas por `checkImages` antes de chegar ao provedor. Cada adaptador as converte para o formato dele: Anthropic, blocos `image` antes do texto; protocolo OpenAI (OpenAI, Groq, NVIDIA), partes `image_url` com data URL; Gemini, `inline_data`. Se o provedor recusa um pedido com imagem, a mensagem sugere escolher um modelo que leia imagens: não há lista confiável de quais leem, por isso a Central oferece **Testar imagem** (`ai-settings` `test` com `withImage`, que envia um PNG vermelho de 64 px). No navegador, `prepareImageForAi(file)` reduz a imagem (lado maior 1600 px por padrão), põe fundo branco e codifica em JPEG; as regras puras ficam em `domain/images.ts`. A Edge Function que recebe imagens lê o corpo com `readJsonBody(req, IMAGE_BODY_BYTES)` (12 MB), já que o padrão é 16 KB. Os tokens das imagens entram no custo como tokens de entrada.
- **Fora desta rodada** (existe na referência): imagens no pedido.

## Finanças (feature `finance`)

Trazido do módulo Finanças do projeto de referência (milenacavichi), que o próprio negócio usa no dia a dia: a meta foi manter 100% das funções e regras, reorganizando o código nas camadas da Domínia.

- **Banco** (`20261215000000_finance.sql`): o ESTADO FINAL das 18 migrations do módulo de referência numa só — tabelas `fin_*`, gatilhos (valor negativo só em estorno de cartão, resgate nunca passa do saldo do fundo, conta de movimento de fundo é conta corrente, reserva acompanha a data da venda, lançamento apagado devolve a linha do extrato à fila e leva as reservas), `fin_save_split` e `fin_undo_batch`, RLS por `has_perm('financas', 1|2)` e `rate_hit` (limite de chamadas das funções de IA). Testes em `supabase/tests/finance.sql`.
- **Domínio** (puro): `finance.ts` (tipos, datas/dinheiro, série mensal do caixa, saldos por conta, custos pelo caixa com a fatura repartida pelos itens, fundos, recebimentos, cores de cartão), `annual.ts` (balanço do ano, contratos fechados, demonstrativo, payload da IA), `costs.ts` (fixo/variável/misto, custo fixo previsto, ponto de equilíbrio), `statements.ts` (OFX/CSV, casamento com lançamentos), `text-import.ts` (texto de extrato/fatura: Nubank, genérico, linha do tempo de print), `learn.ts` (aprende com as decisões: triagem por confiança, candidatas a regra), `rules.ts` (regras automáticas), `vision.ts` (junção de prints, conferência pelo saldo do dia). Os testes do projeto de referência foram trazidos e passam sem mudança de regra.
- **Portas** (`application/ports.ts`): `FinanceRepository` (banco), `FinanceAiGateway` (IA), `DocumentReader` (PDF/OCR no navegador), `ReceiptsSource` (recebimentos de outro módulo) e `ProductCatalog`. `finance-api.ts` junta tudo numa API com os mesmos nomes do módulo de referência (`useFinance()` nas telas).
- **Adaptadores**: Supabase (repositório e IA, que fala com as Edge Functions `finance-ai` e `finance-read-image` pelo gateway da Central de IA, com o formato da resposta no pedido para que editar o prompt não quebre a leitura), `BrowserDocumentReader` (pdf.js e tesseract.js carregados sob demanda) e fontes vazias para recebimentos e catálogo (`available = false`: as telas escondem essas importações). Quando houver um módulo de pagamentos ou um catálogo, basta um adaptador real ligado em `src/app`.
- **Adaptações à Domínia**: categorias sugeridas pelas linhas de negócio (Consulting, Solutions, Academy, Products) e custos de empresa de serviços; "foto extra" virou **venda extra** (extensão de contrato); prompts reescritos para consultoria/software/treinamentos; tema escuro pelos tokens do design system (as variáveis do CSS original apontam para eles); texto mínimo de 12px e grades com `min()`.
- **Regime tributário** (`domain/tax.ts`, migration `20261216000000_company_tax.sql`): a Domínia é optante do Simples Nacional (não MEI). Finanças guarda o regime, o anexo (fixo ou pelo Fator R), o início de atividade e, opcionalmente, a alíquota informada pelo contador; categorias de saída podem entrar na folha do Fator R. O cálculo é estimativa para o caixa (o oficial é o PGDAS-D). A mesma migration acrescenta ao perfil da empresa inscrição municipal, CNAE e serviço da NFS-e (variáveis `empresa_inscricao_municipal`, `empresa_cnae`, `empresa_servico`) e preenche o perfil com os dados da NFS-e onde estiver vazio.
- **Início do painel**: o manifest ganhou `home` (blocos por espaço: `kpi`, `pending`, `side`), que o `DashboardPage` mostra só para quem pode ver a feature.
- Convenção herdada: as operações de Finanças lançam `Error` com a mensagem pronta (as telas usam `useRun`), em vez de `Result` como as outras features — manter o comportamento original valeu mais que uniformizar agora.

## Responsividade (mobile first)

O estilo base de toda tela é o do **celular**; telas maiores só **acrescentam** layout com `min-width`. As regras moram no design system (`src/shared/ui/provisional/styles.css`) e valem para todas as features:

- **Pontos de quebra**: `40em` (640px, tablet/celular deitado: tabelas viram tabela, formulários em colunas) e `64em` (1024px, desktop: menu lateral fixo). Uma feature só cria ponto próprio quando o conteúdo pede (o menu da landing, `54em`). Nada de `max-width` em media query.
- **Toque × mouse**: a densidade depende do ponteiro, não da largura. Botões, campos, itens de menu, chips e links de ação têm **44px** (`--touch-target`); com `pointer: fine` os controles compactos encolhem. Campos usam no mínimo 16px de fonte (abaixo disso o Safari do iPhone dá zoom ao focar). Texto nunca abaixo de 12px.
- **Casca do painel**: no celular, barra fixa (logo + "Menu") e o menu como gaveta (foco entra nela, Esc/tocar fora/navegar fecham, a página não rola por baixo, o foco volta ao botão); no desktop, menu lateral. Respeita a área segura (notch) com `env(safe-area-inset-*)` e usa `dvh`.
- **Tabelas**: `<Table>` empilha cada linha como cartão no celular (primeira coluna = título; as demais com o nome da coluna ao lado). O componente copia o texto do `<th>` para o `data-label` das células, então nenhuma tela precisa fazer nada; cabeçalho visualmente oculto (ex.: "Ações") deixa a célula sem rótulo. `stack={false}` mantém a grade. Na impressão, sempre tabela.
- **Grades**: colunas automáticas usam `minmax(min(Npx, 100%), 1fr)` para nunca passar da tela; contêineres com tabela ou conteúdo largo usam `minmax(0, 1fr)`.
- **Documentos** (proposta/contrato): a folha cabe em qualquer largura; os itens da proposta viram blocos "rótulo: valor" no celular e voltam a ser tabela no tablet, desktop e na impressão.
- **Quadros**: no celular, uma coluna por tela (deslizar troca de coluna) e os filtros recolhidos atrás de "Filtros (n)".

Para conferir uma tela nova: abra em 360px e em 1280px; não pode haver rolagem horizontal da página, e todo controle precisa ser tocável com o polegar.

## Governança de usuários

Decidida no servidor (`supabase/functions/users/rules.ts`, pura e testada) e espelhada no front (`domain/team-rules.ts`) só para esconder o que seria recusado:

- só superadmin cria/altera/desativa/redefine senha de admin e superadmin;
- ninguém altera o próprio papel nem desativa a si mesmo;
- sempre ≥ 1 superadmin ativo (função + gatilho `protect_last_superadmin`);
- permissões enviadas são filtradas por `features` e níveis válidos;
- tudo vai para `access_audit_log` (append-only; ninguém, nem a chave de serviço, altera/apaga).

## Testes

| Camada                            | Ferramenta                 | Onde                                 |
| --------------------------------- | -------------------------- | ------------------------------------ |
| domínio, casos de uso, telas      | Vitest (+ Testing Library) | `src/**/*.test.ts(x)`                |
| regras das Edge Functions         | Vitest                     | `supabase/functions/*/rules.test.ts` |
| gateway e provedores de IA        | Vitest                     | `supabase/functions/_shared/ai/**`   |
| banco (RLS, permissões, gatilhos) | pgTAP                      | `supabase/tests/*.sql`               |
| fronteiras de arquitetura         | script                     | `scripts/check-architecture.mjs`     |
