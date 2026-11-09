import pb from '@/lib/pocketbase/client'
import type { Volume } from '@/types/database'

/**
 * Conteúdo privado do volume (valor, documentos, data de movimento, observação).
 * Vive na coleção volume_conteudo — leitura permitida só ao Gestor e à Caixa
 * criadora do volume (as regras da coleção bloqueiam os outros papéis; o
 * servidor também esvazia valor/documentos/observação nas respostas de volumes
 * para motorista e financeiro).
 *
 * Formato de documentos: [{ tipo, quantidade, descricao? }]
 */

export interface DocumentoVolume {
  tipo: string
  quantidade: number
  descricao?: string
}

export interface VolumeConteudo {
  id: string
  volume: string
  data_movimento?: string
  valor: number
  documentos?: DocumentoVolume[] | null
  observacao?: string
  created: string
  updated: string
  expand?: {
    volume?: Volume
  }
}

/** Rótulos dos tipos de documento do movimento da loja. */
export const TIPOS_DOCUMENTO = [
  { valor: 'comprovantes_cartao', rotulo: 'Comprovantes de cartão' },
  { valor: 'notas_fiscais', rotulo: 'Notas fiscais' },
  { valor: 'sangrias', rotulo: 'Sangrias' },
  { valor: 'boletos', rotulo: 'Boletos' },
  { valor: 'outros', rotulo: 'Outros' },
] as const

export function rotuloTipoDocumento(tipo: string): string {
  return TIPOS_DOCUMENTO.find((t) => t.valor === tipo)?.rotulo || tipo
}

/**
 * Busca o conteúdo de um volume (null se o volume não tem conteúdo registrado
 * ou se o usuário não tem permissão de leitura — motorista/financeiro).
 */
export async function buscarConteudoDoVolume(volumeId: string): Promise<VolumeConteudo | null> {
  if (!volumeId) return null
  try {
    const res = await pb.collection('volume_conteudo').getList<VolumeConteudo>(1, 1, {
      filter: `volume = "${volumeId}"`,
    })
    return res.items[0] || null
  } catch {
    // Sem permissão (motorista/financeiro) ou volume sem conteúdo
    return null
  }
}

/**
 * Busca o conteúdo de vários volumes de uma vez. Retorna um mapa
 * volumeId -> conteúdo (apenas dos volumes que o usuário pode ler).
 */
export async function buscarConteudosDosVolumes(
  volumeIds: string[],
): Promise<Record<string, VolumeConteudo>> {
  const mapa: Record<string, VolumeConteudo> = {}
  const unicos = Array.from(new Set(volumeIds.filter(Boolean)))
  if (unicos.length === 0) return mapa

  // A coleção tem poucos registros; a leitura em lote é feita em blocos de ids.
  const TAM_BLOCO = 40
  for (let i = 0; i < unicos.length; i += TAM_BLOCO) {
    const bloco = unicos.slice(i, i + TAM_BLOCO)
    const filtro = bloco.map((id) => `volume = "${id}"`).join(' || ')
    try {
      const res = await pb.collection('volume_conteudo').getFullList<VolumeConteudo>({
        filter: filtro,
      })
      for (const c of res) {
        mapa[c.volume] = c
      }
    } catch {
      // Sem permissão — devolve vazio (motorista/financeiro nunca veem valor)
    }
  }
  return mapa
}

/**
 * Lista de documentos pronta para exibição: "2 Comprovantes de cartão,
 * 1 Boleto". Ignora itens vazios (quantidade 0 e sem descrição).
 */
export function resumoDocumentos(documentos?: DocumentoVolume[] | null): string {
  if (!documentos || !Array.isArray(documentos)) return ''
  const partes: string[] = []
  for (const d of documentos) {
    const qtd = Number(d.quantidade) || 0
    const desc = (d.descricao || '').trim()
    if (qtd > 0) {
      const rotulo = rotuloTipoDocumento(d.tipo)
      partes.push(qtd === 1 ? rotulo : `${qtd} ${rotulo.toLowerCase()}`)
    } else if (desc) {
      partes.push(desc)
    }
  }
  return partes.join(', ')
}
