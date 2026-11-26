/**
 * Utilitários centrais de formatação para o sistema Controle de Envelopes (pt-BR)
 */
import { ehMeiaNoiteUtc } from '@/lib/datasCalendario'

/**
 * Formata data no padrão dd/mm/aaaa
 * Aceita Date, string ISO ou timestamp.
 *
 * Datas calendário ("yyyy-mm-dd" ou meia-noite UTC "yyyy-mm-dd 00:00:00.000Z",
 * como data_movimento gravado pelo PocketBase) são formatadas direto da
 * string, SEM new Date(): a meia-noite UTC convertida para o fuso do Brasil
 * (UTC-3) cairia no dia anterior. Timestamps reais (com hora de evento, como
 * created) continuam no fuso local.
 */
export function formatarData(data: string | Date | number | null | undefined): string {
  if (!data) return '-'
  try {
    if (typeof data === 'string') {
      const m = data.trim().match(/^(\d{4})-(\d{2})-(\d{2})(.*)$/)
      if (m && ehMeiaNoiteUtc(m[4])) {
        return `${m[3]}/${m[2]}/${m[1]}`
      }
    }
    const d = typeof data === 'string' || typeof data === 'number' ? new Date(data) : data
    if (isNaN(d.getTime())) return '-'
    const dia = String(d.getDate()).padStart(2, '0')
    const mes = String(d.getMonth() + 1).padStart(2, '0')
    const ano = d.getFullYear()
    return `${dia}/${mes}/${ano}`
  } catch {
    return '-'
  }
}

/**
 * Formata data e hora no padrão dd/mm/aaaa às HH:mm
 */
export function formatarDataHora(data: string | Date | number | null | undefined): string {
  if (!data) return '-'
  try {
    const d = typeof data === 'string' || typeof data === 'number' ? new Date(data) : data
    if (isNaN(d.getTime())) return '-'
    const dia = String(d.getDate()).padStart(2, '0')
    const mes = String(d.getMonth() + 1).padStart(2, '0')
    const ano = d.getFullYear()
    const horas = String(d.getHours()).padStart(2, '0')
    const minutos = String(d.getMinutes()).padStart(2, '0')
    return `${dia}/${mes}/${ano} às ${horas}:${minutos}`
  } catch {
    return '-'
  }
}

/**
 * Formata valor monetário no padrão pt-BR: R$ 1.234,56
 */
export function formatarMoeda(valor: number | string | null | undefined): string {
  if (valor === null || valor === undefined || valor === '') return 'R$ 0,00'
  const num = typeof valor === 'string' ? parseFloat(valor.replace(/[^\d.-]/g, '')) : valor
  if (isNaN(num)) return 'R$ 0,00'

  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num)
}

/**
 * Rótulos legíveis para os papéis de usuário
 */
export const PAPEIS_USUARIO = {
  master: 'Master (SaaS)',
  gestor: 'Gestor',
  caixa: 'Caixa',
  motorista: 'Motorista',
  financeiro: 'Financeiro',
  custom: 'Perfil personalizado',
} as const

export type PapelUsuario = keyof typeof PAPEIS_USUARIO

export function rotuloPapel(papel?: string | null): string {
  if (!papel) return '-'
  return PAPEIS_USUARIO[papel as PapelUsuario] || papel
}

/**
 * Rótulos e cores para situações de malote
 */
export const SITUACOES_MALOTE = {
  disponivel: {
    label: 'Disponível',
    bg: 'bg-emerald-50',
    text: 'text-emerald-700',
    border: 'border-emerald-200',
  },
  em_uso: {
    label: 'Em uso',
    bg: 'bg-amber-50',
    text: 'text-amber-800',
    border: 'border-amber-200',
  },
  inativo: {
    label: 'Inativo',
    bg: 'bg-slate-100',
    text: 'text-slate-600',
    border: 'border-slate-200',
  },
} as const

export type SituacaoMalote = keyof typeof SITUACOES_MALOTE

/**
 * Rótulos e cores para as situações de volume (inclui o fluxo de entregas)
 */
export const SITUACOES_VOLUME: Record<
  string,
  { label: string; bg: string; text: string; border: string }
> = {
  na_loja: {
    label: 'Na loja (com o caixa)',
    bg: 'bg-emerald-50',
    text: 'text-emerald-700',
    border: 'border-emerald-200',
  },
  em_entrega: {
    label: 'Em entrega',
    bg: 'bg-amber-50',
    text: 'text-amber-800',
    border: 'border-amber-200',
  },
  com_motorista: {
    label: 'Com o motorista',
    bg: 'bg-blue-50',
    text: 'text-blue-700',
    border: 'border-blue-200',
  },
  no_cofre: {
    label: 'No cofre do galpão',
    bg: 'bg-indigo-50',
    text: 'text-indigo-700',
    border: 'border-indigo-200',
  },
  com_financeiro: {
    label: 'No cofre do galpão',
    bg: 'bg-indigo-50',
    text: 'text-indigo-700',
    border: 'border-indigo-200',
  },
  com_gestor: {
    label: 'Com o gestor',
    bg: 'bg-purple-50',
    text: 'text-purple-700',
    border: 'border-purple-200',
  },
  aberto_pelo_gestor: {
    label: 'Aberto pelo gestor',
    bg: 'bg-teal-50',
    text: 'text-teal-700',
    border: 'border-teal-200',
  },
  divergencia: {
    label: 'Divergência',
    bg: 'bg-red-50',
    text: 'text-red-700',
    border: 'border-red-200',
  },
  cancelado: {
    label: 'Cancelado',
    bg: 'bg-slate-100',
    text: 'text-slate-600',
    border: 'border-slate-200',
  },
  conferido: {
    label: 'Conferido',
    bg: 'bg-emerald-50',
    text: 'text-emerald-700',
    border: 'border-emerald-200',
  },
  conferido_com_diferenca: {
    label: 'Conferido com diferença',
    bg: 'bg-amber-50',
    text: 'text-amber-700',
    border: 'border-amber-200',
  },
  extraviado: {
    label: 'Extraviado',
    bg: 'bg-rose-50',
    text: 'text-rose-700',
    border: 'border-rose-200',
  },
}

export function rotuloSituacaoVolume(situacao?: string | null): string {
  if (!situacao) return '-'
  return SITUACOES_VOLUME[situacao]?.label || situacao
}
