import { useState, useEffect, useCallback } from 'react'
import pb from '@/lib/pocketbase/client'
import type { UserRecord } from '@/types/database'

export interface ContadoresOperacionais {
  receberPendentes: number
  entregarProntos: number
  carregando: boolean
  recarregar: () => void
}

export const EVENTO_ATUALIZACAO_VOLUMES = 'controle-volumes-atualizado'

/**
 * Dispara evento global para que qualquer componente com useContadoresOperacionais
 * (menu lateral, barra inferior, banner do topo etc.) atualize seus contadores NA HORA.
 */
export function dispararAtualizacaoContadores() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(EVENTO_ATUALIZACAO_VOLUMES))
    // Mantém retrocompatibilidade com o evento já existente 'entrega-confirmada'
    window.dispatchEvent(new CustomEvent('entrega-confirmada'))
  }
}

/**
 * Hook central de contadores para o usuário logado:
 * - receberPendentes: número de entregas com situacao = "aguardando" e recebeu_por = user.id
 * - entregarProntos: número de volumes onde responsavel_atual = user.id prontos para entrega
 *   (situacao != "em_entrega" && situacao != "cancelado" && situacao != "divergencia")
 */
export function useContadoresOperacionais(user: UserRecord | null): ContadoresOperacionais {
  const [receberPendentes, setReceberPendentes] = useState(0)
  const [entregarProntos, setEntregarProntos] = useState(0)
  const [carregando, setCarregando] = useState(false)

  const carregar = useCallback(async () => {
    if (!user) {
      setReceberPendentes(0)
      setEntregarProntos(0)
      return
    }

    setCarregando(true)
    try {
      const [resReceber, resEntregar] = await Promise.all([
        // Entregas aguardando a confirmação do usuário logado
        pb.collection('entregas').getList(1, 1, {
          filter: `recebeu_por = "${user.id}" && situacao = "aguardando"`,
        }),
        // Volumes com o usuário logado prontos para entregar
        pb.collection('volumes').getList(1, 1, {
          filter: `responsavel_atual = "${user.id}" && situacao != "em_entrega" && situacao != "cancelado" && situacao != "divergencia"`,
        }),
      ])

      setReceberPendentes(resReceber.totalItems)
      setEntregarProntos(resEntregar.totalItems)
    } catch (_) {
      // Ignora erro momentâneo de rede
    } finally {
      setCarregando(false)
    }
  }, [user])

  useEffect(() => {
    carregar()

    const timer = setInterval(carregar, 30000)
    const onAtualizar = () => {
      carregar()
    }

    window.addEventListener(EVENTO_ATUALIZACAO_VOLUMES, onAtualizar)
    window.addEventListener('entrega-confirmada', onAtualizar)

    return () => {
      clearInterval(timer)
      window.removeEventListener(EVENTO_ATUALIZACAO_VOLUMES, onAtualizar)
      window.removeEventListener('entrega-confirmada', onAtualizar)
    }
  }, [carregar])

  return {
    receberPendentes,
    entregarProntos,
    carregando,
    recarregar: carregar,
  }
}
