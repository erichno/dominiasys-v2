import { Link } from 'react-router-dom'
import { businessLines, callToAction, experience, hero, purpose, type ContentCard } from '../domain/content'
import { BrandLogo, buttonClassName, Card } from '@/shared/ui'

const CURRENT_YEAR = new Date().getFullYear()

function CardGrid({ cards, stacked = false }: { cards: readonly ContentCard[]; stacked?: boolean }) {
  return (
    <ul className={stacked ? 'landing__cards landing__cards--stacked' : 'landing__cards'}>
      {cards.map((card) => (
        <li key={card.title}>
          <Card className="landing__card">
            <h3>{card.title}</h3>
            <p>{card.text}</p>
          </Card>
        </li>
      ))}
    </ul>
  )
}

interface LandingPageProps {
  /** Canal de contato (mailto:, https://wa.me/…). Sem valor, a chamada final aparece sem botão. */
  contactUrl: string | null
}

export function LandingPage({ contactUrl }: LandingPageProps) {
  return (
    <div className="landing">
      <header className="landing__header">
        <Link to="/" className="landing__brand" aria-label="Domínia — início">
          <BrandLogo size={38} />
        </Link>
        <nav aria-label="Seções" className="landing__nav">
          {businessLines.map((line) => (
            <a key={line.id} href={`#${line.id}`}>
              {line.name.replace('Domínia ', '')}
            </a>
          ))}
          <a href="#experiencia">Experiência</a>
        </nav>
        <Link to="/login" className={buttonClassName('secondary', 'sm')}>
          Entrar
        </Link>
      </header>

      <main>
        <section className="landing__hero" aria-labelledby="hero-title">
          <div className="landing__container">
            <p className="landing__eyebrow">Portfólio comercial</p>
            <h1 id="hero-title">
              Inteligência que <span className="landing__accent">transforma.</span>
              <br />
              Resultados que <span className="landing__accent">dominam.</span>
            </h1>
            <p className="landing__hero-lead">{hero.subtitle}</p>
            <div className="landing__hero-actions">
              {contactUrl && (
                <a href={contactUrl} className={buttonClassName('primary')}>
                  Converse com a Domínia
                </a>
              )}
              <a href="#desafio" className={buttonClassName('secondary')}>
                Conheça nossos caminhos
              </a>
            </div>
          </div>
        </section>

        <section id="desafio" className="landing__section" aria-labelledby="purpose-title">
          <div className="landing__container">
            <p className="landing__eyebrow">{purpose.eyebrow}</p>
            <h2 id="purpose-title">{purpose.title}</h2>
            <p className="landing__lead">{purpose.lead}</p>
            <CardGrid cards={purpose.cards} />
          </div>
        </section>

        {businessLines.map((line) => (
          <section
            key={line.id}
            id={line.id}
            className="landing__section landing__line"
            aria-labelledby={`${line.id}-title`}
          >
            <div className="landing__container landing__line-grid">
              <div className="landing__line-intro">
                <p className="landing__eyebrow">
                  {line.index} / {line.name}
                </p>
                <h2 id={`${line.id}-title`}>{line.headline}</h2>
                <p className="landing__lead">{line.lead}</p>
              </div>
              <CardGrid cards={line.cards} stacked />
            </div>
          </section>
        ))}

        <section id="experiencia" className="landing__section" aria-labelledby="experience-title">
          <div className="landing__container">
            <p className="landing__eyebrow">{experience.eyebrow}</p>
            <h2 id="experience-title">{experience.title}</h2>
            <p className="landing__lead">{experience.lead}</p>
            <CardGrid cards={experience.cards} />
          </div>
        </section>

        <section id="contato" className="landing__section" aria-labelledby="cta-title">
          <div className="landing__container landing__cta">
            <p className="landing__eyebrow">{callToAction.eyebrow}</p>
            <h2 id="cta-title">{callToAction.title}</h2>
            <p className="landing__lead">{callToAction.lead}</p>
            {contactUrl ? (
              <a href={contactUrl} className={buttonClassName('primary')}>
                {callToAction.action}
              </a>
            ) : (
              <p className="landing__cta-text">{callToAction.action}</p>
            )}
          </div>
        </section>
      </main>

      <footer className="landing__footer">
        <div className="landing__container landing__footer-grid">
          <BrandLogo size={30} />
          <p>Inteligência que transforma. Resultados que dominam.</p>
          <p>
            © {CURRENT_YEAR} Domínia · <Link to="/login">Área da equipe</Link>
          </p>
        </div>
      </footer>
    </div>
  )
}
