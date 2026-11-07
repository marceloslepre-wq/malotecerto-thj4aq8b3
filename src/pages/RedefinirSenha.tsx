import React, { useState } from 'react'
import { useNavigate, useSearchParams, Link } from 'react-router-dom'
import pb from '@/lib/pocketbase/client'
import { ShieldCheck, Lock, CheckCircle2, AlertCircle, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { getErrorMessage } from '@/lib/pocketbase/errors'

export default function RedefinirSenha() {
  const [searchParams] = useSearchParams()
  const token = searchParams.get('token') || ''
  const navigate = useNavigate()

  const [password, setPassword] = useState('')
  const [passwordConfirm, setPasswordConfirm] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [isSuccess, setIsSuccess] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<{ password?: string; passwordConfirm?: string }>(
    {},
  )

  const validate = () => {
    const errors: { password?: string; passwordConfirm?: string } = {}
    if (!password || password.length < 8) {
      errors.password = 'A senha deve ter no mínimo 8 caracteres.'
    }
    if (password !== passwordConfirm) {
      errors.passwordConfirm = 'As senhas não coincidem.'
    }
    setFieldErrors(errors)
    return Object.keys(errors).length === 0
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMessage(null)

    if (!token) {
      setErrorMessage('Token de redefinição não encontrado ou expirado. Solicite outro link.')
      return
    }

    if (!validate()) {
      return
    }

    setIsLoading(true)
    try {
      await pb.collection('users').confirmPasswordReset(token, password, passwordConfirm)
      setIsSuccess(true)
      setTimeout(() => {
        navigate('/login')
      }, 3000)
    } catch (err) {
      setErrorMessage(
        getErrorMessage(err) || 'Token inválido ou expirado. Solicite uma nova recuperação.',
      )
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#F4F2ED] flex flex-col justify-center px-4 sm:px-6 py-12">
      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <div className="flex flex-col items-center text-center mb-6">
          <div className="w-16 h-16 rounded-2xl bg-[#173A5F] flex items-center justify-center text-white shadow-xl mb-3">
            <ShieldCheck className="w-9 h-9 text-[#E4572E]" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[#173A5F]">Nova Senha</h1>
          <p className="text-sm text-[#5B6675] mt-1">Defina uma nova senha para sua conta</p>
        </div>

        <div className="bg-white py-8 px-6 sm:px-8 shadow-[0_8px_30px_rgb(23,58,95,0.08)] rounded-2xl border border-black/5">
          {!token ? (
            <div className="text-center py-4 space-y-4">
              <div className="w-12 h-12 bg-red-100 rounded-full flex items-center justify-center mx-auto text-red-600">
                <AlertCircle className="w-7 h-7" />
              </div>
              <h2 className="text-lg font-bold text-[#1C2430]">Link inválido</h2>
              <p className="text-sm text-[#5B6675]">
                O link de redefinição não possui um token válido ou está incompleto.
              </p>
              <div className="pt-2">
                <Link to="/esqueci-senha">
                  <Button className="w-full h-12 rounded-xl bg-[#173A5F] text-white">
                    Solicitar novo link
                  </Button>
                </Link>
              </div>
            </div>
          ) : isSuccess ? (
            <div className="text-center py-4 space-y-4">
              <div className="w-12 h-12 bg-emerald-100 rounded-full flex items-center justify-center mx-auto text-emerald-600">
                <CheckCircle2 className="w-7 h-7" />
              </div>
              <h2 className="text-lg font-bold text-[#1C2430]">Senha atualizada!</h2>
              <p className="text-sm text-[#5B6675]">
                Sua senha foi redefinida com sucesso. Você será redirecionado para o login em
                instantes...
              </p>
              <div className="pt-4">
                <Link to="/login">
                  <Button className="w-full h-12 rounded-xl bg-[#173A5F] text-white">
                    Ir para o login agora
                  </Button>
                </Link>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5">
              {errorMessage && (
                <div className="p-4 rounded-xl bg-red-50 border border-red-200 flex items-start gap-3 text-red-700">
                  <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
                  <p className="text-sm font-medium">{errorMessage}</p>
                </div>
              )}

              <div>
                <Label
                  htmlFor="password"
                  className="text-sm font-semibold text-[#1C2430] mb-1.5 block"
                >
                  Nova senha (mínimo 8 caracteres)
                </Label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                    <Lock className="h-5 w-5" />
                  </div>
                  <Input
                    id="password"
                    type="password"
                    placeholder="Sua nova senha"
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

              <div>
                <Label
                  htmlFor="passwordConfirm"
                  className="text-sm font-semibold text-[#1C2430] mb-1.5 block"
                >
                  Confirmar nova senha
                </Label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                    <Lock className="h-5 w-5" />
                  </div>
                  <Input
                    id="passwordConfirm"
                    type="password"
                    placeholder="Repita a nova senha"
                    value={passwordConfirm}
                    onChange={(e) => {
                      setPasswordConfirm(e.target.value)
                      if (fieldErrors.passwordConfirm)
                        setFieldErrors((prev) => ({ ...prev, passwordConfirm: undefined }))
                    }}
                    className="pl-11 h-[52px] rounded-xl text-base border-slate-300 focus-visible:ring-[#173A5F]"
                    disabled={isLoading}
                  />
                </div>
                {fieldErrors.passwordConfirm && (
                  <p className="text-xs text-[#C0392B] mt-1 font-medium">
                    {fieldErrors.passwordConfirm}
                  </p>
                )}
              </div>

              <div className="pt-2">
                <Button
                  type="submit"
                  disabled={isLoading}
                  className="w-full h-14 rounded-[14px] bg-[#173A5F] hover:bg-[#0F2A44] text-white font-semibold text-base shadow-md press-pop"
                >
                  {isLoading ? (
                    <>
                      <Loader2 className="w-5 h-5 mr-2 animate-spin" />
                      Salvando...
                    </>
                  ) : (
                    'Redefinir senha'
                  )}
                </Button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  )
}
