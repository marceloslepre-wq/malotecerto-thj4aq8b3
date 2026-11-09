import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Truck,
  Loader2,
  Calendar,
  User,
  ArrowRight,
  Package,
  CheckCircle2,
  Clock,
  XCircle,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { useAuth } from '@/context/AuthContext'
import { listarTodasAsEntregas, listarItensDaEntrega } from '@/services/entregas'
import { buscarNomesUsuarios } from '@/services/nomesUsuarios'
import { buscarConteudosDosVolumes } from '@/services/volumeConteudo'
import { formatarDataHora, formatarMoeda } from '@/lib/formatters'
import type { Entrega, EntregaVolume } from '@/types/entregas'

export default function EntregasGestor() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const isGestor = user?.role === 'gestor'
  const [entregas, setEntregas] = useState<Entrega[]>([])
  const [itensPorEntrega, setItensPorEntrega] = useState<Record<string, EntregaVolume[]>>({})
  const [nomesUsuarios, setNomesUsuarios] = useState<Record<string, string>>({})
  const [conteudosPorVolume, setConteudosPorVolume] = useState<Record<string, number>>({})
  const [carregando, setCarregando] = useState(true)

  useEffect(() => {
    let ativo = true
    setCarregando(true)

    listarTodasAsEntregas()
      .then(async (lista) => {
        if (!ativo) return
        setEntregas(lista)

        // Buscar nomes dos envolvidos
        const userIds: string[] = []
        for (const e of lista) {
          if (e.entregou_por) userIds.push(e.entregou_por)
          if (e.recebeu_por) userIds.push(e.recebeu_por)
        }
        if (userIds.length > 0) {
          const mapa = await buscarNomesUsuarios(userIds)
          if (ativo) setNomesUsuarios((prev) => ({ ...prev, ...mapa }))
        }

        // Buscar itens de cada entrega para somar total e quantidades
        const mapaItens: Record<string, EntregaVolume[]> = {}
        const todosVolumesIds: string[] = []

        for (const e of lista) {
          try {
            const itens = await listarItensDaEntrega(e.id)
            mapaItens[e.id] = itens
            for (const it of itens) {
              if (it.volume) todosVolumesIds.push(it.volume)
            }
          } catch {
            /* intentionally ignored */
          }
        }
        if (ativo) setItensPorEntrega(mapaItens)

        // Se for gestor, buscar valores reais de volume_conteudo
        if (isGestor && todosVolumesIds.length > 0) {
          try {
            const conteudosMap = await buscarConteudosDosVolumes(todosVolumesIds)
            const mapaValores: Record<string, number> = {}
            for (const [volId, c] of Object.entries(conteudosMap)) {
              if (c && typeof c.valor === 'number') {
                mapaValores[volId] = c.valor
              }
            }
            if (ativo) setConteudosPorVolume(mapaValores)
          } catch (e) {
            console.error('Erro ao buscar volume_conteudo para entregas do gestor:', e)
          }
        }
      })
      .catch((err) => {
        console.error('Erro ao listar entregas:', err)
      })
      .finally(() => {
        if (ativo) setCarregando(false)
      })

    return () => {
      ativo = false
    }
  }, [isGestor])

  return (
    <div className="space-y-6 animate-fade-in pb-12">
      <div>
        <h1 className="text-2xl font-bold text-[#173A5F]">Entregas</h1>
        <p className="text-sm text-[#5B6675] mt-0.5">
          Todas as transferências de custódia realizadas no sistema. Toque para ver o comprovante.
        </p>
      </div>

      {carregando ? (
        <div className="flex items-center justify-center py-12 text-[#5B6675]">
          <Loader2 className="w-5 h-5 animate-spin mr-2" /> Carregando entregas...
        </div>
      ) : entregas.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 py-12 text-center text-sm text-[#5B6675]">
          Nenhuma entrega registrada até o momento.
        </div>
      ) : (
        <ul className="space-y-3">
          {entregas.map((entrega) => {
            const itens = itensPorEntrega[entrega.id] || []
            const totalValor = itens.reduce((acc, item) => {
              if (!isGestor) return 0
              const volId = item.volume
              const doConteudo = volId ? conteudosPorVolume[volId] : undefined
              const valorFinal =
                typeof doConteudo === 'number'
                  ? doConteudo
                  : typeof item.expand?.volume?.valor === 'number'
                    ? item.expand.volume.valor
                    : 0
              return acc + valorFinal
            }, 0)
            const nomeEntregador =
              entrega.expand?.entregou_por?.name || nomesUsuarios[entrega.entregou_por] || '—'
            const nomeRecebedor =
              entrega.expand?.recebeu_por?.name || nomesUsuarios[entrega.recebeu_por] || '—'

            return (
              <li
                key={entrega.id}
                onClick={() => navigate(`/entregas/${entrega.id}`)}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm cursor-pointer hover:border-blue-400 hover:shadow-md transition-all"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="flex items-center justify-center w-8 h-8 rounded-lg bg-blue-50 text-blue-700 font-bold text-sm">
                      #{entrega.numero}
                    </span>
                    <div>
                      <h3 className="text-sm font-bold text-[#173A5F]">
                        Entrega nº {entrega.numero}
                      </h3>
                      <p className="text-xs text-[#5B6675] flex items-center gap-1">
                        <Calendar className="w-3 h-3" />
                        {formatarDataHora(entrega.enviado_em || entrega.created)}
                      </p>
                    </div>
                  </div>

                  <Badge className={cnBadgeSituacao(entrega.situacao)}>
                    {rotuloSituacao(entrega.situacao)}
                  </Badge>
                </div>

                {/* Quem entregou e quem recebeu */}
                <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                  <div className="flex items-center gap-1.5 text-[#5B6675]">
                    <User className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                    <span>Entregou:</span>
                    <strong className="text-[#173A5F] truncate">{nomeEntregador}</strong>
                  </div>
                  <div className="flex items-center gap-1.5 text-[#5B6675]">
                    <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>Recebeu:</span>
                    <strong className="text-[#173A5F] truncate">{nomeRecebedor}</strong>
                  </div>
                </div>

                {/* Volumes e Total */}
                <div className="mt-3 flex items-center justify-between text-xs pt-2 border-t border-slate-100">
                  <div className="flex items-center gap-1.5 text-[#5B6675]">
                    <Package className="w-3.5 h-3.5 text-slate-400" />
                    <span>
                      <strong>{itens.length}</strong> volume(s)
                    </span>
                  </div>
                  {isGestor ? (
                    <div className="text-sm font-bold text-[#173A5F]">
                      Total: {formatarMoeda(totalValor)}
                    </div>
                  ) : (
                    <div className="text-xs text-[#5B6675] italic">Valor restrito ao Gestor</div>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

function rotuloSituacao(situacao: string): string {
  switch (situacao) {
    case 'confirmada':
      return 'Confirmada'
    case 'aguardando':
      return 'Aguardando recebimento'
    case 'recusada':
      return 'Recusada'
    case 'cancelada':
      return 'Cancelada'
    default:
      return situacao
  }
}

function cnBadgeSituacao(situacao: string): string {
  switch (situacao) {
    case 'confirmada':
      return 'bg-emerald-100 text-emerald-800 hover:bg-emerald-100'
    case 'aguardando':
      return 'bg-amber-100 text-amber-800 hover:bg-amber-100'
    case 'recusada':
    case 'cancelada':
      return 'bg-red-100 text-red-800 hover:bg-red-100'
    default:
      return 'bg-slate-100 text-slate-800 hover:bg-slate-100'
  }
}
