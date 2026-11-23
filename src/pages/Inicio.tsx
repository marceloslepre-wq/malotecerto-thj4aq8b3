import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '@/context/AuthContext'
import {
  Building2,
  Users,
  CheckCircle2,
  Clock,
  Plus,
  ArrowRight,
  ShieldAlert,
  Sparkles,
  PackagePlus,
  Package,
  Truck,
  AlertTriangle,
  BellRing,
  TrendingDown,
  RefreshCw,
  PackageCheck,
  Send,
} from 'lucide-react'
import { rotuloPapel, formatarMoeda } from '@/lib/formatters'
import { AvisoLicencaGestor } from '@/components/AvisoLicencaGestor'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import pb from '@/lib/pocketbase/client'
import { EVENTO_ATUALIZACAO_ALERTAS } from '@/hooks/useAlertasGestor'
import {
  useContadoresOperacionais,
  EVENTO_ATUALIZACAO_VOLUMES,
} from '@/hooks/useContadoresOperacionais'
import { permissoesDoUsuario, type TelaPermissao } from '@/services/perfis'
import { buscarConteudosDosVolumes } from '@/services/volumeConteudo'
import { contarAlertasNaoLidos } from '@/services/alertas'

export default function Inicio() {
  const { user } = useAuth()
  const navigate = useNavigate()

  const [stats, setStats] = useState({
    lojasAtivas: 0,
    usuariosAtivos: 0,
    malotesDisponiveis: 0,
    malotesEmUso: 0,
  })
  const [loadingStats, setLoadingStats] = useState(false)

  // Painel de Indicadores do Gestor (4 números)
  const [painelGestor, setPainelGestor] = useState({
    valorEmTransito: 0,
    qtdVolumesTransito: 0,
    divergenciasAbertas: 0,
    alertasNaoLidos: 0,
    diferencasMes: 0,
    qtdDiferencasMes: 0,
  })
  const [loadingPainel, setLoadingPainel] = useState(false)

  // Resumo do dia (papéis operacionais): entregas que o Caixa enviou e estão
  // aguardando a confirmação de quem recebe.
  const [enviadasAguardando, setEnviadasAguardando] = useState(0)
  const [carregandoResumo, setCarregandoResumo] = useState(false)

  const isGestor = user?.role === 'gestor'
  const isCaixa = user?.role === 'caixa'

  // Contadores do menu (mesmas queries do hook usado pelo Layout): garantem que
  // os números do resumo batam com o menu e atualizem após cada ação.
  const { receberPendentes, entregarProntos } = useContadoresOperacionais(user)

  // Permissões de tela (perfis customizados): os mesmos guardas do menu lateral.
  const permissoes = permissoesDoUsuario(user)
  const pode = (tela: TelaPermissao) => permissoes.includes(tela)
  const podeFechamento = pode('fechamento')
  const podeReceber = pode('receber')
  const podeEntregar = pode('entregar')

  useEffect(() => {
    if (!isGestor) return

    async function carregarEstatisticas() {
      setLoadingStats(true)
      try {
        const [lojas, usuarios, malotesDisp, malotesUso] = await Promise.all([
          pb.collection('lojas').getList(1, 1, { filter: 'ativo = true' }),
          pb.collection('users').getList(1, 1, { filter: 'ativo = true' }),
          pb.collection('malotes').getList(1, 1, { filter: 'situacao = "disponivel"' }),
          pb.collection('malotes').getList(1, 1, { filter: 'situacao = "em_uso"' }),
        ])

        setStats({
          lojasAtivas: lojas.totalItems,
          usuariosAtivos: usuarios.totalItems,
          malotesDisponiveis: malotesDisp.totalItems,
          malotesEmUso: malotesUso.totalItems,
        })
      } catch (err) {
        console.error('Erro ao buscar estatísticas:', err)
      } finally {
        setLoadingStats(false)
      }
    }

    carregarEstatisticas()
  }, [isGestor])

  useEffect(() => {
    if (!isGestor) return

    let cancelado = false

    async function carregarPainelGestor() {
      setLoadingPainel(true)
      try {
        // 1. Volumes em trânsito (não encerrados):
        // Situações encerradas: conferido, conferido_com_diferenca, aberto_pelo_gestor, extraviado, cancelado
        // Logo, em trânsito/operacionais:
        // na_loja, com_motorista, em_entrega, no_cofre, com_financeiro, com_gestor, divergencia
        const filtroNaoEncerrados = [
          'situacao != "conferido"',
          'situacao != "conferido_com_diferenca"',
          'situacao != "aberto_pelo_gestor"',
          'situacao != "extraviado"',
          'situacao != "cancelado"',
        ].join(' && ')

        // 2. Volumes em divergência aberta
        const filtroDivergencias = 'situacao = "divergencia"'

        // 3. Início do mês atual (YYYY-MM-01) para cálculo das diferenças do mês
        const agora = new Date()
        const ano = agora.getFullYear()
        const mes = String(agora.getMonth() + 1).padStart(2, '0')
        const inicioMesISO = `${ano}-${mes}-01 00:00:00.000Z`

        // Executar consultas simultâneas
        const [volumesTransito, divergenciasRes, alertasQtd, conferenciasMes, extraviadosMes] =
          await Promise.all([
            pb.collection('volumes').getFullList({
              filter: filtroNaoEncerrados,
              fields: 'id,valor,situacao',
            }),
            pb.collection('volumes').getList(1, 1, {
              filter: filtroDivergencias,
            }),
            contarAlertasNaoLidos().catch(() => 0),
            pb
              .collection('volume_conferencias')
              .getFullList({
                filter: `created >= "${inicioMesISO}" && diferenca != 0`,
                fields: 'id,diferenca,resultado,created',
              })
              .catch(() => []),
            pb
              .collection('volumes')
              .getFullList({
                filter: `situacao = "extraviado" && updated >= "${inicioMesISO}"`,
                fields: 'id,valor_perda,valor,updated',
              })
              .catch(() => []),
          ])

        if (cancelado) return

        // Somar valores de volume_conteudo para os volumes em trânsito
        let totalValorTransito = 0
        if (volumesTransito.length > 0) {
          const idsTransito = volumesTransito.map((v) => v.id)
          const conteudosMapa = await buscarConteudosDosVolumes(idsTransito).catch(() => ({}))
          if (cancelado) return

          for (const v of volumesTransito) {
            const doConteudo = conteudosMapa[v.id]?.valor
            if (typeof doConteudo === 'number') {
              totalValorTransito += doConteudo
            } else if (typeof v.valor === 'number') {
              totalValorTransito += v.valor
            }
          }
        }

        // Soma das diferenças do mês:
        // Diferenças apuradas em conferência (|diferenca|) + perdas por extravio registrado no mês
        let somaDiferencas = 0
        let contagemDiferencas = 0

        for (const conf of conferenciasMes) {
          const dif = Math.abs(Number((conf as { diferenca?: number }).diferenca) || 0)
          if (dif > 0) {
            somaDiferencas += dif
            contagemDiferencas += 1
          }
        }

        for (const ext of extraviadosMes) {
          const perda =
            Number((ext as { valor_perda?: number }).valor_perda) ||
            Number((ext as { valor?: number }).valor) ||
            0
          if (perda > 0) {
            somaDiferencas += perda
            contagemDiferencas += 1
          }
        }

        setPainelGestor({
          valorEmTransito: totalValorTransito,
          qtdVolumesTransito: volumesTransito.length,
          divergenciasAbertas: divergenciasRes.totalItems,
          alertasNaoLidos: alertasQtd,
          diferencasMes: somaDiferencas,
          qtdDiferencasMes: contagemDiferencas,
        })
      } catch (err) {
        console.error('Erro ao carregar painel de números do Gestor:', err)
      } finally {
        if (!cancelado) setLoadingPainel(false)
      }
    }

    carregarPainelGestor()

    const handleAtualizacao = () => {
      carregarPainelGestor()
    }

    window.addEventListener(EVENTO_ATUALIZACAO_VOLUMES, handleAtualizacao)
    window.addEventListener(EVENTO_ATUALIZACAO_ALERTAS, handleAtualizacao)

    return () => {
      cancelado = true
      window.removeEventListener(EVENTO_ATUALIZACAO_VOLUMES, handleAtualizacao)
      window.removeEventListener(EVENTO_ATUALIZACAO_ALERTAS, handleAtualizacao)
    }
  }, [isGestor])

  /**
   * Resumo do dia do Caixa: entregas enviadas por ele e ainda aguardando a
   * confirmação de quem recebe (mesma query da seção "aguardando confirmação"
   * da tela Entregar). Recarrega nos mesmos eventos dos contadores do menu.
   */
  useEffect(() => {
    if (isGestor || !isCaixa || !user) return

    let cancelado = false

    async function carregarResumo() {
      setCarregandoResumo(true)
      try {
        const resposta = await pb.collection('entregas').getList(1, 1, {
          filter: `entregou_por = "${user.id}" && situacao = "aguardando"`,
        })
        if (!cancelado) setEnviadasAguardando(resposta.totalItems)
      } catch (err) {
        console.error('Erro ao carregar resumo do dia:', err)
      } finally {
        if (!cancelado) setCarregandoResumo(false)
      }
    }

    carregarResumo()

    const handleAtualizacao = () => {
      carregarResumo()
    }
    window.addEventListener(EVENTO_ATUALIZACAO_VOLUMES, handleAtualizacao)
    // Confirmação feita por quem recebe dispara 'entrega-confirmada' direto
    window.addEventListener('entrega-confirmada', handleAtualizacao)

    return () => {
      cancelado = true
      window.removeEventListener(EVENTO_ATUALIZACAO_VOLUMES, handleAtualizacao)
      window.removeEventListener('entrega-confirmada', handleAtualizacao)
    }
  }, [isGestor, isCaixa, user])

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Aviso de licença expirada/suspensa (apenas Gestor) */}
      {isGestor && <AvisoLicencaGestor />}

      {/* Banner de boas-vindas */}
      <div className="bg-gradient-to-r from-[#173A5F] to-[#1F4C7A] text-white rounded-2xl p-6 shadow-md relative overflow-hidden">
        <div className="absolute right-0 top-0 translate-x-4 -translate-y-4 w-48 h-48 bg-white/5 rounded-full blur-2xl pointer-events-none" />

        <div className="relative z-10">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 text-xs font-semibold text-amber-300 mb-3 backdrop-blur-sm">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Papel: {rotuloPapel(user?.role)}</span>
            {user?.expand?.loja?.nome ? <span>{'• Loja: ' + user.expand.loja.nome}</span> : null}
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
            Olá, {user?.name || 'Usuário'}!
          </h1>
          <p className="text-white/80 text-sm mt-1 max-w-xl">
            {isGestor
              ? 'Painel de controle do sistema de custódia e malotes. Gerencie suas lojas, usuários e malotes de transporte.'
              : 'Bem-vindo ao sistema de controle de envelopes e malotes. Suas atividades operacionais começam aqui.'}
          </p>

          {/* Aviso / Banner do topo com os contadores operacionais */}
          {(receberPendentes > 0 || entregarProntos > 0) && (
            <div className="mt-4 pt-4 border-t border-white/15 flex flex-wrap items-center gap-2.5">
              {receberPendentes > 0 && (
                <button
                  onClick={() => navigate('/receber')}
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-amber-400 text-[#173A5F] font-bold text-xs shadow-md hover:bg-amber-300 transition-colors press-pop"
                  title="Entregas aguardando sua confirmação"
                >
                  <PackageCheck className="w-4 h-4" />
                  <span>
                    Receber: <strong>{receberPendentes}</strong>{' '}
                    {receberPendentes === 1
                      ? 'entrega aguardando você'
                      : 'entregas aguardando você'}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 opacity-80" />
                </button>
              )}
              {entregarProntos > 0 && (
                <button
                  onClick={() => navigate('/entregar')}
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-emerald-500 text-white font-bold text-xs shadow-md hover:bg-emerald-400 transition-colors press-pop"
                  title="Volumes com você prontos para entregar"
                >
                  <Send className="w-4 h-4" />
                  <span>
                    Entregar: <strong>{entregarProntos}</strong>{' '}
                    {entregarProntos === 1 ? 'volume pronto' : 'volumes prontos'}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 opacity-80" />
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Atalho rápido de Meus volumes (não-gestor) */}
      {!isGestor && (
        <div className="grid grid-cols-1 gap-3">
          <Button
            onClick={() => navigate('/meus-volumes')}
            className="h-14 rounded-xl bg-white hover:bg-slate-50 text-[#173A5F] border border-slate-200/90 font-semibold shadow-sm justify-between px-5 press-pop"
          >
            <div className="flex items-center gap-3">
              <Package className="w-5 h-5" />
              <span>Meus volumes</span>
            </div>
            <ArrowRight className="w-4 h-4 text-slate-400" />
          </Button>
        </div>
      )}

      {/* Visão do Gestor */}
      {isGestor ? (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-[#173A5F]">Visão Geral</h2>
            <span className="text-xs text-[#5B6675] font-medium">Atualizado em tempo real</span>
          </div>

          {/* Painel do Gestor — 4 Indicadores Operacionais */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold uppercase tracking-wider text-[#173A5F] flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-purple-600" />
                <span>Painel do Gestor</span>
              </h3>
              <span className="text-xs text-slate-500 font-medium">
                Indicadores chave de custódia
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              {/* 1. Valor em trânsito agora */}
              <Card
                onClick={() => navigate('/onde-estao')}
                className="bg-white rounded-2xl border-blue-200/80 shadow-sm hover:shadow-md hover:border-blue-300 transition-all cursor-pointer press-pop overflow-hidden"
              >
                <CardContent className="p-4 sm:p-5 flex flex-col justify-between h-full">
                  <div className="flex items-center justify-between mb-3">
                    <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center">
                      <Truck className="w-5 h-5" />
                    </div>
                    <span className="text-[11px] font-semibold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-full">
                      Custódia ativa
                    </span>
                  </div>
                  <div>
                    <div className="text-2xl sm:text-3xl font-bold text-[#173A5F] truncate">
                      {loadingPainel ? '...' : formatarMoeda(painelGestor.valorEmTransito)}
                    </div>
                    <p className="text-xs font-semibold text-[#5B6675] mt-0.5">
                      Valor em trânsito agora
                    </p>
                    <p className="text-[11px] text-blue-600 mt-1">
                      {painelGestor.qtdVolumesTransito === 1
                        ? '1 volume não encerrado'
                        : `${painelGestor.qtdVolumesTransito} volumes não encerrados`}
                    </p>
                  </div>
                </CardContent>
              </Card>

              {/* 2. Divergências abertas */}
              <Card
                onClick={() => navigate('/onde-estao')}
                className={[
                  'bg-white rounded-2xl shadow-sm hover:shadow-md transition-all cursor-pointer press-pop overflow-hidden',
                  painelGestor.divergenciasAbertas > 0
                    ? 'border-2 border-red-300 bg-red-50/20 hover:border-red-400'
                    : 'border-slate-200/80 hover:border-slate-300',
                ].join(' ')}
              >
                <CardContent className="p-4 sm:p-5 flex flex-col justify-between h-full">
                  <div className="flex items-center justify-between mb-3">
                    <div
                      className={[
                        'w-10 h-10 rounded-xl flex items-center justify-center',
                        painelGestor.divergenciasAbertas > 0
                          ? 'bg-red-100 text-red-700'
                          : 'bg-slate-100 text-slate-600',
                      ].join(' ')}
                    >
                      <AlertTriangle className="w-5 h-5" />
                    </div>
                    <span
                      className={[
                        'text-[11px] font-semibold px-2 py-0.5 rounded-full',
                        painelGestor.divergenciasAbertas > 0
                          ? 'text-red-700 bg-red-100'
                          : 'text-slate-600 bg-slate-100',
                      ].join(' ')}
                    >
                      {painelGestor.divergenciasAbertas > 0 ? 'Ação requerida' : 'Regular'}
                    </span>
                  </div>
                  <div>
                    <div
                      className={[
                        'text-2xl sm:text-3xl font-bold',
                        painelGestor.divergenciasAbertas > 0 ? 'text-red-700' : 'text-[#1C2430]',
                      ].join(' ')}
                    >
                      {loadingPainel ? '...' : painelGestor.divergenciasAbertas}
                    </div>
                    <p className="text-xs font-semibold text-[#5B6675] mt-0.5">
                      Divergências abertas
                    </p>
                    <p
                      className={[
                        'text-[11px] mt-1',
                        painelGestor.divergenciasAbertas > 0
                          ? 'text-red-600 font-medium'
                          : 'text-slate-400',
                      ].join(' ')}
                    >
                      {painelGestor.divergenciasAbertas > 0
                        ? 'Volumes pendentes de resolução'
                        : 'Nenhuma divergência aberta'}
                    </p>
                  </div>
                </CardContent>
              </Card>

              {/* 3. Alertas não lidos */}
              <Card
                onClick={() => navigate('/alertas')}
                className={[
                  'bg-white rounded-2xl shadow-sm hover:shadow-md transition-all cursor-pointer press-pop overflow-hidden',
                  painelGestor.alertasNaoLidos > 0
                    ? 'border-2 border-amber-300 bg-amber-50/20 hover:border-amber-400'
                    : 'border-slate-200/80 hover:border-slate-300',
                ].join(' ')}
              >
                <CardContent className="p-4 sm:p-5 flex flex-col justify-between h-full">
                  <div className="flex items-center justify-between mb-3">
                    <div
                      className={[
                        'w-10 h-10 rounded-xl flex items-center justify-center',
                        painelGestor.alertasNaoLidos > 0
                          ? 'bg-amber-100 text-amber-700'
                          : 'bg-slate-100 text-slate-600',
                      ].join(' ')}
                    >
                      <BellRing className="w-5 h-5" />
                    </div>
                    <span
                      className={[
                        'text-[11px] font-semibold px-2 py-0.5 rounded-full',
                        painelGestor.alertasNaoLidos > 0
                          ? 'text-amber-800 bg-amber-100'
                          : 'text-slate-600 bg-slate-100',
                      ].join(' ')}
                    >
                      Central
                    </span>
                  </div>
                  <div>
                    <div
                      className={[
                        'text-2xl sm:text-3xl font-bold',
                        painelGestor.alertasNaoLidos > 0 ? 'text-amber-800' : 'text-[#1C2430]',
                      ].join(' ')}
                    >
                      {loadingPainel ? '...' : painelGestor.alertasNaoLidos}
                    </div>
                    <p className="text-xs font-semibold text-[#5B6675] mt-0.5">Alertas não lidos</p>
                    <p
                      className={[
                        'text-[11px] mt-1',
                        painelGestor.alertasNaoLidos > 0
                          ? 'text-amber-700 font-medium'
                          : 'text-slate-400',
                      ].join(' ')}
                    >
                      {painelGestor.alertasNaoLidos > 0
                        ? 'Ver avisos operacionais'
                        : 'Nenhum alerta pendente'}
                    </p>
                  </div>
                </CardContent>
              </Card>

              {/* 4. Soma das diferenças do mês */}
              <Card
                onClick={() => navigate('/historico')}
                className={[
                  'bg-white rounded-2xl shadow-sm hover:shadow-md transition-all cursor-pointer press-pop overflow-hidden',
                  painelGestor.diferencasMes > 0
                    ? 'border-purple-200/90 hover:border-purple-300'
                    : 'border-slate-200/80 hover:border-slate-300',
                ].join(' ')}
              >
                <CardContent className="p-4 sm:p-5 flex flex-col justify-between h-full">
                  <div className="flex items-center justify-between mb-3">
                    <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-700 flex items-center justify-center">
                      <TrendingDown className="w-5 h-5" />
                    </div>
                    <span className="text-[11px] font-semibold text-purple-700 bg-purple-50 px-2 py-0.5 rounded-full">
                      Mês atual
                    </span>
                  </div>
                  <div>
                    <div
                      className={[
                        'text-2xl sm:text-3xl font-bold truncate',
                        painelGestor.diferencasMes > 0 ? 'text-purple-900' : 'text-[#1C2430]',
                      ].join(' ')}
                    >
                      {loadingPainel ? '...' : formatarMoeda(painelGestor.diferencasMes)}
                    </div>
                    <p className="text-xs font-semibold text-[#5B6675] mt-0.5">Diferenças no mês</p>
                    <p className="text-[11px] text-purple-700 mt-1">
                      {painelGestor.qtdDiferencasMes === 0
                        ? 'Sem divergência financeira'
                        : painelGestor.qtdDiferencasMes === 1
                          ? '1 conferência/perda registrada'
                          : `${painelGestor.qtdDiferencasMes} conferências/perdas registradas`}
                    </p>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>

          {/* Cards de Métricas Cadastrais */}
          <div className="space-y-3 pt-2">
            <h3 className="text-sm font-bold uppercase tracking-wider text-[#5B6675]">
              Recursos Cadastrados
            </h3>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              {/* Lojas ativas */}
              <Card
                onClick={() => navigate('/lojas')}
                className="bg-white rounded-2xl border-slate-200/80 shadow-sm hover:shadow-md transition-all cursor-pointer press-pop"
              >
                <CardContent className="p-4 sm:p-5 flex flex-col justify-between h-full">
                  <div className="flex items-center justify-between mb-3">
                    <div className="w-10 h-10 rounded-xl bg-blue-50 text-[#173A5F] flex items-center justify-center">
                      <Building2 className="w-5 h-5" />
                    </div>
                    <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                      Ativas
                    </span>
                  </div>
                  <div>
                    <div className="text-2xl sm:text-3xl font-bold text-[#1C2430]">
                      {loadingStats ? '...' : stats.lojasAtivas}
                    </div>
                    <p className="text-xs font-semibold text-[#5B6675] mt-0.5">Lojas cadastradas</p>
                  </div>
                </CardContent>
              </Card>

              {/* Usuários ativos */}
              <Card
                onClick={() => navigate('/usuarios')}
                className="bg-white rounded-2xl border-slate-200/80 shadow-sm hover:shadow-md transition-all cursor-pointer press-pop"
              >
                <CardContent className="p-4 sm:p-5 flex flex-col justify-between h-full">
                  <div className="flex items-center justify-between mb-3">
                    <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center">
                      <Users className="w-5 h-5" />
                    </div>
                    <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                      Ativos
                    </span>
                  </div>
                  <div>
                    <div className="text-2xl sm:text-3xl font-bold text-[#1C2430]">
                      {loadingStats ? '...' : stats.usuariosAtivos}
                    </div>
                    <p className="text-xs font-semibold text-[#5B6675] mt-0.5">
                      Usuários da equipe
                    </p>
                  </div>
                </CardContent>
              </Card>

              {/* Malotes Disponíveis */}
              <Card
                onClick={() => navigate('/malotes')}
                className="bg-white rounded-2xl border-slate-200/80 shadow-sm hover:shadow-md transition-all cursor-pointer press-pop"
              >
                <CardContent className="p-4 sm:p-5 flex flex-col justify-between h-full">
                  <div className="flex items-center justify-between mb-3">
                    <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
                      <CheckCircle2 className="w-5 h-5" />
                    </div>
                    <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                      Livres
                    </span>
                  </div>
                  <div>
                    <div className="text-2xl sm:text-3xl font-bold text-[#1C2430]">
                      {loadingStats ? '...' : stats.malotesDisponiveis}
                    </div>
                    <p className="text-xs font-semibold text-[#5B6675] mt-0.5">
                      Malotes disponíveis
                    </p>
                  </div>
                </CardContent>
              </Card>

              {/* Malotes Em Uso */}
              <Card
                onClick={() => navigate('/malotes')}
                className="bg-white rounded-2xl border-slate-200/80 shadow-sm hover:shadow-md transition-all cursor-pointer press-pop"
              >
                <CardContent className="p-4 sm:p-5 flex flex-col justify-between h-full">
                  <div className="flex items-center justify-between mb-3">
                    <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center">
                      <Clock className="w-5 h-5" />
                    </div>
                    <span className="text-[11px] font-semibold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full">
                      Trânsito
                    </span>
                  </div>
                  <div>
                    <div className="text-2xl sm:text-3xl font-bold text-[#1C2430]">
                      {loadingStats ? '...' : stats.malotesEmUso}
                    </div>
                    <p className="text-xs font-semibold text-[#5B6675] mt-0.5">Malotes em uso</p>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>

          {/* Atalhos Rápidos para o Gestor */}
          <div className="space-y-3 pt-2">
            <h3 className="text-sm font-bold uppercase tracking-wider text-[#5B6675]">
              Ações Rápidas
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Button
                onClick={() => navigate('/usuarios')}
                className="h-14 rounded-xl bg-white hover:bg-slate-50 text-[#173A5F] border border-slate-200/90 justify-between px-5 font-semibold shadow-sm press-pop"
              >
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-700 flex items-center justify-center">
                    <Plus className="w-4 h-4" />
                  </div>
                  <span>Cadastrar Usuário</span>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400" />
              </Button>

              <Button
                onClick={() => navigate('/malotes')}
                className="h-14 rounded-xl bg-white hover:bg-slate-50 text-[#173A5F] border border-slate-200/90 justify-between px-5 font-semibold shadow-sm press-pop"
              >
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center">
                    <Plus className="w-4 h-4" />
                  </div>
                  <span>Cadastrar Malote</span>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400" />
              </Button>

              <Button
                onClick={() => navigate('/lojas')}
                className="h-14 rounded-xl bg-white hover:bg-slate-50 text-[#173A5F] border border-slate-200/90 justify-between px-5 font-semibold shadow-sm press-pop"
              >
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-blue-50 text-[#173A5F] flex items-center justify-center">
                    <Plus className="w-4 h-4" />
                  </div>
                  <span>Cadastrar Loja</span>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400" />
              </Button>
            </div>
          </div>
        </div>
      ) : (
        /* Resumo do dia — Caixa, Motorista, Financeiro e perfis customizados */
        <div className="space-y-6">
          {/* Botão grande de Novo fechamento (quem tem a permissão da tela) */}
          {podeFechamento && (
            <Button
              onClick={() => navigate('/fechamento-novo')}
              className="w-full h-20 rounded-2xl bg-[#E4572E] hover:bg-[#C74822] text-white font-bold text-lg shadow-md justify-between px-6 press-pop"
            >
              <div className="flex items-center gap-3">
                <PackagePlus className="w-7 h-7" />
                <span>Novo fechamento</span>
              </div>
              <ArrowRight className="w-5 h-5 text-white/80" />
            </Button>
          )}

          <div>
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-lg font-bold text-[#173A5F]">Resumo do dia</h2>
              <span className="text-xs text-[#5B6675] font-medium">
                {carregandoResumo ? 'Atualizando...' : 'Atualizado após cada ação'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {isCaixa ? (
                <>
                  {/* Volumes na loja aguardando o motorista — mesmo número do
                      contador "Entregar" do menu */}
                  {podeEntregar && (
                    <Card
                      onClick={() => navigate('/entregar')}
                      className="bg-white rounded-2xl border-slate-200/80 shadow-sm hover:shadow-md hover:border-orange-300 transition-all cursor-pointer press-pop"
                    >
                      <CardContent className="p-5 flex items-center gap-4">
                        <div className="w-12 h-12 rounded-xl bg-orange-50 text-[#E4572E] flex items-center justify-center flex-shrink-0">
                          <Package className="w-6 h-6" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-3xl font-bold text-[#173A5F] leading-none">
                            {entregarProntos}
                          </div>
                          <p className="text-xs font-semibold text-[#5B6675] mt-1.5">
                            Volumes da loja aguardando o motorista
                          </p>
                        </div>
                        <ArrowRight className="w-4 h-4 text-slate-400 ml-auto flex-shrink-0" />
                      </CardContent>
                    </Card>
                  )}

                  {/* Entregas enviadas, aguardando a confirmação de quem recebe */}
                  <Card
                    onClick={() => navigate('/entregar')}
                    className="bg-white rounded-2xl border-slate-200/80 shadow-sm hover:shadow-md hover:border-amber-300 transition-all cursor-pointer press-pop"
                  >
                    <CardContent className="p-5 flex items-center gap-4">
                      <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center flex-shrink-0">
                        <Clock className="w-6 h-6" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-3xl font-bold text-[#173A5F] leading-none">
                          {enviadasAguardando}
                        </div>
                        <p className="text-xs font-semibold text-[#5B6675] mt-1.5">
                          Entregas aguardando confirmação
                        </p>
                      </div>
                      <ArrowRight className="w-4 h-4 text-slate-400 ml-auto flex-shrink-0" />
                    </CardContent>
                  </Card>
                </>
              ) : (
                <>
                  {/* Para receber — entregas aguardando a MINHA confirmação
                      (mesmo número do contador "Receber" do menu) */}
                  {podeReceber && (
                    <Card
                      onClick={() => navigate('/receber')}
                      className="bg-white rounded-2xl border-amber-200/80 shadow-sm hover:shadow-md hover:border-amber-300 transition-all cursor-pointer press-pop"
                    >
                      <CardContent className="p-5 flex flex-col gap-3">
                        <div className="flex items-center gap-3">
                          <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center flex-shrink-0">
                            <PackageCheck className="w-6 h-6" />
                          </div>
                          <div className="min-w-0">
                            <div className="text-3xl font-bold text-[#173A5F] leading-none">
                              {receberPendentes}
                            </div>
                            <p className="text-xs font-semibold text-[#5B6675] mt-1.5">
                              Para receber
                            </p>
                          </div>
                        </div>
                        <p className="text-[11px] text-[#5B6675]">
                          Entregas aguardando a minha confirmação
                        </p>
                        {podeReceber && (
                          <Button
                            onClick={(ev) => {
                              ev.stopPropagation()
                              navigate('/receber')
                            }}
                            className="h-10 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#173A5F] font-semibold text-sm shadow-sm press-pop"
                          >
                            Ir para Receber
                          </Button>
                        )}
                      </CardContent>
                    </Card>
                  )}

                  {/* Comigo — volumes sob a minha responsabilidade, prontos para
                      entregar (mesmo número do contador "Entregar" do menu) */}
                  {podeEntregar && (
                    <Card
                      onClick={() => navigate('/entregar')}
                      className="bg-white rounded-2xl border-emerald-200/80 shadow-sm hover:shadow-md hover:border-emerald-300 transition-all cursor-pointer press-pop"
                    >
                      <CardContent className="p-5 flex flex-col gap-3">
                        <div className="flex items-center gap-3">
                          <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center flex-shrink-0">
                            <Package className="w-6 h-6" />
                          </div>
                          <div className="min-w-0">
                            <div className="text-3xl font-bold text-[#173A5F] leading-none">
                              {entregarProntos}
                            </div>
                            <p className="text-xs font-semibold text-[#5B6675] mt-1.5">Comigo</p>
                          </div>
                        </div>
                        <p className="text-[11px] text-[#5B6675]">
                          Volumes sob a minha responsabilidade
                        </p>
                        <Button
                          onClick={(ev) => {
                            ev.stopPropagation()
                            navigate('/entregar')
                          }}
                          className="h-10 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-white font-semibold text-sm shadow-sm press-pop"
                        >
                          Ir para Entregar
                        </Button>
                      </CardContent>
                    </Card>
                  )}
                </>
              )}
            </div>
          </div>

          <div className="pt-2 flex justify-center">
            <Button
              onClick={() => navigate('/perfil')}
              className="h-14 px-6 rounded-xl bg-[#173A5F] hover:bg-[#0F2A44] text-white font-semibold shadow-md press-pop"
            >
              Editar meu perfil e PIN
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
