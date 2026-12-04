/**
 * Modelos de partida dos contratos. São pontos de partida, não aconselhamento jurídico: o texto deve ser
 * revisado por quem responde juridicamente pela Domínia. Nada de dado de cliente ou da empresa fica no texto —
 * tudo entra por variável (`{{cliente_*}}`, `{{empresa_*}}`…) na hora de gerar o contrato.
 */
export interface StarterTemplate {
  readonly name: string
  readonly description: string
  readonly body: string
}

const SIGNATURES = `# Assinaturas

{{contrato_cidade}}, {{data_hoje_extenso}}.

____________________________________
**CONTRATANTE:** {{cliente_nome}}
Representante: {{cliente_representante_nome}}
CPF: {{cliente_representante_cpf}}

____________________________________
**CONTRATADA:** {{empresa_razao_social}}
Representante: {{empresa_representante_nome}}
CPF: {{empresa_representante_cpf}}

Testemunha 1: ______________________________ (nome / CPF)
Testemunha 2: ______________________________ (nome / CPF)`

const PARTIES = `# Partes

**CONTRATANTE:** {{cliente_nome}}, {{cliente_tipo_documento}} {{cliente_documento}}, com sede em {{cliente_endereco}}, neste ato representada por {{cliente_representante_nome}}, CPF {{cliente_representante_cpf}}, doravante “CONTRATANTE”.

**CONTRATADA:** {{empresa_razao_social}}, CNPJ {{empresa_cnpj}}, com sede em {{empresa_endereco}}, telefone {{empresa_telefone}}, e-mail {{empresa_email}}, neste ato representada por {{empresa_representante_nome}}, CPF {{empresa_representante_cpf}}, doravante “CONTRATADA”.`

export const DEVELOPMENT_CONTRACT: StarterTemplate = {
  name: 'Desenvolvimento de software (com anexos)',
  description:
    'Contrato completo com cláusulas, anexos de escopo, marcos e pagamento. Pede cenário, prazos, marcos e parcelas ao gerar.',
  body: `${PARTIES}

# 1. OBJETO E DOCUMENTOS INTEGRANTES

1.1. A CONTRATADA prestará serviços de desenvolvimento, configuração, integração, testes, documentação e implantação do projeto descrito na proposta {{proposta_numero}} — {{proposta_titulo}}, conforme o escopo abaixo.

{{proposta_escopo}}

1.2. Integram este contrato: Anexo I (escopo e cenário contratado), Anexo II (marcos, aceite e cronograma), Anexo III (investimento e pagamento) e a proposta {{proposta_numero}}, naquilo que for expressamente incorporado. Em caso de conflito, prevalecem o contrato e seus anexos assinados.

# 2. ESCOPO E ENTREGÁVEIS

2.1. Conforme o cenário selecionado ({{param_modalidade}}), as entregas abrangem: (i) fundação tecnológica, ambientes, repositório, dados e acessos; (ii) interface e administração; (iii) funcionalidades descritas no Anexo I; (iv) aplicação de regras fornecidas pela CONTRATANTE; (v) testes, publicação, documentação e orientação de uso.

2.2. O grau de configuração, formatos de exportação, permissões, histórico e rastreabilidade varia por cenário e consta do Anexo I.

# 3. LIMITES E EXCLUSÕES

3.1. Não integram o preço base, salvo aditivo: criação ou validação metodológica de conteúdo; novas regras após aprovação; integrações externas não previstas; novos módulos; sustentação e suporte recorrentes; hospedagem, armazenamento, APIs e consumo de serviços de terceiros.

3.2. Custos de terceiros serão contratados ou aprovados separadamente pela CONTRATANTE, que fornecerá, quando necessário, contas, permissões e chaves de acesso. A CONTRATADA informará dependências técnicas e riscos conhecidos.

# 4. RESPONSABILIDADES DA CONTRATANTE

4.1. Fornecer e validar conteúdos, critérios, regras de negócio, identidade visual, exemplos e parâmetros de qualidade; indicar responsável por decisões e homologações; disponibilizar acessos e materiais lícitos; responder às solicitações no prazo combinado; efetuar pagamentos.

# 5. RESPONSABILIDADES DA CONTRATADA

5.1. Implementar o escopo aprovado com diligência técnica; comunicar impedimentos; demonstrar entregas; realizar testes e corrigir defeitos reproduzíveis que representem divergência do escopo aprovado; entregar documentação e instruções no nível contratado.

5.2. A CONTRATADA poderá empregar profissionais e prestadores sob sua responsabilidade, exigindo confidencialidade e controles compatíveis com o acesso concedido. Não se constitui vínculo trabalhista entre as partes.

# 6. CRONOGRAMA, DEPENDÊNCIAS E ACEITE

6.1. O prazo estimado começa após a assinatura, a confirmação do pagamento da primeira parcela, a entrega dos insumos essenciais e a liberação dos acessos, conforme data registrada pelas partes.

6.2. Ao final de cada marco, a CONTRATADA apresentará demonstração e evidências. A CONTRATANTE terá até {{param_dias_aceite}} dias úteis para aprovar ou apontar, por escrito e de modo objetivo, divergências frente aos critérios do Anexo II. A ausência de resposta não será tratada como aceite definitivo sem regra expressa adicional aprovada pelas partes.

6.3. Defeitos aderentes ao escopo serão corrigidos sem cobrança adicional em prazo razoável acordado segundo a gravidade. Solicitações novas, mudanças de método ou preferências não aprovadas previamente seguirão a cláusula de alterações.

6.4. Atrasos na entrega de insumos, aprovações, acessos ou serviços externos poderão deslocar proporcionalmente os marcos, mediante comunicação e registro do impacto.

# 7. PREÇO, FATURAMENTO E INADIMPLÊNCIA

7.1. O investimento total contratado ({{param_modalidade}}) é de {{proposta_valor_total}} ({{proposta_valor_total_extenso}}), em regime de preço fechado para o escopo expressamente aprovado no Anexo I. O pagamento será realizado via {{param_pagamento_forma}}, em {{pagamento_parcelas_qtd}} parcelas mensais de {{pagamento_parcela_valor}}, com vencimentos todo dia {{pagamento_dia_vencimento}}, de {{pagamento_primeiro_vencimento}} a {{pagamento_ultimo_vencimento}}, conforme Anexo III. As {{param_horas_estimadas}} horas indicadas na proposta são estimativas de esforço, não autorização automática de serviços adicionais.

7.2. Despesas extraordinárias, horas adicionais e consumo de terceiros dependem de autorização prévia e escrita, com indicação de preço e efeito no cronograma.

7.3. Em caso de atraso, aplicar-se-ão os encargos expressamente definidos no Anexo III e permitidos pela legislação. Após aviso escrito e prazo de regularização de {{param_dias_regularizacao}} dias úteis, a CONTRATADA poderá suspender trabalhos futuros, resguardando os dados e materiais da CONTRATANTE.

# 8. ALTERAÇÕES DE ESCOPO

8.1. A inclusão de telas, módulos, integrações, regras, formatos ou ciclos além dos contratados exigirá solicitação escrita, estimativa de esforço, preço, impacto no prazo e aprovação das duas partes antes da execução.

# 9. PROPRIEDADE INTELECTUAL E ENTREGA TÉCNICA

9.1. Conteúdos, metodologias, marcas, dados e materiais preexistentes da CONTRATANTE permanecem de sua titularidade. A CONTRATADA não poderá reutilizar esses elementos para outros clientes sem autorização.

9.2. Titularidade e forma de cessão do código desenvolvido especificamente neste projeto: {{param_cessao_codigo}}.

9.3. Bibliotecas de terceiros, serviços externos, componentes de código aberto e ferramentas preexistentes conservarão seus respectivos regimes de licença. A CONTRATADA identificará dependências relevantes na documentação técnica.

9.4. Repositório, credenciais, documentação, banco de dados, rotinas de implantação e procedimentos de transição serão entregues ou disponibilizados conforme inventário do Anexo I e direitos definidos nesta cláusula. Senhas deverão ser transferidas por meio seguro.

# 10. CONFIDENCIALIDADE, SEGURANÇA E LGPD

10.1. As partes manterão sigilo sobre informações técnicas, comerciais, estratégicas e dados não públicos a que tiverem acesso, inclusive após o encerramento, ressalvadas informações públicas, exigências legais e autorização escrita.

10.2. As partes definirão, antes do tratamento de dados pessoais reais, seus papéis segundo a LGPD, finalidades, categorias de dados, fornecedores, transferências internacionais, prazos de retenção e instruções documentadas. A CONTRATADA tratará dados pessoais somente conforme instruções lícitas aplicáveis e adotará medidas técnicas e organizacionais proporcionais ao risco.

10.3. Incidentes de segurança conhecidos deverão ser comunicados à outra parte sem demora injustificada, com as informações disponíveis para avaliação e providências legais.

# 11. NATUREZA DA SOLUÇÃO E RESPONSABILIDADES

11.1. A CONTRATADA é responsável pelo desenvolvimento, implementação e disponibilização da solução tecnológica objeto deste contrato, observados o escopo, as funcionalidades e os requisitos expressamente contratados, não estando incluída a prestação de consultoria estratégica, validação metodológica ou análise empresarial aos clientes finais da CONTRATANTE.

11.2. Compete à CONTRATANTE revisar, verificar e validar os resultados e conteúdos produzidos pela solução antes de utilizá-los, apresentá-los ou entregá-los a seus clientes ou a terceiros.

11.3. A disponibilização da solução não representa garantia de resultados comerciais, estratégicos ou operacionais específicos, que dependem de fatores como a qualidade dos dados fornecidos, os critérios adotados e a validação realizada pela CONTRATANTE.

# 12. GARANTIA, MANUTENÇÃO, SUPORTE E SERVIÇOS DE TERCEIROS

12.1. A CONTRATADA oferecerá garantia corretiva pelo prazo de {{param_garantia_dias}} dias, contados do aceite final da plataforma, limitada à correção de defeitos de implementação comprovadamente relacionados ao escopo e às funcionalidades homologadas. A garantia não contempla novas funcionalidades, alterações de requisitos, atualizações evolutivas ou problemas decorrentes de serviços de terceiros, alterações externas ou intervenções não realizadas pela CONTRATADA.

12.2. Após o período de garantia, a manutenção preventiva e corretiva e o suporte técnico poderão ser contratados mediante contratação mensal específica, em condições acordadas entre as partes, e não estão incluídos no investimento do desenvolvimento.

12.3. Os custos de hospedagem, infraestrutura, armazenamento, APIs, licenças e demais serviços de terceiros necessários à operação da plataforma são de responsabilidade da CONTRATANTE. A manutenção mensal não representa garantia de disponibilidade ininterrupta, especialmente em relação a provedores externos.

# 13. RESCISÃO E ENCERRAMENTO

13.1. Qualquer das partes poderá notificar a outra sobre descumprimento relevante das obrigações contratuais, concedendo prazo de até {{param_prazo_saneamento_dias}} dias úteis para o saneamento, contados do recebimento da notificação, salvo quando a natureza ou a gravidade justificar a rescisão ou medidas imediatas. A rescisão imotivada poderá ocorrer mediante aviso prévio de {{param_aviso_previo_dias}} dias.

13.2. No encerramento, independentemente do motivo, serão apurados os serviços efetivamente executados, as horas trabalhadas, os marcos aceitos e as despesas previamente autorizadas, devendo a CONTRATANTE quitar os valores correspondentes aos serviços prestados até a data do encerramento.

13.3. Na rescisão imotivada sem observância do aviso prévio, poderá ser aplicada multa equivalente ao valor correspondente ao período de aviso não cumprido, sem prejuízo da quitação dos serviços já executados.

13.4. A CONTRATADA disponibilizará os materiais, códigos-fonte e dados pertencentes à CONTRATANTE, observadas as condições de propriedade intelectual, segurança da informação e eventual quitação de valores pendentes, em prazo e formatos acordados entre as partes.

# 14. DISPOSIÇÕES GERAIS

14.1. As partes atuarão de forma independente. Comunicações e aprovações contratuais poderão ocorrer por e-mail ou meio eletrônico que permita comprovação. Alterações serão formalizadas por aditivo ou aceite escrito identificado.

14.2. Não haverá divulgação pública do projeto, uso de marca em portfólio ou estudo de caso sem autorização prévia e escrita da outra parte.

14.3. Caso fortuito ou força maior que impeça a execução será comunicado e tratado com renegociação de prazos e obrigações afetadas. Foro eleito: {{param_foro}}.

${SIGNATURES}

---

# ANEXO I | CENÁRIO E ESCOPO CONTRATADO

Cenário contratado: {{param_modalidade}}.

O cenário contratado contempla o desenvolvimento do projeto conforme o escopo funcional aprovado entre as partes, considerando uma estimativa de {{param_horas_estimadas}} horas de desenvolvimento, investimento total de {{proposta_valor_total}} ({{proposta_valor_total_extenso}}) e prazo estimado de execução de {{param_prazo_execucao}}.

O cronograma será distribuído em {{marcos_qtd}} etapas sequenciais, conforme o Anexo II. Por natureza evolutiva do desenvolvimento, cada etapa poderá apresentar variações em função de ajustes técnicos, validações e dependências identificadas durante a execução, preferencialmente administradas dentro do cronograma global, sem prorrogação automática do prazo total estimado.

Distribuição das frentes de entrega por etapa:

{{marcos_resumo}}

---

# ANEXO II | MARCOS E CRITÉRIOS DE ACEITE

O cronograma de execução tem duração estimada de {{param_prazo_execucao}}, contados da assinatura deste contrato e da confirmação do pagamento da primeira parcela, considerando como marco inicial a ocorrência do último desses eventos, e está organizado nas seguintes etapas:

{{marcos_detalhe}}

---

# ANEXO III | CONDIÇÕES COMERCIAIS

Valor total contratado: {{proposta_valor_total}}.

Regime: preço fechado para o escopo aprovado ({{param_modalidade}}).

Forma de pagamento: {{param_pagamento_forma}}, em {{pagamento_parcelas_qtd}} parcelas mensais de {{pagamento_parcela_valor}}.

{{pagamento_parcelas}}

Chave PIX: {{empresa_pix}}. Banco: {{empresa_banco}}. Favorecido: {{empresa_favorecido}}. Taxa-hora adicional: {{param_hora_adicional}}, somente mediante aprovação prévia.`,
}

export const MAINTENANCE_CONTRACT: StarterTemplate = {
  name: 'Manutenção e suporte mensal',
  description:
    'Contrato curto de serviço recorrente: plano mensal, horas, hora adicional, vigência e rescisão.',
  body: `${PARTIES}

# 1. OBJETO

1.1. A CONTRATADA prestará à CONTRATANTE serviços de manutenção preventiva e corretiva e suporte técnico da plataforma, conforme a proposta {{proposta_numero}} — {{proposta_titulo}}, que integra este contrato.

{{proposta_itens}}

1.2. A manutenção abrange as funcionalidades já entregues e homologadas. Novas funcionalidades, módulos, integrações e alterações relevantes de escopo dependem de orçamento específico.

# 2. VALOR E PAGAMENTO

2.1. O investimento mensal é de {{proposta_valor_mensal}} ({{proposta_valor_mensal_extenso}}), pago via {{param_pagamento_forma}}, com vencimento todo dia {{pagamento_dia_vencimento}} de cada mês.

2.2. As horas contratadas são disponibilizadas mensalmente e não se acumulam para os meses seguintes. Horas excedentes poderão ser contratadas por {{param_hora_adicional}} a hora, mediante aprovação prévia da CONTRATANTE.

2.3. Chave PIX: {{empresa_pix}}. Banco: {{empresa_banco}}. Favorecido: {{empresa_favorecido}}.

# 3. ATENDIMENTO E LIMITES

3.1. As atividades são realizadas em dias úteis, durante o horário comercial.

3.2. Os valores não incluem hospedagem, infraestrutura, armazenamento, APIs, serviços de inteligência artificial, licenças ou outros fornecedores externos, que são de responsabilidade da CONTRATANTE.

3.3. A manutenção não representa garantia de disponibilidade ininterrupta da plataforma, especialmente em relação a provedores de infraestrutura e serviços externos.

# 4. VIGÊNCIA E RESCISÃO

4.1. Este contrato vigora a partir de {{contrato_inicio}} por prazo indeterminado, podendo ser encerrado por qualquer das partes mediante aviso prévio escrito de {{param_aviso_previo_dias}} dias.

4.2. No encerramento, a CONTRATANTE quitará os valores correspondentes aos serviços prestados até a data efetiva do encerramento.

# 5. CONFIDENCIALIDADE E FORO

5.1. As partes manterão sigilo sobre as informações a que tiverem acesso e tratarão dados pessoais em conformidade com a Lei Geral de Proteção de Dados (Lei 13.709/2018).

5.2. Foro eleito: {{param_foro}}.

${SIGNATURES}`,
}

export const STARTER_TEMPLATES: readonly StarterTemplate[] = [DEVELOPMENT_CONTRACT, MAINTENANCE_CONTRACT]
