import React, { useState, useEffect, useMemo, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '@/context/AuthContext'
import {
  ShieldCheck,
  Building,
  KeyRound,
  AlertTriangle,
  Layers,
  Plus,
  Edit2,
  Power,
  Search,
  CheckCircle2,
  XCircle,
  Crown,
  LogOut,
  Sparkles,
  Users,
  Store,
  DollarSign,
  Loader2,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Switch } from '@/components/ui/switch'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { useToast } from '@/hooks/use-toast'
import { formatarMoeda, formatarData } from '@/lib/formatters'
import { listarEmpresas } from '@/services/empresas'
import {
  listarPlanos,
  criarPlano,
  atualizarPlano,
  alternarAtivoPlano,
  listarLicencas,
  type SalvarPlanoInput,
} from '@/services/planos'
import type { Empresa, Plano, Licenca } from '@/types/database'
import LicencasMaster from './LicencasMaster'

export function MasterPainel() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const { toast } = useToast()

  // Estados principais
  const [empresas, setEmpresas] = useState<Empresa[]>([])
  const [planos, setPlanos] = useState<Plano[]>([])
  const [licencas, setLicencas] = useState<Licenca[]>([])
  const [carregando, setCarregando] = useState(true)

  // Filtros de busca
  const [buscaPlano, setBuscaPlano] = useState('')
  const [buscaEmpresa, setBuscaEmpresa] = useState('')

  // Modal de Criação / Edição de Plano
  const [modalPlanoAberto, setModalPlanoAberto] = useState(false)
  const [planoEmEdicao, setPlanoEmEdicao] = useState<Plano | null>(null)
  const [salvandoPlano, setSalvandoPlano] = useState(false)
  const [formPlano, setFormPlano] = useState<SalvarPlanoInput>({
    nome: '',
    descricao: '',
    valor_mensal: 0,
    limite_usuarios: 0,
    limite_lojas: 0,
    ativo: true,
    exclusivo_master: false,
  })

  // Carrega dados do painel
  const carregarDados = useCallback(async () => {
    setCarregando(true)
    try {
      const [listaEmpresas, listaPlanos, listaLicencas] = await Promise.all([
        listarEmpresas(),
        listarPlanos(),
        listarLicencas(),
      ])
      setEmpresas(listaEmpresas)
      setPlanos(listaPlanos)
      setLicencas(listaLicencas)
    } catch (err) {
      console.error('Erro ao carregar dados do painel master:', err)
      toast({
        title: 'Erro ao carregar',
        description: 'Não foi possível buscar todos os dados do SaaS.',
        variant: 'destructive',
      })
    } finally {
      setCarregando(false)
    }
  }, [toast])

  useEffect(() => {
    carregarDados()
  }, [carregarDados])

  // Cartões-resumo
  const totalEmpresas = empresas.length
  const empresasAtivas = useMemo(() => empresas.filter((e) => e.ativo).length, [empresas])

  const licencasAtivas = useMemo(() => {
    return licencas.filter((l) => l.status === 'ativa' && l.ativo !== false).length
  }, [licencas])

  const licencasExpiradas = useMemo(() => {
    return licencas.filter((l) => l.status === 'expirada').length
  }, [licencas])

  const planosEmUso = useMemo(() => {
    const planosIdsComLicenca = new Set(licencas.map((l) => l.plano).filter(Boolean))
    return planosIdsComLicenca.size
  }, [licencas])

  // Distribuição por plano
  const distribuicaoPlanos = useMemo(() => {
    const mapa: Record<string, { nome: string; total: number; valor: number }> = {}
    planos.forEach((p) => {
      mapa[p.id] = { nome: p.nome, total: 0, valor: p.valor_mensal || 0 }
    })
    licencas.forEach((l) => {
      if (l.plano && mapa[l.plano]) {
        mapa[l.plano].total += 1
      }
    })
    return Object.values(mapa)
  }, [planos, licencas])

  // Planos filtrados
  const planosFiltrados = useMemo(() => {
    const termo = buscaPlano.toLowerCase().trim()
    if (!termo) return planos
    return planos.filter(
      (p) =>
        p.nome.toLowerCase().includes(termo) || (p.descricao || '').toLowerCase().includes(termo),
    )
  }, [planos, buscaPlano])

  // Empresas filtradas
  const empresasFiltradas = useMemo(() => {
    const termo = buscaEmpresa.toLowerCase().trim()
    if (!termo) return empresas
    return empresas.filter(
      (e) =>
        e.razao_social.toLowerCase().includes(termo) ||
        (e.nome_fantasia || '').toLowerCase().includes(termo) ||
        (e.cnpj || '').includes(termo),
    )
  }, [empresas, buscaEmpresa])

  // Ações do Modal de Plano
  const abrirCriacaoPlano = () => {
    setPlanoEmEdicao(null)
    setFormPlano({
      nome: '',
      descricao: '',
      valor_mensal: 199,
      limite_usuarios: 10,
      limite_lojas: 3,
      ativo: true,
      exclusivo_master: false,
    })
    setModalPlanoAberto(true)
  }

  const abrirEdicaoPlano = (p: Plano) => {
    setPlanoEmEdicao(p)
    setFormPlano({
      nome: p.nome,
      descricao: p.descricao || '',
      valor_mensal: p.valor_mensal ?? 0,
      limite_usuarios: p.limite_usuarios ?? 0,
      limite_lojas: p.limite_lojas ?? 0,
      ativo: p.ativo !== false,
      exclusivo_master: Boolean(p.exclusivo_master),
    })
    setModalPlanoAberto(true)
  }

  const handleSalvarPlano = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!formPlano.nome.trim()) {
      toast({
        title: 'Nome obrigatório',
        description: 'Informe o nome do plano.',
        variant: 'destructive',
      })
      return
    }

    setSalvandoPlano(true)
    try {
      if (planoEmEdicao) {
        await atualizarPlano(planoEmEdicao.id, formPlano)
        toast({
          title: 'Plano atualizado',
          description: `O plano "${formPlano.nome}" foi atualizado com sucesso.`,
        })
      } else {
        await criarPlano(formPlano)
        toast({
          title: 'Plano criado',
          description: `O plano "${formPlano.nome}" foi cadastrado no catálogo.`,
        })
      }
      setModalPlanoAberto(false)
      carregarDados()
    } catch (err) {
      console.error('Erro ao salvar plano:', err)
      toast({
        title: 'Erro ao salvar',
        description: 'Não foi possível gravar o plano. Tente novamente.',
        variant: 'destructive',
      })
    } finally {
      setSalvandoPlano(false)
    }
  }

  const handleAlternarAtivoPlano = async (plano: Plano) => {
    const novoStatus = !plano.ativo
    try {
      await alternarAtivoPlano(plano.id, plano.ativo)
      setPlanos((prev) => prev.map((p) => (p.id === plano.id ? { ...p, ativo: novoStatus } : p)))
      toast({
        title: novoStatus ? 'Plano ativado' : 'Plano desativado',
        description: `O plano "${plano.nome}" foi ${novoStatus ? 'ativado' : 'desativado'}.`,
      })
    } catch (err) {
      console.error('Erro ao alterar status do plano:', err)
      toast({
        title: 'Erro ao alterar status',
        description: 'Não foi possível alterar o status do plano.',
        variant: 'destructive',
      })
    }
  }

  return (
    <div className="min-h-screen bg-[#0F1E2E] text-slate-100 flex flex-col font-sans">
      {/* HEADER SUPERIOR MASTER */}
      <header className="bg-[#172A3D] border-b border-white/10 px-4 sm:px-8 py-4 sticky top-0 z-30 shadow-md">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#E4572E] to-amber-500 flex items-center justify-center text-white shadow-lg ring-2 ring-white/10">
              <Crown className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg sm:text-xl font-bold tracking-tight text-white leading-tight">
                  Painel Master do SaaS
                </h1>
                <Badge className="bg-amber-400 text-slate-900 hover:bg-amber-300 font-bold text-[10px] uppercase tracking-wider">
                  Dono do Sistema
                </Badge>
              </div>
              <p className="text-xs text-slate-400">
                Controle de Envelopes & Malotes · Gestão Global de Clientes e Planos
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden sm:block text-right">
              <p className="text-xs font-semibold text-white">
                {user?.name || 'Administrador Master'}
              </p>
              <p className="text-[11px] text-amber-300 font-mono">
                {user?.email || 'master@controleenvelopes.com'}
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={logout}
              className="border-white/20 bg-white/5 hover:bg-white/10 text-white hover:text-white rounded-xl gap-2 h-10"
            >
              <LogOut className="w-4 h-4 text-red-400" />
              <span className="hidden sm:inline">Sair</span>
            </Button>
          </div>
        </div>
      </header>

      {/* CONTEÚDO PRINCIPAL */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-8 py-6 space-y-8">
        {/* BOAS-VINDAS / ALERTA DO MASTER */}
        <div className="bg-gradient-to-r from-[#173A5F] via-[#1E456E] to-[#122A42] border border-white/10 rounded-2xl p-5 sm:p-6 shadow-xl relative overflow-hidden">
          <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-amber-300 text-xs font-bold uppercase tracking-wider mb-1">
                <Sparkles className="w-4 h-4" />
                Ambiente Multi-tenant Isolado
              </div>
              <h2 className="text-xl sm:text-2xl font-bold text-white">
                Visão Executiva do Negócio
              </h2>
              <p className="text-sm text-slate-300 mt-1 max-w-2xl">
                Seu usuário não possui vínculo com nenhuma empresa específica. Você tem acesso
                irrestrito ao catálogo de planos, licenças e clientes cadastrados em toda a
                plataforma.
              </p>
            </div>
            <div className="flex-shrink-0 flex items-center gap-3">
              <Button
                onClick={abrirCriacaoPlano}
                className="bg-[#E4572E] hover:bg-[#cf4620] text-white font-semibold rounded-xl h-11 px-5 shadow-lg press-pop"
              >
                <Plus className="w-4 h-4 mr-2" />
                Novo Plano
              </Button>
            </div>
          </div>
        </div>

        {/* CARTÕES-RESUMO */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Card Clientes */}
          <Card className="bg-[#172A3D] border-white/10 text-white shadow-md rounded-2xl">
            <CardContent className="p-5 flex items-center justify-between">
              <div>
                <p className="text-xs uppercase font-semibold text-slate-400 tracking-wider">
                  Clientes Cadastrados
                </p>
                <div className="flex items-baseline gap-2 mt-1">
                  <span className="text-3xl font-extrabold text-white">{totalEmpresas}</span>
                  <span className="text-xs text-emerald-400 font-medium">
                    ({empresasAtivas} ativos)
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 mt-1">Empresas e filiais no SaaS</p>
              </div>
              <div className="w-12 h-12 rounded-xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-400">
                <Building className="w-6 h-6" />
              </div>
            </CardContent>
          </Card>

          {/* Card Licenças Ativas */}
          <Card className="bg-[#172A3D] border-white/10 text-white shadow-md rounded-2xl">
            <CardContent className="p-5 flex items-center justify-between">
              <div>
                <p className="text-xs uppercase font-semibold text-slate-400 tracking-wider">
                  Licenças Ativas
                </p>
                <div className="flex items-baseline gap-2 mt-1">
                  <span className="text-3xl font-extrabold text-emerald-400">{licencasAtivas}</span>
                </div>
                <p className="text-[11px] text-slate-400 mt-1">Assinaturas vigentes</p>
              </div>
              <div className="w-12 h-12 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
                <CheckCircle2 className="w-6 h-6" />
              </div>
            </CardContent>
          </Card>

          {/* Card Licenças Expiradas */}
          <Card className="bg-[#172A3D] border-white/10 text-white shadow-md rounded-2xl">
            <CardContent className="p-5 flex items-center justify-between">
              <div>
                <p className="text-xs uppercase font-semibold text-slate-400 tracking-wider">
                  Licenças Expiradas
                </p>
                <div className="flex items-baseline gap-2 mt-1">
                  <span className="text-3xl font-extrabold text-amber-400">
                    {licencasExpiradas}
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 mt-1">Necessitam de renovação</p>
              </div>
              <div className="w-12 h-12 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400">
                <AlertTriangle className="w-6 h-6" />
              </div>
            </CardContent>
          </Card>

          {/* Card Planos em Uso */}
          <Card className="bg-[#172A3D] border-white/10 text-white shadow-md rounded-2xl">
            <CardContent className="p-5 flex items-center justify-between">
              <div>
                <p className="text-xs uppercase font-semibold text-slate-400 tracking-wider">
                  Planos no Catálogo
                </p>
                <div className="flex items-baseline gap-2 mt-1">
                  <span className="text-3xl font-extrabold text-white">{planos.length}</span>
                  <span className="text-xs text-blue-300 font-medium">
                    ({planosEmUso} com clientes)
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 mt-1">Opções comerciais ativas</p>
              </div>
              <div className="w-12 h-12 rounded-xl bg-purple-500/10 border border-purple-500/20 flex items-center justify-center text-purple-400">
                <Layers className="w-6 h-6" />
              </div>
            </CardContent>
          </Card>
        </section>

        {/* ABAS: CATÁLOGO DE PLANOS, CLIENTES E DISTRIBUIÇÃO */}
        <Tabs defaultValue="planos" className="w-full space-y-6">
          <TabsList className="bg-[#172A3D] border border-white/10 p-1 rounded-xl">
            <TabsTrigger
              value="planos"
              className="data-[state=active]:bg-[#E4572E] data-[state=active]:text-white rounded-lg px-4 py-2 font-semibold text-sm text-slate-300"
            >
              <Layers className="w-4 h-4 mr-2" />
              Catálogo de Planos ({planos.length})
            </TabsTrigger>
            <TabsTrigger
              value="clientes"
              className="data-[state=active]:bg-[#E4572E] data-[state=active]:text-white rounded-lg px-4 py-2 font-semibold text-sm text-slate-300"
            >
              <Building className="w-4 h-4 mr-2" />
              Empresas / Clientes ({empresas.length})
            </TabsTrigger>
            <TabsTrigger
              value="licencas"
              className="data-[state=active]:bg-[#E4572E] data-[state=active]:text-white rounded-lg px-4 py-2 font-semibold text-sm text-slate-300"
            >
              <KeyRound className="w-4 h-4 mr-2" />
              Licenças de Clientes ({licencas.length})
            </TabsTrigger>
            <TabsTrigger
              value="distribuicao"
              className="data-[state=active]:bg-[#E4572E] data-[state=active]:text-white rounded-lg px-4 py-2 font-semibold text-sm text-slate-300"
            >
              <DollarSign className="w-4 h-4 mr-2" />
              Distribuição por Planos
            </TabsTrigger>
          </TabsList>

          {/* ABA: LICENÇAS DE CLIENTES */}
          <TabsContent value="licencas" className="space-y-4">
            <LicencasMaster />
          </TabsContent>

          {/* ABA 1: CATÁLOGO DE PLANOS */}
          <TabsContent value="planos" className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative w-full sm:max-w-sm">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <Input
                  type="text"
                  placeholder="Buscar plano pelo nome ou descrição..."
                  value={buscaPlano}
                  onChange={(e) => setBuscaPlano(e.target.value)}
                  className="pl-9 bg-[#172A3D] border-white/10 text-white placeholder:text-slate-500 rounded-xl"
                />
              </div>
              <Button
                onClick={abrirCriacaoPlano}
                className="bg-[#E4572E] hover:bg-[#cf4620] text-white rounded-xl h-10 font-semibold press-pop"
              >
                <Plus className="w-4 h-4 mr-1.5" />
                Adicionar Plano
              </Button>
            </div>

            {carregando ? (
              <div className="p-12 text-center text-slate-400 flex flex-col items-center justify-center gap-2">
                <Loader2 className="w-6 h-6 animate-spin text-amber-400" />
                <p>Carregando catálogo de planos...</p>
              </div>
            ) : planosFiltrados.length === 0 ? (
              <div className="p-12 text-center bg-[#172A3D] border border-white/10 rounded-2xl text-slate-400">
                <Layers className="w-12 h-12 mx-auto text-slate-500 mb-2" />
                <p className="text-base font-semibold text-white">Nenhum plano encontrado</p>
                <p className="text-xs text-slate-400 mt-1">
                  Cadastre novos planos comerciais para o SaaS ou ajuste o filtro de busca.
                </p>
                <Button
                  onClick={abrirCriacaoPlano}
                  className="mt-4 bg-[#E4572E] text-white rounded-xl text-sm"
                >
                  Cadastrar Primeiro Plano
                </Button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {planosFiltrados.map((plano) => (
                  <Card
                    key={plano.id}
                    className={`bg-[#172A3D] border rounded-2xl overflow-hidden transition-all ${
                      plano.ativo
                        ? 'border-white/10 hover:border-white/20'
                        : 'border-red-500/20 opacity-70'
                    }`}
                  >
                    <div className="p-5 space-y-4">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <h3 className="font-bold text-base text-white">{plano.nome}</h3>
                            {plano.exclusivo_master && (
                              <Badge className="bg-purple-500/20 text-purple-300 border-purple-500/40 text-[10px]">
                                Exclusivo Master
                              </Badge>
                            )}
                          </div>
                          <p className="text-xs text-slate-400 line-clamp-2 mt-1">
                            {plano.descricao || 'Sem descrição cadastrada'}
                          </p>
                        </div>
                        <Badge
                          className={
                            plano.ativo
                              ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                              : 'bg-red-500/20 text-red-300 border-red-500/30'
                          }
                        >
                          {plano.ativo ? 'Ativo' : 'Inativo'}
                        </Badge>
                      </div>

                      <div className="pt-2 border-t border-white/5 flex items-baseline justify-between">
                        <span className="text-xs text-slate-400">Valor mensal:</span>
                        <span className="text-xl font-extrabold text-amber-400 font-mono">
                          {formatarMoeda(plano.valor_mensal)}
                          <span className="text-xs text-slate-400 font-normal">/mês</span>
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-xs text-slate-300 bg-white/5 p-3 rounded-xl">
                        <div className="flex items-center gap-2">
                          <Users className="w-4 h-4 text-blue-400" />
                          <span>
                            {plano.limite_usuarios && plano.limite_usuarios > 0
                              ? `Até ${plano.limite_usuarios} usuários`
                              : 'Usuários ilimitados'}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <Store className="w-4 h-4 text-emerald-400" />
                          <span>
                            {plano.limite_lojas && plano.limite_lojas > 0
                              ? `Até ${plano.limite_lojas} lojas`
                              : 'Lojas ilimitadas'}
                          </span>
                        </div>
                      </div>

                      <div className="pt-2 flex items-center justify-between gap-2 border-t border-white/5">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleAlternarAtivoPlano(plano)}
                          className={`text-xs rounded-lg h-9 px-3 ${
                            plano.ativo
                              ? 'text-red-400 hover:text-red-300 hover:bg-red-500/10'
                              : 'text-emerald-400 hover:text-emerald-300 hover:bg-emerald-500/10'
                          }`}
                        >
                          <Power className="w-3.5 h-3.5 mr-1.5" />
                          {plano.ativo ? 'Desativar' : 'Ativar'}
                        </Button>

                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => abrirEdicaoPlano(plano)}
                          className="border-white/10 bg-white/5 hover:bg-white/10 text-white rounded-lg h-9 px-3 text-xs"
                        >
                          <Edit2 className="w-3.5 h-3.5 mr-1.5 text-amber-400" />
                          Editar
                        </Button>
                      </div>
                    </div>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>

          {/* ABA 2: EMPRESAS / CLIENTES */}
          <TabsContent value="clientes" className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="relative w-full sm:max-w-sm">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <Input
                  type="text"
                  placeholder="Buscar empresa por razão, fantasia ou CNPJ..."
                  value={buscaEmpresa}
                  onChange={(e) => setBuscaEmpresa(e.target.value)}
                  className="pl-9 bg-[#172A3D] border-white/10 text-white placeholder:text-slate-500 rounded-xl"
                />
              </div>
              <p className="text-xs text-slate-400 hidden sm:block">
                Total de {empresasFiltradas.length} cliente(s) listado(s)
              </p>
            </div>

            <div className="bg-[#172A3D] border border-white/10 rounded-2xl overflow-hidden shadow-lg">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm text-slate-200">
                  <thead className="bg-[#112233] text-xs uppercase text-slate-400 border-b border-white/10">
                    <tr>
                      <th className="py-3 px-4 font-semibold">Empresa / Razão Social</th>
                      <th className="py-3 px-4 font-semibold">CNPJ</th>
                      <th className="py-3 px-4 font-semibold">Contato</th>
                      <th className="py-3 px-4 font-semibold">Status</th>
                      <th className="py-3 px-4 font-semibold">Cadastrado em</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {empresasFiltradas.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-slate-400">
                          Nenhuma empresa encontrada com os filtros atuais.
                        </td>
                      </tr>
                    ) : (
                      empresasFiltradas.map((emp) => (
                        <tr key={emp.id} className="hover:bg-white/5 transition-colors">
                          <td className="py-3 px-4">
                            <div className="font-semibold text-white">{emp.razao_social}</div>
                            {emp.nome_fantasia && (
                              <div className="text-xs text-slate-400">{emp.nome_fantasia}</div>
                            )}
                          </td>
                          <td className="py-3 px-4 font-mono text-xs text-slate-300">
                            {emp.cnpj || 'Não informado'}
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-300">
                            <div>{emp.email || '-'}</div>
                            <div className="text-slate-400">{emp.telefone || ''}</div>
                          </td>
                          <td className="py-3 px-4">
                            <Badge
                              className={
                                emp.ativo
                                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                                  : 'bg-red-500/20 text-red-300 border-red-500/30'
                              }
                            >
                              {emp.ativo ? 'Ativa' : 'Inativa'}
                            </Badge>
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-400 font-mono">
                            {formatarData(emp.created)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </TabsContent>

          {/* ABA 3: DISTRIBUIÇÃO POR PLANOS */}
          <TabsContent value="distribuicao" className="space-y-4">
            <Card className="bg-[#172A3D] border-white/10 text-white rounded-2xl p-6">
              <h3 className="text-base font-bold text-white mb-2">
                Resumo Comercial e Distribuição
              </h3>
              <p className="text-xs text-slate-400 mb-6">
                Visão consolidada da adoção de cada plano entre as empresas contratantes.
              </p>

              {distribuicaoPlanos.length === 0 ? (
                <p className="text-sm text-slate-400 text-center py-6">
                  Nenhum plano cadastrado no momento.
                </p>
              ) : (
                <div className="space-y-4">
                  {distribuicaoPlanos.map((item, idx) => (
                    <div
                      key={idx}
                      className="bg-white/5 border border-white/5 rounded-xl p-4 flex items-center justify-between"
                    >
                      <div className="space-y-1">
                        <p className="font-semibold text-white text-sm">{item.nome}</p>
                        <p className="text-xs text-slate-400 font-mono">
                          Valor: {formatarMoeda(item.valor)} / mês
                        </p>
                      </div>
                      <div className="text-right">
                        <span className="text-2xl font-extrabold text-amber-400 font-mono">
                          {item.total}
                        </span>
                        <p className="text-[11px] text-slate-400">assinatura(s) vinculada(s)</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </TabsContent>
        </Tabs>
      </main>

      {/* MODAL DE CRIAÇÃO / EDIÇÃO DE PLANO */}
      <Dialog open={modalPlanoAberto} onOpenChange={setModalPlanoAberto}>
        <DialogContent className="bg-[#172A3D] border-white/10 text-white sm:max-w-lg rounded-2xl shadow-2xl">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold text-white flex items-center gap-2">
              <Layers className="w-5 h-5 text-amber-400" />
              {planoEmEdicao ? 'Editar Plano' : 'Novo Plano no Catálogo'}
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-400">
              Defina os parâmetros comerciais, limites operacionais e visibilidade do plano.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSalvarPlano} className="space-y-4 pt-2">
            <div>
              <Label className="text-xs font-semibold text-slate-200">
                Nome do Plano <span className="text-red-400">*</span>
              </Label>
              <Input
                required
                placeholder="ex.: Plano Padrão, Plano Avançado, Corporativo"
                value={formPlano.nome}
                onChange={(e) => setFormPlano({ ...formPlano, nome: e.target.value })}
                className="mt-1 bg-[#102030] border-white/10 text-white rounded-xl"
              />
            </div>

            <div>
              <Label className="text-xs font-semibold text-slate-200">Descrição / Benefícios</Label>
              <Textarea
                placeholder="Breve resumo dos recursos contemplados no plano..."
                rows={2}
                value={formPlano.descricao}
                onChange={(e) => setFormPlano({ ...formPlano, descricao: e.target.value })}
                className="mt-1 bg-[#102030] border-white/10 text-white rounded-xl text-xs"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <Label className="text-xs font-semibold text-slate-200">Valor Mensal (R$)</Label>
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  value={formPlano.valor_mensal ?? 0}
                  onChange={(e) =>
                    setFormPlano({ ...formPlano, valor_mensal: parseFloat(e.target.value) || 0 })
                  }
                  className="mt-1 bg-[#102030] border-white/10 text-white rounded-xl font-mono text-sm"
                />
              </div>

              <div>
                <Label className="text-xs font-semibold text-slate-200">Limite Usuários</Label>
                <Input
                  type="number"
                  min="0"
                  placeholder="0 = ilimitado"
                  value={formPlano.limite_usuarios ?? 0}
                  onChange={(e) =>
                    setFormPlano({
                      ...formPlano,
                      limite_usuarios: parseInt(e.target.value, 10) || 0,
                    })
                  }
                  className="mt-1 bg-[#102030] border-white/10 text-white rounded-xl font-mono text-sm"
                />
                <p className="text-[10px] text-slate-400 mt-0.5">0 = ilimitado</p>
              </div>

              <div>
                <Label className="text-xs font-semibold text-slate-200">Limite Lojas</Label>
                <Input
                  type="number"
                  min="0"
                  placeholder="0 = ilimitado"
                  value={formPlano.limite_lojas ?? 0}
                  onChange={(e) =>
                    setFormPlano({ ...formPlano, limite_lojas: parseInt(e.target.value, 10) || 0 })
                  }
                  className="mt-1 bg-[#102030] border-white/10 text-white rounded-xl font-mono text-sm"
                />
                <p className="text-[10px] text-slate-400 mt-0.5">0 = ilimitado</p>
              </div>
            </div>

            <div className="pt-2 border-t border-white/10 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <Label className="text-xs font-semibold text-white">
                    Plano Ativo no Catálogo
                  </Label>
                  <p className="text-[11px] text-slate-400">
                    Planos inativos não ficam visíveis para novas contratações.
                  </p>
                </div>
                <Switch
                  checked={formPlano.ativo}
                  onCheckedChange={(val) => setFormPlano({ ...formPlano, ativo: val })}
                />
              </div>

              <div className="flex items-center justify-between">
                <div>
                  <Label className="text-xs font-semibold text-white">Exclusivo Master</Label>
                  <p className="text-[11px] text-slate-400">
                    Reservado apenas para negociações internas do dono do SaaS.
                  </p>
                </div>
                <Switch
                  checked={formPlano.exclusivo_master}
                  onCheckedChange={(val) => setFormPlano({ ...formPlano, exclusivo_master: val })}
                />
              </div>
            </div>

            <DialogFooter className="pt-4 border-t border-white/10 flex items-center justify-end gap-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setModalPlanoAberto(false)}
                className="text-slate-300 hover:text-white hover:bg-white/10 rounded-xl"
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={salvandoPlano}
                className="bg-[#E4572E] hover:bg-[#cf4620] text-white font-semibold rounded-xl px-5"
              >
                {salvandoPlano ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Salvando...
                  </>
                ) : planoEmEdicao ? (
                  'Salvar Alterações'
                ) : (
                  'Criar Plano'
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* FOOTER MASTER */}
      <footer className="border-t border-white/10 py-4 text-center text-xs text-slate-500 font-mono">
        Controle de Envelopes & Malotes · SaaS Master v0.0.57
      </footer>
    </div>
  )
}
export default MasterPainel
