import pb from '@/lib/pocketbase/client'
import type { Loja } from '@/types/database'

export async function listarLojas(apenasAtivas = false): Promise<Loja[]> {
  const filter = apenasAtivas ? 'ativo = true' : ''
  const records = await pb.collection('lojas').getFullList<Loja>({
    filter,
    sort: 'nome',
  })
  return records
}

export async function buscarLojaPorId(id: string): Promise<Loja> {
  return await pb.collection('lojas').getOne<Loja>(id)
}

export async function criarLoja(nome: string): Promise<Loja> {
  return await pb.collection('lojas').create<Loja>({
    nome: nome.trim(),
    ativo: true,
  })
}

export async function atualizarLoja(
  id: string,
  dados: Partial<Pick<Loja, 'nome' | 'ativo'>>,
): Promise<Loja> {
  return await pb.collection('lojas').update<Loja>(id, dados)
}

export async function alternarAtivoLoja(id: string, ativoAtual: boolean): Promise<Loja> {
  return await pb.collection('lojas').update<Loja>(id, {
    ativo: !ativoAtual,
  })
}
