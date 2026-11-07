import { Navigate } from 'react-router-dom'
import { useAuth } from '@/context/AuthContext'

export default function Index() {
  const { isAuthenticated, isLoading } = useAuth()

  if (isLoading) {
    return null
  }

  if (isAuthenticated) {
    return <Navigate to="/inicio" replace />
  }

  return <Navigate to="/login" replace />
}
