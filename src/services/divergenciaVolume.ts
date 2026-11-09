import pb from '@/lib/pocketbase/client'

export interface ResolverDivergenciaInput {
  volumeId: string
  acao: 'voltar_ao_caminho' | 'extraviado'
  observacao: string
  pin: string
}

export interface ResolverDivergenciaResposta {
  ok: boolean
  mensagem: string
  volume_id: string
  acao: 'voltar_ao_caminho' | 'extraviado'
  situacao: string
  valor_perda: number
}

/**
 * Envia a resolução de divergência de um volume pelo Gestor com validação de PIN.
 */
export async function resolverDivergencia(
  input: ResolverDivergenciaInput,
): Promise<ResolverDivergenciaResposta> {
  const url = `/backend/v1/volumes/${encodeURIComponent(input.volumeId)}/resolver-divergencia`
  return await pb.send<ResolverDivergenciaResposta>(url, {
    method: 'POST',
    body: {
      acao: input.acao,
      observacao: input.observacao,
      pin: input.pin,
    },
  })
}
