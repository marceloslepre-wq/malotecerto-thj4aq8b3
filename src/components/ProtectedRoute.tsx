import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '@/context/AuthContext'
import { usuarioPodeAcessar, type TelaPermissao } from '@/services/perfis'
import { ID_EMPRESA_MAE } from '@/services/empresas'
import { Loader2 } from 'lucide-react'

interface ProtectedRouteProps {
  children?: React.ReactNode
  /** Papéis clássicos que podem acessar (cheque antigo por users.role). */
  permitirApenas?: string[]
  /** Somente o papel gestor (mantido p/ compatibilidade com rotas existentes). */
  permitirApenasGestor?: boolean
  /** Acesso exclusivo do papel master (dono do SaaS). */
  permitirApenasMaster?: boolean
  /** Somente o papel gestor da empresa mãe (SaaS matriz: Empresas, Licenças). */
  permitirApenasGestorEmpresaMae?: boolean
  /**
   * Cheque novo por permissão de tela (colecao perfis): libera a rota quando a
   * tela está no JSON de permissões do perfil do usuário. Papéis clássicos
   * (gestor, caixa, ...) têm as telas padrão do sistema sempre garantidas.
   */
  tela?: TelaPermissao
}

export function ProtectedRoute({
  children,
  permitirApenas,
  permitirApenasGestor,
  permitirApenasMaster,
  permitirApenasGestorEmpresaMae,
  tela,
}: ProtectedRouteProps) {
  const { user, isAuthenticated, isLoading } = useAuth()
  const location = useLocation()

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F6F8FB]">
        <Loader2 className="w-8 h-8 animate-spin text-[#173A5F]" />
      </div>
    )
  }

  if (!isAuthenticated || !user) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />
  }

  // Painel do dono do SaaS: fora do alcance de qualquer cliente.
  if (location.pathname.startsWith('/master')) {
    if (user.role !== 'master') {
      return <Navigate to="/inicio" replace />
    }
  } else if (user.role === 'master') {
    return <Navigate to="/master" replace />
  }

  // Rotas exclusivas do SaaS matriz (Empresas, Licenças).
  if (permitirApenas && !permitirApenas.includes(user.role)) {
    return <Navigate to={user.role === 'master' ? '/master' : '/inicio'} replace />
  }
  if (permitirApenasGestor && (user.role !== 'gestor' || user.cliente_id !== ID_EMPRESA_MAE)) {
    return <Navigate to="/inicio" replace />
  }
  if (
    permitirApenasGestorEmpresaMae &&
    (user.role !== 'gestor' || user.cliente_id !== ID_EMPRESA_MAE)
  ) {
    return <Navigate to="/inicio" replace />
  }
  if (permitirApenasMaster && user.role !== 'master') {
    return <Navigate to="/inicio" replace />
  }

  // Cheque por permissão de tela (perfis customizados). Papéis clássicos
  // passam pelas telas padrão garantidas em permissoesDoUsuario.
  if (tela && !usuarioPodeAcessar(user, tela)) {
    return <Navigate to="/inicio" replace />
  }

  return children ? <>{children}</> : <Outlet />
}

export function PublicOnlyRoute({ children }: { children?: React.ReactNode }) {
  const { user, isAuthenticated, isLoading } = useAuth()

  if (isLoading) return null

  if (isAuthenticated && user) {
    return <Navigate to={user.role === 'master' ? '/master' : '/inicio'} replace />
  }

  return children ? <>{children}</> : <Outlet />
}
