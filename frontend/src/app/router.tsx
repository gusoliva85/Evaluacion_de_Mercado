import { createBrowserRouter, Navigate } from 'react-router-dom'
import { Layout } from '@/components/Layout'
import { CatalogPage } from '@/features/catalog/CatalogPage'
import { ProductPage } from '@/features/catalog/ProductPage'
import { CategoriesPage } from '@/features/categories/CategoriesPage'
import { RawDataPage } from '@/features/rawdata/RawDataPage'
import { MasVendidosPage } from '@/features/bestsellers/MasVendidosPage'
import { LoMasPedidoPage } from '@/features/home/LoMasPedidoPage'
import { BestSellersRedirect } from '@/features/bestsellers/redirects'
import { ConnectionPage } from '@/features/connection/ConnectionPage'
import { HistoryPage } from '@/features/history/HistoryPage'
import { SearchPage } from '@/features/search/SearchPage'
import { BuscadoPage } from '@/features/buscado/BuscadoPage'
import { RubroRedirect, TrendsRedirect } from '@/features/buscado/redirects'
import { ComparePage } from '@/features/compare/ComparePage'
import { CandidatesPage } from '@/features/candidates/CandidatesPage'

export const router = createBrowserRouter([
  {
    element: <Layout />,
    children: [
      { index: true, element: <LoMasPedidoPage /> },
      { path: 'lo-mas-pedido', element: <Navigate to="/" replace /> },
      // Top 20 de ML cargado a mano (la API de más vendidos es sólo para integradores certificados).
      { path: 'relevamientos', element: <MasVendidosPage /> },
      { path: 'buscado', element: <BuscadoPage /> },
      { path: 'buscado/:id', element: <BuscadoPage /> },
      // Direcciones viejas (Rubros y Lo más buscado se unieron en /buscado).
      { path: 'rubros', element: <Navigate to="/buscado" replace /> },
      { path: 'rubros/:id', element: <RubroRedirect /> },
      { path: 'tendencias', element: <TrendsRedirect /> },
      { path: 'comparar', element: <ComparePage /> },
      { path: 'candidatos', element: <CandidatesPage /> },
      { path: 'catalogo', element: <CatalogPage /> },
      { path: 'catalogo/:id', element: <ProductPage /> },
      // La misma ficha abierta desde Lo más pedido: el menú y el "volver" quedan en Lo más pedido.
      { path: 'producto/:id', element: <ProductPage /> },
      { path: 'categorias', element: <CategoriesPage /> },
      { path: 'datos', element: <RawDataPage /> },
      { path: 'mas-vendidos', element: <BestSellersRedirect /> },
      { path: 'busqueda', element: <SearchPage /> },
      { path: 'historico', element: <HistoryPage /> },
      { path: 'conexion', element: <ConnectionPage /> },
    ],
  },
])
