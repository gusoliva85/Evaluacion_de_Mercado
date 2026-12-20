import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { PageHeader } from '@/components/PageHeader'
import { mlApi, qk } from '@/api/endpoints'
import type { Overview, RubroSummary } from '@/api/types'
import { ErrorBox, Spinner } from '@/components/feedback'
import { Icon } from '@/components/Icon'
import { RubroCard } from '@/features/home/RubroCard'
import { useCountUp } from '@/lib/useCountUp'

const CALLS_PER_RUBRO = 3
const PAUSE_MS = 1000

type SortKey = 'status' | 'items' | 'name'
/** 0 = ranking disponible · 1 = tiene algún dato (búsquedas, publicaciones) · 2 = sin descargar */
const dataScore = (r: RubroSummary) =>
  r.best_sellers_status === 'available' ? 0 : r.trends_status === 'available' || r.total_items !== null ? 1 : 2

function Stat({ label, value }: { label: string; value: number }) {
  const v = useCountUp(value)
  return (
    <div className="kpi">
      <div className="label">{label}</div>
      <div className="value">{v}</div>
    </div>
  )
}

export function RubrosPage() {
  const navigate = useNavigate()
  const qc = useQueryClient()
  // Lectura 100% local: el backend responde sólo con lo guardado.
  const overview = useQuery({ queryKey: qk.overview, queryFn: mlApi.overview, staleTime: 0, refetchOnMount: 'always' })
  const [filter, setFilter] = useState('')
  const [sort, setSort] = useState<SortKey>('status')
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)
  const [downloading, setDownloading] = useState<Set<string>>(new Set())

  const o = overview.data
  const rubros = useMemo(() => o?.rubros ?? [], [o])
  const counts = useMemo(() => ({
    available: rubros.filter((r) => r.best_sellers_status === 'available').length,
    blocked: rubros.filter((r) => r.best_sellers_status === 'blocked').length,
    pending: rubros.filter((r) => r.best_sellers_status === 'pending').length,
  }), [rubros])

  const visible = useMemo(() => {
    const f = filter.trim().toLowerCase()
    const list = rubros.filter((r) => r.name.toLowerCase().includes(f))
    return [...list].sort((a, b) => {
      if (sort === 'name') return a.name.localeCompare(b.name)
      if (sort === 'items') return (b.total_items ?? -1) - (a.total_items ?? -1)
      return dataScore(a) - dataScore(b) || (b.total_items ?? -1) - (a.total_items ?? -1)
    })
  }, [rubros, filter, sort])

  const merge = (s: RubroSummary) =>
    qc.setQueryData<Overview>(qk.overview, (prev) => prev && { ...prev, rubros: prev.rubros.map((r) => (r.id === s.id ? s : r)) })

  const download = async (id: string) => {
    setDownloading((d) => new Set(d).add(id))
    try {
      merge(await mlApi.downloadRubro(id))
    } finally {
      setDownloading((d) => { const n = new Set(d); n.delete(id); return n })
    }
  }

  const pending = rubros.filter((r) => r.best_sellers_status === 'pending' || r.trends_status === 'pending')
  const downloadAll = async () => {
    const ok = window.confirm(
      `Se van a descargar ${pending.length} rubros: hasta ~${pending.length * CALLS_PER_RUBRO} llamadas a Mercado Libre, ` +
      `una por segundo. Lo ya guardado no se vuelve a pedir. ¿Continuar?`,
    )
    if (!ok) return
    setProgress({ done: 0, total: pending.length })
    for (const [i, r] of pending.entries()) {
      try { await download(r.id) } catch { /* el rubro queda como pendiente */ }
      setProgress({ done: i + 1, total: pending.length })
      if (i < pending.length - 1) await new Promise((res) => setTimeout(res, PAUSE_MS))
    }
    setProgress(null)
    qc.invalidateQueries({ queryKey: qk.overview })
    qc.invalidateQueries({ queryKey: qk.usage })
  }

  const allBlocked = counts.available === 0 && counts.blocked > 0

  return (
    <>
      <PageHeader
        eyebrow="Mercado Libre Argentina"
        title="Rubros"
        subtitle="Cada rubro con lo más buscado, sus productos y subrubros. Se lee lo guardado; descargar un rubro cuesta ~3 llamadas la primera vez."
      />
      <div className="stack">
        <div className="kpis">
          <Stat label="Rubros" value={rubros.length} />
          <Stat label="Con ranking de ventas" value={counts.available} />
          <Stat label="Ranking bloqueado por ML" value={counts.blocked} />
          <Stat label="Sin descargar" value={counts.pending} />
        </div>
        {overview.isLoading && <Spinner />}
        <ErrorBox error={overview.error} />

        {allBlocked && (
          <div className="lock">
            <span className="ico"><Icon name="lock" /></span>
            <div>
              <strong style={{ color: 'var(--c-text)' }}>Mercado Libre todavía no habilitó el ranking de más vendidos para nuestra aplicación.</strong>
              <div>Por ahora cada rubro muestra <b>lo más buscado</b>: indica demanda, pero no son ventas. Cuando habiliten el acceso, el ranking aparece acá sin cambiar nada.</div>
            </div>
          </div>
        )}


        {rubros.length > 0 && (
          <section className="stack-sm">
            <div className="spread">
              <div className="section-title"><h2>Todos los rubros</h2><span className="muted">{visible.length} de {rubros.length}</span></div>
              <div className="row">
                <input className="input" placeholder="Buscar rubro…" value={filter} onChange={(e) => setFilter(e.target.value)} />
                <select className="select" value={sort} onChange={(e) => setSort(e.target.value as SortKey)}>
                  <option value="status">Primero con datos</option>
                  <option value="items">Más publicaciones</option>
                  <option value="name">Nombre</option>
                </select>
                {pending.length > 0 && (
                  <button className="btn btn-dark" onClick={downloadAll} disabled={progress !== null}>
                    <Icon name="download" size={16} /> Descargar pendientes ({pending.length})
                  </button>
                )}
              </div>
            </div>
            {progress && (
              <div className="stack-sm">
                <div className="muted small">Descargando {progress.done} / {progress.total}…</div>
                <div className="progress"><div style={{ width: `${(progress.done / progress.total) * 100}%` }} /></div>
              </div>
            )}
            <div className="rubro-grid">
              {visible.map((r, i) => (
                <RubroCard key={r.id} rubro={r} index={i} downloading={downloading.has(r.id)}
                  onOpen={() => navigate(`/rubros/${r.id}`)} onDownload={() => download(r.id)} />
              ))}
            </div>
          </section>
        )}
        {o && rubros.length === 0 && (
          <div className="card empty">Todavía no hay rubros descargados. Abrí <b>Categorías</b> una vez para traer la lista (1 llamada).</div>
        )}
      </div>
    </>
  )
}
