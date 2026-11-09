import pb from '@/lib/pocketbase/client'

export interface RegistroHistorico {
  id: string
  created: string
  usuario: string
  acao: string
  volumes_ids: string
  malote?: string
  lacre?: string
  entrega_numero?: number
  detalhes?: string
  expand?: {
    usuario?: {
      name?: string
      username?: string
      role?: string
    }
    malote?: {
      codigo?: string
    }
  }
}

export const ROTULOS_ACAO_HISTORICO: Record<string, string> = {
  cadastro_volume: 'Cadastro de volume',
  cancelamento_volume: 'Cancelamento de volume',
  envio_entrega: 'Envio de entrega',
  cancelamento_entrega: 'Cancelamento de entrega',
  confirmacao_entrega: 'Confirmação de entrega',
  recusa_volume: 'Recusa de volume',
  lacre_invalido: 'Lacre não conferiu',
  liberacao_malote: 'Liberação de malote',
  conferido: 'Conferência (aprovado)',
  conferido_com_diferenca: 'Conferência (com diferença)',
  divergencia_resolvida: 'Divergência resolvida (voltou ao caminho)',
  divergencia_extravio: 'Divergência resolvida (extraviado)',
  login: 'Login no sistema',
  cadastro_usuario: 'Cadastro de usuário',
  alteracao_usuario: 'Alteração de usuário',
  cadastro_malote: 'Cadastro de malote',
  alteracao_malote: 'Alteração de malote',
}

export function rotuloAcao(acao: string): string {
  return ROTULOS_ACAO_HISTORICO[acao] || acao
}

export async function listarHistorico(limite = 200, filtro?: string): Promise<RegistroHistorico[]> {
  const options: Record<string, any> = {
    sort: '-created',
    expand: 'usuario,malote',
  }
  if (filtro && filtro.trim()) {
    options.filter = filtro.trim()
  }

  return pb
    .collection('historico')
    .getList<RegistroHistorico>(1, limite, options)
    .then((res) => res.items)
}

/**
 * Busca todos os registros de histórico que afetam um volume específico
 * (ou pelo id do volume contido em volumes_ids, ou pelo malote/lacre do volume).
 */
export async function buscarHistoricoDoVolume(volume: {
  id: string
  malote?: string
  lacre?: string
}): Promise<RegistroHistorico[]> {
  const condicoes = [`volumes_ids ~ "${volume.id}"`]
  if (volume.malote) {
    condicoes.push(`malote = "${volume.malote}"`)
  }
  if (volume.lacre) {
    condicoes.push(`lacre = "${volume.lacre}"`)
  }

  const filtro = condicoes.join(' || ')
  const res = await pb.collection('historico').getFullList<RegistroHistorico>({
    filter: filtro,
    sort: 'created',
    expand: 'usuario,malote',
  })

  return res
}
