import { createContext, useContext, useEffect, useState } from 'react'
import { useAuth } from '@/context/AuthContext'
import { buscarLogomarca } from '@/services/logomarca'

/**
 * Logomarca do programa (multi-tenant): vem do campo file `logomarca` da
 * coleção `empresa` do cliente logado. Anexada pelo Gestor em Configurações.
 * Quando vazia, `urlLogomarca` é null e as telas usam o fallback de texto
 * (no login, a logo padrão do programa).
 */

interface ContextoLogomarca {
  urlLogomarca: string | null
  /** Recarrega o registro da empresa (chamado após anexar/trocar a logo). */
  atualizar: () => void
}

const Contexto = createContext<ContextoLogomarca>({
  urlLogomarca: null,
  atualizar: () => {},
})

export function LogomarcaProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth()
  const [urlLogomarca, setUrlLogomarca] = useState<string | null>(null)
  const [versao, setVersao] = useState(0)

  const idEmpresa = user?.cliente_id || ''
  const temUsuario = Boolean(user?.id)

  useEffect(() => {
    if (!temUsuario || !idEmpresa) {
      setUrlLogomarca(null)
      return
    }

    let cancelado = false
    buscarLogomarca(idEmpresa)
      .then((dados) => {
        if (!cancelado) setUrlLogomarca(dados.urlLogomarca)
      })
      .catch(() => {
        if (!cancelado) setUrlLogomarca(null)
      })

    return () => {
      cancelado = true
    }
  }, [temUsuario, idEmpresa, versao])

  const atualizar = () => setVersao((v) => v + 1)

  return <Contexto.Provider value={{ urlLogomarca, atualizar }}>{children}</Contexto.Provider>
}

export function useLogomarca(): ContextoLogomarca {
  return useContext(Contexto)
}
