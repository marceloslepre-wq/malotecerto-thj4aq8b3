import { useState, useEffect, useMemo } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '@/context/AuthContext'
import pb from '@/lib/pocketbase/client'
import {
  Plus,
  Trash2,
  Save,
  Loader2,
  Landmark,
  Package,
  Image as ImageIcon,
  Camera,
  FileImage,
} from 'lucide-react'
import { useRef } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { useToast } from '@/hooks/use-toast'
import { formatarMoeda } from '@/lib/formatters'
import { salvarFechamento, type VolumeInput } from '@/services/volumes'
import { listarMalotes } from '@/services/malotes'
import { buscarNomesUsuarios } from '@/services/nomesUsuarios'
import { getErrorMessage } from '@/lib/pocketbase/errors'
import { IdentificacaoVolume } from '@/components/IdentificacaoVolume'
import { TIPOS_DOCUMENTO, type DocumentoVolume } from '@/services/volumeConteudo'
import type { Malote, Loja, UserRecord, Volume } from '@/types/database'
import { AlertCircle } from 'lucide-react'

/** Data de HOJE no fuso local, em "yyyy-mm-dd" (date-only — nunca desloca um dia). */
const dataHoje = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const volumeSchema = z
  .object({
    tipo: z.enum(['envelope_banco', 'malote_lacre']),
    numero_envelope: z.string().optional(),
    malote: z.string().optional(),
    lacre: z.string().optional(),
    lacre_confirma: z.string().optional(),
    valor: z
      .string()
      .min(1, 'Informe o valor.')
      .refine((v) => {
        const num = parseFloat(v.replace(/\./g, '').replace(',', '.'))
        return !isNaN(num) && num > 0
      }, 'O valor deve ser maior que R$ 0,00.'),
    doc_comprovantes_cartao: z.string().optional(),
    doc_notas_fiscais: z.string().optional(),
    doc_sangrias: z.string().optional(),
    doc_boletos: z.string().optional(),
    doc_outros_qtd: z.string().optional(),
    doc_outros_desc: z.string().optional(),
    foto: z.instanceof(File, { message: 'A foto do volume fechado é obrigatória.' }),
    observacao: z.string().optional(),
  })
  .superRefine((dados, ctx) => {
    if (dados.tipo === 'envelope_banco' && !dados.numero_envelope?.trim()) {
      ctx.addIssue({
        code: 'custom',
        path: ['numero_envelope'],
        message: 'Informe o número impresso do envelope.',
      })
    }
    if (dados.tipo === 'malote_lacre') {
      if (!dados.malote) {
        ctx.addIssue({ code: 'custom', path: ['malote'], message: 'Selecione o malote.' })
      }
      if (!dados.lacre?.trim()) {
        ctx.addIssue({ code: 'custom', path: ['lacre'], message: 'Informe o número do lacre.' })
      } else if (dados.lacre.trim() !== dados.lacre_confirma?.trim()) {
        ctx.addIssue({
          code: 'custom',
          path: ['lacre_confirma'],
          message: 'Os números de lacre não conferem.',
        })
      }
    }
  })

type VolumeForm = z.infer<typeof volumeSchema>

/** Documentos estruturados do formulário (quantidade por tipo). */
function documentosDoForm(dados: VolumeForm): DocumentoVolume[] {
  const lista: DocumentoVolume[] = []
  const qtds: Array<{ tipo: string; bruto?: string }> = [
    { tipo: 'comprovantes_cartao', bruto: dados.doc_comprovantes_cartao },
    { tipo: 'notas_fiscais', bruto: dados.doc_notas_fiscais },
    { tipo: 'sangrias', bruto: dados.doc_sangrias },
    { tipo: 'boletos', bruto: dados.doc_boletos },
  ]
  for (const { tipo, bruto } of qtds) {
    const qtd = parseInt(bruto || '', 10)
    if (!isNaN(qtd) && qtd > 0) lista.push({ tipo, quantidade: qtd })
  }
  const qtdOutros = parseInt(dados.doc_outros_qtd || '', 10)
  const descOutros = (dados.doc_outros_desc || '').trim()
  if (!isNaN(qtdOutros) && qtdOutros > 0) {
    lista.push({ tipo: 'outros', quantidade: qtdOutros, descricao: descOutros || undefined })
  } else if (descOutros) {
    // "Outros" com descrição mas sem quantidade
    lista.push({ tipo: 'outros', quantidade: 1, descricao: descOutros })
  }
  return lista
}

interface LinhaVolume {
  id: string
  tipo: 'envelope_banco' | 'malote_lacre'
  numero_envelope?: string
  malote?: string
  maloteCodigo?: string
  lacre?: string
  valor: number
  documentos: DocumentoVolume[]
  foto: File
  observacao?: string
}

function MiniaturaVolume({ foto }: { foto: File }) {
  const url = useMemo(() => {
    try {
      return URL.createObjectURL(foto)
    } catch (_) {
      return ''
    }
  }, [foto])

  useEffect(() => {
    return () => {
      if (url) URL.revokeObjectURL(url)
    }
  }, [url])

  if (!url) {
    return (
      <div className="w-12 h-12 rounded-lg bg-slate-100 flex items-center justify-center shrink-0 border border-slate-200">
        <ImageIcon className="w-5 h-5 text-slate-400" />
      </div>
    )
  }

  return (
    <img
      src={url}
      alt="Miniatura do volume"
      className="w-12 h-12 rounded-lg object-cover shrink-0 border border-slate-200 bg-slate-50"
    />
  )
}

const valoresIniciais: VolumeForm = {
  tipo: 'envelope_banco',
  numero_envelope: '',
  malote: '',
  lacre: '',
  lacre_confirma: '',
  valor: '',
  doc_comprovantes_cartao: '',
  doc_notas_fiscais: '',
  doc_sangrias: '',
  doc_boletos: '',
  doc_outros_qtd: '',
  doc_outros_desc: '',
  foto: undefined as unknown as File,
  observacao: '',
}

export default function FechamentoNovo() {
  const { user, refreshUser } = useAuth()
  const { toast } = useToast()
  const navigate = useNavigate()

  const [dataMovimento, setDataMovimento] = useState(dataHoje)
  const [volumes, setVolumes] = useState<LinhaVolume[]>([])
  const [sheetAberto, setSheetAberto] = useState(false)
  const [salvando, setSalvando] = useState(false)
  const [, setErrosApi] = useState<Record<string, string>>({})

  // Dados da loja do usuário carregados direto do banco
  const [lojaDoUsuario, setLojaDoUsuario] = useState<Loja | null>(user?.expand?.loja || null)
  const [carregandoLoja, setCarregandoLoja] = useState<boolean>(true)

  // Malotes disponíveis da loja do usuário
  const [malotes, setMalotes] = useState<Malote[]>([])
  const [malotesEmUso, setMalotesEmUso] = useState<{ malote: Malote; responsavelNome: string }[]>(
    [],
  )
  const [carregandoMalotes, setCarregandoMalotes] = useState(false)
  const [previewFotoSheet, setPreviewFotoSheet] = useState<string | null>(null)
  const inputCameraRef = useRef<HTMLInputElement>(null)
  const inputGaleriaRef = useRef<HTMLInputElement>(null)

  // Ao abrir a tela, busca o usuário logado direto no banco com expand da loja
  useEffect(() => {
    let ativo = true
    const carregarUsuarioELoja = async () => {
      setCarregandoLoja(true)
      try {
        const id = pb.authStore.record?.id
        if (!id) {
          if (ativo) {
            setLojaDoUsuario(null)
            setCarregandoLoja(false)
          }
          return
        }

        // Tenta buscar o usuário fresco direto na coleção users com expand loja
        const usuarioFresco = await pb
          .collection('users')
          .getOne<UserRecord>(id, { expand: 'loja' })
        if (!ativo) return

        if (usuarioFresco?.expand?.loja) {
          setLojaDoUsuario(usuarioFresco.expand.loja)
        } else if (usuarioFresco?.loja) {
          // Se tiver o ID da loja mas não veio expandida, busca a loja
          try {
            const lojaObj = await pb.collection('lojas').getOne<Loja>(usuarioFresco.loja)
            if (ativo) setLojaDoUsuario(lojaObj)
          } catch (_) {
            if (ativo) setLojaDoUsuario(null)
          }
        } else {
          setLojaDoUsuario(null)
        }
      } catch (_) {
        // Fallback: tenta refreshUser do context ou estado atual
        try {
          await refreshUser()
        } catch {
          /* intentionally ignored */
        }
      } finally {
        if (ativo) setCarregandoLoja(false)
      }
    }

    carregarUsuarioELoja()
    return () => {
      ativo = false
    }
  }, [refreshUser])

  const lojaId = lojaDoUsuario?.id || user?.loja || user?.expand?.loja?.id || ''
  const lojaNome = lojaDoUsuario?.nome || user?.expand?.loja?.nome || ''

  const form = useForm<VolumeForm>({
    resolver: zodResolver(volumeSchema),
    defaultValues: valoresIniciais,
    mode: 'onSubmit',
  })

  const tipo = form.watch('tipo')

  useEffect(() => {
    if (!sheetAberto || !lojaId) return
    let ativo = true
    setCarregandoMalotes(true)

    const carregarMalotesDaLoja = async () => {
      try {
        const [disponiveis, emUso] = await Promise.all([
          listarMalotes('disponivel'),
          listarMalotes('em_uso'),
        ])
        if (!ativo) return

        const disponiveisLoja = disponiveis.filter((m) => m.loja === lojaId)
        const emUsoLoja = emUso.filter((m) => m.loja === lojaId)

        setMalotes(disponiveisLoja)

        // Se há malotes em uso na loja, busca volumes ativos e responsáveis
        if (emUsoLoja.length > 0) {
          try {
            const volumesEmUso = await pb.collection('volumes').getFullList<Volume>({
              filter: `(tipo = "malote_lacre" || tipo = "malote") && situacao != "cancelado" && situacao != "aberto_pelo_gestor"`,
              sort: '-created',
              expand: 'criado_por,responsavel_atual',
            })
            if (!ativo) return

            const userIds = new Set<string>()
            for (const v of volumesEmUso) {
              if (v.responsavel_atual) userIds.add(v.responsavel_atual)
              if (v.criado_por) userIds.add(v.criado_por)
            }
            const mapaNomes = userIds.size > 0 ? await buscarNomesUsuarios(Array.from(userIds)) : {}

            const listaEmUsoComResp = emUsoLoja.map((m) => {
              const vol = volumesEmUso.find((v) => v.malote === m.id)
              const respId = vol?.responsavel_atual || vol?.criado_por
              const nome = respId ? mapaNomes[respId] : '—'
              return {
                malote: m,
                responsavelNome: nome || '—',
              }
            })

            if (ativo) setMalotesEmUso(listaEmUsoComResp)
          } catch {
            if (ativo) {
              setMalotesEmUso(emUsoLoja.map((m) => ({ malote: m, responsavelNome: '—' })))
            }
          }
        } else {
          setMalotesEmUso([])
        }
      } catch {
        if (ativo) {
          setMalotes([])
          setMalotesEmUso([])
        }
      } finally {
        if (ativo) setCarregandoMalotes(false)
      }
    }

    carregarMalotesDaLoja()
    return () => {
      ativo = false
    }
  }, [sheetAberto, lojaId])

  const adicionarVolume = (dados: VolumeForm) => {
    const num = parseFloat(dados.valor.replace(/\./g, '').replace(',', '.'))
    const novo: LinhaVolume = {
      id: `${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      tipo: dados.tipo,
      numero_envelope: dados.tipo === 'envelope_banco' ? dados.numero_envelope?.trim() : undefined,
      malote: dados.tipo === 'malote_lacre' ? dados.malote : undefined,
      maloteCodigo: malotes.find((m) => m.id === dados.malote)?.codigo,
      lacre: dados.tipo === 'malote_lacre' ? dados.lacre?.trim() : undefined,
      valor: num,
      documentos: documentosDoForm(dados),
      foto: dados.foto,
      observacao: dados.observacao?.trim() || undefined,
    }

    // Duplicidades dentro do próprio fechamento (o backend valida as globais)
    if (
      novo.tipo === 'envelope_banco' &&
      volumes.some((v) => v.numero_envelope === novo.numero_envelope)
    ) {
      form.setError('numero_envelope', {
        message: 'Este número de envelope já foi adicionado neste fechamento.',
      })
      return
    }
    if (novo.tipo === 'malote_lacre' && volumes.some((v) => v.lacre === novo.lacre)) {
      form.setError('lacre', { message: 'Este lacre já foi adicionado neste fechamento.' })
      return
    }
    if (novo.tipo === 'malote_lacre' && volumes.some((v) => v.malote === novo.malote)) {
      form.setError('malote', { message: 'Este malote já foi adicionado neste fechamento.' })
      return
    }

    setVolumes((atuais) => [...atuais, novo])
    form.reset(valoresIniciais)
    setPreviewFotoSheet(null)
    setSheetAberto(false)
    toast({
      title: 'Volume adicionado',
      description: IdentificacaoVolume.resumo(novo),
    })
  }

  const removerVolume = (id: string) => {
    setVolumes((atuais) => atuais.filter((v) => v.id !== id))
  }

  const total = volumes.reduce((s, v) => s + v.valor, 0)

  const salvarFechamentoHandler = async () => {
    if (volumes.length === 0) {
      toast({
        title: 'Adicione ao menos um volume',
        description: 'Use o botão "Adicionar volume" antes de salvar o fechamento.',
        variant: 'destructive',
      })
      return
    }
    setSalvando(true)
    setErrosApi({})
    try {
      const listaVolumes: VolumeInput[] = volumes.map((v) => ({
        tipo: v.tipo,
        numero_envelope: v.numero_envelope,
        malote: v.malote,
        lacre: v.lacre,
        valor: v.valor,
        documentos: v.documentos,
        foto: v.foto,
        observacao: v.observacao,
      }))
      await salvarFechamento({ data_movimento: dataMovimento, volumes: listaVolumes })
      toast({
        title: 'Fechamento salvo!',
        description: `${volumes.length} volume(s) registrado(s) no valor total de ${formatarMoeda(total)}.`,
      })
      window.dispatchEvent(new CustomEvent('controle-volumes-atualizado'))
      window.dispatchEvent(new CustomEvent('entrega-confirmada'))
      navigate('/meus-volumes')
    } catch (err) {
      const msg = getErrorMessage(err)
      setErrosApi({ geral: msg })
      toast({ title: 'Erro ao salvar fechamento', description: msg, variant: 'destructive' })
    } finally {
      setSalvando(false)
    }
  }

  return (
    <div className="space-y-5 animate-fade-in">
      <div>
        <h1 className="text-2xl font-bold text-[#173A5F]">Novo fechamento</h1>
        <p className="text-sm text-[#5B6675] mt-0.5">
          Registre os volumes fechados do dia e salve o fechamento.
        </p>
      </div>

      <Card className="bg-white rounded-2xl border-slate-200/80 shadow-sm">
        <CardContent className="p-4 sm:p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="data_movimento" className="text-sm font-semibold text-[#1C2430]">
                Data do movimento *
              </Label>
              <Input
                id="data_movimento"
                type="date"
                value={dataMovimento}
                onChange={(e) => setDataMovimento(e.target.value)}
                className="h-12 rounded-xl"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-sm font-semibold text-[#1C2430]">Loja</Label>
              <div className="flex items-center gap-2 h-12 px-4 rounded-xl bg-slate-50 border border-slate-200 text-sm font-medium text-[#1C2430]">
                <Landmark className="w-4 h-4 text-[#5B6675]" />
                {carregandoLoja ? (
                  <span className="flex items-center gap-1.5 text-[#5B6675]">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" /> Carregando loja...
                  </span>
                ) : (
                  <span>{lojaNome || 'Loja não vinculada'}</span>
                )}
              </div>
            </div>
          </div>

          {!dataMovimento && (
            <p className="text-xs text-red-600">
              Informe a data do movimento para salvar o fechamento.
            </p>
          )}

          <div className="flex items-center justify-between rounded-xl bg-[#173A5F] text-white px-4 py-3">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <Package className="w-4 h-4" />
              {volumes.length} volume(s)
            </div>
            <div className="text-lg font-bold">{formatarMoeda(total)}</div>
          </div>

          {volumes.length > 0 ? (
            <ul className="space-y-2">
              {volumes.map((v) => (
                <li
                  key={v.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2.5"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <MiniaturaVolume foto={v.foto} />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#1C2430] truncate">
                        <IdentificacaoVolume texto volume={v} />
                      </p>
                      <p className="text-xs text-[#5B6675]">
                        {formatarMoeda(v.valor)}
                        {v.documentos.length > 0
                          ? ` · ${v.documentos.length} tipo(s) de documento`
                          : ''}
                      </p>
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => removerVolume(v.id)}
                    className="h-10 w-10 text-red-500 hover:bg-red-50 hover:text-red-600 shrink-0"
                    aria-label="Remover volume"
                  >
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-[#5B6675] text-center py-3">
              Nenhum volume adicionado ainda.
            </p>
          )}

          <Button
            type="button"
            onClick={() => setSheetAberto(true)}
            className="w-full h-14 rounded-xl bg-[#173A5F] hover:bg-[#0F2A44] text-white font-semibold shadow-md press-pop"
          >
            <Plus className="w-5 h-5 mr-2" />
            Adicionar volume
          </Button>

          <Button
            type="button"
            onClick={salvarFechamentoHandler}
            disabled={salvando || volumes.length === 0 || !dataMovimento}
            className="w-full h-14 rounded-xl bg-[#E4572E] hover:bg-[#C74822] text-white font-semibold shadow-md press-pop disabled:opacity-50"
          >
            {salvando ? (
              <Loader2 className="w-5 h-5 mr-2 animate-spin" />
            ) : (
              <Save className="w-5 h-5 mr-2" />
            )}
            Salvar fechamento
          </Button>
        </CardContent>
      </Card>

      {/* Formulário de volume (sheet de baixo no mobile) */}
      <Sheet open={sheetAberto} onOpenChange={setSheetAberto}>
        <SheetContent side="bottom" className="h-[92vh] overflow-y-auto rounded-t-3xl">
          <SheetHeader className="px-4 pt-4 pb-2 border-b border-slate-100">
            <SheetTitle className="text-[#173A5F]">Adicionar volume</SheetTitle>
          </SheetHeader>

          <form onSubmit={form.handleSubmit(adicionarVolume)} className="p-4 space-y-4 pb-8">
            {/* Passo 1: escolha do tipo */}
            <div className="space-y-1.5">
              <Label className="text-sm font-semibold text-[#1C2430]">Tipo do volume</Label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => form.setValue('tipo', 'envelope_banco', { shouldValidate: true })}
                  className={cnBotaoTipo(tipo === 'envelope_banco')}
                >
                  <Landmark className="w-5 h-5 mb-1" />
                  Envelope do banco
                </button>
                <button
                  type="button"
                  onClick={() => form.setValue('tipo', 'malote_lacre', { shouldValidate: true })}
                  className={cnBotaoTipo(tipo === 'malote_lacre')}
                >
                  <Package className="w-5 h-5 mb-1" />
                  Malote com lacre
                </button>
              </div>
            </div>

            {tipo === 'envelope_banco' && (
              <div className="space-y-1.5">
                <Label htmlFor="numero_envelope" className="text-sm font-semibold text-[#1C2430]">
                  Número impresso do envelope *
                </Label>
                <Input
                  id="numero_envelope"
                  inputMode="numeric"
                  placeholder="Ex.: 123456"
                  className="h-12 rounded-xl"
                  {...form.register('numero_envelope')}
                />
                {form.formState.errors.numero_envelope && (
                  <p className="text-xs text-red-600">
                    {form.formState.errors.numero_envelope.message}
                  </p>
                )}
              </div>
            )}

            {tipo === 'malote_lacre' && (
              <>
                <div className="space-y-1.5">
                  <Label htmlFor="malote" className="text-sm font-semibold text-[#1C2430]">
                    Malote (somente Disponíveis da loja) *
                  </Label>
                  {carregandoMalotes ? (
                    <div className="flex items-center gap-2 h-12 px-4 rounded-xl bg-slate-50 border border-slate-200 text-sm text-[#5B6675]">
                      <Loader2 className="w-4 h-4 animate-spin" /> Carregando malotes...
                    </div>
                  ) : malotes.length > 0 ? (
                    <select
                      id="malote"
                      className="h-12 w-full rounded-xl border border-input bg-background px-3 text-sm"
                      {...form.register('malote')}
                    >
                      <option value="">Selecione um malote...</option>
                      {malotes.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.codigo}
                          {m.descricao ? ` — ${m.descricao}` : ''}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <div className="p-3.5 rounded-xl bg-slate-100/90 border border-slate-200 space-y-2">
                      <p className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                        <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                        Nenhum malote disponível nesta loja
                      </p>
                      {malotesEmUso.length > 0 ? (
                        <div className="space-y-1.5 pt-1">
                          <p className="text-[11px] font-medium text-slate-500">
                            Malotes em uso no momento:
                          </p>
                          <ul className="space-y-1">
                            {malotesEmUso.map(({ malote: mUso, responsavelNome }) => (
                              <li
                                key={mUso.id}
                                className="flex items-center justify-between text-xs bg-slate-200/60 rounded-lg px-2.5 py-1.5 text-slate-600"
                              >
                                <span className="font-mono font-semibold text-slate-700">
                                  {mUso.codigo}
                                </span>
                                <span className="text-[11px] text-slate-500">
                                  Com quem está:{' '}
                                  <strong className="text-slate-700 font-medium">
                                    {responsavelNome}
                                  </strong>
                                </span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      ) : (
                        <p className="text-[11px] text-slate-500">
                          Não há malotes cadastrados ou ativos para esta loja.
                        </p>
                      )}
                    </div>
                  )}
                  {form.formState.errors.malote && (
                    <p className="text-xs text-red-600">{form.formState.errors.malote.message}</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="lacre" className="text-sm font-semibold text-[#1C2430]">
                    Número do lacre *
                  </Label>
                  <Input
                    id="lacre"
                    inputMode="numeric"
                    placeholder="Ex.: 0186235"
                    className="h-12 rounded-xl"
                    {...form.register('lacre')}
                  />
                  {form.formState.errors.lacre && (
                    <p className="text-xs text-red-600">{form.formState.errors.lacre.message}</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="lacre_confirma" className="text-sm font-semibold text-[#1C2430]">
                    Digite o lacre novamente (confirmação) *
                  </Label>
                  <Input
                    id="lacre_confirma"
                    inputMode="numeric"
                    placeholder="Repita o número do lacre"
                    className="h-12 rounded-xl"
                    {...form.register('lacre_confirma')}
                  />
                  {form.formState.errors.lacre_confirma && (
                    <p className="text-xs text-red-600">
                      {form.formState.errors.lacre_confirma.message}
                    </p>
                  )}
                </div>
              </>
            )}

            {/* Campos comuns */}
            <div className="space-y-1.5">
              <Label htmlFor="valor" className="text-sm font-semibold text-[#1C2430]">
                Valor em dinheiro (R$) *
              </Label>
              <Input
                id="valor"
                inputMode="decimal"
                placeholder="0,00"
                className="h-12 rounded-xl"
                {...form.register('valor')}
              />
              {form.formState.errors.valor && (
                <p className="text-xs text-red-600">{form.formState.errors.valor.message}</p>
              )}
            </div>

            {/* Documentos: quantidade por tipo */}
            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/60 p-3">
              <Label className="text-sm font-semibold text-[#1C2430]">
                Documentos (opcional — informe a quantidade)
              </Label>
              <div className="grid grid-cols-2 gap-2">
                {TIPOS_DOCUMENTO.filter((t) => t.valor !== 'outros').map((t) => {
                  const campo = `doc_${t.valor}` as
                    | 'doc_comprovantes_cartao'
                    | 'doc_notas_fiscais'
                    | 'doc_sangrias'
                    | 'doc_boletos'
                  return (
                    <div key={t.valor} className="space-y-1">
                      <Label
                        htmlFor={campo}
                        className="text-[11px] font-medium text-[#5B6675] block"
                      >
                        {t.rotulo}
                      </Label>
                      <Input
                        id={campo}
                        inputMode="numeric"
                        placeholder="Qtd."
                        className="h-10 rounded-xl"
                        {...form.register(campo)}
                      />
                    </div>
                  )
                })}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label
                    htmlFor="doc_outros_qtd"
                    className="text-[11px] font-medium text-[#5B6675] block"
                  >
                    Outros — quantidade
                  </Label>
                  <Input
                    id="doc_outros_qtd"
                    inputMode="numeric"
                    placeholder="Qtd."
                    className="h-10 rounded-xl"
                    {...form.register('doc_outros_qtd')}
                  />
                </div>
                <div className="space-y-1">
                  <Label
                    htmlFor="doc_outros_desc"
                    className="text-[11px] font-medium text-[#5B6675] block"
                  >
                    Outros — descrição
                  </Label>
                  <Input
                    id="doc_outros_desc"
                    placeholder="Ex.: cheques, moedas"
                    className="h-10 rounded-xl"
                    {...form.register('doc_outros_desc')}
                  />
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <Label className="text-sm font-semibold text-[#1C2430] block">
                Foto do volume fechado *
              </Label>

              {/* Botões de captura no celular: Câmera traseira direta ou Galeria */}
              <div className="grid grid-cols-2 gap-2 sm:hidden">
                <Button
                  type="button"
                  onClick={() => inputCameraRef.current?.click()}
                  variant="outline"
                  className="h-14 rounded-xl border-[#173A5F]/20 hover:bg-[#173A5F]/5 flex flex-col items-center justify-center gap-1 press-pop"
                >
                  <Camera className="w-5 h-5 text-[#E4572E]" />
                  <span className="text-xs font-semibold text-[#173A5F]">Tirar foto (Câmera)</span>
                </Button>
                <Button
                  type="button"
                  onClick={() => inputGaleriaRef.current?.click()}
                  variant="outline"
                  className="h-14 rounded-xl border-slate-200 hover:bg-slate-50 flex flex-col items-center justify-center gap-1 press-pop"
                >
                  <FileImage className="w-5 h-5 text-[#173A5F]" />
                  <span className="text-xs font-semibold text-[#5B6675]">Escolher da galeria</span>
                </Button>
              </div>

              {/* Input oculto exclusivo para Câmera Traseira no celular */}
              <input
                ref={inputCameraRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={(e) => {
                  const arquivo = e.target.files?.[0]
                  if (arquivo) {
                    form.setValue('foto', arquivo, { shouldValidate: true })
                    try {
                      setPreviewFotoSheet(URL.createObjectURL(arquivo))
                    } catch (_) {
                      setPreviewFotoSheet(null)
                    }
                  }
                }}
              />

              {/* Input oculto para Galeria no celular */}
              <input
                ref={inputGaleriaRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const arquivo = e.target.files?.[0]
                  if (arquivo) {
                    form.setValue('foto', arquivo, { shouldValidate: true })
                    try {
                      setPreviewFotoSheet(URL.createObjectURL(arquivo))
                    } catch (_) {
                      setPreviewFotoSheet(null)
                    }
                  }
                }}
              />

              {/* Input padrão visível em telas maiores (desktop) ou como alternativa */}
              <div className="hidden sm:block">
                <input
                  id="foto"
                  type="file"
                  accept="image/*"
                  className="h-12 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-[#173A5F] file:px-3 file:py-1.5 file:text-white file:text-xs file:font-semibold cursor-pointer"
                  onChange={(e) => {
                    const arquivo = e.target.files?.[0]
                    if (arquivo) {
                      form.setValue('foto', arquivo, { shouldValidate: true })
                      try {
                        setPreviewFotoSheet(URL.createObjectURL(arquivo))
                      } catch (_) {
                        setPreviewFotoSheet(null)
                      }
                    } else {
                      setPreviewFotoSheet(null)
                    }
                  }}
                />
              </div>

              {previewFotoSheet && (
                <div className="mt-2 flex items-center gap-3 p-2 bg-slate-50 border border-slate-200 rounded-xl">
                  <img
                    src={previewFotoSheet}
                    alt="Pré-visualização"
                    className="w-16 h-16 rounded-lg object-cover border border-slate-200"
                  />
                  <div className="text-xs text-slate-600">
                    <p className="font-semibold text-slate-800">Foto selecionada</p>
                    <p>Será reduzida para no máximo 1600 px antes do envio.</p>
                  </div>
                </div>
              )}
              {form.formState.errors.foto && (
                <p className="text-xs text-red-600">{String(form.formState.errors.foto.message)}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="observacao" className="text-sm font-semibold text-[#1C2430]">
                Observação (opcional)
              </Label>
              <Textarea
                id="observacao"
                rows={2}
                placeholder="Alguma observação sobre o volume?"
                className="rounded-xl"
                {...form.register('observacao')}
              />
            </div>

            <Button
              type="submit"
              className="w-full h-14 rounded-xl bg-[#173A5F] hover:bg-[#0F2A44] text-white font-semibold shadow-md press-pop"
            >
              <Plus className="w-5 h-5 mr-2" />
              Adicionar volume ao fechamento
            </Button>
          </form>
        </SheetContent>
      </Sheet>
    </div>
  )
}

function cnBotaoTipo(ativo: boolean): string {
  return [
    'flex flex-col items-center justify-center rounded-xl border-2 h-20 text-sm font-semibold transition-all press-pop gap-1',
    ativo
      ? 'border-[#E4572E] bg-orange-50 text-[#E4572E]'
      : 'border-slate-200 bg-white text-[#5B6675] hover:border-[#173A5F]/40',
  ].join(' ')
}
