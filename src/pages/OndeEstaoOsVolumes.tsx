import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Package,
  Search,
  Filter,
  AlertTriangle,
  Loader2,
  Clock,
  Landmark,
  User,
  ChevronRight,
  ShieldAlert,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useAuth } from '@/context/AuthContext'
import { IdentificacaoVolume } from '@/components/IdentificacaoVolume'
import { VolumeDetalhesModal } from '@/components/VolumeDetalhesModal'
import { ConferirEnvelopeModal } from '@/components/ConferirEnvelopeModal'
import { ResolverDivergenciaModal } from '@/components/ResolverDivergenciaModal'
import { urlFotoVolume } from '@/pages/MeusVolumes'
import { listarTodosOsVolumes } from '@/services/volumes'
import { buscarNomesUsuarios } from '@/services/nomesUsuarios'
import { listarUsuarios } from '@/services/usuarios'
import { buscarConteudosDosVolumes } from '@/services/volumeConteudo'
import {
  buscarConferenciasDosVolumes,
  VolumeConferenciaRegistro,
} from '@/services/conferenciaVolume'
import {
  formatarData,
  formatarDataHora,
  formatarMoeda,
  rotuloSituacaoVolume,
} from '@/lib/formatters'
import type { Volume, UserRecord } from '@/types/database'
import { usePodeVerConteudo, moedaSe } from '@/lib/privacidade'

export default function OndeEstaoOsVolumes() {
  const { user } = useAuth()
  const veConteudo = usePodeVerConteudo()
  const [volumes, setVolumes] = useState<Volume[]>([])
  const [usuarios, setUsuarios] = useState<UserRecord[]>([])
  const [nomesUsuarios, setNomesUsuarios] = useState<Record<string, string>>({})
  const [carregando, setCarregando] = useState(true)

  // Filtros e busca
  const [busca, setBusca] = useState('')
  const [filtroTipo, setFiltroTipo] = useState<string>('todos')
  const [filtroSituacao, setFiltroSituacao] = useState<string>('todos')
  const [filtroData, setFiltroData] = useState<string>('')
  const [filtroResponsavel, setFiltroResponsavel] = useState<string>('todos')

  // Modal de detalhe
  const [volumeSelecionado, setVolumeSelecionado] = useState<Volume | null>(null)
  const [modalAberto, setModalAberto] = useState(false)

  // Modal de conferência do Gestor
  const [volumeParaConferir, setVolumeParaConferir] = useState<Volume | null>(null)
  const [modalConferirAberto, setModalConferirAberto] = useState(false)
  // Modal de resolução de divergência do Gestor
  const [volumeParaDivergencia, setVolumeParaDivergencia] = useState<Volume | null>(null)
  const [modalDivergenciaAberto, setModalDivergenciaAberto] = useState(false)
  // Valor real por volume, lido de volume_conteudo (só Carrega/Gestor consegue ler)
  const [conteudos, setConteudos] = useState<Record<string, number>>({})
  // Conferências dos volumes para exibir quando encerrado
  const [conferencias, setConferencias] = useState<Record<string, VolumeConferenciaRegistro>>({})

  const carregarDados = useCallback(async () => {
    setCarregando(true)
    try {
      const [listaVols, listaUsers] = await Promise.all([listarTodosOsVolumes(), listarUsuarios()])

      const ids: string[] = []
      for (const v of listaVols) {
        if (v.responsavel_atual) ids.push(v.responsavel_atual)
        if (v.criado_por) ids.push(v.criado_por)
      }
      if (ids.length > 0) {
        const mapa = await buscarNomesUsuarios(ids)
        setNomesUsuarios((prev) => ({ ...prev, ...mapa }))
      }

      setVolumes(listaVols)
      setUsuarios(listaUsers)

      // Buscar conferências dos volumes encerrados
      const volsEncerrados = listaVols.filter(
        (v) =>
          v.situacao === 'conferido' ||
          v.situacao === 'conferido_com_diferenca' ||
          v.situacao === 'aberto_pelo_gestor' ||
          (v.situacao as string) === 'extraviado',
      )
      if (volsEncerrados.length > 0) {
        const mapaConfs = await buscarConferenciasDosVolumes(volsEncerrados.map((v) => v.id))
        setConferencias(mapaConfs)
      } else {
        setConferencias({})
      }

      // Valor real vem de volume_conteudo; para motorista/financeiro a leitura falha e devolve vazio
      if (veConteudo && listaVols.length > 0) {
        const mapa = await buscarConteudosDosVolumes(listaVols.map((v) => v.id))
        setConteudos(Object.fromEntries(Object.entries(mapa).map(([id, c]) => [id, c.valor || 0])))
      } else {
        setConteudos({})
      }
    } catch (err) {
      console.error('Erro ao carregar volumes:', err)
    } finally {
      setCarregando(false)
    }
  }, [veConteudo])

  useEffect(() => {
    carregarDados()
  }, [carregarDados])

  // Contadores por situação para os cards do topo
  const contadores = useMemo(() => {
    const naLoja = volumes.filter((v) => v.situacao === 'na_loja')
    const comMotorista = volumes.filter((v) => v.situacao === 'com_motorista')
    const noCofre = volumes.filter(
      (v) => v.situacao === 'no_cofre' || v.situacao === 'com_financeiro',
    )
    const comGestor = volumes.filter((v) => v.situacao === 'com_gestor')
    const conferidos = volumes.filter(
      (v) => v.situacao === 'conferido' || v.situacao === 'aberto_pelo_gestor',
    )
    const comDiferenca = volumes.filter((v) => v.situacao === 'conferido_com_diferenca')
    const divergencia = volumes.filter((v) => v.situacao === 'divergencia')

    const soma = (lista: Volume[]) =>
      lista.reduce((acc, curr) => acc + valorRealDoVolume(curr, conteudos, veConteudo), 0)

    return {
      naLoja: { qtd: naLoja.length, total: soma(naLoja) },
      comMotorista: { qtd: comMotorista.length, total: soma(comMotorista) },
      noCofre: { qtd: noCofre.length, total: soma(noCofre) },
      comGestor: { qtd: comGestor.length, total: soma(comGestor) },
      conferidos: { qtd: conferidos.length, total: soma(conferidos) },
      comDiferenca: { qtd: comDiferenca.length, total: soma(comDiferenca) },
      divergencia: { qtd: divergencia.length, total: soma(divergencia) },
    }
  }, [volumes, conteudos, veConteudo])

  // Volumes divergentes destacados
  const volumesDivergentes = useMemo(() => {
    return volumes.filter((v) => v.situacao === 'divergencia')
  }, [volumes])

  // Filtro e busca aplicada sobre a lista completa
  const volumesFiltrados = useMemo(() => {
    return volumes.filter((v) => {
      // 1. Busca textual por número do envelope, código do malote ou número do lacre
      if (busca.trim()) {
        const termo = busca.trim().toLowerCase()
        const envelope = (v.numero_envelope || '').toLowerCase()
        const maloteCod = (v.expand?.malote?.codigo || '').toLowerCase()
        const lacre = (v.lacre || '').toLowerCase()

        if (!envelope.includes(termo) && !maloteCod.includes(termo) && !lacre.includes(termo)) {
          return false
        }
      }

      // 2. Filtro por tipo
      if (filtroTipo !== 'todos' && v.tipo !== filtroTipo) {
        return false
      }

      // 3. Filtro por situação
      if (filtroSituacao !== 'todos') {
        if (filtroSituacao === 'no_cofre') {
          if (v.situacao !== 'no_cofre' && v.situacao !== 'com_financeiro') return false
        } else if (filtroSituacao === 'com_gestor') {
          if (v.situacao !== 'com_gestor') return false
        } else if (filtroSituacao === 'conferido') {
          if (v.situacao !== 'conferido' && v.situacao !== 'aberto_pelo_gestor') return false
        } else if (v.situacao !== filtroSituacao) {
          return false
        }
      }

      // 4. Filtro por data do movimento
      if (filtroData) {
        const dataV = (v.expand?.fechamento?.data_movimento || v.created).slice(0, 10)
        if (dataV !== filtroData) {
          return false
        }
      }

      // 5. Filtro por responsável
      if (filtroResponsavel !== 'todos') {
        if (v.responsavel_atual !== filtroResponsavel) {
          return false
        }
      }

      return true
    })
  }, [volumes, busca, filtroTipo, filtroSituacao, filtroData, filtroResponsavel])

  const abrirDetalhe = (vol: Volume) => {
    setVolumeSelecionado(vol)
    setModalAberto(true)
  }

  const alternarFiltroSituacao = (situacaoAlvo: string) => {
    setFiltroSituacao((prev) => (prev === situacaoAlvo ? 'todos' : situacaoAlvo))
  }

  return (
    <div className="space-y-6 animate-fade-in pb-12">
      {/* Cabeçalho */}
      <div>
        <h1 className="text-2xl font-bold text-[#173A5F]">Onde estão os volumes</h1>
        <p className="text-sm text-[#5B6675] mt-0.5">
          Painel de custódia e rastreamento em tempo real de todos os malotes e envelopes.
        </p>
      </div>

      {/* Cartões no topo por situação */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-3">
        {/* Na loja */}
        <div
          onClick={() => alternarFiltroSituacao('na_loja')}
          className={[
            'rounded-2xl border p-3.5 shadow-sm space-y-1 cursor-pointer transition-all hover:shadow-md select-none',
            filtroSituacao === 'na_loja'
              ? 'border-emerald-500 bg-emerald-50/60 ring-2 ring-emerald-500/20'
              : 'border-slate-200 bg-white hover:border-slate-300',
          ].join(' ')}
          title="Filtrar por volumes Na loja (clique para ativar/desativar)"
        >
          <span className="text-xs font-semibold text-[#5B6675] block truncate">Na loja</span>
          <div className="text-2xl font-bold text-[#173A5F]">{contadores.naLoja.qtd}</div>
          <p className="text-xs font-medium text-emerald-700 truncate">
            {moedaSe(veConteudo, contadores.naLoja.total)}
          </p>
        </div>

        {/* Com o motorista */}
        <div
          onClick={() => alternarFiltroSituacao('com_motorista')}
          className={[
            'rounded-2xl border p-3.5 shadow-sm space-y-1 cursor-pointer transition-all hover:shadow-md select-none',
            filtroSituacao === 'com_motorista'
              ? 'border-blue-500 bg-blue-50/60 ring-2 ring-blue-500/20'
              : 'border-slate-200 bg-white hover:border-slate-300',
          ].join(' ')}
          title="Filtrar por volumes Com o motorista (clique para ativar/desativar)"
        >
          <span className="text-xs font-semibold text-[#5B6675] block truncate">
            Com o motorista
          </span>
          <div className="text-2xl font-bold text-[#173A5F]">{contadores.comMotorista.qtd}</div>
          <p className="text-xs font-medium text-blue-700 truncate">
            {moedaSe(veConteudo, contadores.comMotorista.total)}
          </p>
        </div>

        {/* No cofre do galpão */}
        <div
          onClick={() => alternarFiltroSituacao('no_cofre')}
          className={[
            'rounded-2xl border p-3.5 shadow-sm space-y-1 cursor-pointer transition-all hover:shadow-md select-none',
            filtroSituacao === 'no_cofre'
              ? 'border-indigo-500 bg-indigo-50/60 ring-2 ring-indigo-500/20'
              : 'border-slate-200 bg-white hover:border-slate-300',
          ].join(' ')}
          title="Filtrar por volumes No cofre do galpão (clique para ativar/desativar)"
        >
          <span className="text-xs font-semibold text-[#5B6675] block truncate">No cofre</span>
          <div className="text-2xl font-bold text-[#173A5F]">{contadores.noCofre.qtd}</div>
          <p className="text-xs font-medium text-indigo-700 truncate">
            {moedaSe(veConteudo, contadores.noCofre.total)}
          </p>
        </div>

        {/* Com o gestor */}
        <div
          onClick={() => alternarFiltroSituacao('com_gestor')}
          className={[
            'rounded-2xl border p-3.5 shadow-sm space-y-1 cursor-pointer transition-all hover:shadow-md select-none',
            filtroSituacao === 'com_gestor'
              ? 'border-purple-500 bg-purple-50/60 ring-2 ring-purple-500/20'
              : 'border-slate-200 bg-white hover:border-slate-300',
          ].join(' ')}
          title="Filtrar por volumes Com o gestor (clique para ativar/desativar)"
        >
          <span className="text-xs font-semibold text-[#5B6675] block truncate">Com o gestor</span>
          <div className="text-2xl font-bold text-[#173A5F]">{contadores.comGestor.qtd}</div>
          <p className="text-xs font-medium text-purple-700 truncate">
            {moedaSe(veConteudo, contadores.comGestor.total)}
          </p>
        </div>

        {/* Conferidos - Versão 0.0.32 */}
        <div
          onClick={() => alternarFiltroSituacao('conferido')}
          className={[
            'rounded-2xl border p-3.5 shadow-sm space-y-1 cursor-pointer transition-all hover:shadow-md select-none',
            filtroSituacao === 'conferido'
              ? 'border-emerald-600 bg-emerald-100/70 ring-2 ring-emerald-500/30'
              : 'border-emerald-200 bg-emerald-50/50 hover:bg-emerald-50 hover:border-emerald-300',
          ].join(' ')}
          title="Filtrar por volumes Conferidos (clique para ativar/desativar)"
        >
          <span className="text-xs font-semibold text-emerald-800 flex items-center gap-1 block truncate">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            Conferidos
          </span>
          <div className="text-2xl font-bold text-emerald-900">{contadores.conferidos.qtd}</div>
          <p className="text-xs font-semibold text-emerald-700 truncate">
            {moedaSe(veConteudo, contadores.conferidos.total)}
          </p>
        </div>

        {/* Com diferença (Destacado em vermelho) */}
        <div
          onClick={() => alternarFiltroSituacao('conferido_com_diferenca')}
          className={[
            'rounded-2xl border p-3.5 shadow-sm space-y-1 cursor-pointer transition-all hover:shadow-md select-none',
            filtroSituacao === 'conferido_com_diferenca'
              ? 'border-red-500 bg-red-100/80 ring-2 ring-red-500/30'
              : 'border-red-200 bg-red-50/60 hover:bg-red-50 hover:border-red-300',
          ].join(' ')}
          title="Filtrar por volumes Com diferença (clique para ativar/desativar)"
        >
          <span className="text-xs font-semibold text-red-800 flex items-center gap-1 block truncate">
            <AlertCircle className="w-3.5 h-3.5 text-red-600 shrink-0" />
            Com diferença
          </span>
          <div className="text-2xl font-bold text-red-800">{contadores.comDiferenca.qtd}</div>
          <p className="text-xs font-bold text-red-700 truncate">
            {moedaSe(veConteudo, contadores.comDiferenca.total)}
          </p>
        </div>

        {/* Divergência */}
        <div
          onClick={() => alternarFiltroSituacao('divergencia')}
          className={[
            'rounded-2xl border p-3.5 shadow-sm space-y-1 col-span-2 sm:col-span-1 cursor-pointer transition-all hover:shadow-md select-none',
            filtroSituacao === 'divergencia'
              ? 'border-amber-500 bg-amber-100/70 ring-2 ring-amber-500/30'
              : contadores.divergencia.qtd > 0
                ? 'border-amber-300 bg-amber-50 text-amber-900 hover:border-amber-400'
                : 'border-slate-200 bg-white hover:border-slate-300',
          ].join(' ')}
          title="Filtrar por volumes com Divergência (clique para ativar/desativar)"
        >
          <span
            className={[
              'text-xs font-semibold flex items-center gap-1 block truncate',
              contadores.divergencia.qtd > 0 ? 'text-amber-800' : 'text-[#5B6675]',
            ].join(' ')}
          >
            {contadores.divergencia.qtd > 0 && (
              <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
            )}
            Divergência
          </span>
          <div
            className={[
              'text-2xl font-bold',
              contadores.divergencia.qtd > 0 ? 'text-amber-700' : 'text-[#173A5F]',
            ].join(' ')}
          >
            {contadores.divergencia.qtd}
          </div>
          <p
            className={[
              'text-xs font-medium truncate',
              contadores.divergencia.qtd > 0 ? 'text-amber-700' : 'text-slate-600',
            ].join(' ')}
          >
            {moedaSe(veConteudo, contadores.divergencia.total)}
          </p>
        </div>
      </div>

      {/* Alerta de Divergências no Topo quando houver */}
      {volumesDivergentes.length > 0 && (
        <div className="rounded-2xl border-2 border-red-300 bg-red-50/80 p-4 shadow-sm space-y-3">
          <div className="flex items-center gap-2 text-red-900 font-bold text-sm">
            <ShieldAlert className="w-5 h-5 text-red-600 shrink-0" />
            <span>Volumes com divergência pendente ({volumesDivergentes.length})</span>
          </div>
          <p className="text-xs text-red-800">
            Atenção: estes volumes apresentaram divergência de lacre, violação ou extravio na
            entrega.
          </p>
          <div className="space-y-2">
            {volumesDivergentes.map((vol) => (
              <div
                key={vol.id}
                onClick={() => abrirDetalhe(vol)}
                className="flex items-center justify-between p-3 rounded-xl bg-white border border-red-200 cursor-pointer hover:bg-red-50/50 transition-colors"
              >
                <div>
                  <IdentificacaoVolume volume={vol} className="text-sm font-bold text-red-900" />
                  <p className="text-xs text-red-700 mt-0.5">
                    {vol.divergencia_opcao || 'Divergência reportada'}
                    {vol.divergencia_motivo ? ` — ${vol.divergencia_motivo}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-[#173A5F]">
                    {moedaSe(veConteudo, valorRealDoVolume(vol, conteudos, veConteudo))}
                  </span>
                  <ChevronRight className="w-4 h-4 text-slate-400" />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Filtros e Busca */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
        <div className="flex items-center gap-2 text-sm font-bold text-[#173A5F]">
          <Filter className="w-4 h-4" />
          <span>Filtros e busca</span>
        </div>

        {/* Busca por envelope, malote ou lacre */}
        <div className="relative">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <Input
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar por nº do envelope, código do malote ou lacre..."
            className="pl-9 h-11 rounded-xl text-sm"
          />
        </div>

        {/* Linha com os 4 filtros */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {/* Tipo */}
          <div>
            <label className="text-[11px] font-semibold text-[#5B6675] mb-1 block">Tipo</label>
            <Select value={filtroTipo} onValueChange={setFiltroTipo}>
              <SelectTrigger className="h-10 rounded-xl text-xs">
                <SelectValue placeholder="Todos os tipos" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos os tipos</SelectItem>
                <SelectItem value="envelope_banco">Envelope do banco</SelectItem>
                <SelectItem value="malote_lacre">Malote com lacre</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Situação */}
          <div>
            <label className="text-[11px] font-semibold text-[#5B6675] mb-1 block">Situação</label>
            <Select value={filtroSituacao} onValueChange={setFiltroSituacao}>
              <SelectTrigger className="h-10 rounded-xl text-xs">
                <SelectValue placeholder="Todas as situações" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todas as situações</SelectItem>
                <SelectItem value="na_loja">Na loja</SelectItem>
                <SelectItem value="com_motorista">Com o motorista</SelectItem>
                <SelectItem value="no_cofre">No cofre do galpão</SelectItem>
                <SelectItem value="com_gestor">Com o gestor</SelectItem>
                <SelectItem value="conferido">Conferido</SelectItem>
                <SelectItem value="conferido_com_diferenca">Conferido com diferença</SelectItem>
                <SelectItem value="divergencia">Divergência</SelectItem>
                <SelectItem value="cancelado">Cancelado</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Data do movimento */}
          <div>
            <label className="text-[11px] font-semibold text-[#5B6675] mb-1 block">
              Data do movimento
            </label>
            <Input
              type="date"
              value={filtroData}
              onChange={(e) => setFiltroData(e.target.value)}
              className="h-10 rounded-xl text-xs"
            />
          </div>

          {/* Responsável */}
          <div>
            <label className="text-[11px] font-semibold text-[#5B6675] mb-1 block">
              Responsável
            </label>
            <Select value={filtroResponsavel} onValueChange={setFiltroResponsavel}>
              <SelectTrigger className="h-10 rounded-xl text-xs">
                <SelectValue placeholder="Todos os responsáveis" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos os responsáveis</SelectItem>
                {usuarios.map((u) => (
                  <SelectItem key={u.id} value={u.id}>
                    {u.name} ({u.role})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Botão para limpar filtros caso algum esteja ativo */}
        {(busca ||
          filtroTipo !== 'todos' ||
          filtroSituacao !== 'todos' ||
          filtroData ||
          filtroResponsavel !== 'todos') && (
          <div className="flex justify-end pt-1">
            <button
              onClick={() => {
                setBusca('')
                setFiltroTipo('todos')
                setFiltroSituacao('todos')
                setFiltroData('')
                setFiltroResponsavel('todos')
              }}
              className="text-xs text-blue-600 hover:underline font-medium"
            >
              Limpar filtros
            </button>
          </div>
        )}
      </div>

      {/* Lista de volumes */}
      <div className="space-y-3">
        <div className="flex items-center justify-between text-xs text-[#5B6675]">
          <span>
            Exibindo <strong>{volumesFiltrados.length}</strong> volume(s)
          </span>
          <span className="font-semibold text-[#173A5F]">
            {veConteudo
              ? `Total: ${formatarMoeda(
                  volumesFiltrados.reduce(
                    (acc, curr) => acc + valorRealDoVolume(curr, conteudos, veConteudo),
                    0,
                  ),
                )}`
              : ''}
          </span>
        </div>

        {carregando ? (
          <div className="flex items-center justify-center py-12 text-[#5B6675]">
            <Loader2 className="w-5 h-5 animate-spin mr-2" /> Carregando volumes...
          </div>
        ) : volumesFiltrados.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 py-12 text-center text-sm text-[#5B6675]">
            Nenhum volume encontrado com os filtros aplicados.
          </div>
        ) : (
          <ul className="space-y-2.5">
            {volumesFiltrados.map((v) => {
              const cancelado = v.situacao === 'cancelado'
              const divergencia = v.situacao === 'divergencia'
              const ehEncerrado =
                v.situacao === 'conferido' ||
                v.situacao === 'conferido_com_diferenca' ||
                v.situacao === 'aberto_pelo_gestor' ||
                (v.situacao as string) === 'extraviado'

              const conf = conferencias[v.id]
              const nomeResp =
                v.expand?.responsavel_atual?.name || nomesUsuarios[v.responsavel_atual] || '—'
              const nomeConferente =
                conf?.expand?.gestor?.name || conf?.expand?.gestor?.username || nomeResp !== '—'
                  ? nomeResp
                  : 'Gestor'
              const dataConferencia = conf?.created || v.updated || v.created

              return (
                <li
                  key={v.id}
                  onClick={() => abrirDetalhe(v)}
                  className={[
                    'rounded-2xl border bg-white p-3.5 sm:p-4 shadow-sm cursor-pointer hover:border-blue-400 hover:shadow-md transition-all',
                    divergencia
                      ? 'border-red-300 bg-red-50/30'
                      : cancelado
                        ? 'border-red-200 opacity-75'
                        : 'border-slate-200',
                  ].join(' ')}
                >
                  <div className="flex items-start gap-3">
                    {/* Foto / Miniatura */}
                    <div className="w-14 h-14 rounded-xl overflow-hidden bg-slate-100 shrink-0 border border-slate-200">
                      {typeof v.foto === 'string' && v.foto ? (
                        <img
                          src={urlFotoVolume(v, '100x100')}
                          alt="Foto do volume"
                          className="w-full h-full object-cover"
                          loading="lazy"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-slate-400">
                          <Package className="w-6 h-6" />
                        </div>
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <IdentificacaoVolume volume={v} className="text-sm font-bold" />
                        <Badge className={cnBadge(v.situacao)}>
                          {rotuloSituacaoVolume(v.situacao)}
                        </Badge>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#5B6675] mt-1">
                        <span>
                          {v.tipo === 'envelope_banco' ? 'Envelope do banco' : 'Malote com lacre'}
                        </span>
                        <span>·</span>
                        <span>
                          Movimento:{' '}
                          <strong className="text-[#173A5F]">
                            {formatarData(v.expand?.fechamento?.data_movimento || v.created)}
                          </strong>
                        </span>
                      </div>

                      <div className="flex items-baseline justify-between mt-1.5 flex-wrap gap-2">
                        <span className="text-base font-bold text-[#173A5F]">
                          {moedaSe(veConteudo, valorRealDoVolume(v, conteudos, veConteudo))}
                        </span>
                        <div className="flex items-center gap-1 text-xs text-[#5B6675]">
                          {ehEncerrado ? (
                            <span className="text-emerald-800 font-medium">
                              Encerrado: conferido por{' '}
                              <strong className="text-emerald-950 font-semibold">
                                {nomeConferente}
                              </strong>{' '}
                              em {formatarDataHora(dataConferencia)}
                            </span>
                          ) : (
                            <>
                              <User className="w-3.5 h-3.5 text-slate-400" />
                              <span>Com:</span>
                              <strong className="text-[#173A5F]">{nomeResp}</strong>
                            </>
                          )}
                        </div>
                      </div>

                      {/* Desde quando e loja de origem */}
                      <div className="flex items-center justify-between text-[11px] text-[#5B6675] mt-1 pt-1.5 border-t border-slate-100">
                        <span className="flex items-center gap-1">
                          <Clock className="w-3 h-3 text-slate-400" />
                          Desde: {formatarDataHora(v.updated || v.created)}
                        </span>
                        {v.expand?.fechamento?.expand?.loja?.nome && (
                          <span className="flex items-center gap-1">
                            <Landmark className="w-3 h-3 text-slate-400" />
                            {v.expand.fechamento.expand.loja.nome}
                          </span>
                        )}
                      </div>

                      {/* Botão para o Gestor conferir envelope ou malote quando estiver 'com_gestor' */}
                      {user?.role === 'gestor' && v.situacao === 'com_gestor' && (
                        <div className="mt-2 pt-2 border-t border-purple-100 flex justify-end">
                          <Button
                            type="button"
                            size="sm"
                            onClick={(e) => {
                              e.stopPropagation()
                              setVolumeParaConferir(v)
                              setModalConferirAberto(true)
                            }}
                            className="bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs rounded-xl h-8 px-3 shadow-sm"
                          >
                            {v.tipo === 'malote_lacre'
                              ? 'Conferir e liberar malote'
                              : 'Conferir envelope'}
                          </Button>
                        </div>
                      )}

                      {/* Botão para o Gestor resolver divergência */}
                      {user?.role === 'gestor' && v.situacao === 'divergencia' && (
                        <div className="mt-2 pt-2 border-t border-red-100 flex justify-end">
                          <Button
                            type="button"
                            size="sm"
                            onClick={(e) => {
                              e.stopPropagation()
                              setVolumeParaDivergencia(v)
                              setModalDivergenciaAberto(true)
                            }}
                            className="bg-red-600 hover:bg-red-700 text-white font-bold text-xs rounded-xl h-8 px-3 shadow-sm"
                          >
                            Resolver divergência
                          </Button>
                        </div>
                      )}
                    </div>

                    <ChevronRight className="w-5 h-5 text-slate-400 self-center shrink-0" />
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </div>

      {/* Modal de Detalhe do Volume */}
      <VolumeDetalhesModal
        volume={volumeSelecionado}
        nomeResponsavel={
          volumeSelecionado
            ? volumeSelecionado.expand?.responsavel_atual?.name ||
              nomesUsuarios[volumeSelecionado.responsavel_atual]
            : ''
        }
        nomeCriador={
          volumeSelecionado
            ? volumeSelecionado.expand?.criado_por?.name ||
              nomesUsuarios[volumeSelecionado.criado_por]
            : ''
        }
        aberto={modalAberto}
        onOpenChange={setModalAberto}
        onAbrirConferencia={(vol) => {
          setModalAberto(false)
          setVolumeParaConferir(vol)
          setModalConferirAberto(true)
        }}
        onAbrirResolucaoDivergencia={(vol) => {
          setModalAberto(false)
          setVolumeParaDivergencia(vol)
          setModalDivergenciaAberto(true)
        }}
      />

      {/* Modal de Resolução de Divergência pelo Gestor */}
      <ResolverDivergenciaModal
        volume={volumeParaDivergencia}
        aberto={modalDivergenciaAberto}
        onOpenChange={setModalDivergenciaAberto}
        valorReal={
          volumeParaDivergencia
            ? valorRealDoVolume(volumeParaDivergencia, conteudos, veConteudo)
            : 0
        }
        onResolvido={() => {
          carregarDados()
        }}
      />

      {/* Modal de Conferência do Envelope pelo Gestor */}
      <ConferirEnvelopeModal
        volume={volumeParaConferir}
        aberto={modalConferirAberto}
        onOpenChange={setModalConferirAberto}
        onConferido={() => {
          carregarDados()
        }}
      />
    </div>
  )
}

// Valor real do volume: de volume_conteudo quando disponível (Caixa/Gestor),
// caindo para o campo do próprio volume. Sem permissão, 0 (moedaSe esconde).
function valorRealDoVolume(
  v: Volume,
  conteudos: Record<string, number>,
  veConteudo: boolean,
): number {
  if (!veConteudo) return 0
  const doConteudo = conteudos[v.id]
  if (doConteudo !== undefined) return doConteudo
  return v.valor || 0
}

function cnBadge(situacao?: string): string {
  if (situacao === 'divergencia' || situacao === 'cancelado' || situacao === 'extraviado') {
    return 'bg-red-100 text-red-700 hover:bg-red-100'
  }
  if (situacao === 'com_gestor' || situacao === 'aberto_pelo_gestor') {
    return 'bg-purple-100 text-purple-700 hover:bg-purple-100'
  }
  if (situacao === 'no_cofre' || situacao === 'com_financeiro') {
    return 'bg-indigo-100 text-indigo-700 hover:bg-indigo-100'
  }
  if (situacao === 'com_motorista') {
    return 'bg-blue-100 text-blue-700 hover:bg-blue-100'
  }
  return 'bg-emerald-100 text-emerald-700 hover:bg-emerald-100'
}
