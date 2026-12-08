/**
 * Variáveis dos modelos de proposta. `{{cliente_nome}}` vira o valor ao aplicar o modelo; variável sem valor
 * vira `[preencher: …]`, que bloqueia o envio da proposta até ser resolvido.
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

export { parseBlocks, parseInline, PLACEHOLDER_PATTERN } from '@/shared/kernel/template'
export type { Block, InlineSegment, ParamDef, VariableDef } from '@/shared/kernel/template'

export const PARAMS: readonly ParamDef[] = [
  {
    key: 'param_hora_adicional',
    label: 'Valor da hora adicional',
    group: 'Parâmetros',
    kind: 'money',
    defaultValue: '',
    hint: 'Ex.: 200,00',
  },
  {
    key: 'param_horario_atendimento',
    label: 'Horário de atendimento',
    group: 'Parâmetros',
    kind: 'text',
    defaultValue: 'dias úteis, durante o horário comercial',
  },
]

export const VARIABLES: readonly VariableDef[] = [
  { key: 'cliente_nome', label: 'Nome ou razão social do cliente', group: 'Cliente' },
  { key: 'cliente_documento', label: 'CNPJ/CPF do cliente', group: 'Cliente' },
  { key: 'cliente_tipo_documento', label: 'Tipo do documento (CNPJ ou CPF)', group: 'Cliente' },
  { key: 'cliente_email', label: 'E-mail do cliente', group: 'Cliente' },
  { key: 'cliente_telefone', label: 'Telefone do cliente', group: 'Cliente' },
  { key: 'cliente_endereco', label: 'Endereço completo do cliente', group: 'Cliente' },
  { key: 'cliente_cidade', label: 'Cidade/UF do cliente', group: 'Cliente' },
  { key: 'cliente_representante_nome', label: 'Representante legal do cliente', group: 'Cliente' },
  { key: 'cliente_representante_cpf', label: 'CPF do representante do cliente', group: 'Cliente' },
  { key: 'cliente_representante_cargo', label: 'Cargo do representante do cliente', group: 'Cliente' },
  { key: 'contato_nome', label: 'Contato principal', group: 'Cliente' },
  { key: 'contato_cargo', label: 'Cargo do contato', group: 'Cliente' },
  { key: 'contato_email', label: 'E-mail do contato', group: 'Cliente' },

  { key: 'empresa_razao_social', label: 'Razão social da Domínia', group: 'Domínia' },
  { key: 'empresa_cnpj', label: 'CNPJ da Domínia', group: 'Domínia' },
  { key: 'empresa_endereco', label: 'Endereço da Domínia', group: 'Domínia' },
  { key: 'empresa_cidade', label: 'Cidade/UF da Domínia', group: 'Domínia' },
  { key: 'empresa_telefone', label: 'Telefone da Domínia', group: 'Domínia' },
  { key: 'empresa_email', label: 'E-mail da Domínia', group: 'Domínia' },
  { key: 'empresa_representante_nome', label: 'Representante da Domínia', group: 'Domínia' },
  { key: 'empresa_pix', label: 'Chave PIX da Domínia', group: 'Domínia' },
  { key: 'empresa_inscricao_municipal', label: 'Inscrição municipal da Domínia', group: 'Domínia' },
  { key: 'empresa_cnae', label: 'CNAE da Domínia', group: 'Domínia' },

  { key: 'proposta_titulo', label: 'Título da proposta', group: 'Proposta' },
  { key: 'proposta_validade', label: 'Validade (dd/mm/aaaa)', group: 'Proposta' },
  { key: 'proposta_prazo_entrega', label: 'Prazo de entrega', group: 'Proposta' },
  { key: 'proposta_condicoes_pagamento', label: 'Condições de pagamento', group: 'Proposta' },
  { key: 'data_hoje', label: 'Data de hoje (dd/mm/aaaa)', group: 'Proposta' },
  { key: 'data_hoje_extenso', label: 'Data de hoje por extenso', group: 'Proposta' },
  ...PARAMS.map(({ key, label, group }) => ({ key, label, group })),
]

export const unknownVariables = (text: string): string[] => unknownIn(text, VARIABLES)
export const placeholderFor = (key: string): string => placeholderIn(key, VARIABLES)
export const pendingPlaceholders = pendingIn
export const paramsUsedBy = (body: string): ParamDef[] => paramsUsedIn(body, PARAMS)

export const renderTemplate = (
  body: string,
  values: Readonly<Record<string, string>>,
): { text: string; unknown: string[] } => renderWith(body, values, VARIABLES)
