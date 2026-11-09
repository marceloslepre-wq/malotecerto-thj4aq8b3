import pb from '@/lib/pocketbase/client'

export interface DocumentoConferidoInput {
  tipo: string
  descricao?: string
  quantidade_declarada: number
  quantidade_contada: number
  confere: boolean
}

export interface ConferirEnvelopeInput {
  valor_contado: number
  documentos_conferidos: DocumentoConferidoInput[]
  observacao?: string
  pin: string
}

export interface ConferenciaResultado {
  ok: boolean
  mensagem: string
  volume_id: string
  resultado: 'conferido' | 'conferido_com_diferenca'
  valor_declarado: number
  valor_contado: number
  diferenca: number
}

export interface VolumeConferenciaRegistro {
  id: string
  created: string
  volume: string
  gestor: string
  valor_declarado: number
  valor_contado: number
  diferenca: number
  documentos_conferidos: DocumentoConferidoInput[]
  observacao: string
  resultado: 'conferido' | 'conferido_com_diferenca'
  expand?: {
    gestor?: {
      name?: string
      username?: string
    }
  }
}

/**
 * Envia a conferência final do envelope ao endpoint protegido do backend.
 */
export async function conferirEnvelope(
  volumeId: string,
  dados: ConferirEnvelopeInput,
): Promise<ConferenciaResultado> {
  const base = pb.buildURL('').replace(/\/$/, '')
  const resp = await fetch(`${base}/backend/v1/volumes/${volumeId}/conferir-envelope`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: pb.authStore.token,
    },
    body: JSON.stringify(dados),
  })

  if (!resp.ok) {
    let msg = 'Não foi possível concluir a conferência do envelope.'
    try {
      const data = await resp.json()
      msg = data?.message || data?.data?.pin?.message || msg
    } catch (_) {
      /* fallback */
    }
    throw new Error(msg)
  }

  return (await resp.json()) as ConferenciaResultado
}

/**
 * Busca o registro de conferência associado a um volume específico.
 */
export async function buscarConferenciaDoVolume(
  volumeId: string,
): Promise<VolumeConferenciaRegistro | null> {
  try {
    const list = await pb
      .collection('volume_conferencias')
      .getList<VolumeConferenciaRegistro>(1, 1, {
        filter: `volume = "${volumeId}"`,
        sort: '-created',
        expand: 'gestor',
      })
    return list.items[0] || null
  } catch (_) {
    return null
  }
}

/**
 * Busca em lote as conferências de uma lista de IDs de volumes.
 */
export async function buscarConferenciasDosVolumes(
  volumesIds: string[],
): Promise<Record<string, VolumeConferenciaRegistro>> {
  if (!volumesIds || volumesIds.length === 0) return {}
  const mapa: Record<string, VolumeConferenciaRegistro> = {}
  try {
    const filtro = volumesIds.map((id) => `volume = "${id}"`).join(' || ')
    const itens = await pb
      .collection('volume_conferencias')
      .getFullList<VolumeConferenciaRegistro>({
        filter: filtro,
        sort: '-created',
        expand: 'gestor',
      })
    for (const item of itens) {
      if (item.volume && !mapa[item.volume]) {
        mapa[item.volume] = item
      }
    }
  } catch (_) {
    // Retorna o que conseguiu ou vazio
  }
  return mapa
}
