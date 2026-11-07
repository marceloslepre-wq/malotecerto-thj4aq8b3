import React, { useState } from 'react'
import { useAuth } from '@/context/AuthContext'
import pb from '@/lib/pocketbase/client'
import {
  User,
  Lock,
  KeyRound,
  Mail,
  Store,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ShieldCheck,
  Building2,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { rotuloPapel } from '@/lib/formatters'
import { getErrorMessage } from '@/lib/pocketbase/errors'
import { toast } from '@/hooks/use-toast'

export default function Perfil() {
  const { user, refreshUser } = useAuth()

  // Estado: Trocar Senha
  const [senhaAtual, setSenhaAtual] = useState('')
  const [novaSenha, setNovaSenha] = useState('')
  const [confirmaNovaSenha, setConfirmaNovaSenha] = useState('')
  const [loadingSenha, setLoadingSenha] = useState(false)
  const [erroSenha, setErroSenha] = useState<string | null>(null)

  // Estado: Trocar PIN
  const [novoPin, setNovoPin] = useState('')
  const [loadingPin, setLoadingPin] = useState(false)
  const [erroPin, setErroPin] = useState<string | null>(null)

  // Estado: Trocar E-mail
  const [novoEmail, setNovoEmail] = useState('')
  const [loadingEmail, setLoadingEmail] = useState(false)
  const [erroEmail, setErroEmail] = useState<string | null>(null)
  const [emailSolicitado, setEmailSolicitado] = useState(false)

  if (!user) return null

  // 1. Alterar Senha
  const handleTrocarSenha = async (e: React.FormEvent) => {
    e.preventDefault()
    setErroSenha(null)

    if (!senhaAtual) {
      setErroSenha('Informe sua senha atual.')
      return
    }
    if (!novaSenha || novaSenha.length < 8) {
      setErroSenha('A nova senha deve ter no mínimo 8 caracteres.')
      return
    }
    if (novaSenha !== confirmaNovaSenha) {
      setErroSenha('A confirmação da nova senha não coincide.')
      return
    }
    if (user.pin && novaSenha.trim() === user.pin.trim()) {
      setErroSenha('A nova senha não pode ser igual ao seu PIN de confirmação.')
      return
    }

    setLoadingSenha(true)
    try {
      await pb.collection('users').update(user.id, {
        oldPassword: senhaAtual,
        password: novaSenha,
        passwordConfirm: confirmaNovaSenha,
      })
      toast({
        title: 'Senha alterada com sucesso!',
        description: 'Sua nova senha de acesso já está valendo.',
      })
      setSenhaAtual('')
      setNovaSenha('')
      setConfirmaNovaSenha('')
      await refreshUser()
    } catch (err) {
      setErroSenha(getErrorMessage(err) || 'Senha atual incorreta ou erro ao atualizar.')
    } finally {
      setLoadingSenha(false)
    }
  }

  // 2. Alterar PIN
  const handleTrocarPin = async (e: React.FormEvent) => {
    e.preventDefault()
    setErroPin(null)

    if (!novoPin.trim()) {
      setErroPin('Informe o novo PIN de confirmação.')
      return
    }
    if (!/^\d{4,6}$/.test(novoPin.trim())) {
      setErroPin('O PIN deve conter de 4 a 6 números.')
      return
    }

    setLoadingPin(true)
    try {
      await pb.collection('users').update(user.id, {
        pin: novoPin.trim(),
      })
      toast({
        title: 'PIN atualizado com sucesso!',
        description: 'Seu novo PIN de 4 a 6 dígitos já está ativo.',
      })
      setNovoPin('')
      await refreshUser()
    } catch (err) {
      setErroPin(
        getErrorMessage(err) || 'Erro ao alterar o PIN. Verifique se é diferente da senha.',
      )
    } finally {
      setLoadingPin(false)
    }
  }

  // 3. Solicitar Troca de E-mail
  const handleSolicitarTrocaEmail = async (e: React.FormEvent) => {
    e.preventDefault()
    setErroEmail(null)

    if (!novoEmail.trim() || !novoEmail.includes('@')) {
      setErroEmail('Informe um novo e-mail válido.')
      return
    }

    setLoadingEmail(true)
    try {
      await pb.collection('users').requestEmailChange(novoEmail.trim().toLowerCase())
      setEmailSolicitado(true)
      toast({
        title: 'Confirmação enviada',
        description: `Enviamos um link para ${novoEmail.trim().toLowerCase()}.`,
      })
    } catch (err) {
      setErroEmail(getErrorMessage(err) || 'Erro ao solicitar troca de e-mail.')
    } finally {
      setLoadingEmail(false)
    }
  }

  return (
    <div className="space-y-6 animate-fade-in max-w-3xl mx-auto">
      {/* Cabeçalho */}
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#173A5F]">Meu Perfil</h1>
        <p className="text-sm text-[#5B6675]">
          Informações da sua conta, segurança e credenciais de custódia
        </p>
      </div>

      {/* Cartão de Identificação */}
      <div className="bg-white rounded-2xl p-6 border border-slate-200/90 shadow-sm flex flex-col sm:flex-row items-start sm:items-center gap-5">
        <div className="w-16 h-16 rounded-full bg-[#173A5F] text-white flex items-center justify-center font-bold text-2xl shadow-md">
          {user.name?.charAt(0)?.toUpperCase() || 'U'}
        </div>
        <div className="flex-1 space-y-1">
          <h2 className="text-xl font-bold text-[#1C2430]">{user.name}</h2>
          <p className="text-sm text-[#5B6675]">{user.email || user.username}</p>
          <div className="flex flex-wrap items-center gap-2 pt-1.5">
            <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-100">
              <ShieldCheck className="w-3.5 h-3.5" />
              Papel: {rotuloPapel(user.role)}
            </span>
            {user.expand?.loja?.nome && (
              <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-semibold bg-blue-50 text-[#173A5F] border border-blue-100">
                <Store className="w-3.5 h-3.5" />
                Loja: {user.expand.loja.nome}
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* BLOCO 1: Trocar Senha */}
        <div className="bg-white rounded-2xl p-6 border border-slate-200/90 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100 mb-4">
              <div className="w-8 h-8 rounded-lg bg-blue-50 text-[#173A5F] flex items-center justify-center">
                <Lock className="w-4 h-4" />
              </div>
              <div>
                <h3 className="font-bold text-[#173A5F] text-base">Trocar Senha</h3>
                <p className="text-xs text-[#5B6675]">Altere sua senha de acesso ao sistema</p>
              </div>
            </div>

            {erroSenha && (
              <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 flex items-start gap-2 text-red-700 text-xs">
                <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                <span>{erroSenha}</span>
              </div>
            )}

            <form onSubmit={handleTrocarSenha} className="space-y-3.5">
              <div>
                <Label
                  htmlFor="senhaAtual"
                  className="text-xs font-semibold text-[#1C2430] mb-1 block"
                >
                  Senha atual
                </Label>
                <Input
                  id="senhaAtual"
                  type="password"
                  placeholder="Sua senha atual"
                  value={senhaAtual}
                  onChange={(e) => setSenhaAtual(e.target.value)}
                  className="h-11 rounded-xl text-sm border-slate-300"
                  disabled={loadingSenha}
                />
              </div>

              <div>
                <Label
                  htmlFor="novaSenha"
                  className="text-xs font-semibold text-[#1C2430] mb-1 block"
                >
                  Nova senha (mínimo 8 dígitos)
                </Label>
                <Input
                  id="novaSenha"
                  type="password"
                  placeholder="Nova senha"
                  value={novaSenha}
                  onChange={(e) => setNovaSenha(e.target.value)}
                  className="h-11 rounded-xl text-sm border-slate-300"
                  disabled={loadingSenha}
                />
              </div>

              <div>
                <Label
                  htmlFor="confirmaNovaSenha"
                  className="text-xs font-semibold text-[#1C2430] mb-1 block"
                >
                  Confirmar nova senha
                </Label>
                <Input
                  id="confirmaNovaSenha"
                  type="password"
                  placeholder="Repita a nova senha"
                  value={confirmaNovaSenha}
                  onChange={(e) => setConfirmaNovaSenha(e.target.value)}
                  className="h-11 rounded-xl text-sm border-slate-300"
                  disabled={loadingSenha}
                />
              </div>

              <div className="pt-2">
                <Button
                  type="submit"
                  disabled={loadingSenha}
                  className="w-full h-12 rounded-xl bg-[#173A5F] hover:bg-[#0F2A44] text-white font-semibold text-sm press-pop"
                >
                  {loadingSenha ? (
                    <>
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      Alterando senha...
                    </>
                  ) : (
                    'Atualizar Senha'
                  )}
                </Button>
              </div>
            </form>
          </div>
        </div>

        {/* BLOCO 2: Trocar PIN de Confirmação */}
        <div className="bg-white rounded-2xl p-6 border border-slate-200/90 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100 mb-4">
              <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center">
                <KeyRound className="w-4 h-4" />
              </div>
              <div>
                <h3 className="font-bold text-[#173A5F] text-base">Trocar PIN</h3>
                <p className="text-xs text-[#5B6675]">PIN de 4 a 6 dígitos para transferências</p>
              </div>
            </div>

            {erroPin && (
              <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 flex items-start gap-2 text-red-700 text-xs">
                <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                <span>{erroPin}</span>
              </div>
            )}

            <form onSubmit={handleTrocarPin} className="space-y-3.5">
              <div>
                <Label
                  htmlFor="novoPin"
                  className="text-xs font-semibold text-[#1C2430] mb-1 block"
                >
                  Novo PIN de confirmação (4 a 6 números)
                </Label>
                <Input
                  id="novoPin"
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  maxLength={6}
                  placeholder="ex.: 5912"
                  value={novoPin}
                  onChange={(e) => setNovoPin(e.target.value.replace(/\D/g, ''))}
                  className="h-11 rounded-xl font-mono text-base tracking-widest border-slate-300"
                  disabled={loadingPin}
                />
                <p className="text-[11px] text-[#5B6675] mt-1.5 leading-relaxed">
                  O PIN deve ser composto por 4 a 6 números e ser{' '}
                  <strong>diferente da sua senha</strong>.
                </p>
              </div>

              <div className="pt-4">
                <Button
                  type="submit"
                  disabled={loadingPin}
                  className="w-full h-12 rounded-xl bg-[#173A5F] hover:bg-[#0F2A44] text-white font-semibold text-sm press-pop"
                >
                  {loadingPin ? (
                    <>
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      Atualizando PIN...
                    </>
                  ) : (
                    'Salvar Novo PIN'
                  )}
                </Button>
              </div>
            </form>
          </div>
        </div>
      </div>

      {/* BLOCO 3: Trocar E-mail */}
      <div className="bg-white rounded-2xl p-6 border border-slate-200/90 shadow-sm">
        <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100 mb-4">
          <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center">
            <Mail className="w-4 h-4" />
          </div>
          <div>
            <h3 className="font-bold text-[#173A5F] text-base">Trocar Endereço de E-mail</h3>
            <p className="text-xs text-[#5B6675]">
              Um link de confirmação será enviado para a nova caixa de entrada
            </p>
          </div>
        </div>

        {emailSolicitado ? (
          <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm space-y-1">
            <p className="font-semibold">Link de confirmação enviado!</p>
            <p className="text-xs">
              Verifique a caixa de entrada de <strong>{novoEmail}</strong> e clique no link para
              concluir a troca.
            </p>
          </div>
        ) : (
          <form onSubmit={handleSolicitarTrocaEmail} className="space-y-3.5 max-w-md">
            {erroEmail && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 flex items-start gap-2 text-red-700 text-xs">
                <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                <span>{erroEmail}</span>
              </div>
            )}

            <div>
              <Label
                htmlFor="novoEmail"
                className="text-xs font-semibold text-[#1C2430] mb-1 block"
              >
                Novo endereço de e-mail
              </Label>
              <Input
                id="novoEmail"
                type="email"
                placeholder="novoemail@empresa.com"
                value={novoEmail}
                onChange={(e) => setNovoEmail(e.target.value)}
                className="h-11 rounded-xl text-sm border-slate-300"
                disabled={loadingEmail}
              />
            </div>

            <Button
              type="submit"
              disabled={loadingEmail}
              className="h-12 px-6 rounded-xl bg-[#173A5F] hover:bg-[#0F2A44] text-white font-semibold text-sm press-pop"
            >
              {loadingEmail ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Enviando confirmação...
                </>
              ) : (
                'Solicitar Troca de E-mail'
              )}
            </Button>
          </form>
        )}
      </div>
    </div>
  )
}
