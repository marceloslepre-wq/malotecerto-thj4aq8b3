import pb from '@/lib/pocketbase/client'
import type { UserRecord } from '@/types/database'

export async function listarUsuarios(filtroPapel?: string): Promise<UserRecord[]> {
  const filter = filtroPapel && filtroPapel !== 'todos' ? `role = "${filtroPapel}"` : ''
  const records = await pb.collection('users').getFullList<UserRecord>({
    filter,
    sort: 'name',
    expand: 'loja,perfil',
  })

  // Guarda de sanidade: PocketBase devolve 200 com lista VAZIA quando a
  // listRule falha para a sessão (ex.: token antigo tratado como anônimo).
  // Nesse caso levantamos um erro real em vez de mostrar "Nenhum usuário
  // encontrado" para quem tem 4 funcionários cadastrados.
  const logado = pb.authStore.record as unknown as (UserRecord & { cliente_id?: string }) | null
  if (logado && logado.role === 'gestor' && records.length === 0) {
    throw new Error(
      'A sessão expirou ou a permissão de listagem falhou. Saia e entre novamente para recarregar seu acesso.',
    )
  }
  return records
}

export async function buscarUsuarioPorId(id: string): Promise<UserRecord> {
  return await pb.collection('users').getOne<UserRecord>(id, {
    expand: 'loja,perfil',
  })
}

export interface CriarUsuarioInput {
  name: string
  login: string
  password?: string
  passwordConfirm?: string
  role: 'caixa' | 'motorista' | 'financeiro' | 'gestor' | 'custom'
  /** Relation com a coleção perfis — obrigatória quando role = "custom". */
  perfil?: string
  loja?: string
  pin: string
  ativo?: boolean
}

export async function criarUsuario(dados: CriarUsuarioInput): Promise<UserRecord> {
  const isEmail = dados.login.includes('@')
  const email = isEmail
    ? dados.login.trim().toLowerCase()
    : `${dados.login.trim().toLowerCase()}@controle.internal`
  const username = isEmail ? dados.login.trim().toLowerCase() : dados.login.trim().toLowerCase()

  const payload: Record<string, unknown> = {
    name: dados.name.trim(),
    email,
    username,
    role: dados.role,
    pin: dados.pin.trim(),
    ativo: dados.ativo !== undefined ? dados.ativo : true,
    // E-mail visível desde a criação: sem isso o frontend não lê o e-mail
    // de volta e a edição (diff de campos) nunca atualiza o login.
    emailVisibility: true,
  }

  if (dados.password) {
    payload.password = dados.password
    payload.passwordConfirm = dados.passwordConfirm || dados.password
  }

  // Envia loja apenas quando o papel é caixa com loja escolhida: string vazia
  // em campo relation faz o PocketBase recusar o cadastro ("Failed to create
  // record."). Omitir o campo deixa o valor vazio do mesmo jeito.
  if (dados.role === 'caixa' && dados.loja) {
    payload.loja = dados.loja
  }

  // Relation perfil: só vai quando o papel é "custom" (perfis de sistema
  // derivam as permissões do próprio role; hook perfis_sync_role mantém a
  // coerência). Relation nunca vai como string vazia — omitir o campo.
  if (dados.role === 'custom' && dados.perfil) {
    payload.perfil = dados.perfil
  }

  return await pb.collection('users').create<UserRecord>(payload)
}

export interface AtualizarUsuarioInput {
  name?: string
  login?: string
  password?: string
  passwordConfirm?: string
  role?: 'caixa' | 'motorista' | 'financeiro' | 'gestor' | 'custom'
  /** Relation com a coleção perfis — usada quando role = "custom". */
  perfil?: string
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

// Monta o payload de edição. Diferente da leitura (que respeita o diff), a
// gravação SOBRESCREVE os campos que o gestor informou na tela — comparar
// com o registro lido falhava quando o e-mail vinha oculto do banco
// (emailVisibility=false) e o PocketBase concluía que nada tinha mudado.
// A tela sempre envia name/login/role/pin completos; senha só quando digitada.
function montarPayloadEdicao(dados: AtualizarUsuarioInput): Record<string, unknown> {
  const payload: Record<string, unknown> = {}

  if (dados.name !== undefined && dados.name.trim()) {
    payload.name = dados.name.trim()
  }

  const novosLogin = dados.login !== undefined ? montarEmailEUsername(dados.login) : null
  if (novosLogin) {
    payload.email = novosLogin.email
    payload.username = novosLogin.username
  }
  // Nunca enviar username vazio/inválido: ou vai preenchido (acima) ou não vai.
  if (dados.login !== undefined && !dados.login.trim()) {
    delete payload.username
  }

  // Senha só vai quando uma nova foi efetivamente digitada. Com o manageRule
  // da coleção users liberando o papel gestor, o PocketBase aceita a troca
  // sem oldPassword quando é o Gestor editando outro usuário.
  if (dados.password) {
    payload.password = dados.password
    payload.passwordConfirm = dados.passwordConfirm || dados.password
  }

  const lojaNormalizada = dados.role === 'caixa' ? dados.loja || '' : ''
  if (dados.role !== undefined) {
    payload.role = dados.role
    payload.loja = lojaNormalizada
    // Papel custom exige o perfil escolhido; ao voltar para um papel clássico
    // limpamos a relation (string vazia é aceita em UPDATE pelo PocketBase).
    if (dados.role === 'custom' && dados.perfil) {
      payload.perfil = dados.perfil
    } else if (dados.role !== 'custom') {
      payload.perfil = ''
    }
  } else if (dados.loja !== undefined) {
    payload.loja = dados.loja
  }

  if (dados.pin !== undefined && dados.pin.trim()) {
    payload.pin = dados.pin.trim()
  }

  if (dados.ativo !== undefined) {
    payload.ativo = dados.ativo
  }

  return payload
}

export async function atualizarUsuario(
  id: string,
  dados: AtualizarUsuarioInput,
): Promise<UserRecord> {
  const payload = montarPayloadEdicao(dados)
  if (Object.keys(payload).length === 0) {
    return await pb.collection('users').getOne<UserRecord>(id, { expand: 'loja' })
  }
  return await pb.collection('users').update<UserRecord>(id, payload)
}

export async function alternarAtivoUsuario(id: string, ativoAtual: boolean): Promise<UserRecord> {
  return await pb.collection('users').update<UserRecord>(id, {
    ativo: !ativoAtual,
  })
}
