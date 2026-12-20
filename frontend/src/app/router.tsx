import { createBrowserRouter } from 'react-router-dom'
import { Layout } from '@/components/Layout'
import { HomePage } from '@/features/home/HomePage'
import { RubroPage } from '@/features/rubro/RubroPage'
import { CatalogPage } from '@/features/catalog/CatalogPage'
import { ProductPage } from '@/features/catalog/ProductPage'
import { CategoriesPage } from '@/features/categories/CategoriesPage'
import { RawDataPage } from '@/features/rawdata/RawDataPage'
import { BestSellersPage } from '@/features/bestsellers/BestSellersPage'
import { ConnectionPage } from '@/features/connection/ConnectionPage'
import { HistoryPage } from '@/features/history/HistoryPage'
import { SearchPage } from '@/features/search/SearchPage'
import { TrendsPage } from '@/features/trends/TrendsPage'
import { RubrosPage } from '@/features/rubros/RubrosPage'
import { ComparePage } from '@/features/compare/ComparePage'
import { CandidatesPage } from '@/features/candidates/CandidatesPage'

export const router = createBrowserRouter([
  {
    element: <Layout />,
    children: [
      { index: true, element: <HomePage /> },
      { path: 'rubros', element: <RubrosPage /> },
      { path: 'rubros/:id', element: <RubroPage /> },
      { path: 'comparar', element: <ComparePage /> },
      { path: 'candidatos', element: <CandidatesPage /> },
      { path: 'catalogo', element: <CatalogPage /> },
      { path: 'catalogo/:id', element: <ProductPage /> },
      { path: 'categorias', element: <CategoriesPage /> },
      { path: 'datos', element: <RawDataPage /> },
      { path: 'mas-vendidos', element: <BestSellersPage /> },
      { path: 'tendencias', element: <TrendsPage /> },
      { path: 'busqueda', element: <SearchPage /> },
      { path: 'historico', element: <HistoryPage /> },
      { path: 'conexion', element: <ConnectionPage /> },
    ],
  },
])
