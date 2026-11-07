import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { Toaster } from '@/components/ui/toaster'
import { Toaster as Sonner } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import { AuthProvider } from './context/AuthContext'
import { ProtectedRoute, PublicOnlyRoute } from './components/ProtectedRoute'
import { useAuth } from './context/AuthContext'
import Layout from './components/Layout'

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
import FechamentoNovo from './pages/FechamentoNovo'
import MeusVolumes from './pages/MeusVolumes'
import EntregarVolumes from './pages/EntregarVolumes'
import ReceberVolumes from './pages/ReceberVolumes'
import EntregaComprovante from './pages/EntregaComprovante'
import NotFound from './pages/NotFound'

const App = () => (
  <BrowserRouter>
    <AuthProvider>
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
                <PapelPermitido papéis={['caixa', 'motorista', 'financeiro']}>
                  <EntregarVolumes />
                </PapelPermitido>
              }
            />
            <Route
              path="/receber"
              element={
                <PapelPermitido papéis={['motorista', 'financeiro', 'gestor']}>
                  <ReceberVolumes />
                </PapelPermitido>
              }
            />
            <Route path="/entregas/:id" element={<EntregaComprovante />} />

            {/* Novo fechamento: apenas Caixa e Gestor */}
            <Route
              path="/fechamento-novo"
              element={
                <PapelPermitido papéis={['caixa', 'gestor']}>
                  <FechamentoNovo />
                </PapelPermitido>
              }
            />

            {/* Rotas exclusivas do Gestor */}
            <Route
              path="/lojas"
              element={
                <ProtectedRoute permitirApenasGestor>
                  <Lojas />
                </ProtectedRoute>
              }
            />
            <Route
              path="/usuarios"
              element={
                <ProtectedRoute permitirApenasGestor>
                  <Usuarios />
                </ProtectedRoute>
              }
            />
            <Route
              path="/malotes"
              element={
                <ProtectedRoute permitirApenasGestor>
                  <Malotes />
                </ProtectedRoute>
              }
            />
          </Route>

          {/* Página 404 */}
          <Route path="*" element={<NotFound />} />
        </Routes>
      </TooltipProvider>
    </AuthProvider>
  </BrowserRouter>
)

/** Bloqueia a rota para papéis não autorizados, redirecionando ao Início. */
const PapelPermitido = ({ papéis, children }: { papéis: string[]; children: React.ReactNode }) => {
  const { user } = useAuth()
  if (!user) return <Navigate to="/login" replace />
  if (!papéis.includes(user.role)) return <Navigate to="/inicio" replace />
  return <>{children}</>
}

export default App
