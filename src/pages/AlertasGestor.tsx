import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '@/context/AuthContext'
import { useAlertasGestor } from '@/hooks/useAlertasGestor'
import { IdentificacaoVolume } from '@/components/IdentificacaoVolume'
import { VolumeDetalhesModal } from '@/components/VolumeDetalhesModal'
import { ResolverDivergenciaModal } from '@/components/ResolverDivergenciaModal'
import { formatarDataHora } from '@/lib/formatters'
import { ROTULOS_TIPO_ALERTA, type Alerta } from '@/services/alertas'
import { buscarVolumePorId } from '@/services/volumes'
import type { Volume } from '@/types/database'
import {
  Bell,
  CheckCircle2,
  AlertTriangle,
  Lock,
  ArrowRight,
  User,
  CheckCheck,
  RefreshCw,
  Eye,
  Calendar,
  Clock,
  Settings,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { useToast } from '@/hooks/use-toast'

export default function AlertasGestor() {
  const { user } = useAuth()
  const { toast } = useToast()
  const navigate = useNavigate()
  const { alertas, naoLidos, carregando, recarregarLista, marcarComoLido, marcarTodosComoLidos } =
    useAlertasGestor(user)

  const [filtroApenasNaoLidos, setFiltroApenasNaoLidos] = useState(false)
  const [salvandoTodos, setSalvandoTodos] = useState(false)
  const [salvandoId, setSalvandoId] = useState<string | null>(null)

  // Modal de detalhes do volume
  const [volumeSelecionado, setVolumeSelecionado] = useState<Volume | null>(null)
  const [modalAberto, setModalAberto] = useState(false)
  const [carregandoVolume, setCarregandoVolume] = useState(false)
  // Modal de resolução de divergência do Gestor
  const [volumeParaDivergencia, setVolumeParaDivergencia] = useState<Volume | null>(null)
  const [modalDivergenciaAberto, setModalDivergenciaAberto] = useState(false)

  useEffect(() => {
    recarregarLista()
  }, [recarregarLista])

  if (!user || user.role !== 'gestor') {
    return (
      <div className="p-8 text-center">
        <p className="text-sm text-red-600 font-semibold">Acesso restrito ao Gestor.</p>
      </div>
    )
  }

  const alertasFiltrados = filtroApenasNaoLidos ? alertas.filter((a) => !a.lido) : alertas

  const handleMarcarLido = async (alerta: Alerta) => {
    if (alerta.lido) return
    setSalvandoId(alerta.id)
    try {
      await marcarComoLido(alerta.id)
      toast({
        title: 'Alerta marcado como lido',
      })
    } catch (_) {
      toast({
        title: 'Erro ao marcar alerta',
        description: 'Tente novamente.',
        variant: 'destructive',
      })
    } finally {
      setSalvandoId(null)
    }
  }

  const handleMarcarTodosLidos = async () => {
    if (naoLidos === 0) return
    setSalvandoTodos(true)
    try {
      await marcarTodosComoLidos()
      toast({
        title: 'Todos os alertas foram marcados como lidos',
      })
    } catch (_) {
      toast({
        title: 'Erro ao atualizar alertas',
        description: 'Tente novamente.',
        variant: 'destructive',
      })
    } finally {
      setSalvandoTodos(false)
    }
  }

  const handleAbrirDetalhes = async (alerta: Alerta) => {
    // Se ainda não lido, marca como lido ao abrir o detalhe
    if (!alerta.lido) {
      marcarComoLido(alerta.id).catch(() => {})
    }

    setCarregandoVolume(true)
    try {
      // Se veio no expand e está completo, usa; caso contrário busca no backend
      if (alerta.expand?.volume) {
        setVolumeSelecionado(alerta.expand.volume as Volume)
        setModalAberto(true)
      } else {
        const vol = await buscarVolumePorId(alerta.volume)
        setVolumeSelecionado(vol)
        setModalAberto(true)
      }
    } catch (_) {
      toast({
        title: 'Erro ao carregar detalhes do volume',
        description: 'O volume pode ter sido excluído ou não está acessível.',
        variant: 'destructive',
      })
    } finally {
      setCarregandoVolume(false)
    }
  }

  const renderIconeTipo = (tipo: Alerta['tipo']) => {
    switch (tipo) {
      case 'recusa':
        return (
          <div className="w-10 h-10 rounded-xl bg-red-100 border border-red-200 text-red-700 flex items-center justify-center flex-shrink-0">
            <AlertTriangle className="w-5 h-5" />
          </div>
        )
      case 'lacre_nao_conferiu':
        return (
          <div className="w-10 h-10 rounded-xl bg-amber-100 border border-amber-200 text-amber-800 flex items-center justify-center flex-shrink-0">
            <Lock className="w-5 h-5" />
          </div>
        )
      case 'conferencia_diferenca':
        return (
          <div className="w-10 h-10 rounded-xl bg-rose-100 border border-rose-200 text-rose-800 flex items-center justify-center flex-shrink-0">
            <AlertTriangle className="w-5 h-5" />
          </div>
        )
      case 'volume_parado':
        return (
          <div className="w-10 h-10 rounded-xl bg-orange-100 border border-orange-200 text-orange-800 flex items-center justify-center flex-shrink-0">
            <Clock className="w-5 h-5" />
          </div>
        )
      default:
        return (
          <div className="w-10 h-10 rounded-xl bg-slate-100 border border-slate-200 text-slate-700 flex items-center justify-center flex-shrink-0">
            <Bell className="w-5 h-5" />
          </div>
        )
    }
  }

  return (
    <div className="space-y-6">
      {/* Cabeçalho */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-[#173A5F] text-white flex items-center justify-center shadow-md">
              <Bell className="w-5 h-5 text-amber-400" />
            </div>
            <div>
              <h1 className="text-xl md:text-2xl font-bold text-[#173A5F] tracking-tight">
                Central de Alertas
              </h1>
              <p className="text-xs text-[#5B6675]">
                Ocorrências operacionais prioritárias para o Gestor
              </p>
            </div>
          </div>
        </div>

        {/* Ações do topo */}
        <div className="flex items-center gap-2 flex-wrap">
          <Button
            variant="outline"
            size="sm"
            onClick={() => navigate('/configuracoes')}
            className="h-9 px-3 rounded-xl border-[#173A5F]/20 text-[#173A5F] hover:bg-black/5"
            title="Configurar prazos de alerta de volume parado"
          >
            <Settings className="w-4 h-4 mr-1.5 text-[#173A5F]" />
            <span>Prazos</span>
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={() => recarregarLista()}
            disabled={carregando}
            className="h-9 px-3 rounded-xl border-[#173A5F]/20 text-[#173A5F] hover:bg-black/5"
          >
            <RefreshCw className={`w-4 h-4 mr-1.5 ${carregando ? 'animate-spin' : ''}`} />
            <span>Atualizar</span>
          </Button>

          {naoLidos > 0 && (
            <Button
              variant="default"
              size="sm"
              onClick={handleMarcarTodosLidos}
              disabled={salvandoTodos}
              className="h-9 px-3.5 rounded-xl bg-[#173A5F] hover:bg-[#122e4c] text-white font-semibold shadow-sm"
            >
              <CheckCheck className="w-4 h-4 mr-1.5 text-amber-300" />
              <span>Marcar todos como lidos</span>
            </Button>
          )}
        </div>
      </div>

      {/* Cartões de resumo / filtro rápido */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        <button
          onClick={() => setFiltroApenasNaoLidos(false)}
          className={`text-left p-3.5 rounded-2xl border transition-all press-pop ${
            !filtroApenasNaoLidos
              ? 'bg-[#173A5F] text-white border-[#173A5F] shadow-md ring-2 ring-[#173A5F]/30'
              : 'bg-white text-[#1C2430] border-black/10 hover:border-[#173A5F]/40'
          }`}
        >
          <p className="text-xs opacity-80 font-medium">Todos os alertas</p>
          <p className="text-2xl font-bold mt-1 tracking-tight">{alertas.length}</p>
        </button>

        <button
          onClick={() => setFiltroApenasNaoLidos(true)}
          className={`text-left p-3.5 rounded-2xl border transition-all press-pop ${
            filtroApenasNaoLidos
              ? 'bg-amber-500 text-white border-amber-600 shadow-md ring-2 ring-amber-500/30'
              : 'bg-white text-[#1C2430] border-black/10 hover:border-amber-400'
          }`}
        >
          <div className="flex items-center justify-between">
            <p className="text-xs opacity-90 font-medium">Pendentes de leitura</p>
            {naoLidos > 0 && <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-pulse" />}
          </div>
          <p className="text-2xl font-bold mt-1 tracking-tight text-amber-600 font-mono">
            {naoLidos}
          </p>
        </button>

        <div className="hidden sm:block p-3.5 rounded-2xl border border-black/10 bg-white/70">
          <p className="text-xs text-[#5B6675] font-medium">Gatilhos operacionais</p>
          <p className="text-xs text-[#173A5F] font-semibold mt-1">
            Parado · Recusa · Lacre · Diferença
          </p>
        </div>
      </div>

      {/* Lista de alertas */}
      {carregando && alertas.length === 0 ? (
        <div className="p-12 text-center text-sm text-[#5B6675]">
          <RefreshCw className="w-6 h-6 mx-auto mb-2 animate-spin text-[#173A5F]" />
          Carregando alertas...
        </div>
      ) : alertasFiltrados.length === 0 ? (
        <Card className="rounded-2xl border-dashed border-2 border-black/15 bg-white/60">
          <CardContent className="p-10 text-center space-y-2">
            <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto mb-3">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <p className="font-semibold text-base text-[#173A5F]">
              {filtroApenasNaoLidos
                ? 'Nenhum alerta pendente de leitura'
                : 'Nenhum alerta registrado até o momento'}
            </p>
            <p className="text-xs text-[#5B6675] max-w-md mx-auto">
              Quando um volume for recusado, um lacre não conferir ou uma conferência terminar com
              diferença, ele aparecerá aqui com destaque.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {alertasFiltrados.map((alerta) => {
            const vol = alerta.expand?.volume
            const usuario = alerta.expand?.usuario_envolvido
            const dataFormatada = formatarDataHora(alerta.created)

            return (
              <Card
                key={alerta.id}
                className={`rounded-2xl transition-all border ${
                  !alerta.lido
                    ? 'bg-white border-amber-300 shadow-sm ring-1 ring-amber-200/70'
                    : 'bg-white/70 border-black/10 opacity-80 hover:opacity-100'
                }`}
              >
                <CardContent className="p-4 sm:p-5">
                  <div className="flex flex-col sm:flex-row sm:items-start gap-3.5">
                    {/* Ícone */}
                    <div className="flex items-center justify-between sm:block">
                      <div className="flex items-center gap-2">
                        {renderIconeTipo(alerta.tipo)}
                        <span className="sm:hidden text-xs font-bold uppercase tracking-wider text-[#173A5F]">
                          {ROTULOS_TIPO_ALERTA[alerta.tipo]}
                        </span>
                      </div>
                      <div className="sm:hidden">
                        {!alerta.lido ? (
                          <Badge className="bg-amber-100 text-amber-800 border-amber-300 text-[10px] font-bold">
                            Novo
                          </Badge>
                        ) : (
                          <span className="text-[11px] text-[#5B6675]">Lido</span>
                        )}
                      </div>
                    </div>

                    {/* Conteúdo principal */}
                    <div className="flex-1 min-w-0 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="hidden sm:inline-block text-xs font-bold uppercase tracking-wider text-[#173A5F]">
                            {ROTULOS_TIPO_ALERTA[alerta.tipo]}
                          </span>
                          {!alerta.lido && (
                            <Badge className="hidden sm:inline-flex bg-amber-100 text-amber-800 border-amber-300 text-[10px] font-bold">
                              Novo
                            </Badge>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5 text-xs text-[#5B6675]">
                          <Calendar className="w-3.5 h-3.5" />
                          <span>{dataFormatada}</span>
                        </div>
                      </div>

                      {/* Motivo em destaque */}
                      <p className="text-sm font-semibold text-[#1C2430] leading-snug">
                        {alerta.motivo}
                      </p>

                      {/* Dados do Volume e Usuário envolvido */}
                      <div className="pt-2 border-t border-black/5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
                        <div className="space-y-1">
                          {vol ? (
                            <div className="flex items-center gap-2">
                              <IdentificacaoVolume
                                volume={vol}
                                className="text-xs sm:text-sm text-[#173A5F]"
                              />
                            </div>
                          ) : (
                            <span className="text-xs text-[#5B6675]">
                              Volume ID: {alerta.volume}
                            </span>
                          )}

                          <div className="flex items-center gap-1.5 text-xs text-[#5B6675]">
                            <User className="w-3.5 h-3.5 text-[#173A5F]" />
                            <span>
                              {alerta.tipo === 'volume_parado'
                                ? 'Com quem está: '
                                : 'Com quem estava: '}
                              <strong className="text-[#173A5F]">
                                {usuario?.name || 'Não identificado'}
                              </strong>
                            </span>
                          </div>

                          {alerta.tipo === 'volume_parado' && alerta.parado_desde && (
                            <div className="text-[11px] text-[#5B6675]">
                              Nesta situação desde:{' '}
                              <strong className="text-[#173A5F]">
                                {formatarDataHora(alerta.parado_desde)}
                              </strong>
                            </div>
                          )}
                        </div>

                        {/* Botões de Ação */}
                        <div className="flex items-center gap-2 pt-1 sm:pt-0">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleAbrirDetalhes(alerta)}
                            disabled={carregandoVolume}
                            className="h-8 px-3 rounded-xl border-[#173A5F]/20 text-[#173A5F] hover:bg-[#173A5F] hover:text-white text-xs font-semibold press-pop"
                          >
                            <Eye className="w-3.5 h-3.5 mr-1" />
                            <span>Ver volume</span>
                            <ArrowRight className="w-3 h-3 ml-1" />
                          </Button>

                          {!alerta.lido ? (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleMarcarLido(alerta)}
                              disabled={salvandoId === alerta.id}
                              className="h-8 px-2.5 text-xs text-[#5B6675] hover:text-[#173A5F] hover:bg-black/5 rounded-xl"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5 mr-1 text-emerald-600" />
                              <span>Marcar lido</span>
                            </Button>
                          ) : (
                            <span className="hidden sm:inline-flex items-center gap-1 text-[11px] text-[#5B6675] px-2">
                              <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                              Lido
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}

      {/* Modal padrão de detalhes do volume */}
      <VolumeDetalhesModal
        volume={volumeSelecionado}
        aberto={modalAberto}
        onOpenChange={setModalAberto}
        onAbrirResolucaoDivergencia={(vol) => {
          setModalAberto(false)
          setVolumeParaDivergencia(vol)
          setModalDivergenciaAberto(true)
        }}
      />

      {/* Modal de resolução de divergência do Gestor */}
      <ResolverDivergenciaModal
        volume={volumeParaDivergencia}
        aberto={modalDivergenciaAberto}
        onOpenChange={setModalDivergenciaAberto}
        onResolvido={() => {
          recarregarLista()
        }}
      />
    </div>
  )
}
