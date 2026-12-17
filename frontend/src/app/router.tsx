import { createBrowserRouter, Navigate } from 'react-router-dom'
import { Layout } from '@/components/Layout'
import { BestSellersPage } from '@/features/bestsellers/BestSellersPage'
import { ConnectionPage } from '@/features/connection/ConnectionPage'
import { HistoryPage } from '@/features/history/HistoryPage'
import { SearchPage } from '@/features/search/SearchPage'
import { TrendsPage } from '@/features/trends/TrendsPage'

export const router = createBrowserRouter([
  {
    element: <Layout />,
    children: [
      { index: true, element: <Navigate to="/mas-vendidos" replace /> },
      { path: 'mas-vendidos', element: <BestSellersPage /> },
      { path: 'tendencias', element: <TrendsPage /> },
      { path: 'busqueda', element: <SearchPage /> },
      { path: 'historico', element: <HistoryPage /> },
      { path: 'conexion', element: <ConnectionPage /> },
    ],
  },
])
