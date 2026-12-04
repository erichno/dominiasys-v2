import { checkImageCount, checkImageFile, fitWithin, fromDataUrl } from './images'

describe('imagens para a IA', () => {
  const file = (name: string, type: string, size = 1000) => ({ name, type, size })

  it('aceita imagens comuns e explica o que recusa', () => {
    expect(checkImageFile(file('print.png', 'image/png')).ok).toBe(true)
    expect(checkImageFile(file('foto.jpg', 'image/jpeg')).ok).toBe(true)
    const heic = checkImageFile(file('IMG_1.HEIC', ''))
    expect(heic.ok || heic.error.message).toMatch(/HEIC/)
    const pdf = checkImageFile(file('extrato.pdf', 'application/pdf'))
    expect(pdf.ok || pdf.error.code).toBe('image-type')
    const big = checkImageFile(file('enorme.png', 'image/png', 41 * 1024 * 1024))
    expect(big.ok || big.error.code).toBe('image-too-big')
  })

  it('no máximo 6 por pedido', () => {
    expect(checkImageCount(6).ok).toBe(true)
    expect(checkImageCount(7).ok).toBe(false)
  })

  it('reduz mantendo a proporção e nunca aumenta', () => {
    expect(fitWithin(4000, 3000, 1600)).toEqual({ width: 1600, height: 1200 })
    expect(fitWithin(1080, 2400, 1600)).toEqual({ width: 720, height: 1600 })
    expect(fitWithin(800, 600, 1600)).toEqual({ width: 800, height: 600 })
  })

  it('data URL vira mime + base64; o resto é recusado', () => {
    expect(fromDataUrl('data:image/jpeg;base64,QUJD')).toEqual({
      ok: true,
      value: { mime: 'image/jpeg', data: 'QUJD' },
    })
    expect(fromDataUrl('data:,').ok).toBe(false)
    expect(fromDataUrl('data:image/gif;base64,QUJD').ok).toBe(false)
  })
})
