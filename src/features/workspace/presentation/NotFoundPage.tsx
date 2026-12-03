import { Link } from 'react-router-dom'

export function NotFoundPage({ homeHref = '/' }: { homeHref?: string }) {
  return (
    <div className="access-fullscreen">
      <h1>Página não encontrada</h1>
      <p>O endereço não existe ou foi movido.</p>
      <Link to={homeHref}>Voltar ao início</Link>
    </div>
  )
}
