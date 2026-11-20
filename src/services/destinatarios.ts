import pb from '@/lib/pocketbase/client'

export interface DestinatarioDisponivel {
  id: string
  name: string
  role: string
  /** Nome do perfil vinculado (exibição "Nome — Perfil"); fallback ao role. */
  perfil?: string
  loja_id: string
}

/** Lista TODOS os usuários ativos da mesma empresa (cliente_id), de todos os
 * papéis, para o campo "Entregar para:" da entrega flexível. O backend exclui
 * o próprio usuário logado e devolve apenas usuários do mesmo cliente_id. */
export async function listarDestinatariosDisponiveis(): Promise<DestinatarioDisponivel[]> {
  const resposta = await pb.send<{ destinatarios: DestinatarioDisponivel[] }>(
    '/backend/v1/destinatarios',
    { method: 'GET' },
  )
  return resposta.destinatarios || []
}
