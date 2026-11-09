import { useAuth } from '@/context/AuthContext'
import { formatarMoeda } from '@/lib/formatters'
import type { Volume } from '@/types/database'

/**
 * Privacidade de conteúdo do volume: apenas Caixa e Gestor veem valor,
 * documentos e observações. Motorista e Financeiro não veem nada disso
 * (o servidor também esvazia esses campos nas respostas — defesa em dupla camada).
 */
export function podeVerConteudo(role?: string): boolean {
  return role === 'caixa' || role === 'gestor'
}

export function usePodeVerConteudo(): boolean {
  const { user } = useAuth()
  return podeVerConteudo(user?.role)
}

/** "Malote com lacre" / "Envelope do banco" — sem valor. */
export function rotuloTipoVolume(volume?: Pick<Volume, 'tipo'> | null): string {
  if (!volume?.tipo) return 'Volume'
  return volume.tipo === 'envelope_banco' ? 'Envelope do banco' : 'Malote com lacre'
}

/**
 * Moeda só para quem pode ver conteúdo; para os outros retorna '' (nada é
 * exibido no lugar — nem "R$ 0,00").
 */
export function moedaSe(ve: boolean, valor: number | string | null | undefined): string {
  return ve ? formatarMoeda(valor) : ''
}
