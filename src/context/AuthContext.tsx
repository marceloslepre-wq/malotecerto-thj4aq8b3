import React, { createContext, useContext, useEffect, useState, useCallback } from 'react'
import pb from '@/lib/pocketbase/client'
import type { UserRecord } from '@/types/database'
import { getErrorMessage } from '@/lib/pocketbase/errors'

interface AuthContextType {
  user: UserRecord | null
  token: string | null
  isLoading: boolean
  isAuthenticated: boolean
  login: (identity: string, password: string) => Promise<UserRecord | null>
  logout: () => void
  refreshUser: () => Promise<void>
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserRecord | null>(
    pb.authStore.record as unknown as UserRecord | null,
  )
  const [token, setToken] = useState<string | null>(pb.authStore.token || null)
  const [isLoading, setIsLoading] = useState(true)

  const refreshUser = useCallback(async () => {
    try {
      if (pb.authStore.isValid && pb.authStore.record) {
        const authData = await pb.collection('users').authRefresh<UserRecord>({
          expand: 'loja,perfil',
        })
        setUser(authData.record as unknown as UserRecord)
        setToken(authData.token)
      } else {
        // Token expirado/ausente: limpa o authStore para o app não continuar
        // enviando um token morto — o PocketBase responderia 200 com lista
        // VAZIA em vez de 401, e telas ficariam em branco ("Nenhum usuário
        // encontrado") sem nenhum erro visível.
        pb.authStore.clear()
        setUser(null)
        setToken(null)
      }
    } catch {
      pb.authStore.clear()
      setUser(null)
      setToken(null)
    } finally {
      setIsLoading(false)
    }
  }, [])

  // Revalida a sessão quando a janela volta ao foco (app PWA fica aberto
  // por dias; o token pode ter sido invalidado no servidor nesse tempo)
  const revalidarSessao = useCallback(() => {
    if (pb.authStore.isValid) refreshUser()
  }, [refreshUser])

  useEffect(() => {
    // Escuta mudanças no authStore
    const unsubscribe = pb.authStore.onChange((newToken, record) => {
      setToken(newToken)
      setUser(record as unknown as UserRecord | null)
    })

    if (pb.authStore.isValid) {
      refreshUser()
    } else {
      setIsLoading(false)
    }

    // Revalida a sessão a cada 10 min: o authStore "isValid" só olha a data de
    // expiração gravada, não sabe que o token foi invalidado no servidor
    // (troca de tokenKey em deploy). Sem isso, telas recebem 200 com lista
    // vazia em vez de erro e ficam em branco.
    const intervalo = setInterval(revalidarSessao, 10 * 60 * 1000)
    window.addEventListener('focus', revalidarSessao)

    return () => {
      unsubscribe()
      clearInterval(intervalo)
      window.removeEventListener('focus', revalidarSessao)
    }
  }, [refreshUser, revalidarSessao])

  const login = async (identity: string, password: string) => {
    try {
      const cleanIdentity = identity.trim()
      // Se não contiver @, pode ser que o usuário foi cadastrado com username ou e-mail interno
      // pb.collection('users').authWithPassword aceita tanto username quanto email do auth collection!
      const authData = await pb
        .collection('users')
        .authWithPassword<UserRecord>(cleanIdentity, password, { expand: 'loja,perfil' })

      // Checar ativo também do lado do cliente caso hook falhe
      if (authData.record && authData.record.ativo === false) {
        pb.authStore.clear()
        throw new Error('Usuário inativo. Fale com o Gestor.')
      }

      const u = authData.record as unknown as UserRecord
      setUser(u)
      setToken(authData.token)
      return u
    } catch (err: unknown) {
      const msg = getErrorMessage(err)
      throw new Error(msg || 'Falha ao autenticar.')
    }
  }

  const logout = () => {
    pb.authStore.clear()
    setUser(null)
    setToken(null)
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isLoading,
        isAuthenticated: !!token && !!user,
        login,
        logout,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth deve ser usado dentro de um AuthProvider')
  }
  return context
}
