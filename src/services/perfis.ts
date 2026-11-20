import pb from '@/lib/pocketbase/client'

/** Chaves de permissão de tela — mesmas chaves gravadas em perfis.permissoes (JSON). */
export const TELAS_PERMISSAO = [
  'inicio',
  'alertas',
  'onde_estao',
  'entregas',
  'malotes',
  'historico',
  'relatorios',
  'receber',
  'meus_volumes',
  'empresas',
  'lojas',
  'usuarios',
  'configuracoes',
  'perfil',
  'entregar',
  'fechamento',
  'entrega_comprovante',
] as const

export type TelaPermissao = (typeof TELAS_PERMISSAO)[number]

export const ROTULOS_TELAS: Record<TelaPermissao, string> = {
  inicio: 'Início',
  alertas: 'Alertas',
  onde_estao: 'Onde estão os volumes',
  entregas: 'Entregas (gestor)',
  malotes: 'Malotes',
  historico: 'Histórico',
  relatorios: 'Relatórios',
  receber: 'Receber volumes',
  meus_volumes: 'Meus volumes',
  empresas: 'Empresas',
  lojas: 'Lojas',
  usuarios: 'Usuários',
  configuracoes: 'Configurações',
  perfil: 'Meu perfil',
  entregar: 'Entregar volumes',
  fechamento: 'Novo fechamento',
  entrega_comprovante: 'Comprovante de entrega',
}

export interface PerfilRecord {
  id: string
  nome: string
  slug: string
  descricao?: string
  cliente_id?: string
  sistema: boolean
  ativo: boolean
  permissoes: string[]
  created: string
  updated: string
}

function parsePermissoes(permissoes: unknown): string[] {
  let lista: unknown = permissoes
  if (typeof lista === 'string') {
    try {
      lista = JSON.parse(lista)
    } catch {
      return []
    }
  }
  if (!Array.isArray(lista)) return []
  return lista.filter((p): p is string => typeof p === 'string')
}

/** Lista os perfis da empresa logada (inclui inativos; a tela filtra). */
export async function listarPerfis(): Promise<PerfilRecord[]> {
  const records = await pb.collection('perfis').getFullList<PerfilRecord>({
    sort: 'nome',
  })
  return records.map((r) => ({ ...r, permissoes: parsePermissoes(r.permissoes) }))
}

export interface SalvarPerfilInput {
  nome: string
  descricao?: string
  permissoes: string[]
  ativo: boolean
}

/** Slug simples derivado do nome (perfis customizados): minúsculas, sem acento, hífen. */
export function slugDeNome(nome: string): string {
  return nome
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

export async function criarPerfil(dados: SalvarPerfilInput): Promise<PerfilRecord> {
  return await pb.collection('perfis').create<PerfilRecord>({
    nome: dados.nome.trim(),
    descricao: (dados.descricao || '').trim(),
    permissoes: JSON.stringify(dados.permissoes),
    ativo: dados.ativo,
  })
}

export async function atualizarPerfil(
  id: string,
  dados: Partial<SalvarPerfilInput>,
): Promise<PerfilRecord> {
  const payload: Record<string, unknown> = {}
  if (dados.nome !== undefined) payload.nome = dados.nome.trim()
  if (dados.descricao !== undefined) payload.descricao = (dados.descricao || '').trim()
  if (dados.permissoes !== undefined) payload.permissoes = JSON.stringify(dados.permissoes)
  if (dados.ativo !== undefined) payload.ativo = dados.ativo
  return await pb.collection('perfis').update<PerfilRecord>(id, payload)
}

/**
 * Converte o registro expandido `perfil` do usuário em lista de permissões.
 * Perfis do sistema (sistema=true): usa as permissões gravadas na coleção.
 * Fallback: se o usuário não tem perfil (antigo), aplica as permissões
 * clássicas do role embutido — o comportamento de hoje é preservado.
 */
const CLASSICAS_POR_ROLE: Record<string, TelaPermissao[]> = {
  gestor: [
    'inicio',
    'alertas',
    'onde_estao',
    'entregas',
    'malotes',
    'historico',
    'relatorios',
    'receber',
    'meus_volumes',
    'usuarios',
    'configuracoes',
    'perfil',
    'entregar',
    'fechamento',
    'entrega_comprovante',
  ],
  caixa: ['inicio', 'meus_volumes', 'perfil', 'entregar', 'fechamento', 'entrega_comprovante'],
  motorista: ['inicio', 'meus_volumes', 'perfil', 'entregar', 'receber', 'entrega_comprovante'],
  financeiro: ['inicio', 'meus_volumes', 'perfil', 'entregar', 'receber', 'entrega_comprovante'],
  master: ['inicio', 'meus_volumes', 'perfil'],
}

export function permissoesDoUsuario(
  user: {
    role?: string
    perfil?: string | Record<string, unknown>
  } | null,
): TelaPermissao[] {
  if (!user) return []
  const expandido = user.perfil as PerfilRecord | undefined
  if (expandido && typeof expandido === 'object') {
    const perms = parsePermissoes(expandido.permissoes) as TelaPermissao[]
    if (perms.length > 0) return perms
  }
  return CLASSICAS_POR_ROLE[user.role] || ['inicio', 'meus_volumes', 'perfil']
}

export function usuarioPodeAcessar(
  user: Parameters<typeof permissoesDoUsuario>[0],
  tela: TelaPermissao,
): boolean {
  return permissoesDoUsuario(user).includes(tela)
}
