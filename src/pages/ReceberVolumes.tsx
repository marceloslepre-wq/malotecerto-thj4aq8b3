import { useCallback, useEffect, useMemo, useState } from 'react'
import { useAuth } from '@/context/AuthContext'
import { usePodeVerConteudo } from '@/lib/privacidade'
import { PackageCheck, Loader2, CheckSquare, Square, Ban, ShieldCheck, Clock } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { useToast } from '@/hooks/use-toast'
import { formatarDataHora, formatarMoeda, rotuloPapel } from '@/lib/formatters'
import {
  listarEntregasPendentes,
  listarItensDaEntrega,
  confirmarEntrega,
  gravarTentativaLacre,
  OPCOES_RECUSA,
} from '@/services/entregas'
import pb from '@/lib/pocketbase/client'
import { buscarNomesUsuarios } from '@/services/nomesUsuarios'
import { getErrorMessage } from '@/lib/pocketbase/errors'
import { IdentificacaoVolume } from '@/components/IdentificacaoVolume'
import { urlFotoVolume } from '@/pages/MeusVolumes'
import type { Volume } from '@/types/database'
import type { Entrega, EntregaVolume, OpcaoRecusa } from '@/types/entregas'

/** Estado de marcação de um volume na conferência. */
interface MarcaItem {
  resultado: 'recebido' | 'recusado' | ''
  lacre: string
  motivoOpcao: OpcaoRecusa | ''
  motivoTexto: string
}

const marcaVazia: MarcaItem = { resultado: '', lacre: '', motivoOpcao: '', motivoTexto: '' }

export default function ReceberVolumes() {
  const veConteudo = usePodeVerConteudo()
  const { user } = useAuth()
  const { toast } = useToast()

  const [carregando, setCarregando] = useState(true)
  const [entregas, setEntregas] = useState<{ entrega: Entrega; itens: EntregaVolume[] }[]>([])
  const [nomesEntregadores, setNomesEntregadores] = useState<Record<string, string>>({})
  const [aberta, setAberta] = useState<string>('') // id da entrega aberta
  const [marcas, setMarcas] = useState<Record<string, MarcaItem>>({})
  const [erroLacre, setErroLacre] = useState<Record<string, string>>({})
  const [erroRecusa, setErroRecusa] = useState<Record<string, string>>({})
  const [confirmando, setConfirmando] = useState(false)

  const carregar = useCallback(async () => {
    if (!user?.id) return
    setCarregando(true)
    try {
      const lista = await listarEntregasPendentes(user.id)
      const comItens: { entrega: Entrega; itens: EntregaVolume[] }[] = []
      const idsEntregadores: string[] = []
      for (const entrega of lista) {
        const itens = await listarItensDaEntrega(entrega.id)
        comItens.push({ entrega, itens })
        if (!entrega.expand?.entregou_por?.name && entrega.entregou_por) {
          idsEntregadores.push(entrega.entregou_por)
        }
      }
      if (idsEntregadores.length > 0) {
        const mapa = await buscarNomesUsuarios(idsEntregadores)
        setNomesEntregadores((prev) => ({ ...prev, ...mapa }))
      }
      setEntregas(comItens)

      // Se há entregas e nenhuma está aberta, abre a primeira automaticamente
      setAberta((atual) => {
        if (atual && comItens.some((e) => e.entrega.id === atual)) return atual
        return comItens.length > 0 ? comItens[0].entrega.id : ''
      })

      // restabelece as marcas de uma entrega que continua pendente
      setMarcas((atual) => {
        const idsValidos = new Set(comItens.flatMap((e) => e.itens.map((i) => i.volume)))
        const novo: Record<string, MarcaItem> = {}
        for (const [id, m] of Object.entries(atual)) {
          if (idsValidos.has(id)) novo[id] = m
        }
        return novo
      })
    } catch (err) {
      toast({
        title: 'Erro ao carregar entregas',
        description: getErrorMessage(err),
        variant: 'destructive',
      })
    } finally {
      setCarregando(false)
    }
  }, [user?.id, toast])

  useEffect(() => {
    carregar()
  }, [carregar])

  const itensDaAberta = useMemo(
    () => entregas.find((e) => e.entrega.id === aberta)?.itens ?? [],
    [entregas, aberta],
  )
  const entregaAberta = entregas.find((e) => e.entrega.id === aberta)?.entrega

  const marca = (volumeId: string): MarcaItem => marcas[volumeId] ?? { ...marcaVazia }

  const setMarca = (volumeId: string, parcial: Partial<MarcaItem>) => {
    setMarcas((atual) => ({
      ...atual,
      [volumeId]: { ...(atual[volumeId] ?? marcaVazia), ...parcial },
    }))
    setErroLacre((atual) => ({ ...atual, [volumeId]: '' }))
  }

  /** Tentativa de marcar "Recebi" — para envelope do banco, funciona com um toque; para malote, confere via endpoint backend tolerante a espaços/maiúsculas. */
  const marcarRecebido = async (volume: Volume) => {
    if (volume.tipo !== 'malote_lacre') {
      setMarca(volume.id, { resultado: 'recebido' })
      return
    }
    const digitado = (marcas[volume.id]?.lacre || '').trim()
    if (!digitado) {
      setErroLacre((atual) => ({ ...atual, [volume.id]: 'Digite o número do lacre do malote.' }))
      return
    }

    try {
      const resp = await pb.send<{ ok: boolean; valido: boolean; mensagem?: string }>(
        '/backend/v1/conferir-lacre',
        {
          method: 'POST',
          body: JSON.stringify({
            volume: volume.id,
            entrega: entregaAberta?.id,
            lacre: digitado,
          }),
        },
      )

      if (!resp.valido) {
        setErroLacre((atual) => ({
          ...atual,
          [volume.id]: resp.mensagem || 'Número do lacre não confere',
        }))
        return
      }

      setErroLacre((atual) => ({ ...atual, [volume.id]: '' }))
      setMarca(volume.id, { resultado: 'recebido' })
    } catch (err) {
      // Fallback seguro usando normalização caso o endpoint falhe
      const normalizar = (s: string) => (s || '').toUpperCase().replace(/\s+/g, '')
      const digNorm = normalizar(digitado).replace(/-/g, '')
      const espNorm = normalizar(volume.lacre || '').replace(/-/g, '')

      if (digNorm && espNorm && digNorm === espNorm) {
        setErroLacre((atual) => ({ ...atual, [volume.id]: '' }))
        setMarca(volume.id, { resultado: 'recebido' })
      } else {
        const msg = getErrorMessage(err) || 'Número do lacre não confere'
        setErroLacre((atual) => ({ ...atual, [volume.id]: msg }))
      }
    }
  }

  const marcarRecusado = (volumeId: string) => {
    setMarca(volumeId, { resultado: 'recusado' })
    setErroLacre((atual) => ({ ...atual, [volumeId]: '' }))
  }

  const setMotivo = (volumeId: string, opcao: OpcaoRecusa) => {
    setMarcas((atual) => ({
      ...atual,
      [volumeId]: { ...marca(volumeId), motivoOpcao: opcao, resultado: 'recusado' },
    }))
    setErroRecusa((atual) => ({ ...atual, [volumeId]: '' }))
  }

  const setMotivoTexto = (volumeId: string, texto: string) => {
    setMarcas((atual) => ({
      ...atual,
      [volumeId]: { ...marca(volumeId), motivoTexto: texto, resultado: 'recusado' },
    }))
    setErroRecusa((atual) => ({ ...atual, [volumeId]: '' }))
  }

  /** Valida os motivos das recusas e abre o diálogo do PIN. */
  const abrirConfirmacao = () => {
    if (!entregaAberta) return
    let valido = true
    const novosErros: Record<string, string> = {}
    for (const item of itensDaAberta) {
      const m = marcas[item.volume]
      if (!m || !m.resultado) {
        valido = false
        continue
      }
      if (m.resultado === 'recusado') {
        if (!m.motivoOpcao) {
          novosErros[item.volume] = 'Escolha o motivo da recusa.'
          valido = false
        }
        if (m.motivoOpcao === 'outro' && !m.motivoTexto.trim()) {
          novosErros[item.volume] = 'Descreva o motivo da recusa.'
          valido = false
        }
      }
    }
    if (!valido) {
      setErroRecusa(novosErros)
      toast({
        title: 'Revise as recusas',
        description: 'Todo volume recusado precisa de um motivo.',
        variant: 'destructive',
      })
      return
    }
    setConfirmando(true)
  }

  const itensConfirmacao = () =>
    itensDaAberta.map((item) => {
      const m = marcas[item.volume]
      const res: 'recebido' | 'recusado' = m?.resultado === 'recusado' ? 'recusado' : 'recebido'
      return {
        volume: item.volume,
        resultado: res,
        motivo_opcao: res === 'recusado' && m?.motivoOpcao ? m.motivoOpcao : undefined,
        motivo_texto:
          res === 'recusado' && m?.motivoOpcao === 'outro' && m?.motivoTexto
            ? m.motivoTexto.trim()
            : undefined,
        lacre_digitado: res === 'recebido' && m?.lacre ? m.lacre.trim() : undefined,
      }
    })

  const confirmarComPin = async (pin: string) => {
    if (!entregaAberta) return
    try {
      await confirmarEntrega(entregaAberta.id, itensConfirmacao(), pin.trim())
      toast({
        title: `Entrega nº ${entregaAberta.numero} confirmada!`,
        description: 'Os volumes recebidos já estão sob a sua responsabilidade.',
      })
      setAberta('')
      setConfirmando(false)
      window.dispatchEvent(new CustomEvent('entrega-confirmada'))
      window.dispatchEvent(new CustomEvent('controle-volumes-atualizado'))
      await carregar()
    } catch (err) {
      toast({
        title: 'Não foi possível confirmar',
        description: getErrorMessage(err),
        variant: 'destructive',
      })
    }
  }

  if (carregando) {
    return (
      <div className="flex items-center justify-center py-20 text-[#5B6675]">
        <Loader2 className="w-6 h-6 animate-spin mr-2" /> Carregando entregas...
      </div>
    )
  }

  return (
    <div className="space-y-5 animate-fade-in">
      <div>
        <h1 className="text-2xl font-bold text-[#173A5F]">Receber volumes</h1>
        <p className="text-sm text-[#5B6675] mt-0.5">
          Confira cada volume e confirme com seu PIN. Nada muda de responsável sem a sua
          confirmação.
        </p>
      </div>

      {entregas.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 py-10 px-4 text-center max-w-xl mx-auto">
          <PackageCheck className="w-10 h-10 text-slate-300 mx-auto mb-3" />
          <p className="text-sm text-[#5B6675]">
            Nenhuma entrega aguardando a sua confirmação no momento.
          </p>
        </div>
      ) : (
        <div className="space-y-4 max-w-xl mx-auto">
          {entregas.map(({ entrega, itens }) => {
            const abertaEsta = aberta === entrega.id
            const volumesDaEntrega = itens
              .map((i) => i.expand?.volume)
              .filter((v): v is Volume => !!v)
            const total = volumesDaEntrega.reduce((s, v) => s + (v.valor || 0), 0)
            const todosMarcados = itens.every(
              (i) =>
                marcas[i.volume]?.resultado === 'recebido' ||
                marcas[i.volume]?.resultado === 'recusado',
            )
            const qtdRecebidos = itens.filter(
              (i) => marcas[i.volume]?.resultado === 'recebido',
            ).length
            const qtdRecusados = itens.filter(
              (i) => marcas[i.volume]?.resultado === 'recusado',
            ).length

            return (
              <div
                key={entrega.id}
                className="rounded-2xl border border-amber-200 bg-amber-50/60 overflow-hidden"
              >
                {/* Cabeçalho do cartão da entrega */}
                <button
                  type="button"
                  onClick={() => setAberta(abertaEsta ? '' : entrega.id)}
                  className="w-full text-left p-4 press-pop"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-amber-900">
                        Entrega nº {entrega.numero}
                      </p>
                      <p className="text-xs text-amber-800 mt-0.5">
                        Enviada por{' '}
                        {entrega.expand?.entregou_por?.name ||
                          nomesEntregadores[entrega.entregou_por] ||
                          '—'}{' '}
                        · {formatarDataHora(entrega.enviado_em)}
                      </p>
                      <p className="text-xs text-amber-800">
                        {itens.length} volume(s)
                        {veConteudo ? ` · ${formatarMoeda(total)}` : ''} · destino{' '}
                        {rotuloPapel(entrega.papel_destino)}
                      </p>
                    </div>
                    <Badge className="bg-amber-100 text-amber-800 hover:bg-amber-100 shrink-0">
                      Aguardando
                    </Badge>
                  </div>
                </button>

                {abertaEsta && (
                  <div className="px-4 pb-4 space-y-3">
                    {/* Confere o lacre ANTES de mostrar a marcação, para malote */}
                    {itens.map((item) => {
                      const v = item.expand?.volume
                      if (!v) return null
                      const m = marca(item.volume)
                      const isMalote = v.tipo === 'malote_lacre'
                      const eLacre = erroLacre[item.volume]
                      const eRecusa = erroRecusa[item.volume]

                      return (
                        <div
                          key={item.id}
                          className="rounded-xl bg-white border border-slate-200 p-3 space-y-2.5"
                        >
                          <div className="flex items-start gap-3">
                            {urlFotoVolume(v, '200x200') ? (
                              <img
                                src={urlFotoVolume(v, '200x200')}
                                alt="Foto do volume"
                                className="w-14 h-14 rounded-lg object-cover border border-slate-200"
                              />
                            ) : (
                              <div className="w-14 h-14 rounded-lg bg-slate-100 flex items-center justify-center text-slate-400">
                                <PackageCheck className="w-6 h-6" />
                              </div>
                            )}
                            <div className="min-w-0 flex-1">
                              <IdentificacaoVolume volume={v} className="text-sm" />
                              <p className="text-xs text-[#5B6675] mt-0.5">
                                {isMalote ? 'Malote com lacre' : 'Envelope do banco'}
                                {veConteudo ? ` · ${formatarMoeda(v.valor || 0)}` : ''}
                              </p>
                            </div>
                          </div>

                          {/* Conferência do lacre — SEM mostrar o número antes */}
                          {isMalote && m.resultado !== 'recusado' && (
                            <div className="space-y-1.5">
                              <Label
                                htmlFor={`lacre-${item.volume}`}
                                className="text-xs font-semibold text-[#1C2430]"
                              >
                                Digite o número do lacre que está no malote *
                              </Label>
                              <Input
                                id={`lacre-${item.volume}`}
                                inputMode="text"
                                disabled={m.resultado === 'recebido'}
                                placeholder="Confira o lacre gravado no malote"
                                value={m.lacre}
                                onChange={(e) => {
                                  setMarcas((atual) => ({
                                    ...atual,
                                    [item.volume]: { ...marca(item.volume), lacre: e.target.value },
                                  }))
                                  setErroLacre((atual) => ({ ...atual, [item.volume]: '' }))
                                }}
                                className="rounded-xl"
                              />
                              {eLacre && (
                                <p className="text-xs font-semibold text-red-600">{eLacre}</p>
                              )}
                            </div>
                          )}

                          {/* Motivo da recusa e exibição */}
                          {m.resultado === 'recusado' && (
                            <div className="space-y-2 rounded-lg bg-red-50 p-2.5 border border-red-200">
                              <div className="flex items-center justify-between">
                                <Label className="text-xs font-bold text-red-800">
                                  Motivo da recusa *
                                </Label>
                                {m.motivoOpcao && (
                                  <span className="text-xs font-medium text-red-700">
                                    {OPCOES_RECUSA.find((o) => o.valor === m.motivoOpcao)?.rotulo}
                                    {m.motivoOpcao === 'outro' && m.motivoTexto
                                      ? ` (${m.motivoTexto})`
                                      : ''}
                                  </span>
                                )}
                              </div>
                              <div className="grid gap-1.5">
                                {OPCOES_RECUSA.map((op) => (
                                  <button
                                    key={op.valor}
                                    type="button"
                                    onClick={() => setMotivo(item.volume, op.valor)}
                                    className={[
                                      'text-left text-sm rounded-lg border px-3 py-2.5 transition-all press-pop',
                                      m.motivoOpcao === op.valor
                                        ? 'border-red-500 bg-white text-red-700 font-bold shadow-sm'
                                        : 'border-slate-200 bg-white text-[#1C2430] hover:border-red-300',
                                    ].join(' ')}
                                  >
                                    {op.rotulo}
                                  </button>
                                ))}
                              </div>
                              {m.motivoOpcao === 'outro' && (
                                <Textarea
                                  placeholder="Descreva o motivo da recusa"
                                  value={m.motivoTexto}
                                  onChange={(e) => setMotivoTexto(item.volume, e.target.value)}
                                  className="rounded-xl text-sm min-h-[72px]"
                                />
                              )}
                              {eRecusa && (
                                <p className="text-xs font-semibold text-red-600">{eRecusa}</p>
                              )}
                            </div>
                          )}

                          {/* Botões Recebido / Recusado com Desfazer */}
                          <div className="grid grid-cols-2 gap-2">
                            {m.resultado === 'recebido' ? (
                              <div className="flex gap-1.5 col-span-2 sm:col-span-1">
                                <Button
                                  type="button"
                                  disabled
                                  className="flex-1 h-12 rounded-xl font-bold text-sm bg-emerald-600 text-white cursor-default opacity-100 shadow-sm hover:bg-emerald-600"
                                >
                                  <CheckSquare className="w-4 h-4 mr-1.5 text-white" /> ✓ Recebido
                                </Button>
                                <Button
                                  type="button"
                                  variant="outline"
                                  onClick={() => setMarca(item.volume, { resultado: '' })}
                                  className="h-12 px-3 rounded-xl text-xs font-semibold text-slate-600 hover:text-slate-900 border-slate-300 hover:bg-slate-100"
                                  title="Desfazer marcação"
                                >
                                  Desfazer
                                </Button>
                              </div>
                            ) : (
                              <Button
                                type="button"
                                onClick={() => marcarRecebido(v)}
                                className="h-12 rounded-xl font-bold text-sm bg-emerald-50 text-emerald-700 border border-emerald-300 hover:bg-emerald-100 transition-colors"
                              >
                                <Square className="w-4 h-4 mr-1.5" /> Recebi
                              </Button>
                            )}

                            {m.resultado === 'recusado' ? (
                              <div className="flex gap-1.5 col-span-2 sm:col-span-1">
                                <Button
                                  type="button"
                                  disabled
                                  className="flex-1 h-12 rounded-xl font-bold text-sm bg-red-600 text-white cursor-default opacity-100 shadow-sm hover:bg-red-600"
                                >
                                  <Ban className="w-4 h-4 mr-1.5 text-white" /> ✗ Recusado
                                </Button>
                                <Button
                                  type="button"
                                  variant="outline"
                                  onClick={() =>
                                    setMarca(item.volume, {
                                      resultado: '',
                                      motivoOpcao: '',
                                      motivoTexto: '',
                                    })
                                  }
                                  className="h-12 px-3 rounded-xl text-xs font-semibold text-slate-600 hover:text-slate-900 border-slate-300 hover:bg-slate-100"
                                  title="Desfazer recusa"
                                >
                                  Desfazer
                                </Button>
                              </div>
                            ) : (
                              <Button
                                type="button"
                                variant="outline"
                                onClick={() => marcarRecusado(item.volume)}
                                className="h-12 rounded-xl font-bold text-sm border-slate-200 text-[#1C2430] hover:bg-red-50 hover:text-red-700 hover:border-red-300 transition-colors"
                              >
                                <Ban className="w-4 h-4 mr-1.5 text-red-500" /> Recusar
                              </Button>
                            )}
                          </div>
                        </div>
                      )
                    })}

                    {/* Resumo e confirmação */}
                    <div className="rounded-xl bg-white border border-slate-200 p-3 flex items-center justify-between gap-2">
                      <div className="text-sm text-[#1C2430]">
                        <span className="font-bold">{qtdRecebidos}</span> recebido(s) ·{' '}
                        <span className="font-bold text-red-700">{qtdRecusados}</span> recusado(s)
                        {todosMarcados ? '' : ` de ${itens.length}`}
                      </div>
                      {!todosMarcados && (
                        <span className="text-xs text-[#5B6675] flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5" /> marque todos antes de confirmar
                        </span>
                      )}
                    </div>

                    <Button
                      type="button"
                      disabled={!todosMarcados || itens.length === 0 || confirmando}
                      onClick={abrirConfirmacao}
                      className="w-full h-14 rounded-xl bg-[#173A5F] hover:bg-[#0F2A44] text-white font-bold text-base shadow-md press-pop disabled:opacity-50"
                    >
                      <ShieldCheck className="w-5 h-5 mr-2" />
                      {itens.length === 0
                        ? 'Entrega sem volumes'
                        : todosMarcados
                          ? 'Confirmar com meu PIN'
                          : 'Marque todos os volumes'}
                    </Button>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}

      {/* Diálogo do PIN do recebedor */}
      <Dialog
        open={confirmando}
        onOpenChange={(abrir) => {
          if (!abrir) setConfirmando(false)
        }}
      >
        <PinConfirmacao
          entregaAberta={entregaAberta}
          onConfirmar={confirmarComPin}
          onVoltar={() => setConfirmando(false)}
        />
      </Dialog>
    </div>
  )
}

/** Diálogo com o PIN de quem recebe — mantido separado para o arquivo ficar pequeno. */
function PinConfirmacao({
  entregaAberta,
  onConfirmar,
  onVoltar,
}: {
  entregaAberta?: Entrega
  onConfirmar: (pin: string) => Promise<void>
  onVoltar: () => void
}) {
  const [pin, setPin] = useState('')
  const [erroPin, setErroPin] = useState('')
  const [enviando, setEnviando] = useState(false)

  return (
    <DialogContent className="rounded-2xl max-w-md">
      <DialogHeader>
        <DialogTitle className="text-[#173A5F]">Confirme com seu PIN</DialogTitle>
        <DialogDescription>
          Entrega nº {entregaAberta?.numero ?? '—'} · digite o seu PIN para confirmar o recebimento.
        </DialogDescription>
      </DialogHeader>
      <div className="space-y-1.5">
        <Label htmlFor="pin-receber" className="text-sm font-semibold text-[#1C2430]">
          Seu PIN *
        </Label>
        <Input
          id="pin-receber"
          type="password"
          inputMode="numeric"
          maxLength={8}
          placeholder="••••"
          value={pin}
          onChange={(e) => {
            setPin(e.target.value)
            setErroPin('')
          }}
          className="rounded-xl text-center text-lg tracking-[0.4em]"
          autoFocus
        />
        {erroPin && <p className="text-xs text-red-600">{erroPin}</p>}
      </div>
      <DialogFooter className="gap-2">
        <Button type="button" variant="outline" onClick={onVoltar} className="h-12 rounded-xl">
          Voltar
        </Button>
        <Button
          type="button"
          onClick={async () => {
            if (!pin.trim()) {
              setErroPin('Informe seu PIN.')
              return
            }
            setEnviando(true)
            await onConfirmar(pin)
            setEnviando(false)
          }}
          disabled={enviando}
          className="h-12 rounded-xl bg-[#173A5F] hover:bg-[#0F2A44] text-white font-semibold"
        >
          {enviando ? (
            <Loader2 className="w-4 h-4 mr-2 animate-spin" />
          ) : (
            <ShieldCheck className="w-4 h-4 mr-2" />
          )}
          Confirmar
        </Button>
      </DialogFooter>
    </DialogContent>
  )
}
