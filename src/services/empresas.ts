import pb from '@/lib/pocketbase/client'
import type { Empresa } from '@/types/database'

export const ID_EMPRESA_MAE = 'v8dzdhw7smiou73'

export interface SalvarEmpresaInput {
  razao_social: string
  nome_fantasia?: string
  cnpj?: string
  endereco?: string
  telefone?: string
  email?: string
}

export async function listarEmpresas(apenasAtivas = false): Promise<Empresa[]> {
  const filter = apenasAtivas ? 'ativo = true' : ''
  return await pb.collection('empresa').getFullList<Empresa>({
    filter,
    sort: '-created',
  })
}

export async function buscarEmpresaPorId(id: string): Promise<Empresa> {
  return await pb.collection('empresa').getOne<Empresa>(id)
}

export async function criarEmpresa(dados: SalvarEmpresaInput): Promise<Empresa> {
  return await pb.collection('empresa').create<Empresa>({
    razao_social: dados.razao_social.trim(),
    nome_fantasia: dados.nome_fantasia?.trim() || '',
    cnpj: dados.cnpj?.trim() || '',
    endereco: dados.endereco?.trim() || '',
    telefone: dados.telefone?.trim() || '',
    email: dados.email?.trim() || '',
    ativo: true,
  })
}

export async function atualizarEmpresa(
  id: string,
  dados: Partial<SalvarEmpresaInput>,
): Promise<Empresa> {
  const payload: Record<string, unknown> = {}
  if (dados.razao_social !== undefined) payload.razao_social = dados.razao_social.trim()
  if (dados.nome_fantasia !== undefined) payload.nome_fantasia = dados.nome_fantasia.trim()
  if (dados.cnpj !== undefined) payload.cnpj = dados.cnpj.trim()
  if (dados.endereco !== undefined) payload.endereco = dados.endereco.trim()
  if (dados.telefone !== undefined) payload.telefone = dados.telefone.trim()
  if (dados.email !== undefined) payload.email = dados.email.trim()

  return await pb.collection('empresa').update<Empresa>(id, payload)
}

export async function alternarAtivoEmpresa(id: string, ativoAtual: boolean): Promise<Empresa> {
  return await pb.collection('empresa').update<Empresa>(id, {
    ativo: !ativoAtual,
  })
}
