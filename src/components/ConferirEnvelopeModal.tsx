import { useState, useEffect } from 'react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import {
  Package,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  Lock,
  Loader2,
  Calendar,
  DollarSign,
  FileCheck,
  AlertCircle,
} from 'lucide-react'
import { IdentificacaoVolume } from '@/components/IdentificacaoVolume'
import QuadroMovimentoDaLoja from '@/components/QuadroMovimentoDaLoja'
import { urlFotoVolume } from '@/pages/MeusVolumes'
import { formatarMoeda, formatarData } from '@/lib/formatters'
import {
  buscarConteudoDoVolume,
  type VolumeConteudo,
  rotuloTipoDocumento,
} from '@/services/volumeConteudo'
import { conferirEnvelope, type DocumentoConferidoInput } from '@/services/conferenciaVolume'
import { liberarMaloteComConferencia } from '@/services/liberacaoMalote'
import { dispararAtualizacaoContadores } from '@/hooks/useContadoresOperacionais'
import { toast } from '@/hooks/use-toast'
import type { Volume } from '@/types/database'

interface ConferirEnvelopeModalProps {
  volume: Volume | null
  aberto: boolean
  onOpenChange: (aberto: boolean) => void
  onConferido?: () => void
  onVolumeAtualizado?: (volumeAtualizado: Volume) => void
}

interface ItemDocConferencia {
  tipo: string
  descricao: string
  quantidadeDeclarada: number
  quantidadeContada: number
  confere: boolean
}

export function ConferirEnvelopeModal({
  volume,
  aberto,
  onOpenChange,
  onConferido,
  onVolumeAtualizado,
}: ConferirEnvelopeModalProps) {
  const [conteudo, setConteudo] = useState<VolumeConteudo | null>(null)
  const [carregandoConteudo, setCarregandoConteudo] = useState(false)

  // Campos do formulário de conferência
  const [valorContadoTexto, setValorContadoTexto] = useState('')
  const [docsConferencia, setDocsConferencia] = useState<ItemDocConferencia[]>([])
  const [observacao, setObservacao] = useState('')
  const [pin, setPin] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [erroMsg, setErroMsg] = useState('')

  // Carrega o conteúdo do volume (volume_conteudo) quando abrir
  useEffect(() => {
    if (!volume || !aberto) {
      setConteudo(null)
      setValorContadoTexto('')
      setDocsConferencia([])
      setObservacao('')
      setPin('')
      setErroMsg('')
      return
    }

    let ativo = true
    setCarregandoConteudo(true)
    setErroMsg('')

    buscarConteudoDoVolume(volume.id)
      .then((c) => {
        if (!ativo) return
        setConteudo(c)

        // Inicializa itens de documentos baseados no que a Caixa informou no volume_conteudo
        // ou no campo texto legado de volume.documentos
        let docs = c?.documentos || []
        if (docs.length === 0 && volume.documentos) {
          try {
            const parsed = JSON.parse(volume.documentos)
            if (Array.isArray(parsed)) docs = parsed
          } catch {
            /* intentionally ignored */
          }
        }

        const itens: ItemDocConferencia[] = docs.map((d) => ({
          tipo: d.tipo,
          descricao: d.descricao || '',
          quantidadeDeclarada: Number(d.quantidade || 0),
          quantidadeContada: Number(d.quantidade || 0),
          confere: true,
        }))
        setDocsConferencia(itens)
      })
      .catch((err) => {
        if (!ativo) return
        console.error('Erro ao buscar volume_conteudo:', err)
        setConteudo(null)
      })
      .finally(() => {
        if (ativo) setCarregandoConteudo(false)
      })

    return () => {
      ativo = false
    }
  }, [volume, aberto])

  if (!volume) return null

  const valorDeclarado = Number(conteudo?.valor ?? volume.valor ?? 0)

  // Tratamento de digitação de moeda no valor contado
  const handleValorChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value.replace(/\D/g, '')
    if (!raw) {
      setValorContadoTexto('')
      return
    }
    const cents = parseInt(raw, 10)
    const floatVal = cents / 100
    setValorContadoTexto(
      floatVal.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
    )
  }

  const parseValorContado = (): number => {
    if (!valorContadoTexto) return NaN
    const normalizado = valorContadoTexto.replace(/\./g, '').replace(',', '.')
    return parseFloat(normalizado)
  }

  const valorContado = parseValorContado()
  const valorValido = !isNaN(valorContado) && valorContado >= 0
  const diferencaValor = valorValido ? Math.round((valorContado - valorDeclarado) * 100) / 100 : 0
  const temDiferencaValor = valorValido && Math.abs(diferencaValor) > 0.001

  // Verifica se há alguma inconsistência nos documentos
  const temDiferencaDocs = docsConferencia.some(
    (d) => !d.confere || d.quantidadeContada !== d.quantidadeDeclarada,
  )

  const haDiferencaGeral = temDiferencaValor || temDiferencaDocs

  const atualizarConfereDoc = (idx: number, confere: boolean) => {
    setDocsConferencia((prev) =>
      prev.map((item, i) => {
        if (i !== idx) return item
        return {
          ...item,
          confere,
          quantidadeContada: confere ? item.quantidadeDeclarada : item.quantidadeContada,
        }
      }),
    )
  }

  const atualizarQtdDoc = (idx: number, qtd: number) => {
    setDocsConferencia((prev) =>
      prev.map((item, i) => {
        if (i !== idx) return item
        return {
          ...item,
          quantidadeContada: Math.max(0, qtd),
          confere: qtd === item.quantidadeDeclarada,
        }
      }),
    )
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setErroMsg('')

    if (!valorValido) {
      setErroMsg('Digite o valor contado em dinheiro.')
      return
    }

    if (haDiferencaGeral && !observacao.trim()) {
      setErroMsg(
        'A observação é obrigatória porque foi identificada divergência no valor ou nos documentos.',
      )
      return
    }

    if (!pin.trim() || pin.length < 4 || pin.length > 6) {
      setErroMsg('Digite seu PIN de 4 a 6 dígitos para assinar a conferência.')
      return
    }

    setEnviando(true)
    try {
      const payloadDocs: DocumentoConferidoInput[] = docsConferencia.map((d) => ({
        tipo: d.tipo,
        descricao: d.descricao,
        quantidade_declarada: d.quantidadeDeclarada,
        quantidade_contada: d.quantidadeContada,
        confere: d.confere && d.quantidadeContada === d.quantidadeDeclarada,
      }))

      const ehMalote = volume.tipo === 'malote_lacre'
      let resultadoConferencia: 'conferido' | 'conferido_com_diferenca' = 'conferido'
      let diferencaGravada = 0

      if (ehMalote) {
        const res = await liberarMaloteComConferencia(volume.id, {
          valor_contado: valorContado,
          documentos_conferidos: payloadDocs,
          observacao: observacao.trim() || undefined,
          pin: pin.trim(),
        })
        resultadoConferencia =
          res.resultado || (haDiferencaGeral ? 'conferido_com_diferenca' : 'conferido')
        diferencaGravada = res.diferenca ?? diferencaValor

        toast({
          title:
            resultadoConferencia === 'conferido'
              ? 'Malote conferido e liberado!'
              : 'Malote conferido com diferença!',
          description:
            resultadoConferencia === 'conferido'
              ? 'Valores conferem 100%. Lacre rompido e malote liberado como disponível.'
              : `Registrado com diferença de ${formatarMoeda(diferencaGravada)}. Malote liberado como disponível.`,
          variant: resultadoConferencia === 'conferido' ? 'default' : 'destructive',
        })

        if (volume && onVolumeAtualizado) {
          onVolumeAtualizado({
            ...volume,
            situacao: 'aberto_pelo_gestor',
          })
        }
      } else {
        const res = await conferirEnvelope(volume.id, {
          valor_contado: valorContado,
          documentos_conferidos: payloadDocs,
          observacao: observacao.trim() || undefined,
          pin: pin.trim(),
        })
        resultadoConferencia = res.resultado
        diferencaGravada = res.diferenca

        if (res.resultado === 'conferido') {
          toast({
            title: 'Envelope conferido!',
            description: 'Todos os valores e documentos conferem com o declarado pela loja.',
          })
        } else {
          toast({
            title: 'Conferido com diferença',
            description: `Gravado com divergência de ${formatarMoeda(res.diferenca)}. Registrado no histórico permanente.`,
            variant: 'destructive',
          })
        }

        if (volume && onVolumeAtualizado) {
          onVolumeAtualizado({
            ...volume,
            situacao: res.resultado,
          })
        }
      }

      dispararAtualizacaoContadores()
      onOpenChange(false)
      onConferido?.()
    } catch (err: any) {
      const msg = err?.message || 'Erro ao realizar a conferência.'
      setErroMsg(msg)
      toast({
        title: 'Falha na conferência',
        description: msg,
        variant: 'destructive',
      })
    } finally {
      setEnviando(false)
    }
  }

  const ehMalote = volume.tipo === 'malote_lacre'

  return (
    <Dialog open={aberto} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-2xl max-w-xl max-h-[92vh] overflow-y-auto p-5 sm:p-6">
        <DialogHeader className="space-y-1">
          <div className="flex items-center justify-between gap-2">
            <DialogTitle className="text-xl font-bold text-[#173A5F] flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-purple-600" />
              {ehMalote ? 'Conferir e liberar malote' : 'Conferir envelope do banco'}
            </DialogTitle>
            <Badge className="bg-purple-100 text-purple-700">Com o gestor</Badge>
          </div>
          <DialogDescription className="text-xs text-[#5B6675]">
            {ehMalote
              ? 'Conferência obrigatória do malote antes da liberação. Declare o dinheiro contado, confira os documentos e confirme com seu PIN de Gestor. O lacre será rompido e o malote liberado como disponível.'
              : 'Conferência final do envelope. Declare o valor em dinheiro contado, audite os documentos e assine com seu PIN.'}
          </DialogDescription>
        </DialogHeader>

        {/* Foto do volume e dados cadastrais */}
        <div className="mt-3 flex gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200">
          <div className="w-24 h-24 rounded-lg overflow-hidden bg-white shrink-0 border border-slate-200">
            {typeof volume.foto === 'string' && volume.foto ? (
              <img
                src={urlFotoVolume(volume, '400x400')}
                alt="Foto do volume"
                className="w-full h-full object-cover cursor-pointer hover:scale-105 transition-transform"
                onClick={() => window.open(urlFotoVolume(volume), '_blank')}
                title="Clique para abrir foto em alta resolução"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-slate-400">
                <Package className="w-8 h-8" />
              </div>
            )}
          </div>

          <div className="min-w-0 flex-1 space-y-1 text-xs">
            <IdentificacaoVolume volume={volume} className="text-base font-bold" />
            <p className="text-[#5B6675]">{ehMalote ? 'Malote com lacre' : 'Envelope do banco'}</p>
            {ehMalote && volume.lacre && (
              <p className="text-[#5B6675] flex items-center gap-1">
                <Lock className="w-3.5 h-3.5 text-slate-400" />
                Lacre físico: <strong className="font-mono text-[#173A5F]">{volume.lacre}</strong>
              </p>
            )}
            <div className="flex items-center gap-1 text-[#5B6675] pt-1">
              <Calendar className="w-3.5 h-3.5 text-slate-400" />
              <span>Data do movimento:</span>
              <strong className="text-[#173A5F]">
                {formatarData(
                  conteudo?.data_movimento ||
                    volume.expand?.fechamento?.data_movimento ||
                    volume.created,
                )}
              </strong>
            </div>
            {volume.expand?.fechamento?.expand?.loja?.nome && (
              <p className="text-[#5B6675]">
                Loja:{' '}
                <strong className="text-[#173A5F]">
                  {volume.expand.fechamento.expand.loja.nome}
                </strong>
              </p>
            )}
          </div>
        </div>

        {/* Quadro "Movimento da loja" declarado pela Caixa */}
        <div className="mt-1">
          {carregandoConteudo ? (
            <div className="p-4 rounded-xl border border-slate-200 text-center text-xs text-[#5B6675] flex items-center justify-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-purple-600" /> Carregando movimento da
              loja...
            </div>
          ) : (
            <QuadroMovimentoDaLoja volume={volume} conteudoPronto={conteudo} />
          )}
        </div>

        {/* Formulário de conferência do Gestor */}
        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="p-4 rounded-2xl bg-white border-2 border-purple-200 shadow-sm space-y-4">
            <div className="flex items-center gap-2 pb-2 border-b border-purple-100">
              <DollarSign className="w-5 h-5 text-purple-700" />
              <h3 className="text-sm font-bold text-[#173A5F]">Conferência de Dinheiro</h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
              <div>
                <label className="block text-xs font-semibold text-[#173A5F] mb-1">
                  Valor contado em dinheiro <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                    R$
                  </span>
                  <Input
                    type="text"
                    inputMode="numeric"
                    placeholder="0,00"
                    value={valorContadoTexto}
                    onChange={handleValorChange}
                    className="pl-9 font-bold text-base text-[#173A5F] h-11"
                    disabled={enviando}
                    autoFocus
                  />
                </div>
              </div>

              {/* Comparador de valores */}
              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
                <div className="flex justify-between text-[#5B6675]">
                  <span>Declarado pela Caixa:</span>
                  <strong className="text-[#173A5F]">{formatarMoeda(valorDeclarado)}</strong>
                </div>
                {valorValido && (
                  <div className="flex justify-between items-center pt-1 border-t border-slate-200 font-bold">
                    <span>Diferença:</span>
                    <span
                      className={
                        temDiferencaValor
                          ? diferencaValor > 0
                            ? 'text-blue-700'
                            : 'text-red-600'
                          : 'text-emerald-700'
                      }
                    >
                      {diferencaValor === 0
                        ? 'R$ 0,00 (Exato)'
                        : `${diferencaValor > 0 ? '+' : ''}${formatarMoeda(diferencaValor)}`}
                    </span>
                  </div>
                )}
              </div>
            </div>

            {temDiferencaValor && (
              <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <strong>Valor diferente do declarado!</strong> O envelope será marcado como{' '}
                  <span className="font-bold underline">Conferido com diferença</span> (
                  {formatarMoeda(diferencaValor)}).
                </div>
              </div>
            )}
          </div>

          {/* Auditoria dos documentos */}
          {docsConferencia.length > 0 && (
            <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-sm space-y-3">
              <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
                <FileCheck className="w-4 h-4 text-[#173A5F]" />
                <h3 className="text-sm font-bold text-[#173A5F]">Conferência de Documentos</h3>
              </div>

              <div className="space-y-2.5">
                {docsConferencia.map((doc, idx) => {
                  const diverge = !doc.confere || doc.quantidadeContada !== doc.quantidadeDeclarada

                  return (
                    <div
                      key={idx}
                      className={`p-3 rounded-xl border transition-colors ${
                        diverge
                          ? 'bg-amber-50/70 border-amber-300'
                          : 'bg-slate-50/80 border-slate-200'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-xs font-bold text-[#173A5F]">
                            {rotuloTipoDocumento(doc.tipo)}
                            {doc.descricao && (
                              <span className="font-normal text-[#5B6675]"> — {doc.descricao}</span>
                            )}
                          </p>
                          <p className="text-[11px] text-[#5B6675]">
                            Declarado pela Caixa: <strong>{doc.quantidadeDeclarada} unid.</strong>
                          </p>
                        </div>

                        {/* Botões Confere / Não confere */}
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => atualizarConfereDoc(idx, true)}
                            className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all ${
                              doc.confere
                                ? 'bg-emerald-600 text-white shadow-sm'
                                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                            }`}
                          >
                            Confere
                          </button>
                          <button
                            type="button"
                            onClick={() => atualizarConfereDoc(idx, false)}
                            className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all ${
                              !doc.confere
                                ? 'bg-amber-600 text-white shadow-sm'
                                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                            }`}
                          >
                            Não confere
                          </button>
                        </div>
                      </div>

                      {/* Se marcado como Não confere, informa quantidade real encontrada */}
                      {!doc.confere && (
                        <div className="mt-2.5 pt-2 border-t border-amber-200 flex items-center justify-between gap-3 text-xs">
                          <span className="text-amber-900 font-medium">Quantidade encontrada:</span>
                          <div className="flex items-center gap-2">
                            <Input
                              type="number"
                              min={0}
                              value={doc.quantidadeContada}
                              onChange={(e) =>
                                atualizarQtdDoc(idx, parseInt(e.target.value, 10) || 0)
                              }
                              className="w-20 h-8 text-center text-xs font-bold bg-white"
                              disabled={enviando}
                            />
                            <span className="text-[11px] text-[#5B6675]">unid.</span>
                          </div>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>
          )}

          {/* Observação (obrigatória se algo não bater) */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[#173A5F]">
              Observação do Gestor{' '}
              {haDiferencaGeral && (
                <span className="text-red-500">* (Obrigatória devido à divergência)</span>
              )}
            </label>
            <Textarea
              placeholder={
                haDiferencaGeral
                  ? 'Descreva a divergência encontrada e providências tomadas...'
                  : 'Observação opcional sobre a conferência do envelope...'
              }
              value={observacao}
              onChange={(e) => setObservacao(e.target.value)}
              rows={2}
              className={`text-xs ${
                haDiferencaGeral && !observacao.trim()
                  ? 'border-amber-400 focus:border-amber-500'
                  : ''
              }`}
              disabled={enviando}
            />
          </div>

          {/* Assinatura com PIN do Gestor */}
          <div className="p-3.5 rounded-2xl bg-purple-50/70 border border-purple-200 space-y-2">
            <div className="flex items-center gap-2 text-xs font-bold text-purple-900">
              <Lock className="w-4 h-4 text-purple-700" />
              <span>Assinar com PIN do Gestor</span>
            </div>
            <p className="text-[11px] text-purple-950/80">
              Digite seu PIN de 4 a 6 dígitos para validar e selar a conferência. Após confirmar,
              nada poderá ser alterado.
            </p>
            <Input
              type="password"
              inputMode="numeric"
              maxLength={6}
              placeholder="Digite seu PIN (4 a 6 dígitos)"
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
              className="text-center font-mono tracking-widest text-lg font-bold h-11 bg-white"
              disabled={enviando}
            />
          </div>

          {erroMsg && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <span>{erroMsg}</span>
            </div>
          )}

          {/* Status resumo final */}
          <div className="p-3 rounded-xl bg-slate-100 text-xs text-[#173A5F] flex items-center justify-between">
            <span>Resultado previsto:</span>
            {haDiferencaGeral ? (
              <Badge className="bg-amber-100 text-amber-800 hover:bg-amber-100 font-bold">
                Conferido com diferença
              </Badge>
            ) : (
              <Badge className="bg-emerald-100 text-emerald-800 hover:bg-emerald-100 font-bold">
                Conferido (Tudo 100% certo)
              </Badge>
            )}
          </div>

          {/* Botões de Ação */}
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={enviando}
              className="rounded-xl text-xs h-10 px-4"
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              disabled={enviando}
              className={`rounded-xl text-xs font-bold h-10 px-5 text-white ${
                haDiferencaGeral
                  ? 'bg-amber-600 hover:bg-amber-700'
                  : 'bg-emerald-600 hover:bg-emerald-700'
              }`}
            >
              {enviando ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin mr-1.5" /> Gravando conferência...
                </>
              ) : haDiferencaGeral ? (
                'Confirmar com diferença'
              ) : (
                'Confirmar conferência'
              )}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
export default ConferirEnvelopeModal
