import pb from '@/lib/pocketbase/client'

import type { DocumentoConferidoInput } from './conferenciaVolume'

export interface LiberarMaloteInput {
  pin: string
  valor_contado: number
  documentos_conferidos: DocumentoConferidoInput[]
  observacao?: string
}

export interface LiberarMaloteResposta {
  ok: boolean
  mensagem: string
  volume_id: string
  malote_id?: string
  resultado?: 'conferido' | 'conferido_com_diferenca'
  valor_declarado?: number
  valor_contado?: number
  diferenca?: number
}

/**
 * Confere valores e documentos do malote com o gestor e, após confirmação com o PIN,
 * rompe o lacre, marca o volume como 'aberto_pelo_gestor', registra o lacre em lacres_usados,
 * devolve o malote para a situação 'disponivel' e grava o histórico imutável.
 */
export async function liberarMaloteComConferencia(
  volumeId: string,
  dados: LiberarMaloteInput,
): Promise<LiberarMaloteResposta> {
  const base = pb.buildURL('').replace(/\/$/, '')
  const resp = await fetch(`${base}/backend/v1/volumes/${volumeId}/liberar-malote`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: pb.authStore.token,
    },
    body: JSON.stringify(dados),
  })

  if (!resp.ok) {
    let msg = 'Não foi possível concluir a conferência e liberação do malote.'
    try {
      const data = await resp.json()
      msg = data?.message || msg
    } catch (_) {
      /* fallback */
    }
    throw new Error(msg)
  }

  return (await resp.json()) as LiberarMaloteResposta
}

/**
 * Compatibilidade para chamadas que enviavam apenas o PIN.
 */
export async function liberarMaloteComPin(
  volumeId: string,
  pin: string,
): Promise<LiberarMaloteResposta> {
  return pb.send<LiberarMaloteResposta>(`/backend/v1/volumes/${volumeId}/liberar-malote`, {
    method: 'POST',
    body: { pin },
  })
}
