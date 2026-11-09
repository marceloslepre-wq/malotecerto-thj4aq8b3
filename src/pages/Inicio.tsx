import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '@/context/AuthContext'
import {
  Building2,
  Users,
  Briefcase,
  CheckCircle2,
  Clock,
  Plus,
  ArrowRight,
  ShieldAlert,
  Sparkles,
  Info,
  PackagePlus,
  Package,
} from 'lucide-react'
import { rotuloPapel } from '@/lib/formatters'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import pb from '@/lib/pocketbase/client'
import { useContadoresOperacionais } from '@/hooks/useContadoresOperacionais'
import { PackageCheck, Send } from 'lucide-react'

export default function Inicio() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const { receberPendentes, entregarProntos } = useContadoresOperacionais(user)

  const [stats, setStats] = useState({
    lojasAtivas: 0,
    usuariosAtivos: 0,
    malotesDisponiveis: 0,
    malotesEmUso: 0,
  })
  const [loadingStats, setLoadingStats] = useState(false)

  const isGestor = user?.role === 'gestor'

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

  return (
    <div className="space-y-6 animate-fade-in">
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

      {/* Atalhos de volumes (Caixa e Gestor) */}
      {(isGestor || user?.role === 'caixa') && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Button
            onClick={() => navigate('/fechamento-novo')}
            className="h-14 rounded-xl bg-[#E4572E] hover:bg-[#C74822] text-white font-semibold shadow-md justify-between px-5 press-pop"
          >
            <div className="flex items-center gap-3">
              <PackagePlus className="w-5 h-5" />
              <span>Novo fechamento</span>
            </div>
            <ArrowRight className="w-4 h-4 text-white/70" />
          </Button>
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

      {/* Atalho Meus volumes (Motorista e Financeiro) */}
      {!isGestor && user?.role !== 'caixa' && (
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

          {/* Cards de Métricas */}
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
                  <p className="text-xs font-semibold text-[#5B6675] mt-0.5">Usuários da equipe</p>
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
                  <p className="text-xs font-semibold text-[#5B6675] mt-0.5">Malotes disponíveis</p>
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
        /* Visão para Caixa, Motorista e Financeiro */
        <div className="space-y-6">
          <div className="bg-white rounded-2xl p-6 sm:p-8 border border-slate-200 shadow-sm text-center max-w-xl mx-auto space-y-4">
            <div className="w-16 h-16 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto">
              <Info className="w-8 h-8" />
            </div>

            <div className="space-y-2">
              <h3 className="text-xl font-bold text-[#173A5F]">Telas operacionais em preparação</h3>
              <p className="text-sm text-[#5B6675] leading-relaxed">
                <span>
                  Você está conectado como <strong>{rotuloPapel(user?.role)}</strong>
                </span>
                {user?.expand?.loja?.nome ? (
                  <span>
                    {' '}
                    da loja <strong>{user.expand.loja.nome}</strong>
                  </span>
                ) : null}
                <span>
                  . As telas de lançamento e conferência de envelopes e malotes (volumes) chegarão
                  nos próximos passos do sistema.
                </span>
              </p>
            </div>

            <div className="pt-2">
              <Button
                onClick={() => navigate('/perfil')}
                className="h-14 px-6 rounded-xl bg-[#173A5F] hover:bg-[#0F2A44] text-white font-semibold shadow-md press-pop"
              >
                Editar meu perfil e PIN
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
