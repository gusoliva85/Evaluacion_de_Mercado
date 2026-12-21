/** Relevamientos de "Más vendidos" cargados a mano: lectura del texto pegado y ayudas. */
import type { CatalogProduct, SurveyEntry, SurveyEntryInput } from '@/api/types'

export const mlBestSellersUrl = (categoryId: string) => `https://www.mercadolibre.com.ar/mas-vendidos/${categoryId}`

/** "+1000 vendidos" / "+5 mil vendidos" / "+10mil" → 1000 / 5000 / 10000. */
export function parseSold(text: string): number | null {
  const m = text.match(/\+\s?(\d+(?:[.,]\d+)?)\s*(mil)?\s*(vendid|$)/i)
  if (!m) return null
  const n = Number(m[1].replace(/\./g, '').replace(',', '.'))
  return Number.isFinite(n) ? Math.round(m[2] ? n * 1000 : n) : null
}

/** "$ 12.345" / "$12.345,50" → "12345.50". */
export function parsePrice(text: string): string | null {
  const m = text.match(/\$\s?(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?/)
  if (!m) return null
  return `${m[1].replace(/\./g, '')}.${(m[2] ?? '0').padEnd(2, '0')}`
}

/** Una línea por producto, en el orden del ranking. De cada línea se toma el enlace, el precio
 *  ("$ …"), las ventas ("+… vendidos") y el resto como título. Separadores admitidos: | o tab. */
export function parseLines(text: string): SurveyEntryInput[] {
  return text
    .split('\n')
    .map((line) => {
      const url = line.match(/https?:\/\/\S+/)?.[0] ?? null
      const price = parsePrice(line)
      const sold = parseSold(line)
      const title = line
        .replace(/https?:\/\/\S+/g, ' ')
        .replace(/\+\s?\d+(?:[.,]\d+)?\s*(mil)?\s*vendid[oa]s?/gi, ' ')
        .replace(/\$\s?[\d.]+(?:,\d{1,2})?/g, ' ')
        .replace(/^\s*\d+\s*[º°.)-]\s*/, '') // "1º", "2.", "3)"
        .replace(/más vendido/gi, ' ')
        .replace(/[|\t]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
      return { title, url, price, sold_approx: sold }
    })
    .filter((e) => e.title.length >= 2)
}

export const formatSold = (n: number | null) => (n === null ? '—' : `+${n.toLocaleString('es-AR')}`)

/** Ficha mínima para marcar como candidato un producto del relevamiento (0 llamadas). */
export function surveyProduct(e: SurveyEntry): CatalogProduct {
  return {
    source: 'relevamiento',
    id: `R-${hash(e.match_key)}`,
    name: e.title,
    family_name: null,
    domain_id: null,
    status: null,
    brand: null,
    model: null,
    permalink: e.url,
    pictures: [],
    attributes: [],
    main_features: [],
    short_description: null,
    parent_id: null,
    date_created: null,
    price: e.price,
    currency: e.price ? e.currency : null,
  }
}

/** Hash corto y estable (para que el mismo producto sea el mismo candidato). */
function hash(s: string): string {
  let h = 5381
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0
  return (h >>> 0).toString(36)
}
