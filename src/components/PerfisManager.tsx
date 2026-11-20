import { useState, useEffect, useCallback } from 'react'
import { Plus, Edit2, Loader2, ShieldCheck, Lock } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Switch } from '@/components/ui/switch'
import { toast } from '@/hooks/use-toast'
import { Badge } from '@/components/ui/badge'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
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
  listarPerfis,
  criarPerfil,
  atualizarPerfil,
  alternarAtivoPerfil,
  type PerfilRecord,
  type TelaPermissao,
  TELAS_PERMISSAO,
  ROTULOS_TELAS,
} from '@/services/perfis'
import { formatarData } from '@/lib/formatters'
import { getErrorMessage } from '@/lib/pocketbase/errors'

interface Props {
  /** Relation do perfil do usuário em edição no painel de Usuários. */
  aoPerfilSalvo?: () => void
}

const TELAS_DISPONIVEIS = TELAS_PERMISSAO.filter((t) => t.tela !== 'inicio' && t.tela !== 'perfil')

export default function PerfisManager({ aoPerfilSalvo }: Props) {
  const [perfis, setPerfis] = useState<PerfilRecord[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [modalAberto, setModalAberto] = useState(false)
  const [editando, setEditando] = useState<PerfilRecord | null>(null)
  const [nome, setNome] = useState('')
  const [descricao, setDescricao] = useState('')
  const [permissoes, setPermissoes] = useState<TelaPermissao[]>(['inicio', 'perfil'])

  const carregar = useCallback(async () => {
    setIsLoading(true)
    try {
      const lista = await listarPerfis()
      setPerfis(lista)
    } catch (err) {
      toast({
        title: 'Erro ao carregar perfis',
        description: getErrorMessage(err),
        variant: 'destructive',
      })
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    carregar()
  }, [carregar])

  const abrirNovo = () => {
    setEditando(null)
    setNome('')
    setDescricao('')
    setPermissoes(['inicio', 'perfil'])
    setModalAberto(true)
  }

  const abrirEdicao = (p: PerfilRecord) => {
    setEditando(p)
    setNome(p.nome)
    setDescricao(p.descricao || '')
    setPermissoes((p.permissoes ?? []) as TelaPermissao[])
    setModalAberto(true)
  }

  const alternarPermissao = (tela: TelaPermissao) => {
    setPermissoes((prev) =>
      prev.includes(tela) ? prev.filter((t) => t !== tela) : [...prev, tela],
    )
  }

  const salvar = async () => {
    if (!nome.trim()) {
      toast({ title: 'Informe o nome do perfil', variant: 'destructive' })
      return
    }
    try {
      if (editando) {
        await atualizarPerfil(editando.id, {
          nome: nome.trim(),
          descricao: descricao.trim(),
          permissoes: [...permissoes].sort(),
        })
        toast({ title: 'Perfil atualizado', description: `"${nome.trim()}" salvo.` })
      } else {
        await criarPerfil({
          nome: nome.trim(),
          descricao: descricao.trim(),
          permissoes: [...permissoes].sort(),
        })
        toast({
          title: 'Perfil criado',
          description: `"${nome.trim()}" disponível no cadastro de usuários.`,
        })
      }
      setModalAberto(false)
      carregar()
      aoPerfilSalvo?.()
    } catch (err) {
      toast({
        title: 'Erro ao salvar perfil',
        description: getErrorMessage(err),
        variant: 'destructive',
      })
    }
  }

  const alternarAtivo = async (p: PerfilRecord) => {
    try {
      await alternarAtivoPerfil(p.id, !!p.ativo)
      toast({
        title: !p.ativo ? 'Perfil reativado' : 'Perfil desativado',
        description: !p.ativo
          ? `"${p.nome}" volta a aparecer no cadastro de usuários.`
          : `"${p.nome}" deixa de aparecer no cadastro de usuários (usuários existentes mantêm o perfil).`,
      })
      carregar()
      aoPerfilSalvo?.()
    } catch (err) {
      toast({
        title: 'Erro ao alterar perfil',
        description: getErrorMessage(err),
        variant: 'destructive',
      })
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h3 className="font-bold text-[#173A5F]">Perfis de acesso</h3>
          <p className="text-xs text-[#5B6675]">
            Defina papéis com permissões de tela personalizadas. Perfis do sistema são protegidos.
          </p>
        </div>
        <Button
          onClick={abrirNovo}
          className="gap-2 h-10 rounded-xl bg-[#173A5F] hover:bg-[#0F2A44] text-white font-semibold press-pop"
        >
          <Plus className="w-4 h-4" />
          Novo Perfil
        </Button>
      </div>

      {isLoading ? (
        <div className="py-8 flex flex-col items-center text-slate-500">
          <Loader2 className="w-6 h-6 animate-spin mb-2 text-[#173A5F]" />
          <p className="text-sm">Carregando perfis...</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {perfis.map((p) => (
            <div
              key={p.id}
              className="bg-white rounded-2xl p-4 border border-slate-200/90 shadow-sm flex flex-col gap-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h4 className="font-bold text-[#1C2430] truncate">{p.nome}</h4>
                  <p className="text-xs text-[#5B6675] truncate">
                    {p.descricao || 'Sem descrição'}
                  </p>
                </div>
                {p.sistema && (
                  <Badge variant="outline" className="gap-1 border-[#173A5F]/30 text-[#173A5F]">
                    <Lock className="w-3 h-3" /> Sistema
                  </Badge>
                )}
              </div>

              <div className="flex flex-wrap gap-1">
                {(p.permissoes ?? []).length && Array.isArray(p.permissoes) ? (
                  p.permissoes.map((t) => (
                    <span
                      key={t}
                      className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 text-[10px] font-semibold border border-indigo-100"
                    >
                      {ROTULOS_TELAS[t] ?? t}
                    </span>
                  ))
                ) : (
                  <span className="text-xs text-[#5B6675]">Nenhuma permissão concedida</span>
                )}
              </div>

              <div className="text-[10px] text-slate-400 font-mono">
                {formatarData(p.created)} · {p.ativo ? 'ativo' : 'desativado'}
                {p.slug ? ` · ${p.slug}` : ''}
              </div>

              <div className="flex items-center justify-end gap-2 pt-1 border-t border-slate-100">
                {p.sistema ? (
                  <span className="text-[10px] text-slate-400 flex items-center gap-1">
                    <ShieldCheck className="w-3 h-3" /> perfil do sistema ·
                    <button className="text-[#173A5F] underline" onClick={() => abrirEdicao(p)}>
                      ver permissões
                    </button>
                  </span>
                ) : (
                  <>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => abrirEdicao(p)}
                      className="gap-1.5 h-8 rounded-lg"
                    >
                      <Edit2 className="w-3.5 h-3.5" /> Editar
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => alternarAtivo(p)}
                      className={`h-8 rounded-lg font-medium ${
                        p.ativo
                          ? 'text-amber-800 border-amber-200 hover:bg-amber-50'
                          : 'text-emerald-700 border-emerald-200 hover:bg-emerald-50'
                      }`}
                    >
                      {p.ativo ? 'Desativar' : 'Ativar'}
                    </Button>
                  </>
                )}
              </div>
            </div>
          ))}
          {perfis.length === 0 && (
            <div className="md:col-span-2 bg-white rounded-2xl p-8 border border-slate-200 text-center space-y-2">
              <ShieldCheck className="w-12 h-12 text-slate-300 mx-auto" />
              <p className="text-sm font-semibold text-[#1C2430]">Nenhum perfil cadastrado</p>
              <p className="text-xs text-[#5B6675]">
                Crie perfis para definir o que cada função pode acessar.
              </p>
            </div>
          )}
        </div>
      )}

      {/* Modal de perfil */}
      <Dialog open={modalAberto} onOpenChange={setModalAberto}>
        <DialogContent className="sm:max-w-md bg-white rounded-2xl p-6 max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold text-[#173A5F]">
              {editando
                ? editando.sistema
                  ? 'Permissões do perfil de sistema'
                  : 'Editar perfil'
                : 'Novo perfil'}
            </DialogTitle>
            <DialogDescription className="text-xs text-[#5B6675]">
              {editando?.sistema
                ? 'Perfis do sistema não podem ser editados — visualização das permissões.'
                : 'Escolha as telas que este perfil pode acessar. Início e Perfil ficam sempre disponíveis.'}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            {!editando?.sistema && (
              <>
                <div>
                  <Label className="text-sm font-semibold text-[#1C2430] mb-1 block">
                    Nome do perfil *
                  </Label>
                  <Input
                    value={nome}
                    onChange={(e) => setNome(e.target.value)}
                    placeholder="ex.: Supervisor de Loja"
                    className="h-[48px] rounded-xl border-slate-300"
                  />
                </div>
                <div>
                  <Label className="text-sm font-semibold text-[#1C2430] mb-1 block">
                    Descrição
                  </Label>
                  <Textarea
                    value={descricao}
                    onChange={(e) => setDescricao(e.target.value)}
                    placeholder="O que faz esse perfil?"
                    className="rounded-xl border-slate-300"
                    rows={2}
                  />
                </div>
              </>
            )}

            <div>
              <Label className="text-sm font-semibold text-[#1C2430] mb-2 block">
                Telas permitidas
              </Label>
              <div className="space-y-1.5">
                {TELAS_PERMISSAO.map(({ tela, rotulo }) => {
                  const sempre = tela === 'inicio' || tela === 'perfil'
                  return (
                    <div
                      key={tela}
                      className="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-slate-200 bg-slate-50/50"
                    >
                      <span className="text-sm text-[#1C2430]">{rotulo}</span>
                      {sempre || editando?.sistema ? (
                        <span className="text-xs text-slate-400">
                          {sempre ? 'sempre' : 'padrão'}
                        </span>
                      ) : (
                        <Switch
                          checked={permissoes.includes(tela)}
                          onCheckedChange={() => alternarPermissao(tela)}
                        />
                      )}
                    </div>
                  )
                })}
              </div>
            </div>
          </div>

          <DialogFooter className="pt-3 gap-2 sm:gap-0">
            <Button
              type="button"
              variant="outline"
              onClick={() => setModalAberto(false)}
              className="h-11 rounded-xl border-slate-200"
            >
              Fechar
            </Button>
            {!editando?.sistema && (
              <Button
                onClick={salvar}
                className="h-11 rounded-xl bg-[#173A5F] hover:bg-[#0F2A44] text-white font-semibold press-pop"
              >
                Salvar Perfil
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
