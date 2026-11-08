import pb from '@/lib/pocketbase/client'
import type { Fechamento, Volume } from '@/types/database'

export interface VolumeInput {
  tipo: 'envelope_banco' | 'malote_lacre'
  numero_envelope?: string
  malote?: string
  lacre?: string
  valor: number
  documentos?: string
  foto: File
  observacao?: string
}

export interface SalvarFechamentoInput {
  data_movimento: string // yyyy-mm-dd
  volumes: VolumeInput[]
}

const idUsuarioLogado = (): string => pb.authStore.record?.id || ''

/**
 * Cria o fechamento e todos os seus volumes. O hook do backend define
 * loja e criado_por do fechamento; o cliente informa responsavel_atual
 * e criado_por de cada volume.
 */
export async function salvarFechamento(dados: SalvarFechamentoInput): Promise<Fechamento> {
  const usuarioId = idUsuarioLogado()
  const usuarioLoja = (pb.authStore.record as { loja?: string } | null)?.loja || ''

  const payload: { data_movimento: string; loja?: string; criado_por?: string } = {
    data_movimento: dados.data_movimento,
  }
  if (usuarioLoja) {
    payload.loja = usuarioLoja
  }
  if (usuarioId) {
    payload.criado_por = usuarioId
  }

  const fechamento = await pb.collection('fechamentos').create<Fechamento>(payload)

  for (const v of dados.volumes) {
    const form = new FormData()
    form.append('fechamento', fechamento.id)
    form.append('tipo', v.tipo)
    if (v.tipo === 'envelope_banco') {
      form.append('numero_envelope', (v.numero_envelope || '').trim())
    } else {
      form.append('malote', v.malote || '')
      form.append('lacre', (v.lacre || '').trim())
    }
    form.append('valor', String(v.valor))
    if (v.documentos) form.append('documentos', v.documentos)
    form.append('foto', v.foto)
    if (v.observacao) form.append('observacao', v.observacao)
    form.append('situacao', 'na_loja')
    form.append('responsavel_atual', usuarioId)
    form.append('criado_por', usuarioId)
    await pb.collection('volumes').create<Volume>(form)
  }

  return fechamento
}

/**
 * Cancela o volume pela rota protegida do hook
 * (POST /backend/v1/volumes/{id}/cancelar).
 */
export async function cancelarVolume(id: string, motivo: string): Promise<void> {
  const base = pb.buildURL('').replace(/\/$/, '')
  const resp = await fetch(`${base}/backend/v1/volumes/${id}/cancelar`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: pb.authStore.token,
    },
    body: JSON.stringify({ motivo }),
  })
  if (!resp.ok) {
    let msg = 'Não foi possível cancelar o volume.'
    try {
      const data = await resp.json()
      msg = data?.message || data?.data?.motivo?.message || msg
    } catch (_) {
      /* usa a mensagem padrão */
    }
    throw new Error(msg)
  }
}

export interface FiltrosMeusVolumes {
  incluirCancelados?: boolean
}

export async function listarMeusVolumes(
  usuarioId: string,
  filtros?: FiltrosMeusVolumes,
): Promise<Volume[]> {
  const partes = [`responsavel_atual = "${usuarioId}"`]
  if (!filtros?.incluirCancelados) {
    partes.push('situacao != "cancelado"')
  }
  return await pb.collection('volumes').getFullList<Volume>({
    filter: partes.join(' && '),
    sort: '-created',
    expand: 'malote,fechamento,fechamento.loja,criado_por,cancelado_por',
  })
}

export async function listarVolumesDoFechamento(fechamentoId: string): Promise<Volume[]> {
  return await pb.collection('volumes').getFullList<Volume>({
    filter: `fechamento = "${fechamentoId}"`,
    sort: 'created',
    expand: 'malote,criado_por',
  })
}
