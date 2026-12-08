/**
 * Variáveis dos modelos de contrato. No texto do modelo, `{{cliente_nome}}` vira o valor na hora de gerar o
 * contrato. Variável sem valor vira um marcador visível `[preencher: …]`, que bloqueia o envio até ser resolvido.
 * O mecanismo (render, blocos, negrito) é do kernel compartilhado; aqui mora só o catálogo do contrato.
 */
import {
  paramsUsedBy as paramsUsedIn,
  pendingPlaceholders as pendingIn,
  placeholderFor as placeholderIn,
  renderTemplate as renderWith,
  unknownVariables as unknownIn,
  type ParamDef,
  type VariableDef,
} from '@/shared/kernel/template'

export { parseBlocks, parseInline, PLACEHOLDER_PATTERN, variablesIn } from '@/shared/kernel/template'
export type { Block, InlineSegment, ParamDef, VariableDef } from '@/shared/kernel/template'

export const PARAMS: readonly ParamDef[] = [
  {
    key: 'param_modalidade',
    label: 'Cenário/modalidade contratada',
    group: 'Parâmetros',
    kind: 'text',
    defaultValue: '',
  },
  {
    key: 'param_pagamento_forma',
    label: 'Forma de pagamento',
    group: 'Parâmetros',
    kind: 'text',
    defaultValue: 'PIX',
  },
  {
    key: 'param_horas_estimadas',
    label: 'Horas estimadas',
    group: 'Parâmetros',
    kind: 'count',
    defaultValue: '',
  },
  {
    key: 'param_prazo_execucao',
    label: 'Prazo estimado de execução',
    group: 'Parâmetros',
    kind: 'text',
    defaultValue: '',
    hint: 'Ex.: 5 (cinco) meses',
  },
  {
    key: 'param_dias_aceite',
    label: 'Dias úteis para aceite de cada marco',
    group: 'Parâmetros',
    kind: 'count',
    defaultValue: '5',
  },
  {
    key: 'param_dias_regularizacao',
    label: 'Dias úteis para regularizar atraso',
    group: 'Parâmetros',
    kind: 'count',
    defaultValue: '20',
  },
  {
    key: 'param_garantia_dias',
    label: 'Dias de garantia corretiva',
    group: 'Parâmetros',
    kind: 'count',
    defaultValue: '60',
  },
  {
    key: 'param_aviso_previo_dias',
    label: 'Dias de aviso prévio de rescisão',
    group: 'Parâmetros',
    kind: 'count',
    defaultValue: '30',
  },
  {
    key: 'param_prazo_saneamento_dias',
    label: 'Dias úteis para sanar descumprimento',
    group: 'Parâmetros',
    kind: 'count',
    defaultValue: '30',
  },
  {
    key: 'param_hora_adicional',
    label: 'Valor da hora adicional',
    group: 'Parâmetros',
    kind: 'money',
    defaultValue: '',
  },
  {
    key: 'param_cessao_codigo',
    label: 'Titularidade e cessão do código',
    group: 'Parâmetros',
    kind: 'longtext',
    defaultValue: 'cessão dos direitos patrimoniais após a quitação integral dos valores devidos',
  },
  { key: 'param_foro', label: 'Cidade do foro', group: 'Parâmetros', kind: 'text', defaultValue: '' },
]

export const VARIABLES: readonly VariableDef[] = [
  { key: 'cliente_nome', label: 'Nome ou razão social do cliente', group: 'Contratante' },
  { key: 'cliente_documento', label: 'CNPJ/CPF do cliente', group: 'Contratante' },
  { key: 'cliente_tipo_documento', label: 'Tipo do documento (CNPJ ou CPF)', group: 'Contratante' },
  { key: 'cliente_email', label: 'E-mail do cliente', group: 'Contratante' },
  { key: 'cliente_telefone', label: 'Telefone do cliente', group: 'Contratante' },
  { key: 'cliente_endereco', label: 'Endereço completo do cliente', group: 'Contratante' },
  { key: 'cliente_cidade', label: 'Cidade/UF do cliente', group: 'Contratante' },
  { key: 'cliente_representante_nome', label: 'Representante legal do cliente', group: 'Contratante' },
  { key: 'cliente_representante_cpf', label: 'CPF do representante do cliente', group: 'Contratante' },
  { key: 'cliente_representante_cargo', label: 'Cargo do representante do cliente', group: 'Contratante' },
  { key: 'contato_nome', label: 'Contato principal', group: 'Contratante' },
  { key: 'contato_cargo', label: 'Cargo do contato', group: 'Contratante' },
  { key: 'contato_email', label: 'E-mail do contato', group: 'Contratante' },

  { key: 'empresa_razao_social', label: 'Razão social da Domínia', group: 'Contratada (Domínia)' },
  { key: 'empresa_cnpj', label: 'CNPJ da Domínia', group: 'Contratada (Domínia)' },
  { key: 'empresa_endereco', label: 'Endereço da Domínia', group: 'Contratada (Domínia)' },
  { key: 'empresa_cidade', label: 'Cidade/UF da Domínia', group: 'Contratada (Domínia)' },
  { key: 'empresa_telefone', label: 'Telefone da Domínia', group: 'Contratada (Domínia)' },
  { key: 'empresa_email', label: 'E-mail da Domínia', group: 'Contratada (Domínia)' },
  { key: 'empresa_representante_nome', label: 'Representante da Domínia', group: 'Contratada (Domínia)' },
  {
    key: 'empresa_representante_cpf',
    label: 'CPF do representante da Domínia',
    group: 'Contratada (Domínia)',
  },
  { key: 'empresa_pix', label: 'Chave PIX da Domínia', group: 'Contratada (Domínia)' },
  { key: 'empresa_banco', label: 'Banco da Domínia', group: 'Contratada (Domínia)' },
  { key: 'empresa_favorecido', label: 'Favorecido do pagamento', group: 'Contratada (Domínia)' },
  {
    key: 'empresa_inscricao_municipal',
    label: 'Inscrição municipal da Domínia',
    group: 'Contratada (Domínia)',
  },
  { key: 'empresa_cnae', label: 'CNAE da Domínia', group: 'Contratada (Domínia)' },
  { key: 'empresa_servico', label: 'Serviço da NFS-e (código e descrição)', group: 'Contratada (Domínia)' },

  { key: 'proposta_numero', label: 'Número da proposta', group: 'Proposta' },
  { key: 'proposta_titulo', label: 'Título da proposta', group: 'Proposta' },
  { key: 'proposta_escopo', label: 'Escopo da proposta', group: 'Proposta' },
  { key: 'proposta_itens', label: 'Lista de itens e valores', group: 'Proposta' },
  { key: 'proposta_prazo_entrega', label: 'Prazo de entrega', group: 'Proposta' },
  { key: 'proposta_condicoes_pagamento', label: 'Condições de pagamento', group: 'Proposta' },

  { key: 'proposta_valor_inicial', label: 'Valor inicial (sem desconto)', group: 'Valores' },
  { key: 'proposta_desconto', label: 'Desconto', group: 'Valores' },
  { key: 'proposta_valor_total', label: 'Valor total inicial', group: 'Valores' },
  { key: 'proposta_valor_total_extenso', label: 'Valor total inicial por extenso', group: 'Valores' },
  { key: 'proposta_valor_mensal', label: 'Valor mensal recorrente', group: 'Valores' },
  { key: 'proposta_valor_mensal_extenso', label: 'Valor mensal por extenso', group: 'Valores' },

  { key: 'pagamento_parcelas_qtd', label: 'Quantidade de parcelas', group: 'Pagamento' },
  { key: 'pagamento_parcela_valor', label: 'Valor de cada parcela', group: 'Pagamento' },
  { key: 'pagamento_parcela_valor_extenso', label: 'Valor da parcela por extenso', group: 'Pagamento' },
  { key: 'pagamento_primeiro_vencimento', label: 'Primeiro vencimento', group: 'Pagamento' },
  { key: 'pagamento_ultimo_vencimento', label: 'Último vencimento', group: 'Pagamento' },
  { key: 'pagamento_dia_vencimento', label: 'Dia de vencimento de cada mês', group: 'Pagamento' },
  { key: 'pagamento_parcelas', label: 'Cronograma de parcelas (lista)', group: 'Pagamento' },

  { key: 'marcos_qtd', label: 'Quantidade de marcos/etapas', group: 'Marcos' },
  { key: 'marcos_resumo', label: 'Resumo dos marcos (lista)', group: 'Marcos' },
  { key: 'marcos_detalhe', label: 'Marcos com entregas e critérios', group: 'Marcos' },

  { key: 'contrato_inicio', label: 'Início da vigência', group: 'Contrato' },
  { key: 'contrato_fim', label: 'Fim da vigência', group: 'Contrato' },
  { key: 'contrato_cidade', label: 'Cidade da assinatura', group: 'Contrato' },
  { key: 'data_hoje', label: 'Data de hoje (dd/mm/aaaa)', group: 'Contrato' },
  { key: 'data_hoje_extenso', label: 'Data de hoje por extenso', group: 'Contrato' },
  ...PARAMS.map(({ key, label, group }) => ({ key, label, group })),
]

const LABEL_OF = new Map(VARIABLES.map((variable) => [variable.key, variable.label]))
export const isKnownVariable = (key: string): boolean => LABEL_OF.has(key)

export const unknownVariables = (text: string): string[] => unknownIn(text, VARIABLES)
export const placeholderFor = (key: string): string => placeholderIn(key, VARIABLES)
export const pendingPlaceholders = pendingIn

export const renderTemplate = (
  body: string,
  values: Readonly<Record<string, string>>,
): { text: string; unknown: string[] } => renderWith(body, values, VARIABLES)

/** Parâmetros que o texto do modelo usa (na ordem do catálogo de parâmetros). */
export const paramsUsedBy = (body: string): ParamDef[] => paramsUsedIn(body, PARAMS)
