import pb from '@/lib/pocketbase/client'
import type { UserRecord } from '@/types/database'

export async function listarUsuarios(filtroPapel?: string): Promise<UserRecord[]> {
  const filter = filtroPapel && filtroPapel !== 'todos' ? `role = "${filtroPapel}"` : ''
  const records = await pb.collection('users').getFullList<UserRecord>({
    filter,
    sort: 'name',
    expand: 'loja',
  })
  return records
}

export async function buscarUsuarioPorId(id: string): Promise<UserRecord> {
  return await pb.collection('users').getOne<UserRecord>(id, {
    expand: 'loja',
  })
}

export interface CriarUsuarioInput {
  name: string
  login: string
  password?: string
  passwordConfirm?: string
  role: 'caixa' | 'motorista' | 'financeiro' | 'gestor'
  loja?: string
  pin: string
  ativo?: boolean
}

export async function criarUsuario(dados: CriarUsuarioInput): Promise<UserRecord> {
  const isEmail = dados.login.includes('@')
  const email = isEmail
    ? dados.login.trim().toLowerCase()
    : `${dados.login.trim().toLowerCase()}@controle.internal`
  const username = dados.login.trim().toLowerCase()

  const payload: Record<string, unknown> = {
    name: dados.name.trim(),
    email,
    username,
    role: dados.role,
    pin: dados.pin.trim(),
    ativo: dados.ativo !== undefined ? dados.ativo : true,
    emailVisibility: false,
  }

  if (dados.password) {
    payload.password = dados.password
    payload.passwordConfirm = dados.passwordConfirm || dados.password
  }

  if (dados.role === 'caixa' && dados.loja) {
    payload.loja = dados.loja
  } else {
    payload.loja = ''
  }

  return await pb.collection('users').create<UserRecord>(payload)
}

export interface AtualizarUsuarioInput {
  name?: string
  login?: string
  password?: string
  passwordConfirm?: string
  role?: 'caixa' | 'motorista' | 'financeiro' | 'gestor'
  loja?: string
  pin?: string
  ativo?: boolean
}

export async function atualizarUsuario(
  id: string,
  dados: AtualizarUsuarioInput,
): Promise<UserRecord> {
  const payload: Record<string, unknown> = {}

  if (dados.name !== undefined) payload.name = dados.name.trim()
  if (dados.login !== undefined) {
    const isEmail = dados.login.includes('@')
    payload.email = isEmail
      ? dados.login.trim().toLowerCase()
      : `${dados.login.trim().toLowerCase()}@controle.internal`
    payload.username = dados.login.trim().toLowerCase()
  }
  if (dados.password) {
    payload.password = dados.password
    payload.passwordConfirm = dados.passwordConfirm || dados.password
  }
  if (dados.role !== undefined) {
    payload.role = dados.role
    if (dados.role === 'caixa') {
      payload.loja = dados.loja || ''
    } else {
      payload.loja = ''
    }
  } else if (dados.loja !== undefined) {
    payload.loja = dados.loja
  }

  if (dados.pin !== undefined) payload.pin = dados.pin.trim()
  if (dados.ativo !== undefined) payload.ativo = dados.ativo

  return await pb.collection('users').update<UserRecord>(id, payload)
}

export async function alternarAtivoUsuario(id: string, ativoAtual: boolean): Promise<UserRecord> {
  return await pb.collection('users').update<UserRecord>(id, {
    ativo: !ativoAtual,
  })
}
