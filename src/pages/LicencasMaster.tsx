import { useState, useEffect, useCallback } from 'react'
import {
  Search,
  Loader2,
  Plus,
  CalendarClock,
  Building,
  RefreshCw,
  X,
  Users,
  Store,
  History,
  KeyRound,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import {
  listarLicencasClientes,
  buscarLicencaDetalhe,
  renovarLicenca,
  statusEfetivoLicenca,
  ROTULOS_STATUS_LICENCA,
} from '@/services/licencas'
import type { LicencaCliente, LicencaDetalhe, RenovacaoLicenca } from '@/services/licencas'
import { formatarData, formatarMoeda } from '@/lib/formatters'
import { getErrorMessage } from '@/lib/pocketbase/errors'
import { toast } from '@/hooks/use-toast'

type StatusFiltro = 'todos' | 'ativa' | 'trial' | 'expirada' | 'suspensa' | 'cancelada' | 'teste'

const COR_BADGE: Record<string, string> = {
  ativa: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  trial: 'bg-blue-100 text-blue-800 border-blue-200',
  expirada: 'bg-red-100 text-red-800 border-red-200',
  suspensa: 'bg-amber-100 text-amber-800 border-amber-200',
  cancelada: 'bg-slate-100 text-slate-600 border-slate-200',
  teste: 'bg-purple-100 text-purple-800 border-purple-200',
}

function BadgeStatus({ status }: { status: string }) {
  return (
    <span
      className={
        'inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ' +
        (COR_BADGE[status] || 'bg-slate-100 text-slate-600 border-slate-200')
      }
    >
      {ROTULOS_STATUS_LICENCA[status] || status}
    </span>
  )
}

/** Painel "Licenças de clientes" — acessível apenas ao perfil master. */
export default function LicencasMaster() {
  const [licencas, setLicencas] = useState<LicencaCliente[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [busca, setBusca] = useState('')
  const [filtroStatus, setFiltroStatus] = useState<StatusFiltro>('todos')
  const [renovandoId, setRenovandoId] = useState<string | null>(null)

  // Detalhe
  const [detalheAberto, setDetalheAberto] = useState(false)
  const [detalhe, setDetalhe] = useState<LicencaDetalhe | null>(null)
  const [carregandoDetalhe, setCarregandoDetalhe] = useState(false)

  const carregar = useCallback(async () => {
    try {
      const dados = await listarLicencasClientes()
      setLicencas(dados)
    } catch (err) {
      console.error(err)
      toast({
        title: 'Erro ao carregar licenças',
        description: getErrorMessage(err),
        variant: 'destructive',
      })
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    carregar()
  }, [carregar])

  const abrirDetalhe = async (id: string) => {
    setDetalheAberto(true)
    setCarregandoDetalhe(true)
    try {
      const d = await buscarLicencaDetalhe(id)
      setDetalhe(d)
    } catch (err) {
      console.error(err)
      toast({
        title: 'Erro ao carregar licença',
        description: getErrorMessage(err),
        variant: 'destructive',
      })
      setDetalheAberto(false)
    } finally {
      setCarregandoDetalhe(false)
    }
  }

  const mais30 = async (lic: LicencaCliente) => {
    setRenovandoId(lic.id)
    try {
      await renovarLicenca(lic.id, 30)
      toast({ title: 'Licença renovada', description: lic.numero + ' estendida em 30 dias.' })
      await carregar()
    } catch (err) {
      console.error(err)
      toast({
        title: 'Erro ao renovar',
        description: getErrorMessage(err),
        variant: 'destructive',
      })
    } finally {
      setRenovandoId(null)
    }
  }

  const termo = busca.trim().toLowerCase()
  const filtradas = licencas.filter((l) => {
    const st = statusEfetivoLicenca(l)
    if (filtroStatus !== 'todos' && st !== filtroStatus) return false
    if (!termo) return true
    return (
      l.empresa_nome.toLowerCase().includes(termo) ||
      (l.empresa_cnpj || '').toLowerCase().includes(termo) ||
      l.numero.toLowerCase().includes(termo)
    )
  })

  return (
    <div className="space-y-5 animate-fade-in">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#173A5F]">
          Licenças de clientes
        </h1>
        <p className="text-sm text-[#5B6675] mt-1">
          Planos, limites, status e expiração de cada empresa cliente.
        </p>
      </div>

      {/* Busca + filtro */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <Input
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar por cliente, CNPJ ou número (LIC-0001)..."
            className="pl-9"
          />
        </div>
        <Select value={filtroStatus} onValueChange={(v) => setFiltroStatus(v as StatusFiltro)}>
          <SelectTrigger className="sm:w-48">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Todos os status</SelectItem>
            <SelectItem value="ativa">Ativa</SelectItem>
            <SelectItem value="trial">Trial</SelectItem>
            <SelectItem value="expirada">Expirada</SelectItem>
            <SelectItem value="suspensa">Suspensa</SelectItem>
            <SelectItem value="cancelada">Cancelada</SelectItem>
            <SelectItem value="teste">Teste</SelectItem>
          </SelectContent>
        </Select>
        <Button variant="outline" onClick={carregar} title="Recarregar">
          <RefreshCw className="w-4 h-4" />
        </Button>
      </div>

      {/* Lista */}
      {isLoading ? (
        <div className="flex items-center justify-center py-16 text-[#5B6675]">
          <Loader2 className="w-6 h-6 animate-spin" />
        </div>
      ) : filtradas.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-sm text-[#5B6675]">
            Nenhuma licença encontrada
            {busca || filtroStatus !== 'todos' ? ' com esse filtro.' : '.'}
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-2.5">
          {filtradas.map((lic) => {
            const st = statusEfetivoLicenca(lic)
            const semExpiracao = !lic.data_expiracao
            return (
              <Card key={lic.id} className="hover:shadow-md transition-shadow">
                <CardContent className="p-4 flex flex-col gap-3">
                  <div className="flex items-start justify-between gap-3">
                    <button
                      onClick={() => abrirDetalhe(lic.id)}
                      className="text-left flex-1 min-w-0"
                    >
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-xs font-bold text-[#173A5F] bg-[#173A5F]/5 rounded px-1.5 py-0.5">
                          {lic.numero}
                        </span>
                        <BadgeStatus status={st} />
                        {lic.plano_exclusivo_master && (
                          <span className="text-[10px] font-semibold uppercase tracking-wide text-purple-700 bg-purple-100 rounded px-1.5 py-0.5">
                            exclusivo
                          </span>
                        )}
                      </div>
                      <p className="font-semibold text-[#1C2430] mt-1.5 truncate">
                        {lic.empresa_nome}
                      </p>
                      <p className="text-xs text-[#5B6675]">
                        {lic.empresa_cnpj || 'CNPJ não informado'}
                        {' • '}
                        {lic.plano_nome}
                        {' • '}
                        {formatarMoeda(lic.valor_mensal)}/mês
                      </p>
                      <p className="text-xs text-[#5B6675] mt-0.5">
                        {semExpiracao ? (
                          <span className="font-semibold text-emerald-700">Sem expiração</span>
                        ) : (
                          <>Expira em: {formatarData(lic.data_expiracao)}</>
                        )}
                      </p>
                    </button>
                    {!semExpiracao && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => mais30(lic)}
                        disabled={renovandoId === lic.id}
                        title="Estende a expiração em 30 dias"
                        className="shrink-0"
                      >
                        {renovandoId === lic.id ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <CalendarClock className="w-4 h-4" />
                        )}
                        +30d
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}

      {/* Dialog de detalhe */}
      <Dialog open={detalheAberto} onOpenChange={setDetalheAberto}>
        <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
          {carregandoDetalhe || !detalhe ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="w-6 h-6 animate-spin text-[#5B6675]" />
            </div>
          ) : (
            <div className="space-y-4">
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2 flex-wrap">
                  <span className="font-mono">{detalhe.numero}</span>
                  <BadgeStatus status={statusEfetivoLicenca(detalhe)} />
                </DialogTitle>
                <DialogDescription>
                  {detalhe.empresa_nome} • {detalhe.empresa_cnpj || 'CNPJ não informado'}
                </DialogDescription>
              </DialogHeader>

              <div className="grid grid-cols-2 gap-3 text-sm">
                <div>
                  <p className="text-[11px] uppercase font-semibold text-[#5B6675]">Plano</p>
                  <p className="font-semibold text-[#1C2430]">{detalhe.plano_nome}</p>
                </div>
                <div>
                  <p className="text-[11px] uppercase font-semibold text-[#5B6675]">Valor mensal</p>
                  <p className="font-semibold text-[#1C2430]">
                    {formatarMoeda(detalhe.valor_mensal)}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] uppercase font-semibold text-[#5B6675]">Expiração</p>
                  <p className="font-semibold text-[#1C2430]">
                    {detalhe.data_expiracao
                      ? formatarData(detalhe.data_expiracao)
                      : 'Sem expiração'}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] uppercase font-semibold text-[#5B6675]">Início</p>
                  <p className="font-semibold text-[#1C2430]">
                    {detalhe.data_inicio ? formatarData(detalhe.data_inicio) : '-'}
                  </p>
                </div>
              </div>

              {/* Uso atual x limite */}
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-black/10 p-3">
                  <div className="flex items-center gap-2 text-[#173A5F] mb-1">
                    <Users className="w-4 h-4" />
                    <span className="text-xs font-semibold">Usuários</span>
                  </div>
                  <p className="text-lg font-bold text-[#1C2430]">
                    {detalhe.uso_usuarios}
                    <span className="text-sm font-normal text-[#5B6675]">
                      {' / '}
                      {detalhe.limite_usuarios > 0 ? detalhe.limite_usuarios : '∞'}
                    </span>
                  </p>
                </div>
                <div className="rounded-xl border border-black/10 p-3">
                  <div className="flex items-center gap-2 text-[#173A5F] mb-1">
                    <Store className="w-4 h-4" />
                    <span className="text-xs font-semibold">Lojas ativas</span>
                  </div>
                  <p className="text-lg font-bold text-[#1C2430]">
                    {detalhe.uso_lojas}
                    <span className="text-sm font-normal text-[#5B6675]">
                      {' / '}
                      {detalhe.limite_lojas > 0 ? detalhe.limite_lojas : '∞'}
                    </span>
                  </p>
                </div>
              </div>

              {/* Histórico de renovações */}
              <div>
                <p className="text-[11px] uppercase font-semibold text-[#5B6675] mb-2 flex items-center gap-1.5">
                  <History className="w-3.5 h-3.5" />
                  Histórico de renovações
                </p>
                {(detalhe.historico_renovacoes || []).length === 0 ? (
                  <p className="text-xs text-[#5B6675]">Nenhuma renovação registrada.</p>
                ) : (
                  <div className="space-y-1.5">
                    {[...(detalhe.historico_renovacoes || [])].reverse().map((r, i) => (
                      <div
                        key={i}
                        className="rounded-lg border border-black/5 bg-[#F4F2ED] px-3 py-2 text-xs"
                      >
                        <span className="font-semibold text-[#173A5F]">+{r.dias}d</span>
                        {' • '}
                        {formatarData(r.quando)} por {r.por}
                        <div className="text-[#5B6675] mt-0.5">
                          {r.de ? formatarData(r.de) : '(sem expiração)'} → {formatarData(r.para)}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
