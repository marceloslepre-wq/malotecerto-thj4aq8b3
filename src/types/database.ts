export interface Empresa {
  id: string
  razao_social: string
  nome_fantasia?: string
  cnpj?: string
  endereco?: string
  telefone?: string
  email?: string
  /** Logomarca anexada (Configurações → Logomarca do programa). */
  logomarca?: string
  ativo: boolean
  created: string
  updated: string
}

export interface Plano {
  id: string
  nome: string
  descricao?: string
  valor_mensal?: number
  limite_usuarios?: number
  limite_lojas?: number
  ativo: boolean
  exclusivo_master: boolean
  cliente_id?: string
  created: string
  updated: string
}

export type StatusLicenca = 'ativa' | 'expirada' | 'cancelada' | 'teste'

export interface Licenca {
  id: string
  empresa: string
  plano: string
  data_inicio?: string
  data_fim?: string
  status?: StatusLicenca
  ativo: boolean
  cliente_id?: string
  expand?: {
    empresa?: Empresa
    plano?: Plano
  }
  created: string
  updated: string
}

export interface Loja {
  id: string
  nome: string
  ativo: boolean
  cliente_id?: string
  created: string
  updated: string
}

export type PapelUsuarioRecord =
  | 'caixa'
  | 'motorista'
  | 'financeiro'
  | 'gestor'
  | 'master'
  | 'custom'

export interface UserRecord {
  id: string
  email: string
  username?: string
  name: string
  avatar?: string
  role: PapelUsuarioRecord
  perfil?: string
  loja?: string
  cliente_id?: string
  expand?: {
    loja?: Loja
    cliente_id?: Empresa
    perfil?: import('@/services/perfis').PerfilRecord
  }
  pin: string
  ativo: boolean
  verified: boolean
  created: string
  updated: string
}

export interface Malote {
  id: string
  codigo: string
  loja: string
  cliente_id?: string
  expand?: {
    loja?: Loja
  }
  descricao?: string
  situacao: 'disponivel' | 'em_uso' | 'inativo'
  created: string
  updated: string
}

export interface Fechamento {
  id: string
  data_movimento: string
  loja: string
  criado_por: string
  cliente_id?: string
  expand?: {
    loja?: Loja
    criado_por?: UserRecord
  }
  created: string
  updated: string
}

export type TipoVolume = 'envelope_banco' | 'malote_lacre'
export type SituacaoVolume =
  | 'na_loja'
  | 'cancelado'
  | 'com_motorista'
  | 'no_cofre'
  | 'com_gestor'
  | 'em_entrega'
  | 'divergencia'
  | 'com_financeiro'
  | 'aberto_pelo_gestor'
  | 'conferido'
  | 'conferido_com_diferenca'
  | 'extraviado'
export interface Volume {
  id: string
  collectionId?: string
  collectionName?: string
  fechamento: string
  tipo: TipoVolume
  numero_envelope?: string
  malote?: string
  lacre?: string
  valor: number
  valor_perda?: number
  documentos?: string
  foto: string
  observacao?: string
  situacao: SituacaoVolume
  responsavel_atual: string
  cancelado_motivo?: string
  cancelado_por?: string
  cancelado_em?: string
  divergencia_opcao?: 'nao_veio' | 'lacre_violado' | 'lacre_diferente' | 'danificado' | 'outro' | ''
  divergencia_motivo?: string
  entrega_atual?: string
  responsavel_anterior?: string
  criado_por: string
  cliente_id?: string
  created: string
  updated: string
  expand?: {
    fechamento?: Fechamento
    malote?: Malote
    responsavel_atual?: UserRecord
    cancelado_por?: UserRecord
    criado_por?: UserRecord
  }
}

/** Situações que um volume pode assumir durante o fluxo de entregas. */
export type SituacaoVolumeEntrega =
  | 'em_entrega'
  | 'com_motorista'
  | 'no_cofre'
  | 'com_financeiro'
  | 'com_gestor'
  | 'divergencia'
  | 'aberto_pelo_gestor'
  | 'conferido'
  | 'conferido_com_diferenca'
