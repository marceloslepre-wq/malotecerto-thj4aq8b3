import type { UserRecord } from '@/types/database'

export type SituacaoEntrega = 'aguardando' | 'confirmada' | 'cancelada'
export type PapelDestino = 'caixa' | 'motorista' | 'financeiro' | 'gestor'
export type ResultadoItem = 'recebido' | 'recusado'
export type OpcaoRecusa = 'nao_veio' | 'lacre_violado' | 'lacre_diferente' | 'danificado' | 'outro'

export interface Entrega {
  id: string
  numero: number
  situacao: SituacaoEntrega
  entregou_por: string
  recebeu_por: string
  papel_destino: PapelDestino
  enviado_em: string
  confirmado_em?: string
  cliente_id?: string
  created: string
  updated: string
  expand?: {
    entregou_por?: UserRecord
    recebeu_por?: UserRecord
  }
}

export interface EntregaVolume {
  id: string
  entrega: string
  volume: string
  resultado: ResultadoItem
  motivo_recusa_opcao?: OpcaoRecusa | ''
  motivo_recusa_texto?: string
  lacre_digitado?: string
  cliente_id?: string
  created: string
  expand?: {
    volume?: import('@/types/database').Volume & {
      expand?: { malote?: { id: string; codigo: string } }
    }
  }
}

export const ROTULOS_SITUACAO_ENTREGA: Record<SituacaoEntrega, string> = {
  aguardando: 'Aguardando confirmação',
  confirmada: 'Confirmada',
  cancelada: 'Cancelada',
}

export const ROTULOS_OPCAO_RECUSA: Record<OpcaoRecusa, string> = {
  nao_veio: 'Não veio',
  lacre_violado: 'Lacre violado ou envelope aberto',
  lacre_diferente: 'Número do lacre diferente',
  danificado: 'Danificado',
  outro: 'Outro',
}
