import { useState, useEffect } from 'react'
import { useSearchParams, Link } from 'react-router-dom'
import pb from '@/lib/pocketbase/client'
import { ShieldCheck, CheckCircle2, AlertCircle, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { getErrorMessage } from '@/lib/pocketbase/errors'

export default function VerificarEmail() {
  const [searchParams] = useSearchParams()
  const token = searchParams.get('token') || ''

  const [isLoading, setIsLoading] = useState(true)
  const [isSuccess, setIsSuccess] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  useEffect(() => {
    async function verify() {
      if (!token) {
        setIsLoading(false)
        setErrorMessage('Token de verificação não informado.')
        return
      }

      try {
        await pb.collection('users').confirmVerification(token)
        setIsSuccess(true)
      } catch (err) {
        setErrorMessage(
          getErrorMessage(err) || 'Não foi possível confirmar o e-mail. O link pode ter expirado.',
        )
      } finally {
        setIsLoading(false)
      }
    }

    verify()
  }, [token])

  return (
    <div className="min-h-screen bg-[#F4F2ED] flex flex-col justify-center px-4 sm:px-6 py-12">
      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <div className="flex flex-col items-center text-center mb-6">
          <div className="w-16 h-16 rounded-2xl bg-[#173A5F] flex items-center justify-center text-white shadow-xl mb-3">
            <ShieldCheck className="w-9 h-9 text-[#E4572E]" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[#173A5F]">
            Verificação de E-mail
          </h1>
        </div>

        <div className="bg-white py-8 px-6 sm:px-8 shadow-[0_8px_30px_rgb(23,58,95,0.08)] rounded-2xl border border-black/5 text-center">
          {isLoading ? (
            <div className="py-6 space-y-3">
              <Loader2 className="w-8 h-8 animate-spin mx-auto text-[#173A5F]" />
              <p className="text-sm font-medium text-slate-600">Verificando sua conta...</p>
            </div>
          ) : isSuccess ? (
            <div className="py-4 space-y-4">
              <div className="w-12 h-12 bg-emerald-100 rounded-full flex items-center justify-center mx-auto text-emerald-600">
                <CheckCircle2 className="w-7 h-7" />
              </div>
              <h2 className="text-lg font-bold text-[#1C2430]">E-mail verificado!</h2>
              <p className="text-sm text-[#5B6675]">
                Sua conta foi verificada com sucesso. Você já pode acessar o sistema normalmente.
              </p>
              <div className="pt-4">
                <Link to="/login">
                  <Button className="w-full h-12 rounded-xl bg-[#173A5F] text-white font-semibold">
                    Ir para o Login
                  </Button>
                </Link>
              </div>
            </div>
          ) : (
            <div className="py-4 space-y-4">
              <div className="w-12 h-12 bg-red-100 rounded-full flex items-center justify-center mx-auto text-red-600">
                <AlertCircle className="w-7 h-7" />
              </div>
              <h2 className="text-lg font-bold text-[#1C2430]">Falha na verificação</h2>
              <p className="text-sm text-[#5B6675] leading-relaxed">
                {errorMessage || 'O link de verificação é inválido ou já expirou.'}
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
