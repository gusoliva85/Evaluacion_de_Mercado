/** Candidatos a importar: lista compartida que vive en nuestro backend (0 llamadas a ML). */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { candidatesApi, qk } from '@/api/endpoints'
import type { Candidate, CandidateInput, CandidatePatch, CandidateStatus } from '@/api/types'

export const STATUS_LABEL: Record<CandidateStatus, string> = {
  interesa: 'Me interesa',
  comparando: 'Comparando',
  traer: 'Traer',
  descartado: 'Descartado',
}

export function useCandidates() {
  return useQuery({ queryKey: qk.candidates, queryFn: candidatesApi.list, staleTime: 30_000 })
}

/** Candidato de un producto, si fue marcado. */
export function useCandidateOf(productId: string | undefined): Candidate | undefined {
  const list = useCandidates().data
  return productId ? list?.find((c) => c.product.id === productId) : undefined
}

export function useCandidateActions() {
  const qc = useQueryClient()
  const put = (c: Candidate) =>
    qc.setQueryData<Candidate[]>(qk.candidates, (old = []) => [c, ...old.filter((x) => x.id !== c.id)])
  const add = useMutation({ mutationFn: (d: CandidateInput) => candidatesApi.add(d), onSuccess: put })
  const update = useMutation({
    mutationFn: ({ id, data }: { id: number; data: CandidatePatch }) => candidatesApi.update(id, data),
    // Optimista: el cambio se ve al instante; si el backend falla, se vuelve a leer la lista.
    onMutate: ({ id, data }) =>
      qc.setQueryData<Candidate[]>(qk.candidates, (old = []) => old.map((x) => (x.id === id ? applyPatch(x, data) : x))),
    onSuccess: (c) => qc.setQueryData<Candidate[]>(qk.candidates, (old = []) => old.map((x) => (x.id === c.id ? c : x))),
    onError: () => qc.invalidateQueries({ queryKey: qk.candidates }),
  })
  const remove = useMutation({
    mutationFn: (id: number) => candidatesApi.remove(id),
    onSuccess: (_, id) => qc.setQueryData<Candidate[]>(qk.candidates, (old = []) => old.filter((x) => x.id !== id)),
  })
  return { add, update, remove }
}

/** Precio de venta a usar: el que informa ML o, si no, el que cargó un usuario. */
export function salePriceOf(c: Candidate | undefined): { value: string; source: 'manual' | 'mercadolibre' } | null {
  if (!c?.sale_price || !c.sale_price_source) return null
  return { value: c.sale_price, source: c.sale_price_source }
}

function applyPatch(c: Candidate, d: CandidatePatch): Candidate {
  const next = { ...c, ...(d.status ? { status: d.status } : {}), ...(d.note !== undefined ? { note: d.note.trim() } : {}) }
  if (d.clear_sale_price) return { ...next, sale_price: null, sale_price_source: null }
  if (d.sale_price !== undefined) return { ...next, sale_price: d.sale_price, sale_price_source: 'manual' }
  // Costos: se ven al instante; el margen lo recalcula el backend al responder.
  const costs = (['supplier_price_usd', 'supplier_shipping_usd', 'ml_shipping_ars', 'ml_fee_pct', 'import_tax_pct'] as const)
    .filter((k) => d[k] !== undefined)
  return costs.length ? { ...next, ...Object.fromEntries(costs.map((k) => [k, d[k]])) } : next
}
