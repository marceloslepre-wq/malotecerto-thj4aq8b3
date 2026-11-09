import pb from '@/lib/pocketbase/client'
import type { Volume, UserRecord } from '@/types/database'
import type { Entrega } from '@/types/entregas'

export type TipoAlerta = 'recusa' | 'lacre_nao_conferiu' | 'conferencia_diferenca' | 'volume_parado'

export interface Alerta {
  id: string
  tipo: TipoAlerta
  volume: string
  entrega?: string
  motivo: string
  usuario_envolvido?: string
  situacao_volume?: string
  dias_parado?: number
  parado_desde?: string
  lido: boolean
  created: string
  updated: string
  expand?: {
    volume?: Volume & {
      expand?: {
        malote?: { id: string; codigo: string }
        fechamento?: {
          id: string
          data_movimento: string
          expand?: { loja?: { id: string; nome: string } }
        }
      }
    }
    entrega?: Entrega
    usuario_envolvido?: UserRecord
  }
}

export const ROTULOS_TIPO_ALERTA: Record<TipoAlerta, string> = {
  recusa: 'Volume recusado',
  lacre_nao_conferiu: 'Lacre não conferiu',
  conferencia_diferenca: 'Conferência com diferença',
  volume_parado: 'Volume parado além do prazo',
}

/**
 * Conta alertas não lidos para o Gestor.
 */
export async function contarAlertasNaoLidos(): Promise<number> {
  const res = await pb.collection('alertas').getList(1, 1, {
    filter: 'lido = false',
  })
  return res.totalItems
}

/**
 * Lista todos os alertas (ordenados pelos mais recentes).
 */
export async function listarAlertas(filtros?: { apenasNaoLidos?: boolean }): Promise<Alerta[]> {
  const filter = filtros?.apenasNaoLidos ? 'lido = false' : ''
  return await pb.collection('alertas').getFullList<Alerta>({
    filter,
    sort: '-created',
    expand: 'volume,volume.malote,volume.fechamento.loja,entrega,usuario_envolvido',
  })
}

/**
 * Marca um alerta individual como lido.
 */
export async function marcarAlertaComoLido(alertaId: string): Promise<void> {
  await pb.collection('alertas').update(alertaId, { lido: true })
}

/**
 * Marca todos os alertas pendentes como lidos via endpoint backend otimizado.
 */
export async function marcarTodosAlertasComoLidos(): Promise<void> {
  await pb.send('/backend/v1/alertas/marcar-todos-lidos', {
    method: 'POST',
  })
}
