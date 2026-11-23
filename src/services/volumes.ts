import pb from '@/lib/pocketbase/client'
import type { Fechamento, Volume } from '@/types/database'
import { redimensionarFotoVolume } from '@/lib/imageUtils'
import type { DocumentoVolume } from '@/services/volumeConteudo'

export interface VolumeInput {
  tipo: 'envelope_banco' | 'malote_lacre'
  numero_envelope?: string
  malote?: string
  lacre?: string
  valor: number
  /** Documentos com quantidade por tipo — gravados em volume_conteudo pelo hook. */
  documentos?: DocumentoVolume[]
  foto: File
  observacao?: string
}

export interface SalvarFechamentoInput {
  data_movimento: string // yyyy-mm-dd
  volumes: VolumeInput[]
}

/** Volume já persistido no servidor (criado via "Adicionar volume ao fechamento"). */
export interface VolumeSalvo {
  id: string
  input: VolumeInput
  /** Rótulo de identificação para exibição (ex.: "Malote M-01 · Lacre 1091"). */
  rotulo: string
  valor: number
}

const idUsuarioLogado = (): string => pb.authStore.record?.id || ''

/**
 * Cria (abre) um fechamento vazio para a data informada. O hook do backend
 * define loja, criado_por e cliente_id no servidor.
 */
export async function abrirFechamento(dataMovimento: string): Promise<Fechamento> {
  const usuarioId = idUsuarioLogado()
  const usuarioLoja = (pb.authStore.record as { loja?: string } | null)?.loja || ''

  const payload: { data_movimento: string; loja?: string; criado_por?: string } = {
    data_movimento: dataMovimento,
  }
  if (usuarioLoja) {
    payload.loja = usuarioLoja
  }
  if (usuarioId) {
    payload.criado_por = usuarioId
  }
  return await pb.collection('fechamentos').create<Fechamento>(payload)
}

/**
 * Cria um volume já vinculado a um fechamento aberto, com responsável atual =
 * usuário logado e situacao 'na_loja' — disponível de imediato em
 * "Meus volumes" e na tela de entrega.
 */
export async function criarVolumeEmFechamento(
  fechamentoId: string,
  v: VolumeInput,
): Promise<Volume> {
  const usuarioId = idUsuarioLogado()

  // Garante que foto vai no FormData como arquivo (File/Blob), reduzida para max 1600px 80% JPEG
  let fotoArquivo = v.foto
  if (fotoArquivo && typeof fotoArquivo === 'object' && 'size' in fotoArquivo) {
    if (fotoArquivo instanceof File) {
      fotoArquivo = await redimensionarFotoVolume(fotoArquivo, 1600, 0.8)
    }
  } else {
    throw new Error('A foto do volume fechado é obrigatória e deve ser um arquivo válido.')
  }

  const form = new FormData()
  form.append('fechamento', fechamentoId)
  form.append('tipo', v.tipo)
  if (v.tipo === 'envelope_banco') {
    form.append('numero_envelope', (v.numero_envelope || '').trim())
  } else {
    form.append('malote', v.malote || '')
    form.append('lacre', (v.lacre || '').trim())
  }
  form.append('valor', String(v.valor))
  if (v.documentos && v.documentos.length > 0) {
    form.append('documentos', JSON.stringify(v.documentos))
  }
  form.append('foto', fotoArquivo)
  if (v.observacao) form.append('observacao', v.observacao)
  form.append('situacao', 'na_loja')
  form.append('responsavel_atual', usuarioId)
  form.append('criado_por', usuarioId)
  return await pb.collection('volumes').create<Volume>(form)
}

/**
 * Cria o fechamento e todos os seus volumes de uma vez (salvamento em lote).
 * O hook do backend define loja e criado_por do fechamento; o cliente informa
 * responsavel_atual e criado_por de cada volume.
 */
export async function salvarFechamento(dados: SalvarFechamentoInput): Promise<Fechamento> {
  const fechamento = await abrirFechamento(dados.data_movimento)

  try {
    for (const v of dados.volumes) {
      await criarVolumeEmFechamento(fechamento.id, v)
    }
  } catch (err) {
    // Se algum volume falhar, não deixa o fechamento salvo sem volumes (rollback do fechamento vazio)
    try {
      await pb.collection('fechamentos').delete(fechamento.id)
    } catch (_) {
      // Ignora erro ao tentar apagar se já não existir
    }
    throw err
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
  /**
   * Se true, exclui volumes que já encerraram seu ciclo de vida
   * (conferido, conferido_com_diferenca, aberto_pelo_gestor, extraviado).
   */
  excluirEncerrados?: boolean
}

export async function listarMeusVolumes(
  usuarioId: string,
  filtros?: FiltrosMeusVolumes,
): Promise<Volume[]> {
  const partes = [`responsavel_atual = "${usuarioId}"`]
  if (!filtros?.incluirCancelados) {
    partes.push('situacao != "cancelado"')
  }
  if (filtros?.excluirEncerrados) {
    partes.push(
      'situacao != "conferido" && situacao != "conferido_com_diferenca" && situacao != "aberto_pelo_gestor" && situacao != "extraviado"',
    )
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

export interface FiltrosTodosOsVolumes {
  tipo?: 'todos' | 'envelope_banco' | 'malote_lacre'
  situacao?: string
  dataMovimento?: string // yyyy-mm-dd
  responsavel?: string // user ID
  busca?: string
}

/**
 * Lista todos os volumes visíveis (para Gestor) com expansão completa.
 */
export async function listarTodosOsVolumes(filtros?: FiltrosTodosOsVolumes): Promise<Volume[]> {
  const partes: string[] = []

  if (filtros?.tipo && filtros.tipo !== 'todos') {
    partes.push(`tipo = "${filtros.tipo}"`)
  }

  if (filtros?.situacao && filtros.situacao !== 'todos') {
    partes.push(`situacao = "${filtros.situacao}"`)
  }

  if (filtros?.responsavel && filtros.responsavel !== 'todos') {
    partes.push(`responsavel_atual = "${filtros.responsavel}"`)
  }

  return await pb.collection('volumes').getFullList<Volume>({
    filter: partes.length > 0 ? partes.join(' && ') : undefined,
    sort: '-created',
    expand: 'malote,fechamento,fechamento.loja,criado_por,cancelado_por,responsavel_atual',
  })
}

/**
 * Busca um único volume com expansões completas.
 */
export async function buscarVolumePorId(id: string): Promise<Volume> {
  return await pb.collection('volumes').getOne<Volume>(id, {
    expand:
      'malote,fechamento,fechamento.loja,criado_por,cancelado_por,responsavel_atual,responsavel_anterior',
  })
}
