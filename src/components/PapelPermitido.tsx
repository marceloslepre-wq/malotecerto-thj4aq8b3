import { Navigate, useNavigate } from 'react-router-dom'
import { ShieldAlert } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { Button } from '@/components/ui/button'
import { rotuloPapel } from '@/lib/formatters'

/**
 * Bloqueia a rota para papéis não autorizados.
 * Em vez de redirecionar em silêncio, mostra uma mensagem amigável
 * explicando que aquela tela não é para o papel do usuário logado.
 * `mensagemBloqueio` permite customizar o texto (ex.: o Gestor não
 * cadastra fechamento — isso é da Caixa).
 */
export default function PapelPermitido({
  papéis,
  mensagemBloqueio,
  children,
}: {
  papéis: string[]
  mensagemBloqueio?: string
  children: React.ReactNode
}) {
  const { user } = useAuth()
  const navigate = useNavigate()
  if (!user) return <Navigate to="/login" replace />

  if (!papéis.includes(user.role)) {
    const listaPapeis =
      papéis.length > 1
        ? `${papéis.slice(0, -1).map(rotuloPapel).join(', ')} ou ${rotuloPapel(papéis[papéis.length - 1])}`
        : rotuloPapel(papéis[0])
    return (
      <div className="max-w-md mx-auto py-10 px-4 text-center animate-fade-in">
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-8">
          <div className="w-14 h-14 rounded-full bg-amber-100 flex items-center justify-center mx-auto mb-4">
            <ShieldAlert className="w-7 h-7 text-amber-600" />
          </div>
          <h1 className="text-lg font-bold text-[#173A5F]">Acesso não permitido</h1>
          <p className="text-sm text-[#5B6675] mt-2">
            {mensagemBloqueio ||
              `Esta tela é usada pelo papel ${listaPapeis}. O seu acesso é de ${rotuloPapel(user.role)}.`}
          </p>
          <Button
            type="button"
            onClick={() => navigate('/inicio')}
            className="mt-6 w-full h-14 rounded-xl bg-[#173A5F] hover:bg-[#0F2A44] text-white font-semibold press-pop"
          >
            Voltar ao início
          </Button>
        </div>
      </div>
    )
  }

  return <>{children}</>
}
