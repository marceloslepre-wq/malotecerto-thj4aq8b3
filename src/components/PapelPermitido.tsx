import type { ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import { ShieldAlert } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { usuarioPodeAcessar, type TelaPermissao } from '@/services/perfis'
import { ID_EMPRESA_MAE } from '@/services/empresas'

interface PapelPermitidoProps {
  /** Papéis clássicos que podem ver o conteúdo. */
  papéis: string[]
  /** Tela (permissão) exigida — usada no controle por perfil customizado. */
  tela?: TelaPermissao
  /** Mensagem amigável exibida quando o papel não tem acesso à tela. */
  mensagemBloqueio?: string
  children: ReactNode
  fallback?: ReactNode
}

/**
 * Conteúdo só para certos papéis. Com `tela`, além do papel o usuário precisa
 * ter a permissão de tela do seu perfil (usuário "custom" acessa apenas o que
 * o perfil libera; papéis clássicos mantêm as telas padrão garantidas).
 */
export default function PapelPermitido({
  papéis,
  tela,
  mensagemBloqueio,
  children,
  fallback = null,
}: PapelPermitidoProps) {
  const { user } = useAuth()

  if (!user || !papéis.includes(user.role)) {
    if (fallback) return <>{fallback}</>
    if (mensagemBloqueio) {
      return (
        <div className="min-h-[60vh] flex flex-col items-center justify-center text-center px-6">
          <ShieldAlert className="w-12 h-12 text-slate-300 mb-3" />
          <h2 className="text-lg font-bold text-[#173A5F] mb-1">Acesso restrito</h2>
          <p className="text-sm text-[#5B6675] max-w-md">{mensagemBloqueio}</p>
        </div>
      )
    }
    return <Navigate to="/inicio" replace />
  }

  if (tela && !usuarioPodeAcessar(user, tela)) {
    if (fallback) return <>{fallback}</>
    if (mensagemBloqueio) {
      return (
        <div className="min-h-[60vh] flex flex-col items-center justify-center text-center px-6">
          <ShieldAlert className="w-12 h-12 text-slate-300 mb-3" />
          <h2 className="text-lg font-bold text-[#173A5F] mb-1">Acesso restrito</h2>
          <p className="text-sm text-[#5B6675] max-w-md">{mensagemBloqueio}</p>
        </div>
      )
    }
    return <Navigate to="/inicio" replace />
  }

  return <>{children}</>
}
