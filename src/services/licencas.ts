import pb from '@/lib/pocketbase/client'

/** Licença como devolvida pelas rotas custom do master (backend). */
export interface LicencaCliente {
  id: string
  numero: string
  status: string
  empresa_id: string
  empresa_nome: string
  empresa_cnpj: string
  plano_id: string
  plano_nome: string
  plano_exclusivo_master: boolean
  valor_mensal: number
  limite_usuarios: number
  limite_lojas: number
  data_expiracao: string
  expirada_por_data: boolean
  uso_usuarios: number
  uso_lojas: number
  created: string
}

export interface RenovacaoLicenca {
  quando: string
  por: string
  dias: number
  de: string | null
  para: string
}

export interface LicencaDetalhe extends LicencaCliente {
  data_inicio: string
  historico_renovacoes: RenovacaoLicenca[]
}

/** Lista as licenças de todos os clientes (somente master). */
export async function listarLicencasClientes(): Promise<LicencaCliente[]> {
  const resposta = await pb.send<{ licencas: LicencaCliente[] }>('/backend/v1/master/licencas', {
    method: 'GET',
  })
  return resposta.licencas || []
}

/** Detalhe de uma licença (somente master). */
export async function buscarLicencaDetalhe(id: string): Promise<LicencaDetalhe> {
  const resposta = await pb.send<{ licenca: LicencaDetalhe }>('/backend/v1/master/licencas/' + id, {
    method: 'GET',
  })
  return resposta.licenca
}

/** Estende a expiração da licença em N dias (padrão 30) e registra no histórico. */
export async function renovarLicenca(
  id: string,
  dias = 30,
): Promise<{ ok: boolean; data_expiracao: string; status: string }> {
  return await pb.send('/backend/v1/master/licencas/' + id + '/renovar', {
    method: 'POST',
    body: { dias },
  })
}

/** Status efetivo de exibição: usa expirada_por_data quando a data já passou. */
export function statusEfetivoLicenca(
  l: Pick<LicencaCliente, 'status' | 'expirada_por_data'>,
): string {
  if (l.status === 'ativa' && l.expirada_por_data) return 'expirada'
  return l.status
}

export const ROTULOS_STATUS_LICENCA: Record<string, string> = {
  ativa: 'Ativa',
  trial: 'Trial',
  expirada: 'Expirada',
  suspensa: 'Suspensa',
  cancelada: 'Cancelada',
  teste: 'Teste',
}
