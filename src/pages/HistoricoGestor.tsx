import { useEffect, useMemo, useState } from 'react'
import {
  History,
  Loader2,
  Calendar,
  User as UserIcon,
  ShieldAlert,
  CheckCircle2,
  LogIn,
  Package,
  Truck,
  Lock,
  Filter,
  X,
  Search,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  listarHistorico,
  RegistroHistorico,
  ROTULOS_ACAO_HISTORICO,
  rotuloAcao,
} from '@/services/historico'
import { listarUsuarios } from '@/services/usuarios'
import { formatarDataHora } from '@/lib/formatters'
import type { UserRecord } from '@/types/database'

export default function HistoricoGestor() {
  const [registros, setRegistros] = useState<RegistroHistorico[]>([])
  const [usuarios, setUsuarios] = useState<UserRecord[]>([])
  const [carregando, setCarregando] = useState(true)

  // Filtros pedidos: ação, usuário, período, número do volume e logins ocultos por padrão
  const [mostrarLogins, setMostrarLogins] = useState(false)
  const [filtroAcao, setFiltroAcao] = useState<string>('todas')
  const [filtroUsuario, setFiltroUsuario] = useState<string>('todos')
  const [filtroVolume, setFiltroVolume] = useState<string>('')
  const [dataInicio, setDataInicio] = useState<string>('')
  const [dataFim, setDataFim] = useState<string>('')

  useEffect(() => {
    let ativo = true
    setCarregando(true)

    Promise.all([listarHistorico(500), listarUsuarios().catch(() => [] as UserRecord[])])
      .then(([itens, listaUsers]) => {
        if (!ativo) return
        setRegistros(itens)
        setUsuarios(listaUsers)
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

  // Limpar todos os filtros
  const limparFiltros = () => {
    setFiltroAcao('todas')
    setFiltroUsuario('todos')
    setFiltroVolume('')
    setDataInicio('')
    setDataFim('')
    setMostrarLogins(false)
  }

  const temFiltroAtivo =
    filtroAcao !== 'todas' ||
    filtroUsuario !== 'todos' ||
    filtroVolume.trim() !== '' ||
    dataInicio !== '' ||
    dataFim !== '' ||
    mostrarLogins

  // Registros filtrados em memória (garantindo resposta instantânea e combinada)
  const registrosFiltrados = useMemo(() => {
    return registros.filter((item) => {
      // 1. Ocultar logins por padrão (a menos que mostrarLogins esteja ativo)
      if (!mostrarLogins && item.acao === 'login') {
        return false
      }

      // 2. Filtro por tipo de ação
      if (filtroAcao !== 'todas' && item.acao !== filtroAcao) {
        return false
      }

      // 3. Filtro por usuário
      if (filtroUsuario !== 'todos' && item.usuario !== filtroUsuario) {
        return false
      }

      // 4. Filtro por número do volume (busca no campo volumes_ids, lacre ou detalhes)
      if (filtroVolume.trim()) {
        const termo = filtroVolume.trim().toLowerCase()
        const volIds = (item.volumes_ids || '').toLowerCase()
        const lacre = (item.lacre || '').toLowerCase()
        const malote = (item.expand?.malote?.codigo || '').toLowerCase()
        const detalhes = (item.detalhes || '').toLowerCase()

        const bateu =
          volIds.includes(termo) ||
          lacre.includes(termo) ||
          malote.includes(termo) ||
          detalhes.includes(termo)

        if (!bateu) return false
      }

      // 5. Filtro por período (data início e data fim)
      if (dataInicio) {
        const itemData = item.created.slice(0, 10)
        if (itemData < dataInicio) return false
      }
      if (dataFim) {
        const itemData = item.created.slice(0, 10)
        if (itemData > dataFim) return false
      }

      return true
    })
  }, [registros, mostrarLogins, filtroAcao, filtroUsuario, filtroVolume, dataInicio, dataFim])

  return (
    <div className="space-y-6 animate-fade-in pb-12">
      <div>
        <h1 className="text-2xl font-bold text-[#173A5F]">Histórico do sistema</h1>
        <p className="text-sm text-[#5B6675] mt-0.5">
          Auditoria completa e imutável de todas as ações: cadastros, movimentações, conferências e
          acessos.
        </p>
      </div>

      {/* PAINEL DE FILTROS */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#173A5F]">
            <Filter className="w-4 h-4 text-blue-600" />
            <span>Filtros do histórico</span>
            {temFiltroAtivo && (
              <Badge variant="secondary" className="text-[11px] bg-blue-50 text-blue-700">
                Ativos
              </Badge>
            )}
          </div>

          <div className="flex items-center gap-4">
            {/* Toggle de Logins Ocultos por padrão */}
            <div className="flex items-center space-x-2">
              <Switch
                id="mostrar-logins"
                checked={mostrarLogins}
                onCheckedChange={setMostrarLogins}
              />
              <Label
                htmlFor="mostrar-logins"
                className="text-xs text-[#1C2430] font-medium cursor-pointer"
              >
                Mostrar logins
              </Label>
            </div>

            {temFiltroAtivo && (
              <Button
                variant="ghost"
                size="sm"
                onClick={limparFiltros}
                className="text-xs text-slate-500 hover:text-red-600 h-8 px-2"
              >
                <X className="w-3.5 h-3.5 mr-1" /> Limpar filtros
              </Button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {/* Filtro por Tipo de Ação */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#5B6675]">Tipo de ação</label>
            <Select value={filtroAcao} onValueChange={setFiltroAcao}>
              <SelectTrigger className="w-full h-9 text-xs">
                <SelectValue placeholder="Todas as ações" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="todas">Todas as ações</SelectItem>
                {Object.entries(ROTULOS_ACAO_HISTORICO).map(([chave, rotulo]) => (
                  <SelectItem key={chave} value={chave}>
                    {rotulo}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Filtro por Usuário */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#5B6675]">Usuário</label>
            <Select value={filtroUsuario} onValueChange={setFiltroUsuario}>
              <SelectTrigger className="w-full h-9 text-xs">
                <SelectValue placeholder="Todos os usuários" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos os usuários</SelectItem>
                {usuarios.map((u) => (
                  <SelectItem key={u.id} value={u.id}>
                    {u.name || u.username || u.email} ({u.role})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Filtro por Volume / Malote / Lacre */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#5B6675]">Volume / Lacre / Malote</label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <Input
                type="text"
                placeholder="Ex.: ENV-01, M-01, 888888..."
                value={filtroVolume}
                onChange={(e) => setFiltroVolume(e.target.value)}
                className="h-9 text-xs pl-8"
              />
            </div>
          </div>

          {/* Filtro por Período */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#5B6675]">Período (de / até)</label>
            <div className="grid grid-cols-2 gap-1.5">
              <Input
                type="date"
                value={dataInicio}
                onChange={(e) => setDataInicio(e.target.value)}
                className="h-9 text-xs px-2"
                title="Data inicial"
              />
              <Input
                type="date"
                value={dataFim}
                onChange={(e) => setDataFim(e.target.value)}
                className="h-9 text-xs px-2"
                title="Data final"
              />
            </div>
          </div>
        </div>

        {/* Resumo de itens visíveis */}
        <div className="text-xs text-[#5B6675] flex items-center justify-between pt-1">
          <span>
            Exibindo <strong>{registrosFiltrados.length}</strong> de {registros.length} registros
            {!mostrarLogins && ' (logins ocultos)'}
          </span>
        </div>
      </div>

      {carregando ? (
        <div className="flex items-center justify-center py-12 text-[#5B6675]">
          <Loader2 className="w-5 h-5 animate-spin mr-2" /> Carregando histórico...
        </div>
      ) : registrosFiltrados.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 py-12 text-center text-sm text-[#5B6675]">
          Nenhum registro encontrado para os filtros selecionados.
        </div>
      ) : (
        <ul className="space-y-3">
          {registrosFiltrados.map((item) => {
            const ehErro =
              item.acao === 'lacre_errado' ||
              item.acao === 'lacre_invalido' ||
              item.acao === 'recusa_item' ||
              item.acao === 'recusa_volume' ||
              item.acao === 'recusa_entrega'
            const ehLogin = item.acao === 'login'
            const ehUsuario = item.acao === 'cadastro_usuario' || item.acao === 'alteracao_usuario'
            const ehMalote =
              item.acao === 'cadastro_malote' ||
              item.acao === 'alteracao_malote' ||
              item.acao === 'liberacao_malote'
            const ehDivergencia =
              item.acao === 'divergencia_resolvida' ||
              item.acao === 'divergencia_extravio' ||
              item.acao === 'conferido_com_diferenca'

            return (
              <li
                key={item.id}
                className={[
                  'rounded-2xl border bg-white p-4 shadow-sm transition-all',
                  ehErro || ehDivergencia
                    ? 'border-red-200 bg-red-50/20'
                    : 'border-slate-200 hover:border-slate-300',
                ].join(' ')}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className={[
                        'flex items-center justify-center w-8 h-8 rounded-lg text-sm shrink-0',
                        ehErro || ehDivergencia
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
                      {ehErro || ehDivergencia ? (
                        <ShieldAlert className="w-4 h-4" />
                      ) : ehLogin ? (
                        <LogIn className="w-4 h-4" />
                      ) : ehUsuario ? (
                        <UserIcon className="w-4 h-4" />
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
                      <UserIcon className="w-3 h-3 text-slate-400" />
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

                  {item.volumes_ids && (
                    <span className="flex items-center gap-1">
                      <Package className="w-3 h-3 text-slate-400" />
                      Volume: <span className="font-mono text-[10px]">{item.volumes_ids}</span>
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
