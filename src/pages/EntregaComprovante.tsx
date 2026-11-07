import { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { ArrowLeft, FileText, Loader2 } from 'lucide-react'
import pb from '@/lib/pocketbase/client'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { formatarDataHora, formatarMoeda, rotuloPapel } from '@/lib/formatters'
import { ROTULOS_SITUACAO_ENTREGA } from '@/types/entregas'
import { buscarEntrega, listarItensDaEntrega } from '@/services/entregas'
import type { Entrega } from '@/types/entregas'
import type { Volume } from '@/types/database'
import { getErrorMessage } from '@/lib/pocketbase/errors'

/** Versão simplificada do comprovante de entrega — leitura apenas. */
export default function EntregaComprovante() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [entrega, setEntrega] = useState<Entrega | null>(null)
  const [itens, setItens] = useState<
    { id: string; volume: string; expand?: { volume?: Volume } }[]
  >([])
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState('')

  useEffect(() => {
    if (!id) return
    let ativo = true
    Promise.all([buscarEntrega(id), listarItensDaEntrega(id)])
      .then(([e, lista]) => {
        if (!ativo) return
        setEntrega(e)
        setItens(lista)
      })
      .catch((err) => {
        if (ativo) setErro(getErrorMessage(err))
      })
      .finally(() => {
        if (ativo) setCarregando(false)
      })
    return () => {
      ativo = false
    }
  }, [id])

  const urlFoto = (v?: Volume) => {
    if (!v?.foto) return undefined
    return pb.files.getURL(v as unknown as Record<string, unknown>, v.foto as string, {
      thumb: '200x200',
    })
  }

  if (carregando) {
    return (
      <div className="flex items-center justify-center py-20 text-[#5B6675]">
        <Loader2 className="w-6 h-6 animate-spin mr-2" /> Carregando comprovante...
      </div>
    )
  }

  if (erro || !entrega) {
    return (
      <div className="space-y-4 animate-fade-in">
        <Button variant="outline" onClick={() => navigate(-1)} className="rounded-xl h-11">
          <ArrowLeft className="w-4 h-4 mr-2" /> Voltar
        </Button>
        <div className="bg-white rounded-2xl border border-red-200 p-6 text-sm text-red-700">
          {erro || 'Entrega não encontrada.'}
        </div>
      </div>
    )
  }

  const nomeEntregou = entrega.expand?.entregou_por?.name || '—'
  const nomeRecebeu = entrega.expand?.recebeu_por?.name || '—'

  return (
    <div className="space-y-5 animate-fade-in max-w-xl mx-auto">
      <div className="flex items-center gap-3">
        <Button variant="outline" onClick={() => navigate(-1)} className="rounded-xl h-11">
          <ArrowLeft className="w-4 h-4 mr-2" /> Voltar
        </Button>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="bg-[#173A5F] text-white p-5 flex items-start justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-wider text-amber-300 font-semibold">
              Comprovante de entrega
            </p>
            <h2 className="text-2xl font-bold mt-0.5">Entrega nº {entrega.numero}</h2>
          </div>
          <FileText className="w-8 h-8 opacity-80" />
        </div>

        <div className="p-5 space-y-4 text-sm">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <p className="text-xs text-[#5B6675]">Situação</p>
              <Badge variant="secondary" className="mt-0.5">
                {ROTULOS_SITUACAO_ENTREGA[entrega.situacao] || entrega.situacao}
              </Badge>
            </div>
            <div>
              <p className="text-xs text-[#5B6675]">Enviada em</p>
              <p className="font-semibold text-[#1C2430]">{formatarDataHora(entrega.enviado_em)}</p>
            </div>
            <div>
              <p className="text-xs text-[#5B6675]">Entregou</p>
              <p className="font-semibold text-[#1C2430]">{nomeEntregou}</p>
            </div>
            <div>
              <p className="text-xs text-[#5B6675]">Destino</p>
              <p className="font-semibold text-[#1C2430]">
                {nomeRecebeu} ({rotuloPapel(entrega.papel_destino)})
              </p>
            </div>
            {entrega.confirmado_em && (
              <div className="col-span-2">
                <p className="text-xs text-[#5B6675]">Confirmada em</p>
                <p className="font-semibold text-[#1C2430]">
                  {formatarDataHora(entrega.confirmado_em)}
                </p>
              </div>
            )}
          </div>

          <div className="border-t border-slate-100 pt-4">
            <p className="text-xs text-[#5B6675] mb-2">Volumes desta entrega</p>
            <ul className="space-y-2">
              {itens.map((item) => {
                const v = item.expand?.volume
                const foto = urlFoto(v)
                return (
                  <li
                    key={item.id}
                    className="flex items-center gap-3 rounded-xl border border-slate-200 p-3"
                  >
                    {foto ? (
                      <img
                        src={foto}
                        alt="Foto do volume"
                        className="w-12 h-12 rounded-lg object-cover border border-slate-200"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-lg bg-slate-100 flex items-center justify-center text-slate-400">
                        <FileText className="w-5 h-5" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="font-semibold text-[#1C2430] truncate">
                        {v?.numero_envelope || 'Volume'}
                      </p>
                      <p className="text-xs text-[#5B6675]">
                        {v?.valor != null ? formatarMoeda(Number(v.valor)) : ''}
                      </p>
                    </div>
                  </li>
                )
              })}
              {itens.length === 0 && <li className="text-[#5B6675]">Nenhum volume listado.</li>}
            </ul>
          </div>
        </div>
      </div>
    </div>
  )
}
