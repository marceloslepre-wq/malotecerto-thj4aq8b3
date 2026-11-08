import pb from '@/lib/pocketbase/client'

export interface LiberarMaloteResposta {
  ok: boolean
  mensagem: string
  volume_id: string
  malote_id: string
}

/**
 * Libera um malote que está com o gestor mediante confirmação com o PIN do gestor.
 * Rompe o lacre, atualiza a situação do volume para 'aberto_pelo_gestor' e
 * devolve o malote para a situação 'disponivel'.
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
