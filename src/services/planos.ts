import pb from '@/lib/pocketbase/client'
import type { Plano, Licenca } from '@/types/database'

export interface SalvarPlanoInput {
  nome: string
  descricao?: string
  valor_mensal?: number
  limite_usuarios?: number
  limite_lojas?: number
  ativo?: boolean
  exclusivo_master?: boolean
}

export async function listarPlanos(): Promise<Plano[]> {
  try {
    return await pb.collection('plano').getFullList<Plano>({ sort: 'nome' })
  } catch (err) {
    console.error('Erro ao listar planos:', err)
    return []
  }
}

export async function buscarPlanoPorId(id: string): Promise<Plano | null> {
  try {
    return await pb.collection('plano').getOne<Plano>(id)
  } catch {
    return null
  }
}

export async function criarPlano(input: SalvarPlanoInput): Promise<Plano> {
  const dados = {
    nome: input.nome.trim(),
    descricao: input.descricao?.trim() || '',
    valor_mensal: Number(input.valor_mensal) || 0,
    limite_usuarios: Number(input.limite_usuarios) || 0,
    limite_lojas: Number(input.limite_lojas) || 0,
    ativo: input.ativo !== undefined ? input.ativo : true,
    exclusivo_master: Boolean(input.exclusivo_master),
  }
  return await pb.collection('plano').create<Plano>(dados)
}

export async function atualizarPlano(id: string, input: SalvarPlanoInput): Promise<Plano> {
  const dados = {
    nome: input.nome.trim(),
    descricao: input.descricao?.trim() || '',
    valor_mensal: Number(input.valor_mensal) || 0,
    limite_usuarios: Number(input.limite_usuarios) || 0,
    limite_lojas: Number(input.limite_lojas) || 0,
    ativo: input.ativo !== undefined ? input.ativo : true,
    exclusivo_master: Boolean(input.exclusivo_master),
  }
  return await pb.collection('plano').update<Plano>(id, dados)
}

export async function alternarAtivoPlano(id: string, ativoAtual: boolean): Promise<Plano> {
  return await pb.collection('plano').update<Plano>(id, { ativo: !ativoAtual })
}

export async function listarLicencas(): Promise<Licenca[]> {
  try {
    return await pb.collection('licenca').getFullList<Licenca>({
      sort: '-created',
      expand: 'empresa,plano',
    })
  } catch (err) {
    console.error('Erro ao listar licenças:', err)
    return []
  }
}
