import { useNavigate } from 'react-router-dom'
import { PackageCheck, Construction } from 'lucide-react'
import { Button } from '@/components/ui/button'

/**
 * Placeholder da tela "Receber volumes" — a confirmação pelo recebedor
 * (com PIN, recusa com motivo e conferência de lacre) será implementada
 * na próxima rodada. Os hooks do backend já estão prontos para ela.
 */
export default function ReceberVolumes() {
  const navigate = useNavigate()

  return (
    <div className="space-y-5 animate-fade-in">
      <div>
        <h1 className="text-2xl font-bold text-[#173A5F]">Receber volumes</h1>
        <p className="text-sm text-[#5B6675] mt-0.5">Confirmação de entregas enviadas para você.</p>
      </div>

      <div className="bg-white rounded-2xl p-6 sm:p-8 border border-slate-200 shadow-sm text-center max-w-xl mx-auto space-y-4">
        <div className="w-16 h-16 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto">
          <Construction className="w-8 h-8" />
        </div>
        <div className="space-y-2">
          <h3 className="text-xl font-bold text-[#173A5F]">Tela em preparação</h3>
          <p className="text-sm text-[#5B6675] leading-relaxed">
            A confirmação de recebimento (com seu PIN, opção de recusar com motivo e conferência do
            número do lacre) está sendo preparada e chega nos próximos passos do sistema. Enquanto
            isso, quem entregou acompanha a entrega como <strong>Aguardando confirmação</strong> e
            pode cancelá-la se precisar.
          </p>
        </div>
        <div className="pt-2">
          <Button
            onClick={() => navigate('/inicio')}
            className="h-14 px-6 rounded-xl bg-[#173A5F] hover:bg-[#0F2A44] text-white font-semibold shadow-md press-pop"
          >
            <PackageCheck className="w-5 h-5 mr-2" />
            Voltar ao início
          </Button>
        </div>
      </div>
    </div>
  )
}
