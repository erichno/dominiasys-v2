/**
 * Modelo de partida para propostas de serviço (por exemplo, manutenção e suporte). É um ponto de partida: o
 * texto é editado em cada proposta. Os planos/itens e o valor ficam na tabela de itens, não neste texto.
 */
export const STARTER_PROPOSAL_TEMPLATE_NAME = 'Serviço recorrente (manutenção e suporte)'

export const STARTER_PROPOSAL_TEMPLATE_BODY = `# Condições gerais

As condições abaixo se aplicam a todos os planos.

**Disponibilidade das horas:** as horas contratadas são disponibilizadas mensalmente, conforme o plano escolhido. Horas não utilizadas não se acumulam para os meses seguintes.

**Horário de atendimento:** as atividades são realizadas em {{param_horario_atendimento}}.

**Novas funcionalidades e evoluções:** o desenvolvimento de novas funcionalidades, módulos, integrações ou alterações relevantes de escopo não está contemplado nos planos. Essas demandas serão avaliadas e apresentadas em orçamento específico.

**Serviços de terceiros:** os valores não incluem hospedagem, infraestrutura, armazenamento, APIs, serviços de inteligência artificial, licenças ou outros fornecedores externos. Esses custos são de responsabilidade de {{cliente_nome}}.

**Horas adicionais:** caso as demandas ultrapassem as horas contratadas, as horas excedentes podem ser contratadas por {{param_hora_adicional}} a hora, mediante aprovação prévia.

# Limites do serviço

Os planos contemplam atividades de manutenção e suporte técnico relacionadas às funcionalidades já entregues e homologadas.

O serviço não representa garantia de disponibilidade ininterrupta da plataforma, especialmente em situações que envolvam provedores de infraestrutura, serviços externos ou fornecedores de tecnologia.

Demandas que envolvam mudanças estruturais, novas regras de negócio ou evolução significativa da solução são tratadas separadamente.

# Contratação

A contratação é opcional e deve ser formalizada entre as partes. O plano escolhido pode ser ajustado conforme a necessidade, mediante alinhamento e formalização.

# Considerações finais

Esta proposta busca dar a {{cliente_nome}} flexibilidade para escolher o nível de acompanhamento mais adequado à sua operação, com a possibilidade de ampliar ou ajustar a contratação conforme a evolução e o uso da plataforma.

{{empresa_razao_social}}
{{empresa_endereco}}`
