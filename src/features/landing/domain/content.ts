/**
 * Conteúdo da página principal — fiel à Apresentação Comercial da Domínia.
 * Atenção ao que o material afirma e ao que NÃO afirma: o RodaHub está "em validação" e "ainda não é
 * uma oferta comercial consolidada"; a experiência (Embraer, Zup Innovation / Itaú, TownSq) é do fundador.
 */
export interface ContentCard {
  title: string
  text: string
}

export interface BusinessLine {
  id: 'consulting' | 'solutions' | 'academy' | 'products'
  index: string
  name: string
  headline: string
  lead: string
  cards: ContentCard[]
}

export const hero = {
  title: 'Inteligência que transforma. Resultados que dominam.',
  subtitle: 'Tecnologia e conhecimento para fazer negócios crescerem.',
}

export const purpose = {
  eyebrow: 'Começamos pelo seu desafio',
  title: 'A tecnologia certa começa com uma boa pergunta.',
  lead: 'Entendemos o que você precisa transformar e indicamos o caminho mais adequado para o seu momento.',
  cards: [
    { title: 'Melhorar meu negócio', text: 'Automação, IA e processos mais simples.' },
    { title: 'Tirar uma ideia do papel', text: 'Consultoria e desenvolvimento digital.' },
    { title: 'Aprender e evoluir', text: 'Treinamentos práticos para pessoas e equipes.' },
  ] satisfies ContentCard[],
}

export const businessLines: BusinessLine[] = [
  {
    id: 'consulting',
    index: '01',
    name: 'Domínia Consulting',
    headline: 'Clareza antes de investir.',
    lead: 'Consultoria para identificar oportunidades, organizar prioridades e transformar ideias em projetos viáveis.',
    cards: [
      {
        title: 'Tecnologia e IA',
        text: 'Diagnóstico de processos, oportunidades de automação e recomendações de implementação.',
      },
      {
        title: 'Da ideia ao MVP',
        text: 'Sessão inicial de 2 a 3 horas para refinar a ideia, definir o essencial e avaliar próximos passos.',
      },
    ],
  },
  {
    id: 'solutions',
    index: '02',
    name: 'Domínia Solutions',
    headline: 'Soluções feitas para sua realidade.',
    lead: 'Do projeto pontual à plataforma completa. O escopo acompanha o problema que precisa ser resolvido.',
    cards: [
      { title: 'Software sob medida', text: 'Aplicativos, sistemas e plataformas personalizados.' },
      { title: 'IA e automações', text: 'Agentes, assistentes e integração de ferramentas.' },
      { title: 'Evolução contínua', text: 'Manutenção e melhorias sob contratação específica.' },
    ],
  },
  {
    id: 'academy',
    index: '03',
    name: 'Domínia Academy',
    headline: 'Conhecimento que vira resultado.',
    lead: 'Treinamentos que aproximam a inteligência artificial do trabalho real.',
    cards: [
      {
        title: 'IA aplicada ao dia a dia',
        text: 'Ferramentas, organização, pesquisa, conteúdo e produtividade. Aulas presenciais e para empresas.',
      },
      {
        title: 'Carreira de alta performance',
        text: 'Liderança, gestão de equipes e desenvolvimento profissional. Linha prevista para expansão.',
      },
    ],
  },
  {
    id: 'products',
    index: '04',
    name: 'Domínia Products',
    headline: 'Produtos digitais para novos mercados.',
    lead: 'Além dos projetos sob medida, desenvolvemos soluções próprias que poderão atender diversos clientes.',
    cards: [
      {
        title: 'RodaHub · Em validação',
        text: 'Iniciativa de produto SaaS com possibilidade de cobrança por assinatura ou utilização. Ainda não é uma oferta comercial consolidada.',
      },
    ],
  },
]

export const experience = {
  eyebrow: 'Experiência que sustenta a visão',
  title: 'Conhecimento técnico com visão de negócio.',
  lead: 'A Domínia é uma marca empresarial fundada por Erich Noronha, sua principal referência técnica.',
  cards: [
    {
      title: 'Trajetória do fundador',
      text: 'Experiência em engenharia, automação, IA, liderança e produtos digitais.',
    },
    {
      title: 'Atuação em grande escala',
      text: 'Passagens por Embraer, Zup Innovation / Itaú e TownSq. Experiência profissional do fundador.',
    },
  ] satisfies ContentCard[],
}

export const callToAction = {
  eyebrow: 'Seu próximo passo',
  title: 'O que você quer transformar?',
  lead: 'Uma ideia, um processo, uma rotina ou a maneira como sua equipe trabalha.',
  action: 'Converse com a Domínia sobre o seu desafio.',
}
