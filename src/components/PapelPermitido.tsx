import type { ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from '@/context/AuthContext'
import { usuarioPodeAcessar, type TelaPermissao } from '@/services/perfis'
import { ID_EMPRESA_MAE } from '@/services/empresas'

interface PapelPermitidoProps {
  /** Papéis clássicos que podem ver o conteúdo. */
  papéis: string[]
  /** Tela (permissão) exigida — usada no controle por perfil customizado. */
  tela?: TelaPermissao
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
  children,
  fallback = null,
}: PapelPermitidoProps) {
  const { user } = useAuth()

  if (!user || !papéis.includes(user.role)) {
    return <>{fallback}</>
  }

  if (tela && !usuarioPodeAcessar(user, tela)) {
    return <>{fallback}</>
  }

  return <>{children}</>
}
