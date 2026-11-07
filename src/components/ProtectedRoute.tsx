import { Navigate } from 'react-router-dom'
import { useAuth } from '@/context/AuthContext'

interface ProtectedRouteProps {
  children: React.ReactNode
  /** Quando true, permite acesso apenas ao papel gestor (antigo dono). */
  permitirApenasGestor?: boolean
}

export function ProtectedRoute({ children, permitirApenasGestor = false }: ProtectedRouteProps) {
  const { user, isLoading } = useAuth()

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <p className="text-sm text-[#5B6675]">Carregando…</p>
      </div>
    )
  }

  if (!user) return <Navigate to="/login" replace />

  if (permitirApenasGestor && user.role !== 'gestor') {
    return <Navigate to="/inicio" replace />
  }

  return <>{children}</>
}

interface PublicOnlyRouteProps {
  children: React.ReactNode
}

export function PublicOnlyRoute({ children }: PublicOnlyRouteProps) {
  const { user, isLoading } = useAuth()

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <p className="text-sm text-[#5B6675]">Carregando…</p>
      </div>
    )
  }

  if (user) return <Navigate to="/inicio" replace />

  return <>{children}</>
}
