import pb from '@/lib/pocketbase/client'

// Cache em memória para evitar chamadas redundantes durante a sessão
const cacheNomes = new Map<string, string>()

/**
 * Busca nomes de exibição seguros para uma lista de IDs de usuários.
 * Retorna um Record<string, string> mapeando id -> nome.
 */
export async function buscarNomesUsuarios(ids: string[]): Promise<Record<string, string>> {
  const idsLimpos = Array.from(new Set(ids.map((id) => id.trim()).filter((id) => id.length > 0)))
  if (idsLimpos.length === 0) return {}

  const resultado: Record<string, string> = {}
  const faltantes: string[] = []

  for (const id of idsLimpos) {
    if (cacheNomes.has(id)) {
      resultado[id] = cacheNomes.get(id)!
    } else {
      faltantes.push(id)
    }
  }

  if (faltantes.length > 0) {
    try {
      const resp = await pb.send<{ ok: boolean; nomes: Record<string, string> }>(
        '/backend/v1/usuarios-nomes',
        {
          method: 'POST',
          body: JSON.stringify({ ids: faltantes }),
        },
      )
      if (resp?.nomes) {
        for (const [id, nome] of Object.entries(resp.nomes)) {
          cacheNomes.set(id, nome)
          resultado[id] = nome
        }
      }
    } catch (err) {
      console.error('Erro ao buscar nomes de usuários:', err)
    }
  }

  return resultado
}
