import { useState, useEffect, useRef } from 'react'
import { Outlet, NavLink, useNavigate, useLocation } from 'react-router-dom'
import { useAuth } from '@/context/AuthContext'
import ErrorBoundary from './ErrorBoundary'
import { BotaoInstalarTopo } from '@/components/InstalarApp'
import {
  Home,
  Store,
  Users,
  Briefcase,
  User,
  LogOut,
  ShieldCheck,
  PackagePlus,
  Package,
  Send,
  PackageCheck,
  FileText,
  Bell,
  Settings,
  BarChart3,
  Building,
  ChevronDown,
} from 'lucide-react'
import { ID_EMPRESA_MAE } from '@/services/empresas'
import { cn } from '@/lib/utils'
import { rotuloPapel } from '@/lib/formatters'
import { usuarioPodeAcessar, type TelaPermissao } from '@/services/perfis'
import { Button } from '@/components/ui/button'
import { useContadoresOperacionais } from '@/hooks/useContadoresOperacionais'
import { useAlertasGestor } from '@/hooks/useAlertasGestor'
import { useLogomarca } from '@/hooks/useLogomarca'

export default function Layout() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [isScrolled, setIsScrolled] = useState(false)
  const [menuUsuarioAberto, setMenuUsuarioAberto] = useState(false)
  const refMenuUsuario = useRef<HTMLDivElement>(null)
  const { receberPendentes, entregarProntos } = useContadoresOperacionais(user)
  const { naoLidos: alertasNaoLidos } = useAlertasGestor(user)
  const { urlLogomarca } = useLogomarca()

  // Fecha o menu do usuário ao clicar fora, trocar de rota ou pressionar Esc
  useEffect(() => {
    if (!menuUsuarioAberto) return
    const aoClicarFora = (e: MouseEvent) => {
      if (refMenuUsuario.current && !refMenuUsuario.current.contains(e.target as Node)) {
        setMenuUsuarioAberto(false)
      }
    }
    const aoTocarFora = (e: TouchEvent) => {
      if (refMenuUsuario.current && !refMenuUsuario.current.contains(e.target as Node)) {
        setMenuUsuarioAberto(false)
      }
    }
    const aoEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuUsuarioAberto(false)
    }
    document.addEventListener('mousedown', aoClicarFora)
    document.addEventListener('touchstart', aoTocarFora)
    document.addEventListener('keydown', aoEsc)
    return () => {
      document.removeEventListener('mousedown', aoClicarFora)
      document.removeEventListener('touchstart', aoTocarFora)
      document.removeEventListener('keydown', aoEsc)
    }
  }, [menuUsuarioAberto])

  const sair = () => {
    setMenuUsuarioAberto(false)
    logout()
    navigate('/login', { replace: true })
  }

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 10)
    }
    window.addEventListener('scroll', handleScroll)
    return () => window.removeEventListener('scroll', handleScroll)
  }, [])

  if (!user) {
    return (
      <main className="min-h-screen bg-[#F4F2ED]">
        <Outlet />
      </main>
    )
  }

  const isGestor = user.role === 'gestor'
  const isGestorEmpresaMae = isGestor && user.cliente_id === ID_EMPRESA_MAE
  const isCustom = user.role === 'custom'
  const isCaixa = user.role === 'caixa'

  // Permissões de tela do perfil (coleção perfis): papel "custom" vê só o que
  // o perfil libera; papéis clássicos mantêm as telas padrão do sistema.
  const pode = (tela: TelaPermissao) => usuarioPodeAcessar(user, tela)
  const podeEntregar = pode('entregar')
  const podeReceber = pode('receber')

  // Itens de navegação de acordo com o papel com contadores padronizados
  const navItemsBase: {
    path: string
    label: string
    icon: typeof Home
    badge?: number
    tela: TelaPermissao
  }[] = isGestor
    ? [
        { path: '/inicio', label: 'Início', icon: Home, tela: 'inicio' },
        { path: '/alertas', label: 'Alertas', icon: Bell, badge: alertasNaoLidos, tela: 'alertas' },
        {
          path: '/onde-estao-os-volumes',
          label: 'Onde estão os volumes',
          icon: ShieldCheck,
          tela: 'onde_estao',
        },
        { path: '/gestor/entregas', label: 'Entregas', icon: Send, tela: 'entregas' },
        { path: '/malotes', label: 'Malotes', icon: Briefcase, tela: 'malotes' },
        { path: '/historico', label: 'Histórico', icon: FileText, tela: 'historico' },
        { path: '/relatorios', label: 'Relatórios', icon: BarChart3, tela: 'relatorios' },
        {
          path: '/receber',
          label: 'Receber',
          icon: PackageCheck,
          badge: receberPendentes,
          tela: 'receber',
        },
        { path: '/meus-volumes', label: 'Meus volumes', icon: Package, tela: 'meus_volumes' },
        ...(isGestorEmpresaMae
          ? [
              {
                path: '/empresas',
                label: 'Empresas',
                icon: Building,
                tela: 'usuarios' as TelaPermissao,
              },
            ]
          : []),
        { path: '/lojas', label: 'Lojas', icon: Store, tela: 'lojas' },
        { path: '/usuarios', label: 'Usuários', icon: Users, tela: 'usuarios' },
        { path: '/configuracoes', label: 'Configurações', icon: Settings, tela: 'configuracoes' },
        { path: '/perfil', label: 'Perfil', icon: User, tela: 'perfil' },
      ]
    : isCaixa
      ? [
          { path: '/inicio', label: 'Início', icon: Home, tela: 'inicio' },
          { path: '/fechamento-novo', label: 'Fechamento', icon: PackagePlus, tela: 'fechamento' },
          {
            path: '/entregar',
            label: 'Entregar',
            icon: Send,
            badge: entregarProntos,
            tela: 'entregar',
          },
          { path: '/meus-volumes', label: 'Meus volumes', icon: Package, tela: 'meus_volumes' },
          { path: '/perfil', label: 'Perfil', icon: User, tela: 'perfil' },
        ]
      : isCustom
        ? [
            // Perfil customizado: lista COMPLETA — o filtro por permissão
            // (navItems = filter(pode)) decide o que realmente aparece.
            { path: '/inicio', label: 'Início', icon: Home, tela: 'inicio' },
            {
              path: '/alertas',
              label: 'Alertas',
              icon: Bell,
              badge: alertasNaoLidos,
              tela: 'alertas',
            },
            {
              path: '/onde-estao-os-volumes',
              label: 'Onde estão os volumes',
              icon: ShieldCheck,
              tela: 'onde_estao',
            },
            { path: '/gestor/entregas', label: 'Entregas', icon: Send, tela: 'entregas' },
            {
              path: '/fechamento-novo',
              label: 'Fechamento',
              icon: PackagePlus,
              tela: 'fechamento',
            },
            {
              path: '/entregar',
              label: 'Entregar',
              icon: Send,
              badge: entregarProntos,
              tela: 'entregar',
            },
            {
              path: '/receber',
              label: 'Receber',
              icon: PackageCheck,
              badge: receberPendentes,
              tela: 'receber',
            },
            { path: '/meus-volumes', label: 'Meus volumes', icon: Package, tela: 'meus_volumes' },
            { path: '/malotes', label: 'Malotes', icon: Briefcase, tela: 'malotes' },
            { path: '/historico', label: 'Histórico', icon: FileText, tela: 'historico' },
            { path: '/relatorios', label: 'Relatórios', icon: BarChart3, tela: 'relatorios' },
            { path: '/lojas', label: 'Lojas', icon: Store, tela: 'lojas' },
            { path: '/usuarios', label: 'Usuários', icon: Users, tela: 'usuarios' },
            {
              path: '/configuracoes',
              label: 'Configurações',
              icon: Settings,
              tela: 'configuracoes',
            },
            { path: '/perfil', label: 'Perfil', icon: User, tela: 'perfil' },
          ]
        : [
            { path: '/inicio', label: 'Início', icon: Home, tela: 'inicio' },
            {
              path: '/entregar',
              label: 'Entregar',
              icon: Send,
              badge: entregarProntos,
              tela: 'entregar',
            },
            {
              path: '/receber',
              label: 'Receber',
              icon: PackageCheck,
              badge: receberPendentes,
              tela: 'receber',
            },
            { path: '/meus-volumes', label: 'Meus volumes', icon: Package, tela: 'meus_volumes' },
            { path: '/perfil', label: 'Perfil', icon: User, tela: 'perfil' },
          ]

  const navItems = navItemsBase.filter((item) => pode(item.tela))

  return (
    <div className="min-h-screen bg-[#F4F2ED] flex flex-col md:flex-row text-[#1C2430]">
      {/* SIDEBAR DESKTOP (>= 768px) */}
      <aside className="hidden md:flex flex-col w-64 bg-[#173A5F] text-white p-5 fixed h-screen z-40 shadow-lg">
        {/* Marca (logomarca anexada em Configurações, com fallback ao texto) */}
        <div className="flex items-center gap-3 pb-6 border-b border-white/10 mb-6">
          {urlLogomarca ? (
            <img
              src={urlLogomarca}
              alt="Logomarca"
              className="h-12 w-auto max-w-[190px] object-contain"
            />
          ) : (
            <>
              <div className="w-10 h-10 rounded-xl bg-[#E4572E] flex items-center justify-center text-white shadow-md">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <div>
                <h1 className="font-bold text-base tracking-tight leading-tight">Controle de</h1>
                <p className="text-xs uppercase font-semibold tracking-wider text-amber-300">
                  Envelopes & Malotes
                </p>
              </div>
            </>
          )}
        </div>

        {/* Links do Menu */}
        <nav className="flex-1 space-y-1.5">
          {navItems.map((item) => {
            const Icon = item.icon
            const isActive = location.pathname === item.path
            return (
              <NavLink
                key={item.path}
                to={item.path}
                className={cn(
                  'flex items-center gap-3.5 px-4 py-3 rounded-xl font-medium text-sm transition-all press-pop',
                  isActive
                    ? 'bg-[#E4572E] text-white shadow-md'
                    : 'text-white/80 hover:text-white hover:bg-white/10',
                )}
              >
                <Icon className="w-5 h-5 flex-shrink-0" />
                <span>{item.label}</span>
                {!!item.badge && item.badge > 0 && (
                  <span className="ml-auto inline-flex items-center justify-center min-w-[22px] h-[22px] px-1.5 rounded-full bg-amber-400 text-[#173A5F] text-xs font-bold">
                    {item.badge}
                  </span>
                )}
              </NavLink>
            )
          })}
        </nav>

        {/* Rodapé da Sidebar: Usuário logado */}
        <div className="pt-4 border-t border-white/10">
          <div
            onClick={() => navigate('/perfil')}
            className="flex items-center gap-3 p-2 rounded-xl hover:bg-white/10 transition-colors cursor-pointer"
          >
            <div className="w-10 h-10 rounded-full bg-white/20 flex items-center justify-center font-bold text-sm text-white">
              {user.name?.charAt(0)?.toUpperCase() || 'U'}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold truncate leading-tight">{user.name}</p>
              <div className="flex items-center gap-1.5 text-xs text-white/70">
                <span className="capitalize">{rotuloPapel(user.role)}</span>
                {user.expand?.loja?.nome ? (
                  <span className="truncate">{' · ' + user.expand.loja.nome}</span>
                ) : null}
              </div>
            </div>
          </div>

          <Button
            variant="ghost"
            onClick={sair}
            className="w-full mt-1 text-white/70 hover:text-white hover:bg-white/10 justify-start gap-2 h-10 px-3 rounded-xl"
          >
            <LogOut className="w-4 h-4" />
            <span className="text-xs font-medium">Sair</span>
          </Button>
          {/* Versão atual da aplicação */}
          <div className="mt-2 text-center text-[10px] text-white/40 font-mono">v0.0.77</div>
        </div>
      </aside>

      {/* ÁREA PRINCIPAL */}
      <div className="flex-1 md:ml-64 flex flex-col min-h-screen">
        {/* HEADER SUPERIOR FIXO */}
        <header
          className={cn(
            'sticky top-0 z-30 bg-[#F4F2ED] px-4 md:px-8 py-3.5 flex items-center justify-between transition-all duration-200',
            isScrolled
              ? 'shadow-[0_4px_20px_rgba(23,58,95,0.08)] bg-[#F4F2ED]/95 backdrop-blur border-b border-black/5'
              : '',
          )}
        >
          {/* Logo no mobile (logomarca anexada, com fallback ao texto) */}
          <div className="flex items-center gap-2.5 md:invisible">
            {urlLogomarca ? (
              <img
                src={urlLogomarca}
                alt="Logomarca"
                className="h-9 w-auto max-w-[150px] object-contain"
              />
            ) : (
              <>
                <div className="w-9 h-9 rounded-xl bg-[#173A5F] flex items-center justify-center text-white shadow-sm">
                  <ShieldCheck className="w-5 h-5 text-[#E4572E]" />
                </div>
                <div>
                  <span className="font-bold text-sm text-[#173A5F] leading-none block">
                    Controle
                  </span>
                  <span className="text-[10px] font-semibold text-[#5B6675] tracking-wider uppercase">
                    Envelopes
                  </span>
                </div>
              </>
            )}
          </div>

          <div className="hidden md:flex items-center gap-2">
            <span className="text-sm font-semibold text-[#173A5F]">
              Sistema de Custódia e Transporte
            </span>
          </div>

          {/* Avatar e Perfil à direita */}
          <div className="flex items-center gap-2 sm:gap-3">
            {/* Ícone de Sino do Gestor com contador de não lidos */}
            {isGestor && (
              <button
                onClick={() => navigate('/alertas')}
                className={cn(
                  'relative p-2 rounded-xl transition-all press-pop flex items-center justify-center',
                  location.pathname === '/alertas'
                    ? 'bg-[#173A5F] text-white shadow-sm'
                    : 'bg-white hover:bg-black/5 text-[#173A5F] border border-black/10',
                )}
                title="Central de Alertas do Gestor"
                aria-label="Central de Alertas"
              >
                <Bell className="w-5 h-5" />
                {alertasNaoLidos > 0 && (
                  <span className="absolute -top-1 -right-1 inline-flex items-center justify-center min-w-[20px] h-[20px] px-1 rounded-full bg-red-600 text-white text-[10px] font-bold shadow-sm ring-2 ring-white animate-pulse">
                    {alertasNaoLidos > 99 ? '99+' : alertasNaoLidos}
                  </span>
                )}
              </button>
            )}

            {podeReceber && receberPendentes > 0 && (
              <button
                onClick={() => navigate('/receber')}
                className="flex items-center gap-1.5 rounded-full bg-amber-100 border border-amber-300 px-2.5 sm:px-3 py-1.5 text-xs font-bold text-amber-800 press-pop shadow-sm"
                title="Entregas aguardando sua confirmação"
              >
                <PackageCheck className="w-4 h-4 text-amber-700" />
                <span>
                  {receberPendentes} <span className="hidden sm:inline">a receber</span>
                </span>
              </button>
            )}
            {podeEntregar && entregarProntos > 0 && (
              <button
                onClick={() => navigate('/entregar')}
                className="flex items-center gap-1.5 rounded-full bg-emerald-100 border border-emerald-300 px-2.5 sm:px-3 py-1.5 text-xs font-bold text-emerald-800 press-pop shadow-sm"
                title="Volumes prontos para entregar"
              >
                <Send className="w-4 h-4 text-emerald-700" />
                <span>
                  {entregarProntos} <span className="hidden sm:inline">a entregar</span>
                </span>
              </button>
            )}
            {/*
             Menu do usuário: avatar + nome + perfil; abre dropdown com Sair (todos os papéis)
             Botão Sair LOGO ABAIXO do nome/perfil, dentro do bloco do usuário.
           */}
            <div className="relative flex flex-col items-end" ref={refMenuUsuario}>
              <button
                onClick={() => setMenuUsuarioAberto((aberto) => !aberto)}
                aria-expanded={menuUsuarioAberto}
                aria-haspopup="menu"
                className="flex items-center gap-2 p-1.5 rounded-full hover:bg-black/5 transition-colors press-pop"
                title="Meu perfil e sair"
              >
                <div className="w-9 h-9 rounded-full bg-[#173A5F] text-white flex items-center justify-center font-bold text-sm shadow-sm ring-2 ring-white">
                  {user.name?.charAt(0)?.toUpperCase() || 'U'}
                </div>
                <div className="hidden sm:block text-left pr-1">
                  <p className="text-xs font-semibold text-[#1C2430] leading-tight truncate max-w-[120px]">
                    {user.name}
                  </p>
                  <p className="text-[11px] text-[#5B6675] leading-tight capitalize">
                    {rotuloPapel(user.role)}
                  </p>
                </div>
                <ChevronDown
                  className={cn(
                    'hidden sm:block w-4 h-4 text-[#5B6675] transition-transform',
                    menuUsuarioAberto && 'rotate-180',
                  )}
                />
              </button>

              {/* Sair LOGO ABAIXO do nome/perfil, sempre visível na barra superior.
                  Ao lado dele, o botão de instalar o aplicativo (PWA), para TODOS os papéis. */}
              <div className="mt-0.5 flex items-center gap-1.5">
                <button
                  onClick={sair}
                  title="Sair do sistema"
                  aria-label="Sair do sistema"
                  className="flex items-center gap-1.5 rounded-xl bg-white px-2.5 py-1.5 text-xs font-semibold text-[#173A5F] border border-black/10 hover:bg-red-50 hover:text-red-600 transition-all press-pop shadow-sm"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sair
                </button>
                <BotaoInstalarTopo />
              </div>

              {menuUsuarioAberto && (
                <div
                  role="menu"
                  className="absolute right-0 top-[calc(100%+8px)] w-60 rounded-2xl border border-black/10 bg-white shadow-xl overflow-hidden z-50"
                >
                  {/* Cabeçalho com nome + e-mail */}
                  <div className="px-4 py-3 bg-[#F4F2ED] border-b border-black/5">
                    <p className="text-sm font-bold text-[#1C2430] truncate">{user.name}</p>
                    <p className="text-xs text-[#5B6675] truncate">{user.email}</p>
                  </div>
                  <button
                    role="menuitem"
                    onClick={() => {
                      setMenuUsuarioAberto(false)
                      navigate('/perfil')
                    }}
                    className="w-full flex items-center gap-3 px-4 py-3 text-sm font-medium text-[#1C2430] hover:bg-black/5 transition-colors"
                  >
                    <User className="w-4 h-4 text-[#5B6675]" />
                    Meu perfil
                  </button>
                  <button
                    role="menuitem"
                    onClick={sair}
                    className="w-full flex items-center gap-3 px-4 py-3 text-sm font-semibold text-red-600 hover:bg-red-50 transition-colors border-t border-black/5"
                  >
                    <LogOut className="w-4 h-4" />
                    Sair
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* CONTEÚDO DA PÁGINA */}
        <main className="flex-1 px-4 sm:px-6 md:px-8 py-4 md:py-6 max-w-5xl w-full mx-auto pb-24 md:pb-8">
          <ErrorBoundary>
            <Outlet />
          </ErrorBoundary>
          {/* Rodapé da aplicação com versão atual */}
          <footer className="mt-8 text-center text-[11px] text-[#5B6675]/80 font-mono">
            Controle de Envelopes v0.0.77
          </footer>
        </main>

        {/* BARRA DE NAVEGAÇÃO INFERIOR MOBILE (< 768px) */}
        <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-[#173A5F]/10 z-40 px-2 py-1 flex items-center justify-around shadow-[0_-4px_20px_rgba(23,58,95,0.06)] overflow-x-auto">
          {(isGestor || isCustom
            ? navItems
            : isCaixa
              ? [
                  { path: '/inicio', label: 'Início', icon: Home },
                  { path: '/entregar', label: 'Entregar', icon: Send, badge: entregarProntos },
                  { path: '/meus-volumes', label: 'Meus volumes', icon: Package },
                  { path: '/perfil', label: 'Perfil', icon: User },
                ]
              : [
                  { path: '/inicio', label: 'Início', icon: Home },
                  { path: '/entregar', label: 'Entregar', icon: Send, badge: entregarProntos },
                  {
                    path: '/receber',
                    label: 'Receber',
                    icon: PackageCheck,
                    badge: receberPendentes,
                  },
                  { path: '/meus-volumes', label: 'Meus volumes', icon: Package },
                  { path: '/perfil', label: 'Perfil', icon: User },
                ]
          ).map((item) => {
            const Icon = item.icon
            const isActive = location.pathname === item.path
            return (
              <NavLink
                key={item.path}
                to={item.path}
                className={cn(
                  'flex flex-col items-center justify-center min-w-[56px] min-h-[56px] py-1 px-2 rounded-xl transition-all press-pop relative',
                  isActive ? 'text-[#E4572E]' : 'text-[#5B6675] hover:text-[#173A5F]',
                )}
              >
                <Icon
                  className={cn(
                    'w-5 h-5 transition-transform',
                    isActive && 'scale-110 stroke-[2.5]',
                  )}
                />
                <span
                  className={cn(
                    'text-[11px] mt-1 font-medium',
                    isActive && 'font-bold text-[#E4572E]',
                  )}
                >
                  {item.label}
                </span>
                {!!item.badge && item.badge > 0 && (
                  <span className="absolute top-0.5 right-1 inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-amber-400 text-[#173A5F] text-[10px] font-bold border-2 border-white">
                    {item.badge}
                  </span>
                )}
                {isActive && (
                  <span className="absolute bottom-1 w-1.5 h-1.5 rounded-full bg-[#E4572E]" />
                )}
              </NavLink>
            )
          })}

          {/* Botão Sair: limpa a sessão e volta ao login, para TODOS os papéis */}
          <button
            onClick={() => {
              logout()
              navigate('/login', { replace: true })
            }}
            className="flex flex-col items-center justify-center min-w-[56px] min-h-[56px] py-1 px-2 rounded-xl transition-all press-pop text-[#5B6675] hover:text-red-600"
            aria-label="Sair do sistema"
          >
            <LogOut className="w-5 h-5" />
            <span className="text-[11px] mt-1 font-medium">Sair</span>
          </button>
        </nav>
      </div>
    </div>
  )
}
