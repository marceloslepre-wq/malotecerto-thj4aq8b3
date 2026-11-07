import { Link } from 'react-router-dom'
import { ShieldAlert, ArrowLeft } from 'lucide-react'
import { Button } from '@/components/ui/button'

export default function NotFound() {
  return (
    <div className="min-h-screen bg-[#F4F2ED] flex flex-col items-center justify-center p-4 text-center">
      <div className="w-16 h-16 rounded-2xl bg-[#173A5F] text-white flex items-center justify-center mb-4 shadow-md">
        <ShieldAlert className="w-8 h-8 text-[#E4572E]" />
      </div>
      <h1 className="text-3xl font-bold text-[#173A5F] mb-1">Página Não Encontrada</h1>
      <p className="text-[#5B6675] text-sm max-w-sm mb-6">
        O endereço solicitado não existe ou você não possui permissão para acessá-lo.
      </p>
      <Link to="/inicio">
        <Button className="h-12 px-6 rounded-xl bg-[#173A5F] hover:bg-[#0F2A44] text-white font-semibold flex items-center gap-2">
          <ArrowLeft className="w-4 h-4" />
          Voltar ao Início
        </Button>
      </Link>
    </div>
  )
}
