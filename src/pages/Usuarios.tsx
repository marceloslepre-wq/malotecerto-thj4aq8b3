import React, { useState, useEffect, useCallback } from 'react'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import {
  Users,
  Search,
  Plus,
  Edit2,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Loader2,
  Store,
  KeyRound,
  ShieldCheck,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from '@/components/ui/dialog'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  listarUsuarios,
  criarUsuario,
  atualizarUsuario,
  alternarAtivoUsuario,
} from '@/services/usuarios'
import { listarLojas } from '@/services/lojas'
import type { UserRecord, Loja } from '@/types/database'
import { rotuloPapel, PAPEIS_USUARIO, formatarData } from '@/lib/formatters'
import pb from '@/lib/pocketbase/client'
import { extractFieldErrors, getErrorMessage } from '@/lib/pocketbase/errors'
import { toast } from '@/hooks/use-toast'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '@/context/AuthContext'
import { AlertTriangle } from 'lucide-react'
import PerfisManager from '@/components/PerfisManager'
import { listarPerfis, type PerfilRecord } from '@/services/perfis'

export default function Usuarios() {
  const { user: usuarioLogado, logout } = useAuth()
  const navigate = useNavigate()
  const [usuarios, setUsuarios] = useState<UserRecord[]>([])
  const [lojas, setLojas] = useState<Loja[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [busca, setBusca] = useState('')
  const [filtroPapel, setFiltroPapel] = useState<string>('todos')
  // Erro de carregamento (ex.: sessão expirada / 401) — distinto de "nenhum
  // usuário encontrado": lista vazia silenciosa era confundida com falta de dados.
  const [erroCarregamento, setErroCarregamento] = useState<string | null>(null)

  // Modal de Criação / Edição
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [editingUser, setEditingUser] = useState<UserRecord | null>(null)
  const [nome, setNome] = useState('')
  const [login, setLogin] = useState('')
  const [senha, setSenha] = useState('')
  const [papel, setPapel] = useState<'caixa' | 'motorista' | 'financeiro' | 'gestor' | 'custom'>(
    'caixa',
  )
  const [perfilId, setPerfilId] = useState<string>('')
  const [perfis, setPerfis] = useState<PerfilRecord[]>([])
  const [lojaId, setLojaId] = useState<string>('')
  const [pin, setPin] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  // Perfis customizados ATIVOS da empresa — alimentam o seletor do formulário.
  const perfisAtivosCustom = perfis.filter((pf) => pf.ativo && !pf.sistema)

  // Erros por campo
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [submitError, setSubmitError] = useState<string | null>(null)

  // Editando o PRÓPRIO usuário logado: exige aviso + relogin se trocar e-mail/senha
  const [editandoProprioUsuario, setEditandoProprioUsuario] = useState(false)
  const isProprioUsuario = (u: UserRecord | null) =>
    !!u && !!usuarioLogado && u.id === usuarioLogado.id
  // Detecta se a edição do próprio usuário muda login (e-mail/username) ou senha
  const propriaEdicaoMudaAcesso =
    editandoProprioUsuario &&
    editingUser &&
    ((login.trim() || '').toLowerCase() !==
      (editingUser.username || editingUser.email || '').toLowerCase() ||
      !!senha)

  // Diálogo de Ativação / Desativação
  const [confirmToggleUser, setConfirmToggleUser] = useState<UserRecord | null>(null)
  const [isToggling, setIsToggling] = useState(false)

  const carregarDados = useCallback(async () => {
    try {
      const [usersData, lojasData, perfisData] = await Promise.all([
        listarUsuarios(filtroPapel === 'todos' ? undefined : filtroPapel),
        listarLojas(true),
        listarPerfis().catch(() => [] as PerfilRecord[]),
      ])
      setUsuarios(usersData)
      setLojas(lojasData)
      setPerfis(perfisData)
      setErroCarregamento(null)
    } catch (err) {
      console.error(err)
      const msg = getErrorMessage(err)
      // Sessão expirada detectada pela guarda do serviço: força o login de
      // novo em vez de deixar a tela travada no erro.
      if (msg.includes('sessão expirou') || msg.includes('Sessão expirou')) {
        logout()
        navigate('/login', { replace: true })
        return
      }
      setErroCarregamento(
        'Não foi possível carregar a lista de usuários. Verifique sua conexão e tente novamente.',
      )
      toast({
        title: 'Erro ao carregar dados',
        description: msg,
        variant: 'destructive',
      })
    } finally {
      setIsLoading(false)
    }
  }, [filtroPapel])

  useEffect(() => {
    carregarDados()

    // Realtime SSE para users
    const unsubPromise = pb.collection('users').subscribe('*', () => {
      carregarDados()
    })

    return () => {
      unsubPromise.then((unsub) => unsub()).catch(() => {})
    }
  }, [carregarDados])

  const abrirModalNovo = () => {
    setEditingUser(null)
    setEditandoProprioUsuario(false)
    setNome('')
    setLogin('')
    setSenha('')
    setPapel('caixa')
    setPerfilId('')
    setLojaId(lojas.length > 0 ? lojas[0].id : '')
    setPin('')
    setFieldErrors({})
    setSubmitError(null)
    setIsModalOpen(true)
  }

  const abrirModalEditar = (u: UserRecord) => {
    setEditingUser(u)
    setEditandoProprioUsuario(isProprioUsuario(u))
    setNome(u.name || '')
    setLogin(u.username || u.email || '')
    setSenha('') // Deixa vazio na edição (opcional)
    if (
      u.role === 'caixa' ||
      u.role === 'motorista' ||
      u.role === 'financeiro' ||
      u.role === 'gestor' ||
      u.role === 'custom'
    ) {
      setPapel(u.role)
    } else {
      setPapel('gestor')
    }
    setPerfilId(u.perfil || (u.expand?.perfil?.id ?? ''))
    setLojaId(u.loja || '')
    setPin(u.pin || '')
    setFieldErrors({})
    setSubmitError(null)
    setIsModalOpen(true)
  }

  const validarFormulario = () => {
    const errors: Record<string, string> = {}

    if (!nome.trim()) {
      errors.nome = 'Nome do usuário é obrigatório.'
    }

    if (!login.trim()) {
      errors.login = 'Informe o e-mail ou nome de usuário.'
    }

    if (!editingUser) {
      if (!senha) {
        errors.senha = 'Senha obrigatória para novo usuário.'
      } else if (senha.length < 8) {
        errors.senha = 'A senha deve ter no mínimo 8 caracteres.'
      }
    } else if (senha && senha.length < 8) {
      errors.senha = 'A senha deve ter no mínimo 8 caracteres.'
    }

    // Validação de PIN (4 a 6 dígitos numéricos)
    if (!pin.trim()) {
      errors.pin = 'PIN de confirmação é obrigatório.'
    } else if (!/^\d{4,6}$/.test(pin.trim())) {
      errors.pin = 'O PIN deve ter de 4 a 6 números.'
    }

    // Regra: PIN diferente da senha (só quando uma NOVA senha foi digitada)!
    if (senha && pin && senha.trim() === pin.trim()) {
      errors.pin = 'O PIN deve ser diferente da senha informada.'
    }

    // Regra: Loja obrigatória para Caixa
    if (papel === 'caixa' && !lojaId) {
      errors.lojaId = 'Informe a loja do caixa.'
    }

    // Regra: papel custom exige um perfil personalizado escolhido
    if (papel === 'custom' && !perfilId) {
      errors.perfil = 'Selecione o perfil personalizado do usuário.'
    }

    setFieldErrors(errors)
    return Object.keys(errors).length === 0
  }

  const handleSalvar = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitError(null)

    if (!validarFormulario()) {
      return
    }

    setIsSubmitting(true)
    try {
      if (editingUser) {
        await atualizarUsuario(editingUser.id, {
          name: nome.trim(),
          login: login.trim(),
          password: senha ? senha : undefined,
          passwordConfirm: senha ? senha : undefined,
          role: papel,
          perfil: papel === 'custom' ? perfilId : '',
          loja: papel === 'caixa' ? lojaId : '',
          pin: pin.trim(),
        })
        toast({
          title: 'Usuário atualizado',
          description: `Os dados de "${nome.trim()}" foram salvos.`,
        })
        // Editou o PRÓPRIO usuário trocando login ou senha: o PocketBase
        // invalida o token da sessão atual. Encerramos a sessão aqui mesmo e
        // mandamos para o login com um aviso claro, em vez de deixar todas as
        // chamadas falharem com 401.
        if (propriaEdicaoMudaAcesso) {
          setIsModalOpen(false)
          logout()
          navigate('/login?dados=alterados', { replace: true })
          return
        }
      } else {
        await criarUsuario({
          name: nome.trim(),
          login: login.trim(),
          password: senha,
          passwordConfirm: senha,
          role: papel,
          perfil: papel === 'custom' ? perfilId : undefined,
          loja: papel === 'caixa' ? lojaId : undefined,
          pin: pin.trim(),
          ativo: true,
        })
        toast({
          title: 'Usuário cadastrado',
          description: `Usuário "${nome.trim()}" cadastrado com sucesso.`,
        })
      }

      setIsModalOpen(false)
      carregarDados()
    } catch (err: unknown) {
      const errosCampos = extractFieldErrors(err)
      const msg = getErrorMessage(err)
      if (msg.toLowerCase().includes('pin')) {
        setFieldErrors((prev) => ({ ...prev, pin: msg }))
      } else if (
        msg.toLowerCase().includes('email') ||
        msg.toLowerCase().includes('username') ||
        msg.toLowerCase().includes('unique')
      ) {
        setFieldErrors((prev) => ({
          ...prev,
          login: 'Este e-mail ou nome de usuário já está em uso.',
        }))
      } else if (Object.keys(errosCampos).length > 0) {
        // Erros por campo vindos do servidor, com rótulos amigáveis em pt-BR
        const rotulos: Record<string, string> = {
          email: 'login',
          username: 'login',
          password: 'senha',
          passwordConfirm: 'senha',
          oldPassword: 'senha',
          pin: 'pin',
          name: 'nome',
          loja: 'lojaId',
          role: 'papel',
        }
        const novosErros: Record<string, string> = {}
        for (const [campo, detalhe] of Object.entries(errosCampos)) {
          const destino = rotulos[campo] || campo
          const mensagemAmigavel =
            destino === 'login'
              ? 'Este e-mail ou nome de usuário já está em uso.'
              : destino === 'senha'
                ? 'Não foi possível alterar a senha. Informe uma nova senha de pelo menos 8 caracteres e tente novamente.'
                : detalhe
          if (novosErros[destino] && novosErros[destino] !== mensagemAmigavel) continue
          novosErros[destino] = mensagemAmigavel
        }
        if (Object.keys(novosErros).length > 0) {
          setFieldErrors((prev) => ({ ...prev, ...novosErros }))
        } else {
          setSubmitError('Não foi possível salvar o usuário. Verifique os dados e tente novamente.')
        }
      } else {
        // Última linha de defesa: erros genéricos do PocketBase ("Failed to
        // create record.") não dizem nada ao usuário — trocamos por texto
        // amigável em pt-BR, com pista sobre a causa mais comum.
        const msgNormalizada = msg.toLowerCase()
        if (
          msgNormalizada.includes('failed to create') ||
          msgNormalizada.includes('failed to update')
        ) {
          setSubmitError(
            'Não foi possível salvar o usuário. Verifique se o e-mail ou nome de usuário já não está cadastrado e tente novamente.',
          )
        } else {
          setSubmitError(msg || 'Erro ao salvar o usuário.')
        }
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleConfirmarToggle = async () => {
    if (!confirmToggleUser) return

    setIsToggling(true)
    try {
      await alternarAtivoUsuario(confirmToggleUser.id, confirmToggleUser.ativo)
      toast({
        title: confirmToggleUser.ativo ? 'Usuário desativado' : 'Usuário reativado',
        description: `O usuário "${confirmToggleUser.name}" agora está ${confirmToggleUser.ativo ? 'inativo e não poderá entrar' : 'ativo'}.`,
      })
      setConfirmToggleUser(null)
      carregarDados()
    } catch (err) {
      toast({
        title: 'Erro ao alterar situação',
        description: getErrorMessage(err),
        variant: 'destructive',
      })
    } finally {
      setIsToggling(false)
    }
  }

  const usuariosFiltrados = usuarios.filter((u) => {
    const termo = busca.toLowerCase()
    const matchBusca =
      u.name?.toLowerCase().includes(termo) ||
      u.email?.toLowerCase().includes(termo) ||
      u.username?.toLowerCase().includes(termo)
    return matchBusca
  })

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Cabeçalho */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#173A5F]">Usuários</h1>
          <p className="text-sm text-[#5B6675]">
            Controle de funcionários, papéis e permissões de acesso
          </p>
        </div>

        <Button
          onClick={abrirModalNovo}
          className="h-14 sm:h-12 px-6 rounded-xl bg-[#173A5F] hover:bg-[#0F2A44] text-white font-semibold shadow-md gap-2 press-pop"
        >
          <Plus className="w-5 h-5" />
          <span>Novo Usuário</span>
        </Button>
      </div>

      {/* Abas: Usuários / Perfis — dentro da mesma tela, sem aba nova no menu lateral */}
      <Tabs defaultValue="usuarios" className="w-full">
        <TabsList className="h-11 bg-white border border-slate-200 rounded-xl p-1 shadow-sm">
          <TabsTrigger
            value="usuarios"
            className="gap-1.5 px-4 rounded-lg text-sm font-semibold data-[state=active]:bg-[#173A5F] data-[state=active]:text-white"
          >
            <Users className="w-4 h-4" />
            Usuários
          </TabsTrigger>
          <TabsTrigger
            value="perfis"
            className="gap-1.5 px-4 rounded-lg text-sm font-semibold data-[state=active]:bg-[#173A5F] data-[state=active]:text-white"
          >
            <ShieldCheck className="w-4 h-4" />
            Perfis
          </TabsTrigger>
        </TabsList>

        <TabsContent value="usuarios" className="mt-5 space-y-6">
          <SecaoUsuarios />
        </TabsContent>

        <TabsContent value="perfis" className="mt-5">
          <PerfisManager aoPerfilSalvo={carregarDados} />
        </TabsContent>
      </Tabs>
    </div>
  )

  function SecaoUsuarios() {
    return (
      <>
        {/* Busca e Filtros de Papel */}
        <div className="space-y-3">
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
              <Search className="h-5 w-5" />
            </div>
            <Input
              type="text"
              placeholder="Buscar por nome, e-mail ou usuário..."
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              className="pl-11 h-12 rounded-xl bg-white border-slate-200 text-base shadow-sm focus-visible:ring-[#173A5F]"
            />
          </div>

          {/* Chips de filtro por papel */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
            <button
              onClick={() => setFiltroPapel('todos')}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors ${
                filtroPapel === 'todos'
                  ? 'bg-[#173A5F] text-white'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
              }`}
            >
              Todos
            </button>
            {Object.entries(PAPEIS_USUARIO).map(([chave, rotulo]) => (
              <button
                key={chave}
                onClick={() => setFiltroPapel(chave)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors ${
                  filtroPapel === chave
                    ? 'bg-[#173A5F] text-white'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
                }`}
              >
                {rotulo}
              </button>
            ))}
          </div>
        </div>

        {/* Lista de Usuários */}
        {isLoading ? (
          <div className="py-12 flex flex-col items-center justify-center text-slate-500">
            <Loader2 className="w-8 h-8 animate-spin mb-2 text-[#173A5F]" />
            <p className="text-sm">Carregando usuários...</p>
          </div>
        ) : erroCarregamento ? (
          <div className="bg-white rounded-2xl p-8 border border-red-200 text-center space-y-3">
            <AlertCircle className="w-12 h-12 text-red-400 mx-auto" />
            <h3 className="text-base font-semibold text-[#1C2430]">Erro ao carregar usuários</h3>
            <p className="text-sm text-[#5B6675]">{erroCarregamento}</p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setIsLoading(true)
                setErroCarregamento(null)
                carregarDados()
              }}
              className="h-10 px-4 rounded-xl text-[#173A5F] border-slate-200 hover:bg-slate-50 gap-1.5 font-medium"
            >
              Tentar novamente
            </Button>
          </div>
        ) : usuariosFiltrados.length === 0 ? (
          <div className="bg-white rounded-2xl p-8 border border-slate-200 text-center space-y-3">
            <Users className="w-12 h-12 text-slate-300 mx-auto" />
            <h3 className="text-base font-semibold text-[#1C2430]">Nenhum usuário encontrado</h3>
            <p className="text-sm text-[#5B6675]">
              Altere os filtros de busca ou cadastre um novo usuário.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {usuariosFiltrados.map((u) => {
              const displayLogin = u.username || u.email
              const papelFormatado = rotuloPapel(u.role)

              return (
                <div
                  key={u.id}
                  className="bg-white rounded-2xl p-5 border border-slate-200/90 shadow-sm flex flex-col justify-between gap-4 transition-all hover:shadow-md"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-3">
                        <div className="w-12 h-12 rounded-full bg-[#173A5F] text-white flex items-center justify-center font-bold text-base flex-shrink-0 shadow-sm">
                          {u.name?.charAt(0)?.toUpperCase() || 'U'}
                        </div>
                        <div className="min-w-0">
                          <h3 className="font-bold text-[#1C2430] text-base leading-tight truncate">
                            {u.name}
                          </h3>
                          <p className="text-xs text-[#5B6675] truncate mt-0.5">{displayLogin}</p>
                        </div>
                      </div>

                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold ${
                          u.ativo
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-slate-100 text-slate-600 border border-slate-200'
                        }`}
                      >
                        {u.ativo ? (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Ativo
                          </>
                        ) : (
                          <>
                            <XCircle className="w-3.5 h-3.5" />
                            Inativo
                          </>
                        )}
                      </span>
                    </div>

                    {/* Detalhes do Usuário */}
                    <div className="mt-4 flex flex-wrap gap-2 text-xs">
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 font-semibold border border-indigo-100">
                        Papel: {papelFormatado}
                      </span>

                      {u.role === 'custom' && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-purple-50 text-purple-700 font-semibold border border-purple-100">
                          {u.expand?.perfil?.nome || u.perfil || 'Perfil personalizado'}
                        </span>
                      )}
                      {u.role === 'caixa' && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 text-[#173A5F] font-semibold border border-blue-100">
                          <Store className="w-3.5 h-3.5" />
                          {u.expand?.loja?.nome || 'Sem loja'}
                        </span>
                      )}

                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-50 text-slate-600 font-mono border border-slate-100">
                        <KeyRound className="w-3.5 h-3.5" />
                        PIN: ••••
                      </span>
                    </div>
                  </div>

                  {/* Ações */}
                  <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => abrirModalEditar(u)}
                      className="h-10 px-3.5 rounded-xl text-slate-700 border-slate-200 hover:bg-slate-50 gap-1.5 font-medium press-pop"
                    >
                      <Edit2 className="w-4 h-4" />
                      Editar
                    </Button>

                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setConfirmToggleUser(u)}
                      className={`h-10 px-3.5 rounded-xl font-medium press-pop ${
                        u.ativo
                          ? 'text-amber-800 border-amber-200 hover:bg-amber-50'
                          : 'text-emerald-700 border-emerald-200 hover:bg-emerald-50'
                      }`}
                    >
                      {u.ativo ? 'Desativar' : 'Ativar'}
                    </Button>
                  </div>
                </div>
              )
            })}
          </div>
        )}

        {/* Modal de Criação / Edição de Usuário */}
        <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
          <DialogContent className="sm:max-w-lg bg-white rounded-2xl p-6 max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="text-lg font-bold text-[#173A5F]">
                {editingUser ? 'Editar Usuário' : 'Novo Usuário'}
              </DialogTitle>
              <DialogDescription className="text-xs text-[#5B6675]">
                Preencha os dados do colaborador. Não existe auto-cadastro.
              </DialogDescription>
            </DialogHeader>

            {/* Aviso quando o gestor edita o PRÓPRIO usuário logado */}
            {editandoProprioUsuario && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 flex items-start gap-2 text-amber-800 text-xs">
                <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                <span>
                  <strong>Você está editando o seu próprio usuário.</strong> Se trocar o e-mail
                  (login) ou a senha, a sessão atual será encerrada imediatamente após salvar e você
                  precisará entrar novamente com os novos dados.
                </span>
              </div>
            )}
            {propriaEdicaoMudaAcesso && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 flex items-start gap-2 text-red-700 text-xs">
                <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                <span>
                  <strong>Você alterou seu login ou senha.</strong> Ao salvar, será desconectado
                  agora e precisará entrar novamente com os novos dados.
                </span>
              </div>
            )}

            {submitError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 flex items-start gap-2 text-red-700 text-xs">
                <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                <span>{submitError}</span>
              </div>
            )}

            <form onSubmit={handleSalvar} className="space-y-4 pt-1">
              {/* Nome Completo */}
              <div>
                <Label htmlFor="nome" className="text-sm font-semibold text-[#1C2430] mb-1 block">
                  Nome completo *
                </Label>
                <Input
                  id="nome"
                  type="text"
                  placeholder="ex.: Maria Silva"
                  value={nome}
                  onChange={(e) => {
                    setNome(e.target.value)
                    if (fieldErrors.nome) setFieldErrors((prev) => ({ ...prev, nome: '' }))
                  }}
                  className="h-[52px] rounded-xl text-base border-slate-300 focus-visible:ring-[#173A5F]"
                  disabled={isSubmitting}
                />
                {fieldErrors.nome && (
                  <p className="text-xs text-[#C0392B] mt-1 font-medium">{fieldErrors.nome}</p>
                )}
              </div>

              {/* Login (E-mail ou Usuário) */}
              <div>
                <Label htmlFor="login" className="text-sm font-semibold text-[#1C2430] mb-1 block">
                  Login (E-mail ou Usuário) *
                </Label>
                <Input
                  id="login"
                  type="text"
                  placeholder="ex.: maria@empresa.com ou maria.caixa"
                  value={login}
                  onChange={(e) => {
                    setLogin(e.target.value)
                    if (fieldErrors.login) setFieldErrors((prev) => ({ ...prev, login: '' }))
                  }}
                  className="h-[52px] rounded-xl text-base border-slate-300 focus-visible:ring-[#173A5F]"
                  disabled={isSubmitting}
                />
                <p className="text-[11px] text-[#5B6675] mt-1">
                  Se contiver "@", é salvo como e-mail; caso contrário, como nome de usuário.
                </p>
                {fieldErrors.login && (
                  <p className="text-xs text-[#C0392B] mt-1 font-medium">{fieldErrors.login}</p>
                )}
              </div>

              {/* Senha */}
              <div>
                <Label htmlFor="senha" className="text-sm font-semibold text-[#1C2430] mb-1 block">
                  {editingUser
                    ? 'Senha (deixe em branco para não alterar)'
                    : 'Senha de Acesso * (mínimo 8 dígitos)'}
                </Label>
                <Input
                  id="senha"
                  type="password"
                  placeholder={editingUser ? '••••••••' : 'Defina a senha inicial'}
                  value={senha}
                  onChange={(e) => {
                    setSenha(e.target.value)
                    if (fieldErrors.senha) setFieldErrors((prev) => ({ ...prev, senha: '' }))
                  }}
                  className="h-[52px] rounded-xl text-base border-slate-300 focus-visible:ring-[#173A5F]"
                  disabled={isSubmitting}
                />
                {fieldErrors.senha && (
                  <p className="text-xs text-[#C0392B] mt-1 font-medium">{fieldErrors.senha}</p>
                )}
              </div>

              {/* Papel */}
              <div>
                <Label className="text-sm font-semibold text-[#1C2430] mb-1 block">
                  Papel do Usuário *
                </Label>
                <Select
                  value={papel}
                  onValueChange={(val) => {
                    setPapel(val as typeof papel)
                    if (fieldErrors.papel) setFieldErrors((prev) => ({ ...prev, papel: '' }))
                    if (val !== 'caixa' && fieldErrors.lojaId) {
                      setFieldErrors((prev) => ({ ...prev, lojaId: '' }))
                    }
                  }}
                  disabled={isSubmitting}
                >
                  <SelectTrigger className="h-[52px] rounded-xl text-base border-slate-300">
                    <SelectValue placeholder="Selecione o papel" />
                  </SelectTrigger>
                  <SelectContent className="bg-white">
                    <SelectItem value="caixa">Caixa (cadastra volumes na loja)</SelectItem>
                    <SelectItem value="motorista">
                      Motorista (retira e transporta volumes)
                    </SelectItem>
                    <SelectItem value="financeiro">Financeiro (recebe no galpão)</SelectItem>
                    <SelectItem value="gestor">Gestor (acesso total e administração)</SelectItem>
                    {perfisAtivosCustom.length > 0 && (
                      <SelectItem value="custom" disabled={perfisAtivosCustom.length === 0}>
                        Perfil personalizado (permissões por tela)
                      </SelectItem>
                    )}
                  </SelectContent>
                </Select>
                {papel === 'custom' && (
                  <div className="mt-2 p-3.5 bg-indigo-50/70 border border-indigo-200/80 rounded-xl space-y-1.5 animate-fade-in">
                    <Label className="text-sm font-semibold text-[#173A5F] block">
                      Perfil personalizado *
                    </Label>
                    <Select
                      value={perfilId}
                      onValueChange={(val) => {
                        setPerfilId(val)
                        if (fieldErrors.perfil) setFieldErrors((prev) => ({ ...prev, perfil: '' }))
                      }}
                      disabled={isSubmitting}
                    >
                      <SelectTrigger className="h-[50px] rounded-xl text-base bg-white border-slate-300">
                        <SelectValue placeholder="Selecione o perfil" />
                      </SelectTrigger>
                      <SelectContent className="bg-white">
                        {perfisAtivosCustom.map((pf) => (
                          <SelectItem key={pf.id} value={pf.id}>
                            {pf.nome}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {fieldErrors.perfil && (
                      <p className="text-xs text-[#C0392B] font-medium">{fieldErrors.perfil}</p>
                    )}
                  </div>
                )}
              </div>

              {/* Loja (obrigatória apenas se Caixa) */}
              {papel === 'caixa' && (
                <div className="p-3.5 bg-blue-50/70 border border-blue-200/80 rounded-xl space-y-1.5 animate-fade-in">
                  <Label className="text-sm font-semibold text-[#173A5F] block">
                    Loja do Caixa *
                  </Label>
                  <Select
                    value={lojaId}
                    onValueChange={(val) => {
                      setLojaId(val)
                      if (fieldErrors.lojaId) setFieldErrors((prev) => ({ ...prev, lojaId: '' }))
                    }}
                    disabled={isSubmitting}
                  >
                    <SelectTrigger className="h-[50px] rounded-xl text-base bg-white border-slate-300">
                      <SelectValue placeholder="Selecione a loja em que atua" />
                    </SelectTrigger>
                    <SelectContent className="bg-white">
                      {lojas.map((loja) => (
                        <SelectItem key={loja.id} value={loja.id}>
                          {loja.nome}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {fieldErrors.lojaId && (
                    <p className="text-xs text-[#C0392B] font-medium">{fieldErrors.lojaId}</p>
                  )}
                </div>
              )}

              {/* PIN de confirmação (4 a 6 números, diferente da senha) */}
              <div>
                <Label htmlFor="pin" className="text-sm font-semibold text-[#1C2430] mb-1 block">
                  PIN de confirmação (4 a 6 números) *
                </Label>
                <Input
                  id="pin"
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  maxLength={6}
                  placeholder="ex.: 4821"
                  value={pin}
                  onChange={(e) => {
                    const valorNumerico = e.target.value.replace(/\D/g, '')
                    setPin(valorNumerico)
                    if (fieldErrors.pin) setFieldErrors((prev) => ({ ...prev, pin: '' }))
                  }}
                  className="h-[52px] rounded-xl font-mono text-base border-slate-300 tracking-widest focus-visible:ring-[#173A5F]"
                  disabled={isSubmitting}
                />
                <p className="text-[11px] text-[#5B6675] mt-1">
                  Usado para confirmar transferências de custódia. Deve ser{' '}
                  <strong>diferente da senha</strong>.
                </p>
                {fieldErrors.pin && (
                  <p className="text-xs text-[#C0392B] mt-1 font-medium">{fieldErrors.pin}</p>
                )}
              </div>

              <DialogFooter className="pt-3 gap-2 sm:gap-0">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setIsModalOpen(false)}
                  className="h-12 rounded-xl border-slate-200"
                  disabled={isSubmitting}
                >
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  disabled={isSubmitting}
                  className="h-12 rounded-xl bg-[#173A5F] hover:bg-[#0F2A44] text-white font-semibold press-pop"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      Salvando...
                    </>
                  ) : editingUser ? (
                    'Salvar Alterações'
                  ) : (
                    'Cadastrar Usuário'
                  )}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>

        {/* Diálogo de Confirmação para Desativar / Ativar Usuário (NUNCA APAGAR) */}
        <AlertDialog
          open={!!confirmToggleUser}
          onOpenChange={(open) => !open && setConfirmToggleUser(null)}
        >
          <AlertDialogContent className="bg-white rounded-2xl p-6 sm:max-w-md">
            <AlertDialogHeader>
              <AlertDialogTitle className="text-lg font-bold text-[#173A5F]">
                {confirmToggleUser?.ativo ? 'Desativar Usuário?' : 'Reativar Usuário?'}
              </AlertDialogTitle>
              <AlertDialogDescription className="text-sm text-[#5B6675] leading-relaxed">
                {confirmToggleUser?.ativo ? (
                  <>
                    O colaborador <strong>"{confirmToggleUser?.name}"</strong> será desativado e{' '}
                    <strong>não conseguirá mais fazer login no sistema</strong>. Seus históricos e
                    auditorias de transferências serão preservados.
                  </>
                ) : (
                  <>
                    O colaborador <strong>"{confirmToggleUser?.name}"</strong> terá o acesso
                    restabelecido e poderá entrar normalmente.
                  </>
                )}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter className="pt-2">
              <AlertDialogCancel disabled={isToggling} className="h-12 rounded-xl">
                Cancelar
              </AlertDialogCancel>
              <AlertDialogAction
                onClick={handleConfirmarToggle}
                disabled={isToggling}
                className={`h-12 rounded-xl font-semibold text-white ${
                  confirmToggleUser?.ativo
                    ? 'bg-amber-700 hover:bg-amber-800'
                    : 'bg-emerald-700 hover:bg-emerald-800'
                }`}
              >
                {isToggling
                  ? 'Aguarde...'
                  : confirmToggleUser?.ativo
                    ? 'Sim, Desativar Acesso'
                    : 'Sim, Reativar Acesso'}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </>
    )
  }
}
