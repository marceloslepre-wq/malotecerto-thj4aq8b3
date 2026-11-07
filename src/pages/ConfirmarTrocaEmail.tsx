import { useState, useEffect } from 'react'
import { useSearchParams, Link } from 'react-router-dom'
import pb from '@/lib/pocketbase/client'
import { ShieldCheck, CheckCircle2, AlertCircle, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { getErrorMessage } from '@/lib/pocketbase/errors'

export default function ConfirmarTrocaEmail() {
  const [searchParams] = useSearchParams()
  const token = searchParams.get('token') || ''

  const [isLoading, setIsLoading] = useState(true)
  const [isSuccess, setIsSuccess] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  useEffect(() => {
    async function confirmChange() {
      if (!token) {
        setIsLoading(false)
        setErrorMessage('Token de confirmação não informado.')
        return
      }

      try {
        await pb.collection('users').confirmEmailChange(token, '')
        // Desconectar o usuário para exigir novo login com o novo e-mail
        pb.authStore.clear()
        setIsSuccess(true)
      } catch (err) {
        setErrorMessage(getErrorMessage(err) || 'Não foi possível confirmar a troca de e-mail.')
      } finally {
        setIsLoading(false)
      }
    }

    confirmChange()
  }, [token])

  return (
    <div className="min-h-screen bg-[#F4F2ED] flex flex-col justify-center px-4 sm:px-6 py-12">
      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <div className="flex flex-col items-center text-center mb-6">
          <div className="w-16 h-16 rounded-2xl bg-[#173A5F] flex items-center justify-center text-white shadow-xl mb-3">
            <ShieldCheck className="w-9 h-9 text-[#E4572E]" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[#173A5F]">
            Confirmação de Troca de E-mail
          </h1>
        </div>

        <div className="bg-white py-8 px-6 sm:px-8 shadow-[0_8px_30px_rgb(23,58,95,0.08)] rounded-2xl border border-black/5 text-center">
          {isLoading ? (
            <div className="py-6 space-y-3">
              <Loader2 className="w-8 h-8 animate-spin mx-auto text-[#173A5F]" />
              <p className="text-sm font-medium text-slate-600">Confirmando novo e-mail...</p>
            </div>
          ) : isSuccess ? (
            <div className="py-4 space-y-4">
              <div className="w-12 h-12 bg-emerald-100 rounded-full flex items-center justify-center mx-auto text-emerald-600">
                <CheckCircle2 className="w-7 h-7" />
              </div>
              <h2 className="text-lg font-bold text-[#1C2430]">E-mail atualizado!</h2>
              <p className="text-sm text-[#5B6675] leading-relaxed">
                Seu endereço de e-mail foi alterado com sucesso. Por segurança, sua sessão foi
                encerrada. Acesse sua conta com o novo e-mail.
              </p>
              <div className="pt-4">
                <Link to="/login">
                  <Button className="w-full h-12 rounded-xl bg-[#173A5F] text-white font-semibold">
                    Fazer Login Novamente
                  </Button>
                </Link>
              </div>
            </div>
          ) : (
            <div className="py-4 space-y-4">
              <div className="w-12 h-12 bg-red-100 rounded-full flex items-center justify-center mx-auto text-red-600">
                <AlertCircle className="w-7 h-7" />
              </div>
              <h2 className="text-lg font-bold text-[#1C2430]">Falha na confirmação</h2>
              <p className="text-sm text-[#5B6675] leading-relaxed">
                {errorMessage || 'O link de confirmação é inválido ou já expirou.'}
              </p>
              <div className="pt-4">
                <Link to="/login">
                  <Button className="w-full h-12 rounded-xl bg-[#173A5F] text-white">
                    Voltar ao Login
                  </Button>
                </Link>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
