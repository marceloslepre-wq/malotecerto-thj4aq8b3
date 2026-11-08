import React, { useState, useEffect, useCallback } from 'react'
import {
  Briefcase,
  Search,
  Plus,
  Edit2,
  CheckCircle2,
  Clock,
  XCircle,
  AlertCircle,
  Loader2,
  Store,
  Lock,
  User,
  History,
  Unlock,
  KeyRound,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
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
  listarMalotes,
  criarMalote,
  atualizarMalote,
  desativarMalote,
  reativarMalote,
} from '@/services/malotes'
import { listarLojas } from '@/services/lojas'
import { buscarNomesUsuarios } from '@/services/nomesUsuarios'
import { liberarMaloteComPin } from '@/services/liberacaoMalote'
import { useAuth } from '@/context/AuthContext'
import type { Malote, Loja, Volume } from '@/types/database'
import { SITUACOES_MALOTE, SituacaoMalote, formatarDataHora } from '@/lib/formatters'
import pb from '@/lib/pocketbase/client'
import { getErrorMessage } from '@/lib/pocketbase/errors'
import { toast } from '@/hooks/use-toast'

interface ItemHistoricoLacre {
  id: string
  lacre: string
  data: string
  dataAbertura?: string
  responsavel?: string
  quemAbriu?: string
  volumeId?: string
}

interface InfoUsoMalote {
  volumeAtual?: Volume
  nomeResponsavel?: string
  historicoLacres: ItemHistoricoLacre[]
}

export default function Malotes() {
  const { user } = useAuth()
  const isGestor = user?.role === 'gestor'

  const [malotes, setMalotes] = useState<Malote[]>([])
  const [lojas, setLojas] = useState<Loja[]>([])
  const [infoUso, setInfoUso] = useState<Record<string, InfoUsoMalote>>({})
  const [isLoading, setIsLoading] = useState(true)
  const [busca, setBusca] = useState('')
  const [filtroSituacao, setFiltroSituacao] = useState<string>('todos')

  // Modal Criação / Edição
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [editingMalote, setEditingMalote] = useState<Malote | null>(null)
  const [codigo, setCodigo] = useState('')
  const [lojaId, setLojaId] = useState('')
  const [descricao, setDescricao] = useState('')
  const [situacao, setSituacao] = useState<'disponivel' | 'em_uso' | 'inativo'>('disponivel')
  const [isSubmitting, setIsSubmitting] = useState(false)

  // Erros por campo
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [submitError, setSubmitError] = useState<string | null>(null)

  // Diálogo de Desativação / Reativação
  const [confirmToggleMalote, setConfirmToggleMalote] = useState<Malote | null>(null)
  const [isToggling, setIsToggling] = useState(false)

  // Diálogo de Abrir e Liberar Malote (Gestor)
  const [maloteParaLiberar, setMaloteParaLiberar] = useState<{
    malote: Malote
    volume: Volume
  } | null>(null)
  const [pinLiberacao, setPinLiberacao] = useState('')
  const [erroPinLiberacao, setErroPinLiberacao] = useState<string | null>(null)
  const [liberando, setLiberando] = useState(false)

  const carregarDados = useCallback(async () => {
    try {
      const [malotesData, lojasData] = await Promise.all([
        listarMalotes(filtroSituacao === 'todos' ? undefined : filtroSituacao),
        listarLojas(true),
      ])
      setMalotes(malotesData)
      setLojas(lojasData)

      // Carregar volumes que usam malotes e histórico da coleção
      try {
        const [volumes, historico] = await Promise.all([
          pb.collection('volumes').getFullList<Volume>({
            filter: 'tipo = "malote_lacre" || tipo = "malote"',
            sort: '-created',
            expand: 'loja,criado_por,responsavel_atual',
          }),
          pb.collection('historico').getFullList({
            filter: 'malote != null || lacre != ""',
            sort: 'created',
            expand: 'usuario,malote',
          }),
        ])

        // Coletar user IDs
        const userIds = new Set<string>()
        for (const v of volumes) {
          if (v.responsavel_atual) userIds.add(v.responsavel_atual)
          if (v.criado_por) userIds.add(v.criado_por)
        }
        for (const h of historico) {
          if (h.usuario) userIds.add(h.usuario)
        }
        const mapaNomes = userIds.size > 0 ? await buscarNomesUsuarios(Array.from(userIds)) : {}

        const mapaUso: Record<string, InfoUsoMalote> = {}
        for (const m of malotesData) {
          // Volumes pertencentes a este malote
          const volumesDoMalote = volumes.filter((v) => v.malote === m.id)

          // Volume atual em uso (não cancelado e não aberto pelo gestor)
          const volAtual = volumesDoMalote.find(
            (v) => v.situacao !== 'cancelado' && v.situacao !== 'aberto_pelo_gestor',
          )

          // Histórico de lacres: agrupar por lacre para identificar quem lacrou (Caixa) e quem abriu (Gestor)
          const lacresMap = new Map<string, ItemHistoricoLacre>()

          // 1. Processar a partir dos volumes do malote
          for (const v of volumesDoMalote) {
            if (v.lacre) {
              const lacreKey = v.lacre.trim().toUpperCase()
              const quemLacrou = v.expand?.criado_por?.name || mapaNomes[v.criado_por] || '—'

              lacresMap.set(lacreKey, {
                id: v.id,
                lacre: v.lacre,
                data: v.created,
                responsavel: quemLacrou,
                volumeId: v.id,
              })
            }
          }

          // 2. Processar eventos do histórico do malote para enriquecer ou adicionar lacres
          const histDoMalote = historico.filter((h) => h.malote === m.id)
          for (const h of histDoMalote) {
            const lacreNum = (h.lacre || '').trim()
            if (!lacreNum) continue
            const lacreKey = lacreNum.toUpperCase()

            let item = lacresMap.get(lacreKey)
            if (!item) {
              item = {
                id: h.id,
                lacre: lacreNum,
                data: h.created,
              }
              lacresMap.set(lacreKey, item)
            }

            const nomeUsuario = h.expand?.usuario?.name || mapaNomes[h.usuario] || ''

            if (h.acao === 'cadastro_volume') {
              if (nomeUsuario && (!item.responsavel || item.responsavel === '—')) {
                item.responsavel = nomeUsuario
              }
              if (h.created) {
                item.data = h.created
              }
            } else if (
              h.acao === 'liberacao_malote' ||
              h.acao === 'abertura_malote' ||
              (h.detalhes &&
                (h.detalhes.toLowerCase().includes('liberado') ||
                  h.detalhes.toLowerCase().includes('aberto')))
            ) {
              if (nomeUsuario) {
                item.quemAbriu = nomeUsuario
              }
              item.dataAbertura = h.created
            }
          }

          // Ordenar decrescente pela data mais recente
          const listaLacres = Array.from(lacresMap.values()).sort(
            (a, b) => new Date(b.data).getTime() - new Date(a.data).getTime(),
          )

          const respId = volAtual?.responsavel_atual || volAtual?.criado_por
          const nomeResp = respId ? mapaNomes[respId] : undefined

          mapaUso[m.id] = {
            volumeAtual: volAtual,
            nomeResponsavel: nomeResp,
            historicoLacres: listaLacres,
          }
        }

        setInfoUso(mapaUso)
      } catch (errUso) {
        console.warn('Erro ao carregar dados de uso dos malotes:', errUso)
      }
    } catch (err) {
      console.error(err)
      toast({
        title: 'Erro ao carregar malotes',
        description: getErrorMessage(err),
        variant: 'destructive',
      })
    } finally {
      setIsLoading(false)
    }
  }, [filtroSituacao])

  useEffect(() => {
    carregarDados()

    const unsubMalotes = pb.collection('malotes').subscribe('*', () => {
      carregarDados()
    })
    const unsubVolumes = pb.collection('volumes').subscribe('*', () => {
      carregarDados()
    })

    return () => {
      unsubMalotes.then((unsub) => unsub()).catch(() => {})
      unsubVolumes.then((unsub) => unsub()).catch(() => {})
    }
  }, [carregarDados])

  const abrirModalNovo = () => {
    setEditingMalote(null)
    setCodigo('')
    setLojaId(lojas.length > 0 ? lojas[0].id : '')
    setDescricao('')
    setSituacao('disponivel')
    setFieldErrors({})
    setSubmitError(null)
    setIsModalOpen(true)
  }

  const abrirModalEditar = (m: Malote) => {
    setEditingMalote(m)
    setCodigo(m.codigo)
    setLojaId(m.loja)
    setDescricao(m.descricao || '')
    setSituacao(m.situacao)
    setFieldErrors({})
    setSubmitError(null)
    setIsModalOpen(true)
  }

  const validarFormulario = () => {
    const errors: Record<string, string> = {}

    if (!codigo.trim()) {
      errors.codigo = 'O código do malote é obrigatório.'
    }

    if (!lojaId) {
      errors.lojaId = 'Selecione a loja a que pertence o malote.'
    }

    if (editingMalote && editingMalote.situacao === 'inativo' && situacao === 'em_uso') {
      errors.situacao =
        'Malote inativo não pode ir direto para "Em uso". Reative-o como Disponível primeiro.'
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
      if (editingMalote) {
        await atualizarMalote(editingMalote.id, {
          codigo: codigo.trim().toUpperCase(),
          loja: lojaId,
          descricao: descricao.trim(),
          situacao,
        })
        toast({
          title: 'Malote atualizado',
          description: `O malote ${codigo.trim().toUpperCase()} foi atualizado.`,
        })
      } else {
        await criarMalote({
          codigo: codigo.trim().toUpperCase(),
          loja: lojaId,
          descricao: descricao.trim(),
          situacao: 'disponivel',
        })
        toast({
          title: 'Malote cadastrado',
          description: `O malote ${codigo.trim().toUpperCase()} foi cadastrado com sucesso.`,
        })
      }

      setIsModalOpen(false)
      carregarDados()
    } catch (err: unknown) {
      const msg = getErrorMessage(err)
      if (
        msg.toLowerCase().includes('unique') ||
        msg.toLowerCase().includes('codigo') ||
        msg.toLowerCase().includes('já existe')
      ) {
        setFieldErrors((prev) => ({
          ...prev,
          codigo: 'Este código já está em uso por outro malote.',
        }))
      } else {
        setSubmitError(msg || 'Erro ao salvar o malote.')
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleConfirmarToggle = async () => {
    if (!confirmToggleMalote) return

    setIsToggling(true)
    try {
      if (confirmToggleMalote.situacao === 'inativo') {
        await reativarMalote(confirmToggleMalote.id)
        toast({
          title: 'Malote reativado',
          description: `O malote ${confirmToggleMalote.codigo} voltou para a situação "Disponível".`,
        })
      } else {
        await desativarMalote(confirmToggleMalote.id)
        toast({
          title: 'Malote desativado',
          description: `O malote ${confirmToggleMalote.codigo} foi marcado como inativo e não pode ser usado.`,
        })
      }
      setConfirmToggleMalote(null)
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

  const handleExecutarLiberacao = async () => {
    if (!maloteParaLiberar) return
    if (!pinLiberacao || pinLiberacao.length < 4) {
      setErroPinLiberacao('Digite o seu PIN de 4 a 6 dígitos.')
      return
    }

    setLiberando(true)
    setErroPinLiberacao(null)
    try {
      const res = await liberarMaloteComPin(maloteParaLiberar.volume.id, pinLiberacao)
      toast({
        title: 'Malote liberado!',
        description: res.mensagem || 'Malote liberado com sucesso e disponível para uso.',
      })
      setMaloteParaLiberar(null)
      setPinLiberacao('')
      await carregarDados()
    } catch (err) {
      const msg = getErrorMessage(err)
      setErroPinLiberacao(msg)
    } finally {
      setLiberando(false)
    }
  }

  const malotesFiltrados = malotes.filter((m) => {
    const termo = busca.toLowerCase()
    return (
      m.codigo.toLowerCase().includes(termo) ||
      (m.descricao && m.descricao.toLowerCase().includes(termo)) ||
      (m.expand?.loja?.nome && m.expand.loja.nome.toLowerCase().includes(termo))
    )
  })

  return (
    <div className="space-y-6 animate-fade-in pb-12">
      {/* Cabeçalho */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#173A5F]">Malotes</h1>
          <p className="text-sm text-[#5B6675]">
            Cadastro de malotes reutilizáveis, lacres atuais, custódia e histórico de lacres
          </p>
        </div>

        <Button
          onClick={abrirModalNovo}
          className="h-14 sm:h-12 px-6 rounded-xl bg-[#173A5F] hover:bg-[#0F2A44] text-white font-semibold shadow-md gap-2 press-pop"
        >
          <Plus className="w-5 h-5" />
          <span>Novo Malote</span>
        </Button>
      </div>

      {/* Busca e Filtros */}
      <div className="space-y-3">
        <div className="relative">
          <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
            <Search className="h-5 w-5" />
          </div>
          <Input
            type="text"
            placeholder="Buscar por código (ex.: M-01), loja ou descrição..."
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            className="pl-11 h-12 rounded-xl bg-white border-slate-200 text-base shadow-sm focus-visible:ring-[#173A5F]"
          />
        </div>

        {/* Chips de filtro por situação */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
          <button
            onClick={() => setFiltroSituacao('todos')}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors ${
              filtroSituacao === 'todos'
                ? 'bg-[#173A5F] text-white'
                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
            }`}
          >
            Todos
          </button>
          <button
            onClick={() => setFiltroSituacao('disponivel')}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors ${
              filtroSituacao === 'disponivel'
                ? 'bg-emerald-700 text-white'
                : 'bg-white text-emerald-700 border border-emerald-200 hover:bg-emerald-50'
            }`}
          >
            Disponíveis
          </button>
          <button
            onClick={() => setFiltroSituacao('em_uso')}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors ${
              filtroSituacao === 'em_uso'
                ? 'bg-amber-700 text-white'
                : 'bg-white text-amber-700 border border-amber-200 hover:bg-amber-50'
            }`}
          >
            Em uso
          </button>
          <button
            onClick={() => setFiltroSituacao('inativo')}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors ${
              filtroSituacao === 'inativo'
                ? 'bg-slate-600 text-white'
                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
            }`}
          >
            Inativos
          </button>
        </div>
      </div>

      {/* Lista de Malotes */}
      {isLoading ? (
        <div className="py-12 flex flex-col items-center justify-center text-slate-500">
          <Loader2 className="w-8 h-8 animate-spin mb-2 text-[#173A5F]" />
          <p className="text-sm">Carregando malotes...</p>
        </div>
      ) : malotesFiltrados.length === 0 ? (
        <div className="bg-white rounded-2xl p-8 border border-slate-200 text-center space-y-3">
          <Briefcase className="w-12 h-12 text-slate-300 mx-auto" />
          <h3 className="text-base font-semibold text-[#1C2430]">Nenhum malote encontrado</h3>
          <p className="text-sm text-[#5B6675]">
            Altere os filtros de busca ou cadastre um novo malote.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {malotesFiltrados.map((m) => {
            const configSituacao =
              SITUACOES_MALOTE[m.situacao as SituacaoMalote] || SITUACOES_MALOTE.disponivel
            const uso = infoUso[m.id]
            const lacreAtual = uso?.volumeAtual?.lacre
            const respNome = uso?.nomeResponsavel
            const volAtual = uso?.volumeAtual
            const podeLiberarPeloGestor =
              isGestor &&
              m.situacao === 'em_uso' &&
              volAtual &&
              (volAtual.situacao === 'com_gestor' || volAtual.responsavel_atual === user?.id)

            return (
              <div
                key={m.id}
                className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm flex flex-col justify-between gap-4 transition-all hover:shadow-md"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <div className="w-11 h-11 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center flex-shrink-0">
                        <Briefcase className="w-6 h-6" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="font-bold text-[#1C2430] text-lg font-mono tracking-tight leading-tight">
                            {m.codigo}
                          </h3>
                        </div>
                        <div className="flex items-center gap-1.5 text-xs text-[#5B6675] mt-0.5">
                          <Store className="w-3.5 h-3.5" />
                          <span>{m.expand?.loja?.nome || 'Loja não vinculada'}</span>
                        </div>
                      </div>
                    </div>

                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold border ${configSituacao.bg} ${configSituacao.text} ${configSituacao.border}`}
                    >
                      {m.situacao === 'disponivel' && <CheckCircle2 className="w-3.5 h-3.5" />}
                      {m.situacao === 'em_uso' && <Clock className="w-3.5 h-3.5" />}
                      {m.situacao === 'inativo' && <XCircle className="w-3.5 h-3.5" />}
                      {configSituacao.label}
                    </span>
                  </div>

                  {m.descricao && (
                    <p className="text-xs text-[#5B6675] bg-slate-50 p-2.5 rounded-xl border border-slate-100 italic">
                      "{m.descricao}"
                    </p>
                  )}

                  {/* Lacre atual e Com quem está */}
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-[#5B6675] flex items-center gap-1.5">
                        <Lock className="w-3.5 h-3.5 text-amber-600" /> Lacre atual:
                      </span>
                      <strong className="font-mono text-[#173A5F]">
                        {lacreAtual ? lacreAtual : 'Nenhum lacre ativo'}
                      </strong>
                    </div>

                    <div className="flex items-center justify-between">
                      <span className="text-[#5B6675] flex items-center gap-1.5">
                        <User className="w-3.5 h-3.5 text-blue-600" /> Com quem está:
                      </span>
                      <strong className="text-[#173A5F]">
                        {respNome
                          ? respNome
                          : m.situacao === 'disponivel'
                            ? 'Na loja (livre)'
                            : '—'}
                      </strong>
                    </div>
                  </div>

                  {/* Botão de liberação direta se o malote estiver em uso com o Gestor */}
                  {podeLiberarPeloGestor && (
                    <div className="p-3 rounded-xl bg-amber-50/80 border border-amber-200/80 flex items-center justify-between gap-2">
                      <div className="text-xs text-amber-900 leading-tight">
                        <p className="font-semibold">Volume sob custódia do Gestor</p>
                        <p className="text-[11px] text-amber-800">
                          Abra o malote e devolva-o para uso.
                        </p>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => {
                          setMaloteParaLiberar({ malote: m, volume: volAtual! })
                          setPinLiberacao('')
                          setErroPinLiberacao(null)
                        }}
                        className="bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg h-9 px-3 text-xs font-semibold shrink-0 gap-1.5 press-pop shadow-sm"
                      >
                        <Unlock className="w-3.5 h-3.5" />
                        Abrir e liberar malote
                      </Button>
                    </div>
                  )}

                  {/* Histórico de lacres usados */}
                  <div>
                    <h4 className="text-xs font-bold text-[#173A5F] flex items-center gap-1.5 mb-1.5">
                      <History className="w-3.5 h-3.5 text-slate-400" />
                      Histórico de lacres utilizados:
                    </h4>
                    {uso && uso.historicoLacres.length > 0 ? (
                      <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                        {uso.historicoLacres.map((hl) => (
                          <div
                            key={hl.id}
                            className="text-[11px] bg-white p-2.5 rounded-xl border border-slate-100 shadow-2xs space-y-1"
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-mono font-bold text-[#173A5F] flex items-center gap-1">
                                <Lock className="w-3 h-3 text-amber-600" />
                                {hl.lacre}
                              </span>
                              <span className="text-[10px] text-slate-400">
                                {formatarDataHora(hl.data)}
                              </span>
                            </div>
                            <div className="flex flex-col gap-0.5 text-[#5B6675] text-[11px]">
                              <div>
                                <span className="font-medium text-slate-700">Lacrado por:</span>{' '}
                                {hl.responsavel || '—'}
                              </div>
                              {hl.quemAbriu && (
                                <div className="text-emerald-700 font-medium">
                                  <span>Aberto por:</span> {hl.quemAbriu}
                                  {hl.dataAbertura && (
                                    <span className="text-[10px] text-emerald-600 font-normal ml-1">
                                      ({formatarDataHora(hl.dataAbertura)})
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-[11px] text-[#5B6675] italic">
                        Nenhum lacre anterior registrado.
                      </p>
                    )}
                  </div>
                </div>

                {/* Ações */}
                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => abrirModalEditar(m)}
                    className="h-10 px-3.5 rounded-xl text-slate-700 border-slate-200 hover:bg-slate-50 gap-1.5 font-medium press-pop"
                  >
                    <Edit2 className="w-4 h-4" />
                    Editar
                  </Button>

                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setConfirmToggleMalote(m)}
                    className={`h-10 px-3.5 rounded-xl font-medium press-pop ${
                      m.situacao === 'inativo'
                        ? 'text-emerald-700 border-emerald-200 hover:bg-emerald-50'
                        : 'text-slate-600 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {m.situacao === 'inativo' ? 'Reativar (Disponível)' : 'Desativar'}
                  </Button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Modal de Cadastro e Edição */}
      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent className="sm:max-w-md bg-white rounded-2xl p-6">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold text-[#173A5F]">
              {editingMalote ? 'Editar Malote' : 'Novo Malote'}
            </DialogTitle>
            <DialogDescription className="text-xs text-[#5B6675]">
              Cadastre o código que consta na etiqueta externa do malote.
            </DialogDescription>
          </DialogHeader>

          {submitError && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 flex items-start gap-2 text-red-700 text-xs">
              <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
              <span>{submitError}</span>
            </div>
          )}

          <form onSubmit={handleSalvar} className="space-y-4 pt-1">
            <div>
              <Label htmlFor="codigo" className="text-sm font-semibold text-[#1C2430] mb-1 block">
                Código do Malote * (mesmo da etiqueta)
              </Label>
              <Input
                id="codigo"
                type="text"
                placeholder="ex.: M-01, MALOTE-VV-02"
                value={codigo}
                onChange={(e) => {
                  setCodigo(e.target.value.toUpperCase())
                  if (fieldErrors.codigo) setFieldErrors((prev) => ({ ...prev, codigo: '' }))
                }}
                className="h-[52px] rounded-xl font-mono text-base uppercase border-slate-300 focus-visible:ring-[#173A5F]"
                disabled={isSubmitting}
              />
              {fieldErrors.codigo && (
                <p className="text-xs text-[#C0392B] mt-1 font-medium">{fieldErrors.codigo}</p>
              )}
            </div>

            <div>
              <Label className="text-sm font-semibold text-[#1C2430] mb-1 block">
                Loja a que pertence *
              </Label>
              <Select
                value={lojaId}
                onValueChange={(val) => {
                  setLojaId(val)
                  if (fieldErrors.lojaId) setFieldErrors((prev) => ({ ...prev, lojaId: '' }))
                }}
                disabled={isSubmitting}
              >
                <SelectTrigger className="h-[52px] rounded-xl text-base border-slate-300">
                  <SelectValue placeholder="Selecione a loja vinculada" />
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
                <p className="text-xs text-[#C0392B] mt-1 font-medium">{fieldErrors.lojaId}</p>
              )}
            </div>

            {editingMalote && (
              <div>
                <Label className="text-sm font-semibold text-[#1C2430] mb-1 block">
                  Situação do Malote
                </Label>
                <Select
                  value={situacao}
                  onValueChange={(val: 'disponivel' | 'em_uso' | 'inativo') => {
                    setSituacao(val)
                    if (fieldErrors.situacao) setFieldErrors((prev) => ({ ...prev, situacao: '' }))
                  }}
                  disabled={isSubmitting}
                >
                  <SelectTrigger className="h-[52px] rounded-xl text-base border-slate-300">
                    <SelectValue placeholder="Situação" />
                  </SelectTrigger>
                  <SelectContent className="bg-white">
                    <SelectItem value="disponivel">Disponível (pronto para uso)</SelectItem>
                    <SelectItem value="em_uso">Em uso (em trânsito ou lacrado)</SelectItem>
                    <SelectItem value="inativo">Inativo (não pode ser utilizado)</SelectItem>
                  </SelectContent>
                </Select>
                {fieldErrors.situacao && (
                  <p className="text-xs text-[#C0392B] mt-1 font-medium">{fieldErrors.situacao}</p>
                )}
              </div>
            )}

            <div>
              <Label
                htmlFor="descricao"
                className="text-sm font-semibold text-[#1C2430] mb-1 block"
              >
                Descrição ou observações (opcional)
              </Label>
              <Textarea
                id="descricao"
                placeholder="ex.: Malote grande com zíper duplo e ilhós de reforço"
                value={descricao}
                onChange={(e) => setDescricao(e.target.value)}
                className="rounded-xl border-slate-300 focus-visible:ring-[#173A5F] min-h-[75px]"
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
                ) : editingMalote ? (
                  'Salvar Alterações'
                ) : (
                  'Cadastrar Malote'
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Confirmação Desativar / Reativar */}
      <AlertDialog
        open={!!confirmToggleMalote}
        onOpenChange={(open) => !open && setConfirmToggleMalote(null)}
      >
        <AlertDialogContent className="bg-white rounded-2xl p-6 sm:max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-lg font-bold text-[#173A5F]">
              {confirmToggleMalote?.situacao === 'inativo'
                ? 'Reativar Malote?'
                : 'Desativar Malote?'}
            </AlertDialogTitle>
            <AlertDialogDescription className="text-sm text-[#5B6675] leading-relaxed">
              {confirmToggleMalote?.situacao === 'inativo' ? (
                <>
                  O malote <strong>"{confirmToggleMalote?.codigo}"</strong> voltará à situação{' '}
                  <strong>"Disponível"</strong> e poderá ser selecionado nos caixas para novos
                  lacres.
                </>
              ) : (
                <>
                  O malote <strong>"{confirmToggleMalote?.codigo}"</strong> será marcado como{' '}
                  <strong>Inativo</strong>. Ele não poderá ser colocado em uso até que seja
                  reativado pelo Gestor.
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
                confirmToggleMalote?.situacao === 'inativo'
                  ? 'bg-emerald-700 hover:bg-emerald-800'
                  : 'bg-slate-700 hover:bg-slate-800'
              }`}
            >
              {isToggling
                ? 'Aguarde...'
                : confirmToggleMalote?.situacao === 'inativo'
                  ? 'Sim, Reativar como Disponível'
                  : 'Sim, Desativar Malote'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Modal de Abrir e Liberar Malote com PIN */}
      <Dialog
        open={!!maloteParaLiberar}
        onOpenChange={(open) => {
          if (!open) {
            setMaloteParaLiberar(null)
            setPinLiberacao('')
            setErroPinLiberacao(null)
          }
        }}
      >
        <DialogContent className="sm:max-w-md bg-white rounded-2xl p-6">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold text-[#173A5F] flex items-center gap-2">
              <Unlock className="w-5 h-5 text-emerald-600" />
              Abrir e Liberar Malote {maloteParaLiberar?.malote.codigo}
            </DialogTitle>
            <DialogDescription className="text-xs text-[#5B6675]">
              Ao abrir o malote, o lacre atual{' '}
              <strong className="font-mono text-slate-800">
                {maloteParaLiberar?.volume.lacre}
              </strong>{' '}
              será rompido e o malote voltará à situação <strong>"Disponível"</strong> para a loja.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 pt-2">
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 space-y-1">
              <p className="font-semibold">Atenção:</p>
              <p>
                Confira o conteúdo físico antes de romper o lacre e confirmar com seu PIN de Gestor.
              </p>
            </div>

            <div className="space-y-1.5">
              <Label
                htmlFor="pin_liberacao"
                className="text-sm font-semibold text-[#1C2430] flex items-center gap-1.5"
              >
                <KeyRound className="w-4 h-4 text-[#173A5F]" />
                PIN de confirmação do Gestor *
              </Label>
              <Input
                id="pin_liberacao"
                type="password"
                inputMode="numeric"
                maxLength={6}
                placeholder="Digite seu PIN (4 a 6 dígitos)"
                value={pinLiberacao}
                onChange={(e) => {
                  setPinLiberacao(e.target.value.replace(/\D/g, ''))
                  setErroPinLiberacao(null)
                }}
                className="h-12 rounded-xl text-center text-lg font-mono tracking-widest border-slate-300 focus-visible:ring-[#173A5F]"
                autoFocus
              />
              {erroPinLiberacao && (
                <p className="text-xs text-red-600 font-medium">{erroPinLiberacao}</p>
              )}
            </div>
          </div>

          <DialogFooter className="pt-3 gap-2 sm:gap-0">
            <Button
              type="button"
              variant="outline"
              onClick={() => setMaloteParaLiberar(null)}
              disabled={liberando}
              className="h-12 rounded-xl border-slate-200"
            >
              Cancelar
            </Button>
            <Button
              type="button"
              onClick={handleExecutarLiberacao}
              disabled={liberando || pinLiberacao.length < 4}
              className="h-12 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold press-pop"
            >
              {liberando ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Liberando...
                </>
              ) : (
                'Confirmar e Liberar Malote'
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
