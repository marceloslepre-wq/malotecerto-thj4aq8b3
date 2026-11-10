import React, { useState, useEffect, useCallback } from 'react'
import {
  Building,
  Search,
  Plus,
  Edit2,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Loader2,
  Mail,
  Phone,
  MapPin,
  FileText,
  Shield,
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
  listarEmpresas,
  criarEmpresa,
  atualizarEmpresa,
  alternarAtivoEmpresa,
  ID_EMPRESA_MAE,
  type SalvarEmpresaInput,
} from '@/services/empresas'
import type { Empresa } from '@/types/database'
import { formatarData } from '@/lib/formatters'
import pb from '@/lib/pocketbase/client'
import { getErrorMessage } from '@/lib/pocketbase/errors'
import { toast } from '@/hooks/use-toast'

export default function Empresas() {
  const [empresas, setEmpresas] = useState<Empresa[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [busca, setBusca] = useState('')

  // Modal
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [editingEmpresa, setEditingEmpresa] = useState<Empresa | null>(null)
  const [razaoSocial, setRazaoSocial] = useState('')
  const [nomeFantasia, setNomeFantasia] = useState('')
  const [cnpj, setCnpj] = useState('')
  const [telefone, setTelefone] = useState('')
  const [email, setEmail] = useState('')
  const [endereco, setEndereco] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [razaoSocialError, setRazaoSocialError] = useState<string | null>(null)
  const [submitError, setSubmitError] = useState<string | null>(null)

  // Toggle
  const [confirmToggleEmpresa, setConfirmToggleEmpresa] = useState<Empresa | null>(null)
  const [isToggling, setIsToggling] = useState(false)

  const carregar = useCallback(async () => {
    try {
      const data = await listarEmpresas(false)
      setEmpresas(data)
    } catch (err) {
      console.error(err)
      toast({
        title: 'Erro ao carregar empresas',
        description: getErrorMessage(err),
        variant: 'destructive',
      })
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    carregar()
    const unsubscribePromise = pb.collection('empresa').subscribe('*', () => {
      carregar()
    })
    return () => {
      unsubscribePromise.then((unsub) => unsub()).catch(() => {})
    }
  }, [carregar])

  const abrirModalNovo = () => {
    setEditingEmpresa(null)
    setRazaoSocial('')
    setNomeFantasia('')
    setCnpj('')
    setTelefone('')
    setEmail('')
    setEndereco('')
    setRazaoSocialError(null)
    setSubmitError(null)
    setIsModalOpen(true)
  }

  const abrirModalEditar = (empresa: Empresa) => {
    setEditingEmpresa(empresa)
    setRazaoSocial(empresa.razao_social || '')
    setNomeFantasia(empresa.nome_fantasia || '')
    setCnpj(empresa.cnpj || '')
    setTelefone(empresa.telefone || '')
    setEmail(empresa.email || '')
    setEndereco(empresa.endereco || '')
    setRazaoSocialError(null)
    setSubmitError(null)
    setIsModalOpen(true)
  }

  const handleSalvar = async (e: React.FormEvent) => {
    e.preventDefault()
    setRazaoSocialError(null)
    setSubmitError(null)

    if (!razaoSocial.trim()) {
      setRazaoSocialError('A razão social é obrigatória.')
      return
    }

    const payload: SalvarEmpresaInput = {
      razao_social: razaoSocial.trim(),
      nome_fantasia: nomeFantasia.trim(),
      cnpj: cnpj.trim(),
      telefone: telefone.trim(),
      email: email.trim(),
      endereco: endereco.trim(),
    }

    setIsSubmitting(true)
    try {
      if (editingEmpresa) {
        await atualizarEmpresa(editingEmpresa.id, payload)
        toast({
          title: 'Empresa atualizada',
          description: `A empresa "${payload.nome_fantasia || payload.razao_social}" foi atualizada com sucesso.`,
        })
      } else {
        await criarEmpresa(payload)
        toast({
          title: 'Empresa cadastrada',
          description: `A empresa "${payload.nome_fantasia || payload.razao_social}" foi criada com sucesso.`,
        })
      }
      setIsModalOpen(false)
      carregar()
    } catch (err: unknown) {
      const msg = getErrorMessage(err)
      setSubmitError(msg || 'Erro ao salvar a empresa.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleConfirmarToggle = async () => {
    if (!confirmToggleEmpresa) return

    setIsToggling(true)
    try {
      await alternarAtivoEmpresa(confirmToggleEmpresa.id, confirmToggleEmpresa.ativo)
      toast({
        title: confirmToggleEmpresa.ativo ? 'Empresa desativada' : 'Empresa ativada',
        description: `A empresa "${confirmToggleEmpresa.nome_fantasia || confirmToggleEmpresa.razao_social}" agora está ${
          confirmToggleEmpresa.ativo ? 'inativa' : 'ativa'
        }.`,
      })
      setConfirmToggleEmpresa(null)
      carregar()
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

  const empresasFiltradas = empresas.filter((empresa) => {
    const termo = busca.toLowerCase().trim()
    if (!termo) return true
    return (
      empresa.razao_social?.toLowerCase().includes(termo) ||
      empresa.nome_fantasia?.toLowerCase().includes(termo) ||
      empresa.cnpj?.toLowerCase().includes(termo) ||
      empresa.email?.toLowerCase().includes(termo) ||
      empresa.telefone?.toLowerCase().includes(termo)
    )
  })

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-[#173A5F]">Empresas</h1>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-800 border border-amber-300">
              <Shield className="w-3 h-3" />
              Multi-tenant
            </span>
          </div>
          <p className="text-sm text-[#5B6675]">
            Cadastro e gestão de clientes e empresas do sistema
          </p>
        </div>

        <Button
          onClick={abrirModalNovo}
          className="h-14 sm:h-12 px-6 rounded-xl bg-[#173A5F] hover:bg-[#0F2A44] text-white font-semibold shadow-md gap-2 press-pop"
        >
          <Plus className="w-5 h-5" />
          <span>Nova Empresa</span>
        </Button>
      </div>

      <div className="relative">
        <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
          <Search className="h-5 w-5" />
        </div>
        <Input
          type="text"
          placeholder="Buscar empresa por razão social, nome fantasia, CNPJ..."
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          className="pl-11 h-12 rounded-xl bg-white border-slate-200 text-base shadow-sm focus-visible:ring-[#173A5F]"
        />
      </div>

      {isLoading ? (
        <div className="py-12 flex flex-col items-center justify-center text-slate-500">
          <Loader2 className="w-8 h-8 animate-spin mb-2 text-[#173A5F]" />
          <p className="text-sm">Carregando empresas...</p>
        </div>
      ) : empresasFiltradas.length === 0 ? (
        <div className="bg-white rounded-2xl p-8 border border-slate-200 text-center space-y-3">
          <Building className="w-12 h-12 text-slate-300 mx-auto" />
          <h3 className="text-base font-semibold text-[#1C2430]">
            {busca ? 'Nenhuma empresa encontrada para a busca' : 'Nenhuma empresa cadastrada ainda'}
          </h3>
          <p className="text-sm text-[#5B6675]">
            {busca
              ? 'Tente buscar com outro termo.'
              : 'Clique em "Nova Empresa" para cadastrar o primeiro cliente.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {empresasFiltradas.map((empresa) => {
            const isMae = empresa.id === ID_EMPRESA_MAE
            const nomePrincipal = empresa.nome_fantasia || empresa.razao_social
            const nomeSecundario = empresa.nome_fantasia ? empresa.razao_social : null

            return (
              <div
                key={empresa.id}
                className="bg-white rounded-2xl p-5 border border-slate-200/90 shadow-sm flex flex-col justify-between gap-4 transition-all hover:shadow-md"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="w-11 h-11 rounded-xl bg-blue-50 text-[#173A5F] flex items-center justify-center flex-shrink-0 mt-0.5">
                        <Building className="w-6 h-6" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <h3 className="font-bold text-[#1C2430] text-base leading-tight truncate">
                            {nomePrincipal}
                          </h3>
                          {isMae && (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold bg-[#173A5F] text-white">
                              Empresa-mãe
                            </span>
                          )}
                        </div>
                        {nomeSecundario && (
                          <p className="text-xs text-[#5B6675] mt-0.5 truncate">
                            {nomeSecundario}
                          </p>
                        )}
                        <p className="text-[11px] text-[#5B6675]/80 mt-1">
                          Cadastrada em {formatarData(empresa.created)}
                        </p>
                      </div>
                    </div>

                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold flex-shrink-0 ${
                        empresa.ativo
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-slate-100 text-slate-600 border border-slate-200'
                      }`}
                    >
                      {empresa.ativo ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Ativa
                        </>
                      ) : (
                        <>
                          <XCircle className="w-3.5 h-3.5" />
                          Inativa
                        </>
                      )}
                    </span>
                  </div>

                  <div className="pt-2 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-[#5B6675]">
                    {empresa.cnpj ? (
                      <div className="flex items-center gap-1.5 truncate">
                        <FileText className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
                        <span className="truncate">CNPJ: {empresa.cnpj}</span>
                      </div>
                    ) : (
                      <div className="flex items-center gap-1.5 text-slate-400 italic">
                        <FileText className="w-3.5 h-3.5 flex-shrink-0" />
                        <span>CNPJ não informado</span>
                      </div>
                    )}

                    {empresa.telefone ? (
                      <div className="flex items-center gap-1.5 truncate">
                        <Phone className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
                        <span className="truncate">{empresa.telefone}</span>
                      </div>
                    ) : null}

                    {empresa.email ? (
                      <div className="flex items-center gap-1.5 truncate sm:col-span-2">
                        <Mail className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
                        <span className="truncate">{empresa.email}</span>
                      </div>
                    ) : null}

                    {empresa.endereco ? (
                      <div className="flex items-center gap-1.5 truncate sm:col-span-2">
                        <MapPin className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
                        <span className="truncate">{empresa.endereco}</span>
                      </div>
                    ) : null}
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => abrirModalEditar(empresa)}
                    className="h-10 px-3.5 rounded-xl text-slate-700 border-slate-200 hover:bg-slate-50 gap-1.5 font-medium press-pop"
                  >
                    <Edit2 className="w-4 h-4" />
                    Editar
                  </Button>

                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setConfirmToggleEmpresa(empresa)}
                    disabled={isMae}
                    title={isMae ? 'A empresa-mãe não pode ser desativada' : undefined}
                    className={`h-10 px-3.5 rounded-xl font-medium press-pop ${
                      isMae
                        ? 'opacity-40 cursor-not-allowed text-slate-400 border-slate-200'
                        : empresa.ativo
                          ? 'text-amber-800 border-amber-200 hover:bg-amber-50'
                          : 'text-emerald-700 border-emerald-200 hover:bg-emerald-50'
                    }`}
                  >
                    {empresa.ativo ? 'Desativar' : 'Ativar'}
                  </Button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Modal / Dialog */}
      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent className="sm:max-w-lg bg-white rounded-2xl p-6 max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold text-[#173A5F]">
              {editingEmpresa ? 'Editar Empresa' : 'Nova Empresa'}
            </DialogTitle>
            <DialogDescription className="text-xs text-[#5B6675]">
              Informe os dados da empresa. O identificador do cliente é gerado automaticamente.
            </DialogDescription>
          </DialogHeader>

          {submitError && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 flex items-start gap-2 text-red-700 text-xs">
              <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
              <span>{submitError}</span>
            </div>
          )}

          <form onSubmit={handleSalvar} className="space-y-3.5 pt-2">
            <div>
              <Label
                htmlFor="razaoSocial"
                className="text-sm font-semibold text-[#1C2430] mb-1.5 block"
              >
                Razão Social *
              </Label>
              <Input
                id="razaoSocial"
                type="text"
                placeholder="ex.: Supermercado São José LTDA"
                value={razaoSocial}
                onChange={(e) => {
                  setRazaoSocial(e.target.value)
                  if (razaoSocialError) setRazaoSocialError(null)
                }}
                className="h-12 rounded-xl text-base border-slate-300 focus-visible:ring-[#173A5F]"
                disabled={isSubmitting}
                autoFocus
              />
              {razaoSocialError && (
                <p className="text-xs text-[#C0392B] mt-1 font-medium">{razaoSocialError}</p>
              )}
            </div>

            <div>
              <Label
                htmlFor="nomeFantasia"
                className="text-sm font-semibold text-[#1C2430] mb-1.5 block"
              >
                Nome Fantasia (opcional)
              </Label>
              <Input
                id="nomeFantasia"
                type="text"
                placeholder="ex.: Supermercado São José"
                value={nomeFantasia}
                onChange={(e) => setNomeFantasia(e.target.value)}
                className="h-12 rounded-xl text-base border-slate-300 focus-visible:ring-[#173A5F]"
                disabled={isSubmitting}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <Label
                  htmlFor="cnpj"
                  className="text-sm font-semibold text-[#1C2430] mb-1.5 block"
                >
                  CNPJ (opcional)
                </Label>
                <Input
                  id="cnpj"
                  type="text"
                  placeholder="00.000.000/0000-00"
                  value={cnpj}
                  onChange={(e) => setCnpj(e.target.value)}
                  className="h-12 rounded-xl text-base border-slate-300 focus-visible:ring-[#173A5F]"
                  disabled={isSubmitting}
                />
              </div>

              <div>
                <Label
                  htmlFor="telefone"
                  className="text-sm font-semibold text-[#1C2430] mb-1.5 block"
                >
                  Telefone (opcional)
                </Label>
                <Input
                  id="telefone"
                  type="text"
                  placeholder="(27) 99999-0000"
                  value={telefone}
                  onChange={(e) => setTelefone(e.target.value)}
                  className="h-12 rounded-xl text-base border-slate-300 focus-visible:ring-[#173A5F]"
                  disabled={isSubmitting}
                />
              </div>
            </div>

            <div>
              <Label
                htmlFor="email"
                className="text-sm font-semibold text-[#1C2430] mb-1.5 block"
              >
                E-mail (opcional)
              </Label>
              <Input
                id="email"
                type="email"
                placeholder="contato@empresa.com.br"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="h-12 rounded-xl text-base border-slate-300 focus-visible:ring-[#173A5F]"
                disabled={isSubmitting}
              />
            </div>

            <div>
              <Label
                htmlFor="endereco"
                className="text-sm font-semibold text-[#1C2430] mb-1.5 block"
              >
                Endereço (opcional)
              </Label>
              <Input
                id="endereco"
                type="text"
                placeholder="ex.: Av. Central, 123 - Centro, Vitória - ES"
                value={endereco}
                onChange={(e) => setEndereco(e.target.value)}
                className="h-12 rounded-xl text-base border-slate-300 focus-visible:ring-[#173A5F]"
                disabled={isSubmitting}
              />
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
                ) : editingEmpresa ? (
                  'Salvar Alterações'
                ) : (
                  'Cadastrar Empresa'
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Confirmação de Toggle */}
      <AlertDialog
        open={!!confirmToggleEmpresa}
        onOpenChange={(open) => !open && setConfirmToggleEmpresa(null)}
      >
        <AlertDialogContent className="bg-white rounded-2xl p-6 sm:max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-lg font-bold text-[#173A5F]">
              {confirmToggleEmpresa?.ativo ? 'Desativar Empresa?' : 'Reativar Empresa?'}
            </AlertDialogTitle>
            <AlertDialogDescription className="text-sm text-[#5B6675] leading-relaxed">
              {confirmToggleEmpresa?.ativo ? (
                <>
                  A empresa{' '}
                  <strong>
                    "{confirmToggleEmpresa?.nome_fantasia || confirmToggleEmpresa?.razao_social}"
                  </strong>{' '}
                  será marcada como inativa. Seus dados e registros históricos serão mantidos
                  integralmente no sistema.
                </>
              ) : (
                <>
                  A empresa{' '}
                  <strong>
                    "{confirmToggleEmpresa?.nome_fantasia || confirmToggleEmpresa?.razao_social}"
                  </strong>{' '}
                  voltará a ficar ativa.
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
                confirmToggleEmpresa?.ativo
                  ? 'bg-amber-700 hover:bg-amber-800'
                  : 'bg-emerald-700 hover:bg-emerald-800'
              }`}
            >
              {isToggling
                ? 'Aguarde...'
                : confirmToggleEmpresa?.ativo
                  ? 'Sim, Desativar'
                  : 'Sim, Reativar'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
