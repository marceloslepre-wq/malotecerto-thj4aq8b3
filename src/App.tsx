import { BrowserRouter, Routes, Route } from 'react-router-dom'
import { Toaster } from '@/components/ui/toaster'
import { Toaster as Sonner } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import { AuthProvider } from './context/AuthContext'
import { LogomarcaProvider } from './hooks/useLogomarca'
import { ProtectedRoute, PublicOnlyRoute } from './components/ProtectedRoute'
import Layout from './components/Layout'
import PapelPermitido from './components/PapelPermitido'

// Páginas Públicas
import Login from './pages/Login'
import EsqueciSenha from './pages/EsqueciSenha'
import RedefinirSenha from './pages/RedefinirSenha'
import VerificarEmail from './pages/VerificarEmail'
import ConfirmarTrocaEmail from './pages/ConfirmarTrocaEmail'

// Páginas Autenticadas
import Index from './pages/Index'
import Inicio from './pages/Inicio'
import Lojas from './pages/Lojas'
import Usuarios from './pages/Usuarios'
import Malotes from './pages/Malotes'
import Perfil from './pages/Perfil'
import OndeEstaoOsVolumes from './pages/OndeEstaoOsVolumes'
import EntregasGestor from './pages/EntregasGestor'
import HistoricoGestor from './pages/HistoricoGestor'
import FechamentoNovo from './pages/FechamentoNovo'
import MeusVolumes from './pages/MeusVolumes'
import EntregarVolumes from './pages/EntregarVolumes'
import ReceberVolumes from './pages/ReceberVolumes'
import EntregaComprovante from './pages/EntregaComprovante'
import AlertasGestor from './pages/AlertasGestor'
import ConfigPrazosGestor from './pages/ConfigPrazosGestor'
import Relatorios from './pages/Relatorios'
import Empresas from './pages/Empresas'
import MasterPainel from './pages/MasterPainel'
import NotFound from './pages/NotFound'

const App = () => (
  <BrowserRouter>
    <AuthProvider>
      <LogomarcaProvider>
        <TooltipProvider>
          <Toaster />
          <Sonner />
          <Routes>
            {/* Redirecionador inicial */}
            <Route path="/" element={<Index />} />

            {/* Rotas Públicas */}
            <Route
              path="/login"
              element={
                <PublicOnlyRoute>
                  <Login />
                </PublicOnlyRoute>
              }
            />
            <Route path="/esqueci-senha" element={<EsqueciSenha />} />
            <Route path="/redefinir-senha" element={<RedefinirSenha />} />
            <Route path="/verificar-email" element={<VerificarEmail />} />
            <Route path="/confirmar-troca-email" element={<ConfirmarTrocaEmail />} />

            {/* Painel do Dono do SaaS (Acesso exclusivo role=master) */}
            <Route
              path="/master"
              element={
                <ProtectedRoute permitirApenasMaster>
                  <MasterPainel />
                </ProtectedRoute>
              }
            />

            {/* Rotas Autenticadas compartilhando o Layout Global */}
            <Route
              element={
                <ProtectedRoute>
                  <Layout />
                </ProtectedRoute>
              }
            >
              {/* Disponível para todos os papéis autenticados */}
              <Route path="/inicio" element={<Inicio />} />
              <Route path="/perfil" element={<Perfil />} />
              <Route path="/meus-volumes" element={<MeusVolumes />} />

              {/* Entregas de volumes com confirmação dupla */}
              <Route
                path="/entregar"
                element={
                  <PapelPermitido
                    papéis={['caixa', 'motorista', 'financeiro', 'custom']}
                    tela="entregar"
                  >
                    <EntregarVolumes />
                  </PapelPermitido>
                }
              />
              <Route
                path="/receber"
                element={
                  <PapelPermitido
                    papéis={['motorista', 'financeiro', 'gestor', 'custom']}
                    tela="receber"
                  >
                    <ReceberVolumes />
                  </PapelPermitido>
                }
              />
              <Route path="/entregas/:id" element={<EntregaComprovante />} />

              {/* Novo fechamento: Cadastro é da Caixa. O Gestor consulta, não cadastra. */}
              <Route
                path="/fechamento-novo"
                element={
                  <PapelPermitido
                    papéis={['caixa', 'custom']}
                    tela="fechamento"
                    mensagemBloqueio="O cadastro de fechamento é feito pela Caixa. Como Gestor, você acompanha tudo em Início e em Meus volumes."
                  >
                    <FechamentoNovo />
                  </PapelPermitido>
                }
              />

              {/* Rotas exclusivas do Gestor (e perfis customizados com a permissão) */}
              <Route
                path="/alertas"
                element={
                  <ProtectedRoute permitirApenasGestor tela="alertas">
                    <AlertasGestor />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/relatorios"
                element={
                  <ProtectedRoute permitirApenasGestor tela="relatorios">
                    <Relatorios />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/configuracoes"
                element={
                  <ProtectedRoute permitirApenasGestor tela="configuracoes">
                    <ConfigPrazosGestor />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/onde-estao-os-volumes"
                element={
                  <ProtectedRoute permitirApenasGestor tela="onde_estao">
                    <OndeEstaoOsVolumes />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/gestor/entregas"
                element={
                  <ProtectedRoute permitirApenasGestor tela="entregas">
                    <EntregasGestor />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/historico"
                element={
                  <ProtectedRoute permitirApenasGestor tela="historico">
                    <HistoricoGestor />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/empresas"
                element={
                  <ProtectedRoute permitirApenasGestorEmpresaMae>
                    <Empresas />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/lojas"
                element={
                  <ProtectedRoute permitirApenasGestor tela="lojas">
                    <Lojas />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/usuarios"
                element={
                  <ProtectedRoute permitirApenasGestor tela="usuarios">
                    <Usuarios />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/malotes"
                element={
                  <ProtectedRoute permitirApenasGestor tela="malotes">
                    <Malotes />
                  </ProtectedRoute>
                }
              />
            </Route>

            {/* Página 404 */}
            <Route path="*" element={<NotFound />} />
          </Routes>
        </TooltipProvider>
      </LogomarcaProvider>
    </AuthProvider>
  </BrowserRouter>
)

export default App
