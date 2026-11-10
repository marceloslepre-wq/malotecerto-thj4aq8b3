import { Navigate } from 'react-router-dom'
import { useAuth } from '@/context/AuthContext'

interface ProtectedRouteProps {
  children: React.ReactNode
  /** Quando true, permite acesso apenas ao papel gestor (antigo dono). */
  permitirApenasGestor?: boolean
  /** Quando true, permite acesso apenas ao gestor da empresa-mãe (v8dzdhw7smiou73). */
  permitirApenasGestorEmpresaMae?: boolean
  /** Quando true, permite acesso exclusivo ao perfil master (dono do SaaS). */
  permitirApenasMaster?: boolean
}

const ID_EMPRESA_MAE = 'v8dzdhw7smiou73'

export function ProtectedRoute({
  children,
  permitirApenasGestor = false,
  permitirApenasGestorEmpresaMae = false,
  permitirApenasMaster = false,
}: ProtectedRouteProps) {
  const { user, isLoading } = useAuth()

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <p className="text-sm text-[#5B6675]">Carregando…</p>
      </div>
    )
  }

  if (!user) return <Navigate to="/login" replace />

  // Se rota exclusiva do master
  if (permitirApenasMaster) {
    if (user.role !== 'master') {
      return <Navigate to="/inicio" replace />
    }
    return <>{children}</>
  }

  // Se usuário master tentar acessar telas operacionais da empresa, redireciona para o painel /master
  if (user.role === 'master') {
    return <Navigate to="/master" replace />
  }

  if (permitirApenasGestorEmpresaMae) {
    if (user.role !== 'gestor' || user.cliente_id !== ID_EMPRESA_MAE) {
      return <Navigate to="/inicio" replace />
    }
  }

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

  if (user) {
    return <Navigate to={user.role === 'master' ? '/master' : '/inicio'} replace />
  }

  return <>{children}</>
}
