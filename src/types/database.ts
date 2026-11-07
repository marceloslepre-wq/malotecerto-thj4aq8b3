export interface Loja {
  id: string
  nome: string
  ativo: boolean
  created: string
  updated: string
}

export interface UserRecord {
  id: string
  email: string
  username?: string
  name: string
  avatar?: string
  role: 'caixa' | 'motorista' | 'financeiro' | 'dono'
  loja?: string
  expand?: {
    loja?: Loja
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
  expand?: {
    loja?: Loja
  }
  descricao?: string
  situacao: 'disponivel' | 'em_uso' | 'inativo'
  created: string
  updated: string
}
