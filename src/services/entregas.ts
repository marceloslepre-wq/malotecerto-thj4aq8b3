import pb from '@/lib/pocketbase/client'
import type { Volume } from '@/types/database'
import type { Entrega, EntregaVolume } from '@/types/entregas'

export async function criarEntrega(input: {
  recebedor: string
  volumes: string[]
  pin: string
}): Promise<{ id: string; numero: number }> {
  return await pb.send('/backend/v1/entregas', {
    method: 'POST',
    body: JSON.stringify(input),
  })
}

export async function cancelarEntrega(id: string): Promise<void> {
  await pb.send(`/backend/v1/entregas/${id}/cancelar`, {
    method: 'POST',
    body: JSON.stringify({}),
  })
}

export interface ItemConfirmacao {
  volume: string
  resultado: 'recebido' | 'recusado'
  motivo_opcao?: string
  motivo_texto?: string
  lacre_digitado?: string
}

export async function confirmarEntrega(
  id: string,
  itens: ItemConfirmacao[],
  pin: string,
): Promise<void> {
  await pb.send(`/backend/v1/entregas/${id}/confirmar`, {
    method: 'POST',
    body: JSON.stringify({ itens, pin }),
  })
}

export async function gravarTentativaLacre(input: {
  volume: string
  entrega?: string
  lacre_digitado: string
}): Promise<void> {
  await pb.send('/backend/v1/lacre-tentativas', {
    method: 'POST',
    body: JSON.stringify(input),
  })
}

export interface DestinatarioEntrega {
  id: string
  name: string
  role: string
  /** Nome do perfil vinculado (exibição "Nome — Perfil"); vazio usa o role. */
  perfil?: string
  loja?: {
    id: string
    nome: string
  } | null
}

export interface RespostaDestinatarios {
  ok: boolean
  papel_origem: string
  proximo_papel: string | null
  destinatarios: DestinatarioEntrega[]
}

export async function listarDestinatarios(): Promise<DestinatarioEntrega[]> {
  const resposta = await pb.send<RespostaDestinatarios>('/backend/v1/destinatarios', {
    method: 'GET',
  })
  return resposta.destinatarios || []
}

export async function listarEntregasPendentes(recebedorId: string): Promise<Entrega[]> {
  return await pb.collection('entregas').getFullList<Entrega>({
    filter: `recebeu_por = "${recebedorId}" && situacao = "aguardando"`,
    sort: '-enviado_em',
    expand: 'entregou_por',
  })
}

export async function listarEntregasFeitas(entregadorId: string): Promise<Entrega[]> {
  return await pb.collection('entregas').getFullList<Entrega>({
    filter: `entregou_por = "${entregadorId}"`,
    sort: '-enviado_em',
    expand: 'recebeu_por',
  })
}

/**
 * Lista todas as entregas do sistema (visão Gestor)
 */
export async function listarTodasAsEntregas(): Promise<Entrega[]> {
  return await pb.collection('entregas').getFullList<Entrega>({
    sort: '-enviado_em',
    expand: 'entregou_por,recebeu_por',
  })
}

export async function buscarEntrega(id: string): Promise<Entrega> {
  return await pb.collection('entregas').getOne<Entrega>(id, {
    expand: 'entregou_por,recebeu_por',
  })
}

export async function listarItensDaEntrega(entregaId: string): Promise<EntregaVolume[]> {
  return pb.collection('entrega_volumes').getFullList<EntregaVolume>({
    filter: `entrega = "${entregaId}"`,
    expand: 'volume,volume.malote',
  })
}
export async function listarMeusVolumesEmEntrega(usuarioId: string): Promise<Volume[]> {
  return await pb.collection('volumes').getFullList<Volume>({
    filter: `responsavel_atual = "${usuarioId}" && situacao = "em_entrega"`,
    expand: 'malote',
  })
}

export const OPCOES_RECUSA = [
  { valor: 'nao_veio', rotulo: 'Não veio' },
  { valor: 'lacre_violado', rotulo: 'Lacre violado ou envelope aberto' },
  { valor: 'lacre_diferente', rotulo: 'Número do lacre diferente' },
  { valor: 'danificado', rotulo: 'Danificado' },
  { valor: 'outro', rotulo: 'Outro' },
] as const
