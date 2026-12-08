import { useState } from 'react'
import { Link } from 'react-router-dom'
import { contact, contactActionLabel, founder, hero, services } from '../domain/content'
import { ContactRequestForm, type ContactInterest } from '@/features/clients'
import { BrandLogo, buttonClassName, Card } from '@/shared/ui'

const CURRENT_YEAR = new Date().getFullYear()

interface LandingPageProps {
  /** Canal direto de contato (mailto:, https://wa.me/…). Opcional: o formulário sempre está disponível. */
  contactUrl: string | null
}

export function LandingPage({ contactUrl }: LandingPageProps) {
  const [interest, setInterest] = useState<ContactInterest | ''>('')

  return (
    <div className="landing">
      <header className="landing__header">
        <Link to="/" className="landing__brand" aria-label="Domínia — início">
          <BrandLogo size={38} />
        </Link>
        <nav aria-label="Seções" className="landing__nav">
          <a href="#servicos">O que fazemos</a>
          <a href="#quem-somos">Quem somos</a>
          <a href="#contato">Contato</a>
        </nav>
        <div className="landing__header-actions">
          <Link to="/login" className="landing__login">
            Entrar
          </Link>
          <a href="#contato" className={buttonClassName('primary', 'sm')}>
            Fale conosco
          </a>
        </div>
      </header>

      <main>
        <section className="landing__hero" aria-labelledby="hero-title">
          <div className="landing__container">
            <p className="landing__eyebrow">{hero.eyebrow}</p>
            <h1 id="hero-title">
              Inteligência que <span className="landing__accent">transforma.</span>
              <br />
              Resultados que <span className="landing__accent">dominam.</span>
            </h1>
            <p className="landing__hero-lead">{hero.subtitle}</p>
            <div className="landing__hero-actions">
              <a href="#contato" className={buttonClassName('primary')}>
                {hero.primaryAction}
              </a>
              <a href="#servicos" className={buttonClassName('secondary')}>
                {hero.secondaryAction}
              </a>
            </div>
          </div>
        </section>

        <section id="servicos" className="landing__section" aria-labelledby="services-title">
          <div className="landing__container">
            <p className="landing__eyebrow">{services.eyebrow}</p>
            <h2 id="services-title">{services.title}</h2>
            <p className="landing__lead">{services.lead}</p>
            <ul className="landing__services">
              {services.items.map((service) => (
                <li key={service.id}>
                  <Card className="landing__service">
                    <p className="landing__need">{service.need}</p>
                    <h3>{service.headline}</h3>
                    <p className="landing__service-name">{service.name}</p>
                    <p>{service.text}</p>
                    <ul className="landing__points">
                      {service.points.map((point) => (
                        <li key={point}>{point}</li>
                      ))}
                    </ul>
                    <a
                      href="#contato"
                      className={buttonClassName('secondary', 'sm', 'landing__service-action')}
                      onClick={() => setInterest(service.interest)}
                    >
                      Falar sobre {service.name.replace('Domínia ', '')}
                    </a>
                  </Card>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section id="quem-somos" className="landing__section" aria-labelledby="founder-title">
          <div className="landing__container landing__founder">
            <div>
              <p className="landing__eyebrow">{founder.eyebrow}</p>
              <h2 id="founder-title">{founder.title}</h2>
              <p className="landing__lead">{founder.text}</p>
            </div>
            <div className="landing__companies">
              <p>{founder.companiesLabel}</p>
              <ul>
                {founder.companies.map((company) => (
                  <li key={company}>{company}</li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        <section id="contato" className="landing__section landing__contact" aria-labelledby="contact-title">
          <div className="landing__container landing__contact-grid">
            <div>
              <p className="landing__eyebrow">{contact.eyebrow}</p>
              <h2 id="contact-title">{contact.title}</h2>
              <p className="landing__lead">{contact.lead}</p>
              {contactUrl && (
                <a href={contactUrl} className={buttonClassName('secondary', 'md', 'landing__channel')}>
                  {contactActionLabel(contactUrl)}
                </a>
              )}
            </div>
            <Card className="landing__form">
              <ContactRequestForm interest={interest} onInterestChange={setInterest} />
            </Card>
          </div>
        </section>
      </main>

      <footer className="landing__footer">
        <div className="landing__container landing__footer-grid">
          <BrandLogo size={30} />
          <p>Inteligência que transforma. Resultados que dominam.</p>
          <p>
            © {CURRENT_YEAR} Domínia · <a href="#contato">Contato</a> ·{' '}
            <Link to="/login">Área da equipe</Link>
          </p>
        </div>
      </footer>
    </div>
  )
}
