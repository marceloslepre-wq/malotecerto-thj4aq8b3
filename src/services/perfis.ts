import pb from '@/lib/pocketbase/client'
import type { UserRecord } from '@/types/database'

/**
 * Serviço de perfis (papéis customizáveis por empresa, multi-tenant).
 *
 * A coleção `perfis` (migração 0040) guarda: nome, slug, descricao, cliente_id,
 * sistema, permissoes (JSON: array de telas) e ativo. A escrita passa pela
 * rota custom POST /backend/v1/perfis (hook perfis_crud.pb.js), que valida
 * unicidade de nome dentro da empresa e protege os perfis do sistema.
 */

export interface PerfilRecord {
  id: string
  nome: string
  slug: string
  descricao?: string
  cliente_id?: string
  sistema?: boolean
  permissoes?: string[] | string | null
  ativo?: boolean
  created?: string
  updated?: string
  expand?: Record<string, unknown>
}

/** Telas do app que podem ser liberadas/bloqueadas por perfil. */
export const TELAS_PERMISSAO = [
  { tela: 'inicio', rotulo: 'Início' },
  { tela: 'meus_volumes', rotulo: 'Meus Volumes' },
  { tela: 'receber', rotulo: 'Receber Volumes' },
  { tela: 'entregar', rotulo: 'Entregar Volumes' },
  { tela: 'fechamento', rotulo: 'Fechamento (criar malote)' },
  { tela: 'entrega_comprovante', rotulo: 'Comprovantes de Entrega' },
  { tela: 'entregas', rotulo: 'Gestão de Entregas' },
  { tela: 'malotes', rotulo: 'Malotes' },
  { tela: 'onde_estao', rotulo: 'Onde Estão os Volumes' },
  { tela: 'alertas', rotulo: 'Alertas' },
  { tela: 'historico', rotulo: 'Histórico' },
  { tela: 'relatorios', rotulo: 'Relatórios' },
  { tela: 'usuarios', rotulo: 'Usuários (e Perfis)' },
  { tela: 'lojas', rotulo: 'Lojas' },
  { tela: 'configuracoes', rotulo: 'Configurações de Prazos' },
  { tela: 'perfil', rotulo: 'Meu Perfil' },
] as const

export type TelaPermissao = (typeof TELAS_PERMISSAO)[number]['tela']

export const ROTULOS_TELAS: Record<string, string> = Object.fromEntries(
  TELAS_PERMISSAO.map((t) => [t.tela, t.rotulo]),
)

/** Papéis clássicos que o sistema mapeia para um perfil de sistema. */
const PERFIS_SISTEMA = ['master', 'gestor', 'caixa', 'motorista', 'financeiro'] as const

export type PapelSistema = (typeof PERFIS_SISTEMA)[number]

/** Permissões padrão (fallback) de cada papel clássico, quando o perfil não existe/está vazio. */
const PERMISSOES_PADRAO: Record<string, TelaPermissao[]> = {
  master: ['inicio', 'meus_volumes', 'perfil'],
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
  // Papel "custom" SEM perfil carregado: nada liberado (o menu esvazia, o
  // usuário vê a mensagem de "sem permissões" em Início/Perfil).
  custom: [],
}

/** Normaliza o campo permissoes (JSON pode vir string ou array). */
export function permissoesDoPerfil(perfil: PerfilRecord | null | undefined): string[] {
  if (!perfil) return []
  const raw = perfil.permissoes
  if (Array.isArray(raw)) return raw
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const arr = JSON.parse(raw)
      return Array.isArray(arr) ? arr : []
    } catch {
      return []
    }
  }
  return []
}

/**
 * Permissões efetivas do usuário logado:
 * - perfil de sistema (ou papel clássico sem perfil): união das permissões do
 *   registro de perfil com o padrão do papel (nunca REDUZ o gestor/caixa —
 *   telas sem registro na tela de perfis continuam acessíveis como hoje);
 * - papel "custom": só o que está no JSON `permissoes` do perfil vinculado.
 */
export function permissoesDoUsuario(
  user: (Pick<UserRecord, 'role' | 'perfil'> & { expand?: { perfil?: PerfilRecord } }) | null,
): string[] {
  if (!user) return []
  const papel = user.role
  if (papel === 'master') return PERMISSOES_PADRAO.master

  const perfilAtual = user.expand?.perfil
  const doPerfil = permissoesDoPerfil(perfilAtual)
  const padrao = PERMISSOES_PADRAO[papel] || []

  if (papel === 'custom') {
    return doPerfil
  }
  // Papel clássico: união (registro de perfil tem prioridade de ajuste fino,
  // mas as telas padrão nunca são retiradas).
  return Array.from(new Set([...padrao, ...doPerfil]))
}

/**
 * O usuário pode acessar a tela? Consulta única usada por rotas e menu.
 * Papéis clássicos têm sempre as telas padrão garantidas (união acima).
 */
export function usuarioPodeAcessar(
  user: Parameters<typeof permissoesDoUsuario>[0],
  tela: TelaPermissao,
): boolean {
  return permissoesDoUsuario(user).includes(tela)
}

export async function listarPerfis(ativos = false): Promise<PerfilRecord[]> {
  const filter = ativos ? 'ativo = true' : ''
  const lista = await pb.collection('perfis').getFullList<PerfilRecord>({
    filter,
    sort: 'sistema,nome',
  })
  return lista
}

export interface SalvarPerfilInput {
  id?: string
  nome: string
  descricao?: string
  permissoes: string[]
}

/**
 * Criar/editar/desativar/ativar pela rota custom (hook perfis_crud.pb.js):
 * unicidade de nome por empresa e perfis de sistema protegidos.
 */
export async function salvarPerfil(
  acao: 'criar' | 'editar' | 'desativar' | 'ativar',
  dados: SalvarPerfilInput,
): Promise<void> {
  await pb.send('/backend/v1/perfis', {
    method: 'POST',
    body: JSON.stringify({
      acao,
      id: dados.id,
      nome: dados.nome,
      descricao: dados.descricao,
      permissoes: dados.permissoes,
    }),
  })
}

export function slugDeNome(nome: string): string {
  return (nome || '')
    .toString()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 80)
}

/** Cria um perfil novo (customizado) para a empresa do gestor logado. */
export async function criarPerfil(dados: SalvarPerfilInput): Promise<void> {
  await salvarPerfil('criar', dados)
}

/** Edita um perfil existente (nome/descrição/permissões). */
export async function atualizarPerfil(id: string, dados: SalvarPerfilInput): Promise<void> {
  await salvarPerfil('editar', { ...dados, id })
}

/** Desativa (ou reativa) um perfil — perfis de sistema são protegidos no backend. */
export async function alternarAtivoPerfil(id: string, ativoAtual: boolean): Promise<void> {
  await salvarPerfil(ativoAtual ? 'desativar' : 'ativar', { nome: '', permissoes: [], id })
}
