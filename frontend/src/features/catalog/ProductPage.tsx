import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { mlApi, qk } from '@/api/endpoints'
import { ErrorBox, Spinner } from '@/components/feedback'
import { PageHeader } from '@/components/PageHeader'
import { formatDate, formatMoney } from '@/lib/format'

export function ProductPage() {
  const { id = '' } = useParams()
  const qc = useQueryClient()
  const navigate = useNavigate()
  const product = useQuery({ queryKey: qk.catalogProduct(id), queryFn: () => mlApi.catalogProduct(id) })
  const refresh = useMutation({
    mutationFn: () => mlApi.catalogProduct(id, true),
    onSuccess: (data) => qc.setQueryData(qk.catalogProduct(id), data),
  })
  const [pic, setPic] = useState(0)
  const p = product.data

  return (
    <>
      <PageHeader
        title={p?.name ?? 'Producto'}
        subtitle={<button className="btn" onClick={() => navigate(-1)}>← Volver</button>}
        actions={<button className="btn" onClick={() => refresh.mutate()} disabled={refresh.isPending}>Actualizar desde ML</button>}
      />
      {(product.isLoading || refresh.isPending) && <Spinner />}
      <ErrorBox error={product.error ?? refresh.error} />
      {p && (
        <div className="detail-layout">
          <div>
            {p.pictures.length > 0 && <img className="gallery-main" src={p.pictures[pic] ?? p.pictures[0]} alt="" />}
            <div className="gallery-thumbs">
              {p.pictures.map((u, i) => <img key={u} src={u} alt="" className={i === pic ? 'sel' : ''} onClick={() => setPic(i)} />)}
            </div>
          </div>
          <div className="stack">
            <div className="card stack">
              <div className="row">
                {p.brand && <span className="badge">Marca: {p.brand}</span>}
                {p.model && <span className="badge">Modelo: {p.model}</span>}
                {p.domain_id && <span className="badge">{p.domain_id}</span>}
                {p.status && <span className="badge">{p.status}</span>}
              </div>
              <div>Precio: <strong>{p.price ? formatMoney(p.price, p.currency) : 'Mercado Libre no informa precio para este producto'}</strong></div>
              {p.family_name && p.family_name !== p.name && <div className="muted">Familia: {p.family_name}</div>}
              <div className="muted small">ID <code>{p.id}</code>{p.parent_id && <> · padre <code>{p.parent_id}</code></>} · alta en ML {formatDate(p.date_created)}</div>
              {p.permalink && <a href={p.permalink} target="_blank" rel="noreferrer">Ver en Mercado Libre ↗</a>}
            </div>
            {p.main_features.length > 0 && (
              <div className="card">
                <h3>Características principales</h3>
                <ul>{p.main_features.map((f) => <li key={f}>{f}</li>)}</ul>
              </div>
            )}
            {p.short_description && <div className="card"><h3>Descripción</h3><p>{p.short_description}</p></div>}
            <div className="card" style={{ padding: 0 }}>
              <table className="table">
                <thead><tr><th>Atributo ({p.attributes.length})</th><th>Valor</th></tr></thead>
                <tbody>
                  {p.attributes.map((a) => (
                    <tr key={a.id}><td>{a.name}</td><td>{a.value}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
