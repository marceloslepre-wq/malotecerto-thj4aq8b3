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

// Normaliza o login digitado para os campos email/username do PocketBase.
// Se contém "@", vai para o campo email; senão, vira um e-mail interno
// (@controle.internal) e o valor original fica no username.
function montarEmailEUsername(login: string): { email: string; username: string } | null {
  const valor = login.trim().toLowerCase()
  if (!valor) return null
  const isEmail = valor.includes('@')
  return {
    email: isEmail ? valor : `${valor}@controle.internal`,
    username: valor,
  }
}

// Retorna somente os campos que REALMENTE mudaram em relação ao registro atual.
// Enviar campos iguais dispara validações indevidas no PocketBase (ex.: exigir
// oldPassword por conta do e-mail reenviado, ou conflito de unique).
function montarPayloadEdicao(
  atual: UserRecord,
  dados: AtualizarUsuarioInput,
): Record<string, unknown> {
  const payload: Record<string, unknown> = {}

  if (dados.name !== undefined && dados.name.trim() !== (atual.name || '')) {
    payload.name = dados.name.trim()
  }

  const novosLogin = dados.login !== undefined ? montarEmailEUsername(dados.login) : null
  const emailAtual = (atual.email || '').toLowerCase()
  const usernameAtual = (atual.username || '').toLowerCase()
  if (novosLogin && (novosLogin.email !== emailAtual || novosLogin.username !== usernameAtual)) {
    payload.email = novosLogin.email
    payload.username = novosLogin.username
  }

  // Senha só vai quando uma nova foi efetivamente digitada. Com o manageRule
  // da coleção users liberando o papel gestor, o PocketBase aceita a troca
  // sem oldPassword quando é o Gestor editando outro usuário.
  if (dados.password) {
    payload.password = dados.password
    payload.passwordConfirm = dados.passwordConfirm || dados.password
  }

  const lojaNormalizada = dados.role === 'caixa' ? dados.loja || '' : ''
  if (dados.role !== undefined && dados.role !== atual.role) {
    payload.role = dados.role
  }
  if (dados.loja !== undefined || dados.role !== undefined) {
    if (lojaNormalizada !== (atual.loja || '')) {
      payload.loja = lojaNormalizada
    }
  }

  if (dados.pin !== undefined && dados.pin.trim() !== (atual.pin || '')) {
    payload.pin = dados.pin.trim()
  }

  if (dados.ativo !== undefined && dados.ativo !== atual.ativo) {
    payload.ativo = dados.ativo
  }

  return payload
}

export async function atualizarUsuario(
  id: string,
  dados: AtualizarUsuarioInput,
): Promise<UserRecord> {
  // Busca o estado atual para comparar e enviar apenas o que mudou.
  const atual = await pb.collection('users').getOne<UserRecord>(id)
  const payload = montarPayloadEdicao(atual, dados)
  if (Object.keys(payload).length === 0) {
    return atual
  }
  return await pb.collection('users').update<UserRecord>(id, payload)
}

export async function alternarAtivoUsuario(id: string, ativoAtual: boolean): Promise<UserRecord> {
  return await pb.collection('users').update<UserRecord>(id, {
    ativo: !ativoAtual,
  })
}
