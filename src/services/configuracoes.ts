import pb from '@/lib/pocketbase/client'

export interface ConfiguracoesPrazos {
  id?: string
  chave: string
  dias_na_loja: number
  dias_com_motorista: number
  dias_no_cofre: number
  created?: string
  updated?: string
}

export const PRAZOS_PADRAO: ConfiguracoesPrazos = {
  chave: 'prazos_alerta_parado',
  dias_na_loja: 2,
  dias_com_motorista: 1,
  dias_no_cofre: 7,
}

/**
 * Busca as configurações de prazos para alerta de volume parado.
 */
export async function buscarConfiguracoesPrazos(): Promise<ConfiguracoesPrazos> {
  try {
    const record = await pb
      .collection('configuracoes')
      .getFirstListItem<ConfiguracoesPrazos>("chave = 'prazos_alerta_parado'")
    return record
  } catch (_) {
    return PRAZOS_PADRAO
  }
}

/**
 * Salva ou atualiza as configurações de prazos para volume parado.
 */
export async function salvarConfiguracoesPrazos(
  prazos: Omit<ConfiguracoesPrazos, 'id' | 'chave' | 'created' | 'updated'>,
): Promise<ConfiguracoesPrazos> {
  // Validações
  if (
    !Number.isInteger(prazos.dias_na_loja) ||
    prazos.dias_na_loja < 1 ||
    !Number.isInteger(prazos.dias_com_motorista) ||
    prazos.dias_com_motorista < 1 ||
    !Number.isInteger(prazos.dias_no_cofre) ||
    prazos.dias_no_cofre < 1
  ) {
    throw new Error('Todos os prazos devem ser números inteiros maiores ou iguais a 1 dia.')
  }

  try {
    const existente = await pb
      .collection('configuracoes')
      .getFirstListItem<ConfiguracoesPrazos>("chave = 'prazos_alerta_parado'")

    const atualizado = await pb
      .collection('configuracoes')
      .update<ConfiguracoesPrazos>(existente.id!, {
        dias_na_loja: prazos.dias_na_loja,
        dias_com_motorista: prazos.dias_com_motorista,
        dias_no_cofre: prazos.dias_no_cofre,
      })
    return atualizado
  } catch (_) {
    // Se não existir, cria
    const criado = await pb.collection('configuracoes').create<ConfiguracoesPrazos>({
      chave: 'prazos_alerta_parado',
      dias_na_loja: prazos.dias_na_loja,
      dias_com_motorista: prazos.dias_com_motorista,
      dias_no_cofre: prazos.dias_no_cofre,
    })
    return criado
  }
}

/**
 * Dispara verificação imediata de volumes parados no backend (endpoint manual).
 */
export async function verificarVolumesParadosManual(): Promise<{
  ok: boolean
  alertasCriados: number
  prazos: { dias_na_loja: number; dias_com_motorista: number; dias_no_cofre: number }
}> {
  return await pb.send('/backend/v1/alertas/verificar-parados', {
    method: 'POST',
  })
}
