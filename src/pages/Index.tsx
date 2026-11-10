import { Navigate } from 'react-router-dom'
import { useAuth } from '@/context/AuthContext'

export default function Index() {
  const { user, isAuthenticated, isLoading } = useAuth()

  if (isLoading) {
    return null
  }

  if (isAuthenticated && user) {
    if (user.role === 'master') {
      return <Navigate to="/master" replace />
    }
    return <Navigate to="/inicio" replace />
  }

  return <Navigate to="/login" replace />
}
