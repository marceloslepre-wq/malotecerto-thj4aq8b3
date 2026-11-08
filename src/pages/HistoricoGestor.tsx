import { useEffect, useState } from 'react'
import {
  History,
  Loader2,
  Calendar,
  User,
  ShieldAlert,
  CheckCircle2,
  LogIn,
  Package,
  Truck,
  Lock,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { listarHistorico, RegistroHistorico, rotuloAcao } from '@/services/historico'
import { formatarDataHora } from '@/lib/formatters'

export default function HistoricoGestor() {
  const [registros, setRegistros] = useState<RegistroHistorico[]>([])
  const [carregando, setCarregando] = useState(true)

  useEffect(() => {
    let ativo = true
    setCarregando(true)

    listarHistorico(150)
      .then((itens) => {
        if (ativo) setRegistros(itens)
      })
      .catch((err) => {
        console.error('Erro ao carregar histórico:', err)
      })
      .finally(() => {
        if (ativo) setCarregando(false)
      })

    return () => {
      ativo = false
    }
  }, [])

  return (
    <div className="space-y-6 animate-fade-in pb-12">
      <div>
        <h1 className="text-2xl font-bold text-[#173A5F]">Histórico do sistema</h1>
        <p className="text-sm text-[#5B6675] mt-0.5">
          Auditoria completa e imutável de todas as ações: cadastros, movimentações, conferências e
          acessos.
        </p>
      </div>

      {carregando ? (
        <div className="flex items-center justify-center py-12 text-[#5B6675]">
          <Loader2 className="w-5 h-5 animate-spin mr-2" /> Carregando histórico...
        </div>
      ) : registros.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 py-12 text-center text-sm text-[#5B6675]">
          Nenhum registro de histórico encontrado.
        </div>
      ) : (
        <ul className="space-y-3">
          {registros.map((item) => {
            const ehErro =
              item.acao === 'lacre_errado' ||
              item.acao === 'recusa_item' ||
              item.acao === 'recusa_entrega'
            const ehLogin = item.acao === 'login'
            const ehUsuario = item.acao === 'cadastro_usuario' || item.acao === 'alteracao_usuario'
            const ehMalote =
              item.acao === 'cadastro_malote' ||
              item.acao === 'alteracao_malote' ||
              item.acao === 'liberacao_malote'

            return (
              <li
                key={item.id}
                className={[
                  'rounded-2xl border bg-white p-4 shadow-sm transition-all',
                  ehErro ? 'border-red-200 bg-red-50/20' : 'border-slate-200',
                ].join(' ')}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className={[
                        'flex items-center justify-center w-8 h-8 rounded-lg text-sm shrink-0',
                        ehErro
                          ? 'bg-red-100 text-red-700'
                          : ehLogin
                            ? 'bg-purple-100 text-purple-700'
                            : ehUsuario
                              ? 'bg-amber-100 text-amber-700'
                              : ehMalote
                                ? 'bg-blue-100 text-blue-700'
                                : 'bg-emerald-100 text-emerald-700',
                      ].join(' ')}
                    >
                      {ehErro ? (
                        <ShieldAlert className="w-4 h-4" />
                      ) : ehLogin ? (
                        <LogIn className="w-4 h-4" />
                      ) : ehUsuario ? (
                        <User className="w-4 h-4" />
                      ) : ehMalote ? (
                        <Lock className="w-4 h-4" />
                      ) : (
                        <CheckCircle2 className="w-4 h-4" />
                      )}
                    </span>

                    <div>
                      <h3 className="text-sm font-bold text-[#173A5F]">{rotuloAcao(item.acao)}</h3>
                      <p className="text-xs text-[#5B6675] flex items-center gap-1">
                        <Calendar className="w-3 h-3" />
                        {formatarDataHora(item.created)}
                      </p>
                    </div>
                  </div>

                  {item.entrega_numero ? (
                    <Badge variant="outline" className="font-mono text-xs">
                      Entrega #{item.entrega_numero}
                    </Badge>
                  ) : null}
                </div>

                {item.detalhes && (
                  <p className="text-xs text-[#1C2430] mt-2.5 bg-slate-50 p-2.5 rounded-xl border border-slate-100 leading-relaxed">
                    {item.detalhes}
                  </p>
                )}

                <div className="mt-2.5 flex flex-wrap items-center gap-3 text-[11px] text-[#5B6675]">
                  {item.expand?.usuario?.name && (
                    <span className="flex items-center gap-1 font-medium text-[#173A5F]">
                      <User className="w-3 h-3 text-slate-400" />
                      {item.expand.usuario.name} ({item.expand.usuario.role})
                    </span>
                  )}

                  {item.lacre && (
                    <span className="flex items-center gap-1">
                      <Lock className="w-3 h-3 text-slate-400" />
                      Lacre: <strong className="font-mono">{item.lacre}</strong>
                    </span>
                  )}

                  {item.expand?.malote?.codigo && (
                    <span className="flex items-center gap-1">
                      <Package className="w-3 h-3 text-slate-400" />
                      Malote: <strong>{item.expand.malote.codigo}</strong>
                    </span>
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
