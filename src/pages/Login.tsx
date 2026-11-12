import React, { useState } from 'react'
import { useNavigate, Link, useSearchParams } from 'react-router-dom'
import { useAuth } from '@/context/AuthContext'
import { ShieldCheck, Lock, User, AlertCircle, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { BotaoInstalarApp } from '@/components/InstalarApp'

const MENSAGENS = {
  sessaoExpirada: 'Sua sessão expirou. Entre novamente para continuar.',
  dadosAlterados:
    'Seus dados de acesso foram alterados. Entre novamente com o novo e-mail/usuário e senha.',
}

export default function Login() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()

  const [identity, setIdentity] = useState('')
  const [password, setPassword] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<{ identity?: string; password?: string }>({})
  const [errorMessage, setErrorMessage] = useState<string | null>(() => {
    if (searchParams.get('sessao') === 'expirada') return MENSAGENS.sessaoExpirada
    if (searchParams.get('dados') === 'alterados') return MENSAGENS.dadosAlterados
    return null
  })

  const validate = () => {
    const errors: { identity?: string; password?: string } = {}
    if (!identity.trim()) {
      errors.identity = 'Informe seu e-mail ou usuário.'
    }
    if (!password) {
      errors.password = 'Senha obrigatória.'
    }
    setFieldErrors(errors)
    return Object.keys(errors).length === 0
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMessage(null)

    if (!validate()) {
      return
    }

    setIsLoading(true)
    try {
      const loggedUser = await login(identity.trim(), password)
      if (loggedUser?.role === 'master') {
        navigate('/master')
      } else {
        navigate('/inicio')
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Falha ao autenticar.'
      setErrorMessage(msg)
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#F4F2ED] flex flex-col justify-center px-4 sm:px-6 py-12">
      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        {/* Identidade visual de transporte seguro */}
        <div className="flex flex-col items-center text-center mb-6">
          <div className="w-16 h-16 rounded-2xl bg-[#173A5F] flex items-center justify-center text-white shadow-xl mb-3">
            <ShieldCheck className="w-9 h-9 text-[#E4572E]" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[#173A5F]">
            Controle de Envelopes
          </h1>
          <p className="text-sm text-[#5B6675] mt-1">
            Custódia e rastreamento de malotes e envelopes
          </p>
        </div>

        {/* Card do formulário */}
        <div className="bg-white py-8 px-6 sm:px-8 shadow-[0_8px_30px_rgb(23,58,95,0.08)] rounded-2xl border border-black/5">
          {errorMessage && (
            <div className="mb-6 p-4 rounded-xl bg-red-50 border border-red-200 flex items-start gap-3 text-red-700 animate-fade-in">
              <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5 text-red-600" />
              <div className="text-sm font-medium leading-relaxed">{errorMessage}</div>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            {/* Campo Login */}
            <div>
              <Label
                htmlFor="identity"
                className="text-sm font-semibold text-[#1C2430] mb-1.5 block"
              >
                E-mail ou usuário
              </Label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                  <User className="h-5 w-5" />
                </div>
                <Input
                  id="identity"
                  type="text"
                  autoComplete="username"
                  placeholder="ex.: gestor@controle.com ou gestor"
                  value={identity}
                  onChange={(e) => {
                    setIdentity(e.target.value)
                    if (fieldErrors.identity)
                      setFieldErrors((prev) => ({ ...prev, identity: undefined }))
                  }}
                  className="pl-11 h-[52px] rounded-xl text-base border-slate-300 focus-visible:ring-[#173A5F]"
                  disabled={isLoading}
                />
              </div>
              {fieldErrors.identity && (
                <p className="text-xs text-[#C0392B] mt-1 font-medium">{fieldErrors.identity}</p>
              )}
            </div>

            {/* Campo Senha */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <Label htmlFor="password" className="text-sm font-semibold text-[#1C2430]">
                  Senha
                </Label>
                <Link
                  to="/esqueci-senha"
                  className="text-xs font-semibold text-[#173A5F] hover:underline"
                >
                  Esqueci minha senha
                </Link>
              </div>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                  <Lock className="h-5 w-5" />
                </div>
                <Input
                  id="password"
                  type="password"
                  autoComplete="current-password"
                  placeholder="Sua senha de acesso"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value)
                    if (fieldErrors.password)
                      setFieldErrors((prev) => ({ ...prev, password: undefined }))
                  }}
                  className="pl-11 h-[52px] rounded-xl text-base border-slate-300 focus-visible:ring-[#173A5F]"
                  disabled={isLoading}
                />
              </div>
              {fieldErrors.password && (
                <p className="text-xs text-[#C0392B] mt-1 font-medium">{fieldErrors.password}</p>
              )}
            </div>

            {/* Botão Entrar (56px) */}
            <div className="pt-2">
              <Button
                type="submit"
                disabled={isLoading}
                className="w-full h-14 rounded-[14px] bg-[#173A5F] hover:bg-[#0F2A44] text-white font-semibold text-base shadow-md press-pop"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="w-5 h-5 mr-2 animate-spin" />
                    Entrando...
                  </>
                ) : (
                  'Entrar'
                )}
              </Button>
            </div>
          </form>

          {/* Instalar como aplicativo (PWA) */}
          <div className="mt-4">
            <BotaoInstalarApp variante="destaque" />
          </div>

          {/* Aviso informativo */}
          <div className="mt-6 pt-5 border-t border-slate-100 text-center">
            <p className="text-xs text-[#5B6675]">
              Acesso restrito a funcionários autorizados. O cadastro é realizado pelo Gestor.
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
