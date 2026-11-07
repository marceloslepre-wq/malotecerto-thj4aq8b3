import React, { useState, useEffect, useCallback } from 'react'
import {
  Building2,
  Search,
  Plus,
  Edit2,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Loader2,
  RefreshCw,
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
import { listarLojas, criarLoja, atualizarLoja, alternarAtivoLoja } from '@/services/lojas'
import type { Loja } from '@/types/database'
import { formatarData } from '@/lib/formatters'
import pb from '@/lib/pocketbase/client'
import { getErrorMessage } from '@/lib/pocketbase/errors'
import { toast } from '@/hooks/use-toast'

export default function Lojas() {
  const [lojas, setLojas] = useState<Loja[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [busca, setBusca] = useState('')

  // Modal de Criação / Edição
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [editingLoja, setEditingLoja] = useState<Loja | null>(null)
  const [nome, setNome] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [nomeError, setNomeError] = useState<string | null>(null)
  const [submitError, setSubmitError] = useState<string | null>(null)

  // Diálogo de Ativação / Desativação
  const [confirmToggleLoja, setConfirmToggleLoja] = useState<Loja | null>(null)
  const [isToggling, setIsToggling] = useState(false)

  const carregar = useCallback(async () => {
    try {
      const data = await listarLojas(false)
      setLojas(data)
    } catch (err) {
      console.error(err)
      toast({
        title: 'Erro ao carregar lojas',
        description: getErrorMessage(err),
        variant: 'destructive',
      })
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    carregar()

    // Realtime SSE para lojas
    const unsubscribePromise = pb.collection('lojas').subscribe('*', () => {
      carregar()
    })

    return () => {
      unsubscribePromise.then((unsub) => unsub()).catch(() => {})
    }
  }, [carregar])

  const abrirModalNovo = () => {
    setEditingLoja(null)
    setNome('')
    setNomeError(null)
    setSubmitError(null)
    setIsModalOpen(true)
  }

  const abrirModalEditar = (loja: Loja) => {
    setEditingLoja(loja)
    setNome(loja.nome)
    setNomeError(null)
    setSubmitError(null)
    setIsModalOpen(true)
  }

  const handleSalvar = async (e: React.FormEvent) => {
    e.preventDefault()
    setNomeError(null)
    setSubmitError(null)

    if (!nome.trim()) {
      setNomeError('O nome da loja é obrigatório.')
      return
    }

    setIsSubmitting(true)
    try {
      if (editingLoja) {
        await atualizarLoja(editingLoja.id, { nome: nome.trim() })
        toast({
          title: 'Loja atualizada',
          description: `A loja "${nome.trim()}" foi atualizada com sucesso.`,
        })
      } else {
        await criarLoja(nome.trim())
        toast({
          title: 'Loja cadastrada',
          description: `A loja "${nome.trim()}" foi criada com sucesso.`,
        })
      }
      setIsModalOpen(false)
      carregar()
    } catch (err: unknown) {
      const msg = getErrorMessage(err)
      if (msg.toLowerCase().includes('unique') || msg.toLowerCase().includes('já existe')) {
        setNomeError('Já existe uma loja com este nome.')
      } else {
        setSubmitError(msg || 'Erro ao salvar a loja.')
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleConfirmarToggle = async () => {
    if (!confirmToggleLoja) return

    setIsToggling(true)
    try {
      await alternarAtivoLoja(confirmToggleLoja.id, confirmToggleLoja.ativo)
      toast({
        title: confirmToggleLoja.ativo ? 'Loja desativada' : 'Loja ativada',
        description: `A loja "${confirmToggleLoja.nome}" agora está ${confirmToggleLoja.ativo ? 'inativa' : 'ativa'}.`,
      })
      setConfirmToggleLoja(null)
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

  const lojasFiltradas = lojas.filter((loja) =>
    loja.nome.toLowerCase().includes(busca.toLowerCase()),
  )

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Cabeçalho da página */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#173A5F]">Lojas</h1>
          <p className="text-sm text-[#5B6675]">
            Gerenciamento de pontos de coleta e lojas da rede
          </p>
        </div>

        <Button
          onClick={abrirModalNovo}
          className="h-14 sm:h-12 px-6 rounded-xl bg-[#173A5F] hover:bg-[#0F2A44] text-white font-semibold shadow-md gap-2 press-pop"
        >
          <Plus className="w-5 h-5" />
          <span>Nova Loja</span>
        </Button>
      </div>

      {/* Barra de busca */}
      <div className="relative">
        <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
          <Search className="h-5 w-5" />
        </div>
        <Input
          type="text"
          placeholder="Buscar loja por nome..."
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          className="pl-11 h-12 rounded-xl bg-white border-slate-200 text-base shadow-sm focus-visible:ring-[#173A5F]"
        />
      </div>

      {/* Lista de lojas */}
      {isLoading ? (
        <div className="py-12 flex flex-col items-center justify-center text-slate-500">
          <Loader2 className="w-8 h-8 animate-spin mb-2 text-[#173A5F]" />
          <p className="text-sm">Carregando lojas...</p>
        </div>
      ) : lojasFiltradas.length === 0 ? (
        <div className="bg-white rounded-2xl p-8 border border-slate-200 text-center space-y-3">
          <Building2 className="w-12 h-12 text-slate-300 mx-auto" />
          <h3 className="text-base font-semibold text-[#1C2430]">
            {busca ? 'Nenhuma loja encontrada para a busca' : 'Nenhuma loja cadastrada ainda'}
          </h3>
          <p className="text-sm text-[#5B6675]">
            {busca
              ? 'Tente buscar com outro termo.'
              : 'Clique em "Nova Loja" para adicionar a primeira.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {lojasFiltradas.map((loja) => (
            <div
              key={loja.id}
              className="bg-white rounded-2xl p-5 border border-slate-200/90 shadow-sm flex flex-col justify-between gap-4 transition-all hover:shadow-md"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-xl bg-blue-50 text-[#173A5F] flex items-center justify-center flex-shrink-0">
                    <Building2 className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="font-bold text-[#1C2430] text-base leading-tight">
                      {loja.nome}
                    </h3>
                    <p className="text-xs text-[#5B6675] mt-0.5">
                      Cadastrada em {formatarData(loja.created)}
                    </p>
                  </div>
                </div>

                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold ${
                    loja.ativo
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : 'bg-slate-100 text-slate-600 border border-slate-200'
                  }`}
                >
                  {loja.ativo ? (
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

              {/* Botões de Ação */}
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => abrirModalEditar(loja)}
                  className="h-10 px-3.5 rounded-xl text-slate-700 border-slate-200 hover:bg-slate-50 gap-1.5 font-medium press-pop"
                >
                  <Edit2 className="w-4 h-4" />
                  Editar
                </Button>

                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setConfirmToggleLoja(loja)}
                  className={`h-10 px-3.5 rounded-xl font-medium press-pop ${
                    loja.ativo
                      ? 'text-amber-800 border-amber-200 hover:bg-amber-50'
                      : 'text-emerald-700 border-emerald-200 hover:bg-emerald-50'
                  }`}
                >
                  {loja.ativo ? 'Desativar' : 'Ativar'}
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal / Bottom Sheet de Cadastro e Edição */}
      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent className="sm:max-w-md bg-white rounded-2xl p-6">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold text-[#173A5F]">
              {editingLoja ? 'Editar Loja' : 'Nova Loja'}
            </DialogTitle>
            <DialogDescription className="text-xs text-[#5B6675]">
              Informe o nome de identificação da loja.
            </DialogDescription>
          </DialogHeader>

          {submitError && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 flex items-start gap-2 text-red-700 text-xs">
              <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
              <span>{submitError}</span>
            </div>
          )}

          <form onSubmit={handleSalvar} className="space-y-4 pt-2">
            <div>
              <Label
                htmlFor="nomeLoja"
                className="text-sm font-semibold text-[#1C2430] mb-1.5 block"
              >
                Nome da Loja *
              </Label>
              <Input
                id="nomeLoja"
                type="text"
                placeholder="ex.: Loja Vila Velha"
                value={nome}
                onChange={(e) => {
                  setNome(e.target.value)
                  if (nomeError) setNomeError(null)
                }}
                className="h-[52px] rounded-xl text-base border-slate-300 focus-visible:ring-[#173A5F]"
                disabled={isSubmitting}
                autoFocus
              />
              {nomeError && <p className="text-xs text-[#C0392B] mt-1 font-medium">{nomeError}</p>}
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
                ) : editingLoja ? (
                  'Salvar Alterações'
                ) : (
                  'Cadastrar Loja'
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Diálogo de Confirmação para Desativar / Ativar Loja (NUNCA APAGAR) */}
      <AlertDialog
        open={!!confirmToggleLoja}
        onOpenChange={(open) => !open && setConfirmToggleLoja(null)}
      >
        <AlertDialogContent className="bg-white rounded-2xl p-6 sm:max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-lg font-bold text-[#173A5F]">
              {confirmToggleLoja?.ativo ? 'Desativar Loja?' : 'Reativar Loja?'}
            </AlertDialogTitle>
            <AlertDialogDescription className="text-sm text-[#5B6675] leading-relaxed">
              {confirmToggleLoja?.ativo ? (
                <>
                  A loja <strong>"{confirmToggleLoja?.nome}"</strong> será marcada como inativa. Ela
                  não aparecerá para novas seleções de caixas ou malotes, mas seus registros
                  históricos serão mantidos.
                </>
              ) : (
                <>
                  A loja <strong>"{confirmToggleLoja?.nome}"</strong> voltará a ficar ativa e poderá
                  receber novos caixas e malotes.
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
                confirmToggleLoja?.ativo
                  ? 'bg-amber-700 hover:bg-amber-800'
                  : 'bg-emerald-700 hover:bg-emerald-800'
              }`}
            >
              {isToggling
                ? 'Aguarde...'
                : confirmToggleLoja?.ativo
                  ? 'Sim, Desativar'
                  : 'Sim, Reativar'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
