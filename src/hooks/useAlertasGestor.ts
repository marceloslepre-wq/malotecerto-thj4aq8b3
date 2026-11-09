import { useState, useEffect, useCallback } from 'react'
import type { UserRecord } from '@/types/database'
import {
  contarAlertasNaoLidos,
  listarAlertas,
  marcarAlertaComoLido as marcarAlertaService,
  marcarTodosAlertasComoLidos as marcarTodosService,
  type Alerta,
} from '@/services/alertas'
import {
  EVENTO_ATUALIZACAO_VOLUMES,
  dispararAtualizacaoContadores,
} from './useContadoresOperacionais'

export const EVENTO_ATUALIZACAO_ALERTAS = 'controle-alertas-atualizado'

export function dispararAtualizacaoAlertas() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(EVENTO_ATUALIZACAO_ALERTAS))
    // Sincroniza também com a árvore geral
    window.dispatchEvent(new CustomEvent(EVENTO_ATUALIZACAO_VOLUMES))
  }
}

export function useAlertasGestor(user: UserRecord | null) {
  const [naoLidos, setNaoLidos] = useState(0)
  const [alertas, setAlertas] = useState<Alerta[]>([])
  const [carregando, setCarregando] = useState(false)

  const isGestor = user?.role === 'gestor'

  const carregarContador = useCallback(async () => {
    if (!isGestor) {
      setNaoLidos(0)
      return
    }
    try {
      const total = await contarAlertasNaoLidos()
      setNaoLidos(total)
    } catch (_) {
      // Ignora erro momentâneo
    }
  }, [isGestor])

  const carregarLista = useCallback(async () => {
    if (!isGestor) {
      setAlertas([])
      return
    }
    setCarregando(true)
    try {
      const lista = await listarAlertas()
      setAlertas(lista)
      setNaoLidos(lista.filter((a) => !a.lido).length)
    } catch (_) {
      // Ignora erro momentâneo
    } finally {
      setCarregando(false)
    }
  }, [isGestor])

  useEffect(() => {
    carregarContador()

    const timer = setInterval(carregarContador, 30000)
    const onAtualizar = () => {
      carregarContador()
    }

    window.addEventListener(EVENTO_ATUALIZACAO_ALERTAS, onAtualizar)
    window.addEventListener(EVENTO_ATUALIZACAO_VOLUMES, onAtualizar)

    return () => {
      clearInterval(timer)
      window.removeEventListener(EVENTO_ATUALIZACAO_ALERTAS, onAtualizar)
      window.removeEventListener(EVENTO_ATUALIZACAO_VOLUMES, onAtualizar)
    }
  }, [carregarContador])

  const marcarComoLido = async (alertaId: string) => {
    await marcarAlertaService(alertaId)
    setAlertas((atual) => atual.map((a) => (a.id === alertaId ? { ...a, lido: true } : a)))
    setNaoLidos((prev) => Math.max(0, prev - 1))
    dispararAtualizacaoAlertas()
  }

  const marcarTodosComoLidos = async () => {
    await marcarTodosService()
    setAlertas((atual) => atual.map((a) => ({ ...a, lido: true })))
    setNaoLidos(0)
    dispararAtualizacaoAlertas()
  }

  return {
    naoLidos,
    alertas,
    carregando,
    recarregarContador: carregarContador,
    recarregarLista: carregarLista,
    marcarComoLido,
    marcarTodosComoLidos,
  }
}
