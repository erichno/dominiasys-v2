interface BrandLogoProps {
  /** Lado do ícone, em px. */
  size?: number
  /** Mostra o nome "DOMÍNIA" ao lado do ícone. */
  withName?: boolean
}

export function BrandLogo({ size = 40, withName = true }: BrandLogoProps) {
  return (
    <span className="ds-brand-logo">
      <img
        src="/brand/dominia-mark.png"
        alt={withName ? '' : 'Domínia'}
        width={size}
        height={size}
        className="ds-brand-logo__mark"
      />
      {withName && <span className="ds-brand-logo__name">DOMÍNIA</span>}
    </span>
  )
}
