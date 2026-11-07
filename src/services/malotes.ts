import pb from '@/lib/pocketbase/client'
import type { Malote } from '@/types/database'

export async function listarMalotes(filtroSituacao?: string): Promise<Malote[]> {
  const filter =
    filtroSituacao && filtroSituacao !== 'todos' ? `situacao = "${filtroSituacao}"` : ''
  const records = await pb.collection('malotes').getFullList<Malote>({
    filter,
    sort: 'codigo',
    expand: 'loja',
  })
  return records
}

export async function buscarMalotePorId(id: string): Promise<Malote> {
  return await pb.collection('malotes').getOne<Malote>(id, {
    expand: 'loja',
  })
}

export interface CriarMaloteInput {
  codigo: string
  loja: string
  descricao?: string
  situacao?: 'disponivel' | 'em_uso' | 'inativo'
}

export async function criarMalote(dados: CriarMaloteInput): Promise<Malote> {
  return await pb.collection('malotes').create<Malote>({
    codigo: dados.codigo.trim().toUpperCase(),
    loja: dados.loja,
    descricao: dados.descricao?.trim() || '',
    situacao: dados.situacao || 'disponivel',
  })
}

export interface AtualizarMaloteInput {
  codigo?: string
  loja?: string
  descricao?: string
  situacao?: 'disponivel' | 'em_uso' | 'inativo'
}

export async function atualizarMalote(id: string, dados: AtualizarMaloteInput): Promise<Malote> {
  const payload: Record<string, unknown> = {}
  if (dados.codigo !== undefined) payload.codigo = dados.codigo.trim().toUpperCase()
  if (dados.loja !== undefined) payload.loja = dados.loja
  if (dados.descricao !== undefined) payload.descricao = dados.descricao.trim()
  if (dados.situacao !== undefined) payload.situacao = dados.situacao

  return await pb.collection('malotes').update<Malote>(id, payload)
}

export async function desativarMalote(id: string): Promise<Malote> {
  return await pb.collection('malotes').update<Malote>(id, {
    situacao: 'inativo',
  })
}

export async function reativarMalote(id: string): Promise<Malote> {
  return await pb.collection('malotes').update<Malote>(id, {
    situacao: 'disponivel',
  })
}
