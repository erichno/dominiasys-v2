/**
 * Modelo de partida para o primeiro contrato de serviços de tecnologia. É um ponto de partida, não
 * aconselhamento jurídico: o texto deve ser revisado por quem responde juridicamente pela Domínia.
 */
export const STARTER_TEMPLATE_NAME = 'Prestação de serviços de tecnologia'

export const STARTER_TEMPLATE_BODY = `# Partes

CONTRATADA: [preencher: razão social, CNPJ e endereço da Domínia], doravante denominada DOMÍNIA.

CONTRATANTE: {{cliente_nome}}, inscrita no {{cliente_tipo_documento}} {{cliente_documento}}, com sede em {{cliente_cidade}}, representada por {{contato_nome}} ({{contato_cargo}}), e-mail {{contato_email}}, doravante denominada CONTRATANTE.

# 1. Objeto

O presente contrato tem por objeto a prestação dos serviços descritos na proposta {{proposta_numero}} — {{proposta_titulo}}, que integra este instrumento.

{{proposta_escopo}}

# 2. Itens contratados

{{proposta_itens}}

# 3. Valor e pagamento

Valor inicial: {{proposta_valor_total}}. Valor mensal recorrente (quando houver): {{proposta_valor_mensal}}.

{{proposta_condicoes_pagamento}}

# 4. Prazo de entrega e vigência

{{proposta_prazo_entrega}}

Este contrato vigora de {{contrato_inicio}} a {{contrato_fim}}.

# 5. Obrigações das partes

- A DOMÍNIA executará os serviços com diligência técnica e entregará o que consta na proposta.
- A CONTRATANTE fornecerá as informações, os acessos e as aprovações necessários dentro dos prazos combinados.
- Alterações de escopo serão acordadas por escrito e poderão alterar prazo e valor.

# 6. Propriedade intelectual

Os entregáveis desenvolvidos sob medida pertencem à CONTRATANTE após a quitação integral dos valores devidos, ressalvados os componentes, ferramentas e conhecimentos preexistentes da DOMÍNIA.

# 7. Confidencialidade e proteção de dados

As partes manterão sigilo sobre as informações confidenciais a que tiverem acesso e tratarão dados pessoais em conformidade com a Lei Geral de Proteção de Dados (Lei 13.709/2018).

# 8. Rescisão

Qualquer das partes poderá rescindir este contrato mediante aviso por escrito, ficando devidos os valores dos serviços já executados até a data da rescisão.

# 9. Foro

Fica eleito o foro da comarca de [preencher: cidade do foro] para dirimir questões deste contrato.

{{cliente_cidade}}, {{data_hoje_extenso}}.`
