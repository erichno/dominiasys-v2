/**
 * Conteúdo da página principal. Enxuto de propósito: quem chega quer entender o que a Domínia faz por ele e
 * como falar com a empresa — nada além disso. Fiel à Apresentação Comercial: só afirma o que o material
 * afirma (a experiência é do fundador; liderança e carreira ainda estão "em breve"). O RodaHub, que está
 * "em validação" e "ainda não é uma oferta comercial consolidada", não é apresentado como oferta.
 */
export const hero = {
  eyebrow: 'IA, software e treinamento',
  subtitle:
    'Consultoria, software sob medida e treinamentos em IA para empresas e pessoas que querem crescer com tecnologia.',
  primaryAction: 'Fale com a Domínia',
  secondaryAction: 'Ver o que fazemos',
}

export interface Service {
  id: 'solutions' | 'consulting' | 'academy'
  /** Valor do campo "Assunto" do formulário de contato (mesmos nomes das opções do formulário). */
  interest: 'Solutions' | 'Consulting' | 'Academy'
  /** O que a pessoa quer, nas palavras dela: é por onde ela se reconhece. */
  need: string
  name: string
  headline: string
  text: string
  points: string[]
}

export const services = {
  eyebrow: 'O que fazemos',
  title: 'A tecnologia certa começa com uma boa pergunta.',
  lead: 'Entendemos o que você precisa transformar e indicamos o caminho mais adequado para o seu momento.',
  items: [
    {
      id: 'solutions',
      interest: 'Solutions',
      need: 'Melhorar meu negócio',
      name: 'Domínia Solutions',
      headline: 'Soluções feitas para a sua realidade',
      text: 'Do projeto pontual à plataforma completa. O escopo acompanha o problema que precisa ser resolvido.',
      points: [
        'Software sob medida: aplicativos, sistemas e plataformas',
        'IA e automações: agentes, assistentes e integração de ferramentas',
        'Evolução contínua, sob contratação específica',
      ],
    },
    {
      id: 'consulting',
      interest: 'Consulting',
      need: 'Tirar uma ideia do papel',
      name: 'Domínia Consulting',
      headline: 'Clareza antes de investir',
      text: 'Identificamos oportunidades, organizamos prioridades e transformamos ideias em projetos viáveis.',
      points: [
        'Tecnologia e IA: diagnóstico de processos e oportunidades de automação',
        'Da ideia ao MVP: sessão de 2 a 3 horas para definir o essencial e avaliar os próximos passos',
      ],
    },
    {
      id: 'academy',
      interest: 'Academy',
      need: 'Aprender e evoluir',
      name: 'Domínia Academy',
      headline: 'Conhecimento que vira resultado',
      text: 'Treinamentos práticos que aproximam a inteligência artificial do trabalho real, para pessoas e equipes.',
      points: [
        'IA aplicada ao dia a dia: ferramentas, organização, pesquisa, conteúdo e produtividade',
        'Aulas presenciais e para empresas',
        'Liderança e carreira de alta performance: em breve',
      ],
    },
  ] satisfies Service[],
}

export const founder = {
  eyebrow: 'Quem está por trás',
  title: 'Conhecimento técnico com visão de negócio.',
  text: 'A Domínia é uma marca fundada por Erich Noronha, com experiência em engenharia, automação, IA, liderança e produtos digitais.',
  companiesLabel: 'Trajetória do fundador em',
  companies: ['Embraer', 'Zup Innovation / Itaú', 'TownSq'],
}

export const contact = {
  eyebrow: 'Fale com a Domínia',
  title: 'O que você quer transformar?',
  lead: 'Uma ideia, um processo, uma rotina ou a maneira como sua equipe trabalha. Conte em poucas linhas e a equipe retorna pelo e-mail que você informar.',
}

/** Texto do botão do canal direto (WhatsApp, e-mail…) segundo o tipo de link configurado. */
export function contactActionLabel(url: string): string {
  const link = url.trim().toLowerCase()
  if (link.startsWith('mailto:')) return 'Enviar e-mail'
  if (link.startsWith('tel:')) return 'Ligar agora'
  if (/^(https?:\/\/)?(wa\.me|api\.whatsapp\.com|web\.whatsapp\.com|whatsapp:)/.test(link))
    return 'Chamar no WhatsApp'
  return 'Falar agora'
}
