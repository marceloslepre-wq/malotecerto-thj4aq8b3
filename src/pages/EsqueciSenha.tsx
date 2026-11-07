import React, { useState } from 'react'
import { Link } from 'react-router-dom'
import pb from '@/lib/pocketbase/client'
import { ShieldCheck, Mail, ArrowLeft, CheckCircle2, AlertCircle, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

export default function EsqueciSenha() {
  const [email, setEmail] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [isSuccess, setIsSuccess] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [emailError, setEmailError] = useState<string | null>(null)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMessage(null)
    setEmailError(null)

    if (!email.trim()) {
      setEmailError('Informe seu e-mail cadastrado.')
      return
    }

    if (!email.includes('@')) {
      setEmailError('Informe um e-mail válido.')
      return
    }

    setIsLoading(true)
    try {
      await pb.collection('users').requestPasswordReset(email.trim().toLowerCase())
      setIsSuccess(true)
    } catch {
      // Por segurança e padrão amigável, mostramos a mensagem de sucesso mesmo se o e-mail não existir
      setIsSuccess(true)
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
          <h1 className="text-2xl font-bold tracking-tight text-[#173A5F]">Recuperar Senha</h1>
          <p className="text-sm text-[#5B6675] mt-1">
            Enviaremos um link para criar uma nova senha
          </p>
        </div>

        <div className="bg-white py-8 px-6 sm:px-8 shadow-[0_8px_30px_rgb(23,58,95,0.08)] rounded-2xl border border-black/5">
          {isSuccess ? (
            <div className="text-center py-4 space-y-4">
              <div className="w-12 h-12 bg-emerald-100 rounded-full flex items-center justify-center mx-auto text-emerald-600">
                <CheckCircle2 className="w-7 h-7" />
              </div>
              <h2 className="text-lg font-bold text-[#1C2430]">E-mail enviado!</h2>
              <p className="text-sm text-[#5B6675] leading-relaxed">
                Se o e-mail <strong>{email}</strong> estiver cadastrado em nosso sistema, você
                receberá um link de recuperação em instantes. Verifique também sua caixa de spam.
              </p>
              <div className="pt-4">
                <Link to="/login">
                  <Button className="w-full h-12 rounded-xl bg-[#173A5F] hover:bg-[#0F2A44] text-white">
                    Voltar para o login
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
                  htmlFor="email"
                  className="text-sm font-semibold text-[#1C2430] mb-1.5 block"
                >
                  E-mail cadastrado
                </Label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                    <Mail className="h-5 w-5" />
                  </div>
                  <Input
                    id="email"
                    type="email"
                    placeholder="seuemail@exemplo.com"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value)
                      if (emailError) setEmailError(null)
                    }}
                    className="pl-11 h-[52px] rounded-xl text-base border-slate-300 focus-visible:ring-[#173A5F]"
                    disabled={isLoading}
                  />
                </div>
                {emailError && (
                  <p className="text-xs text-[#C0392B] mt-1 font-medium">{emailError}</p>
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
                      Enviando...
                    </>
                  ) : (
                    'Enviar link de recuperação'
                  )}
                </Button>
              </div>

              <div className="text-center pt-3">
                <Link
                  to="/login"
                  className="inline-flex items-center text-sm font-semibold text-[#173A5F] hover:underline gap-1.5"
                >
                  <ArrowLeft className="w-4 h-4" />
                  Voltar ao login
                </Link>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  )
}
