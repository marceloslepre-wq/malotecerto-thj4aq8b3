import { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import {
  ArrowLeft,
  FileText,
  Loader2,
  Printer,
  CheckCircle2,
  XCircle,
  Download,
  Share2,
} from 'lucide-react'
import pb from '@/lib/pocketbase/client'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { formatarDataHora, formatarMoeda, rotuloPapel } from '@/lib/formatters'
import { ROTULOS_SITUACAO_ENTREGA, ROTULOS_OPCAO_RECUSA } from '@/types/entregas'
import { buscarEntrega, listarItensDaEntrega } from '@/services/entregas'
import { buscarNomesUsuarios } from '@/services/nomesUsuarios'
import type { Entrega, EntregaVolume } from '@/types/entregas'
import type { Volume } from '@/types/database'
import { getErrorMessage } from '@/lib/pocketbase/errors'
import { IdentificacaoVolume } from '@/components/IdentificacaoVolume'
import { usePodeVerConteudo } from '@/lib/privacidade'
import { buscarConteudosDosVolumes } from '@/services/volumeConteudo'
import { gerarPdfComprovante, nomeArquivoComprovante } from '@/lib/comprovantePdf'
import { useLogomarca } from '@/hooks/useLogomarca'
import { useToast } from '@/hooks/use-toast'

/** Comprovante completo da entrega — leitura e impressão. */
export default function EntregaComprovante() {
  const veConteudo = usePodeVerConteudo()
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [entrega, setEntrega] = useState<Entrega | null>(null)
  const [itens, setItens] = useState<EntregaVolume[]>([])
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState('')
  const [nomesExtras, setNomesExtras] = useState<Record<string, string>>({})
  // Valores reais por volume, lidos de volume_conteudo (Caixa/Gestor)
  const [valores, setValores] = useState<Record<string, number>>({})
  const [gerandoPdf, setGerandoPdf] = useState(false)
  const { urlLogomarca } = useLogomarca()
  const { toast } = useToast()

  useEffect(() => {
    if (!id) return
    let ativo = true
    Promise.all([buscarEntrega(id), listarItensDaEntrega(id)])
      .then(async ([e, lista]) => {
        if (!ativo) return
        setEntrega(e)
        setItens(lista)

        // Valor real de volume_conteudo (falha silenciosa p/ motorista/financeiro)
        const idsVols = lista
          .map((i) => (typeof i.volume === 'string' ? i.volume : i.expand?.volume?.id || ''))
          .filter(Boolean)
        if (idsVols.length > 0) {
          const mapa = await buscarConteudosDosVolumes(idsVols)
          if (ativo) {
            setValores(
              Object.fromEntries(Object.entries(mapa).map(([vid, c]) => [vid, c.valor || 0])),
            )
          }
        }

        // Se os nomes não vieram pelo expand (usuário não-gestor), busca via rota segura
        const idsBuscar: string[] = []
        if (!e.expand?.entregou_por?.name && e.entregou_por) idsBuscar.push(e.entregou_por)
        if (!e.expand?.recebeu_por?.name && e.recebeu_por) idsBuscar.push(e.recebeu_por)
        if (idsBuscar.length > 0) {
          const mapa = await buscarNomesUsuarios(idsBuscar)
          if (ativo) setNomesExtras(mapa)
        }
      })
      .catch((err) => {
        if (ativo) setErro(getErrorMessage(err))
      })
      .finally(() => {
        if (ativo) setCarregando(false)
      })
    return () => {
      ativo = false
    }
  }, [id])

  const urlFoto = (v?: Volume) => {
    if (!v?.foto) return undefined
    return pb.files.getURL(v as unknown as Record<string, unknown>, v.foto as string, {
      thumb: '200x200',
    })
  }

  if (carregando) {
    return (
      <div className="flex items-center justify-center py-20 text-[#5B6675]">
        <Loader2 className="w-6 h-6 animate-spin mr-2" /> Carregando comprovante...
      </div>
    )
  }

  if (erro || !entrega) {
    return (
      <div className="space-y-4 animate-fade-in">
        <Button variant="outline" onClick={() => navigate(-1)} className="rounded-xl h-11">
          <ArrowLeft className="w-4 h-4 mr-2" /> Voltar
        </Button>
        <div className="bg-white rounded-2xl border border-red-200 p-6 text-sm text-red-700">
          {erro || 'Entrega não encontrada.'}
        </div>
      </div>
    )
  }

  const nomeEntregou =
    entrega.expand?.entregou_por?.name ||
    (entrega.entregou_por ? nomesExtras[entrega.entregou_por] : '') ||
    '—'
  const nomeRecebeu =
    entrega.expand?.recebeu_por?.name ||
    (entrega.recebeu_por ? nomesExtras[entrega.recebeu_por] : '') ||
    '—'
  const gerarPdf = () =>
    gerarPdfComprovante({
      entrega,
      itens,
      nomeEntregou,
      nomeRecebeu,
      valores,
      veConteudo,
      urlLogomarca,
    })

  const recebidos = itens.filter((i) => i.resultado === 'recebido')
  const recusados = itens.filter((i) => i.resultado === 'recusado')
  const valorDoVolume = (i: EntregaVolume): number => {
    const vid = typeof i.volume === 'string' ? i.volume : i.expand?.volume?.id || ''
    const doConteudo = valores[vid]
    if (doConteudo !== undefined) return doConteudo
    return veConteudo ? Number(i.expand?.volume?.valor) || 0 : 0
  }
  const totalRecebido = recebidos.reduce((s, i) => s + valorDoVolume(i), 0)

  const textoComprovante = (): string => {
    const linhas = [
      `Comprovante de entrega nº ${entrega.numero}`,
      `Enviada em: ${formatarDataHora(entrega.enviado_em)}`,
      `Confirmada em: ${entrega.confirmado_em ? formatarDataHora(entrega.confirmado_em) : '—'}`,
      `Entregou: ${nomeEntregou}`,
      `Recebeu: ${nomeRecebeu}`,
      '',
      'Volumes:',
      ...itens.map((i) => {
        const v = i.expand?.volume
        const id = v ? IdentificacaoVolume.resumo(v) : 'Volume'
        if (i.resultado === 'recusado') {
          const motivo =
            i.motivo_recusa_opcao === 'outro' && i.motivo_recusa_texto
              ? i.motivo_recusa_texto
              : (ROTULOS_OPCAO_RECUSA[i.motivo_recusa_opcao || 'outro'] ?? 'Outro')
          return `- ${id}: Recusado (Motivo: ${motivo})`
        }
        const val = veConteudo ? valorDoVolume(i) : 0
        const sufixo = veConteudo && val > 0 ? ` — ${formatarMoeda(val)}` : ''
        return `- ${id}: Recebido${sufixo}`
      }),
    ]
    const total = veConteudo ? totalRecebido : 0
    if (veConteudo && total > 0) linhas.push(``, `Total recebido: ${formatarMoeda(total)}`)
    linhas.push(
      ``,
      `Confirmado com PIN por ${nomeRecebeu} em ${
        entrega.confirmado_em ? formatarDataHora(entrega.confirmado_em) : '—'
      }`,
    )
    return linhas.join('\n')
  }

  const baixarPdf = async () => {
    try {
      setGerandoPdf(true)
      const doc = await gerarPdf()
      doc.save(nomeArquivoComprovante(entrega))
    } catch (e) {
      console.error(e)
      toast({ title: 'Erro', description: 'Não foi possível gerar o PDF.', variant: 'destructive' })
    } finally {
      setGerandoPdf(false)
    }
  }

  const compartilharWhatsapp = async () => {
    const texto = textoComprovante()
    try {
      setGerandoPdf(true)
      const doc = await gerarPdf()
      const blob = doc.output('blob')
      const arquivo = new File([blob], nomeArquivoComprovante(entrega), { type: 'application/pdf' })
      const nav = navigator as Navigator & {
        canShare?: (data: { files?: File[] }) => boolean
        share?: (data: { files?: File[]; title?: string; text?: string }) => Promise<void>
      }
      if (nav.share && nav.canShare?.({ files: [arquivo] })) {
        await nav.share({ files: [arquivo], title: `Comprovante de entrega nº ${entrega.numero}` })
        return
      }
      // Fallback: abre o WhatsApp com o texto do comprovante
      window.open(`https://wa.me/?text=${encodeURIComponent(texto)}`, '_blank')
    } catch (e) {
      console.error(e)
      toast({
        title: 'Erro',
        description: 'Não foi possível compartilhar.',
        variant: 'destructive',
      })
    } finally {
      setGerandoPdf(false)
    }
  }

  return (
    <div className="space-y-5 animate-fade-in max-w-xl mx-auto">
      <div className="flex items-center gap-3 print:hidden">
        <Button variant="outline" onClick={() => navigate(-1)} className="rounded-xl h-11">
          <ArrowLeft className="w-4 h-4 mr-2" /> Voltar
        </Button>
        <Button
          variant="outline"
          onClick={() => window.print()}
          className="rounded-xl h-11 ml-auto"
        >
          <Printer className="w-4 h-4 mr-2" /> Imprimir
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-3 max-w-xl mx-auto print:hidden">
        <Button onClick={baixarPdf} disabled={gerandoPdf} className="rounded-xl h-11">
          {gerandoPdf ? (
            <Loader2 className="w-4 h-4 mr-2 animate-spin" />
          ) : (
            <Download className="w-4 h-4 mr-2" />
          )}
          Baixar PDF
        </Button>
        <Button
          variant="outline"
          onClick={compartilharWhatsapp}
          disabled={gerandoPdf}
          className="rounded-xl h-11 border-emerald-600 text-emerald-700 hover:bg-emerald-50"
        >
          {gerandoPdf ? (
            <Loader2 className="w-4 h-4 mr-2 animate-spin" />
          ) : (
            <Share2 className="w-4 h-4 mr-2" />
          )}
          Compartilhar no WhatsApp
        </Button>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden print:shadow-none print:border-0 print:rounded-none">
        <div className="bg-[#173A5F] text-white p-5 flex items-start justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-wider text-amber-300 font-semibold">
              Comprovante de entrega
            </p>
            <h2 className="text-2xl font-bold mt-0.5">Entrega nº {entrega.numero}</h2>
          </div>
          <FileText className="w-8 h-8 opacity-80" />
        </div>

        <div className="p-5 space-y-4 text-sm">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <p className="text-xs text-[#5B6675]">Situação</p>
              <Badge variant="secondary" className="mt-0.5">
                {ROTULOS_SITUACAO_ENTREGA[entrega.situacao] || entrega.situacao}
              </Badge>
            </div>
            <div>
              <p className="text-xs text-[#5B6675]">Destino</p>
              <p className="font-semibold text-[#1C2430]">{rotuloPapel(entrega.papel_destino)}</p>
            </div>
            <div>
              <p className="text-xs text-[#5B6675]">Enviada em</p>
              <p className="font-semibold text-[#1C2430]">{formatarDataHora(entrega.enviado_em)}</p>
            </div>
            <div>
              <p className="text-xs text-[#5B6675]">Confirmada em</p>
              <p className="font-semibold text-[#1C2430]">
                {entrega.confirmado_em ? formatarDataHora(entrega.confirmado_em) : '—'}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#5B6675]">Entregou</p>
              <p className="font-semibold text-[#1C2430]">{nomeEntregou}</p>
            </div>
            <div>
              <p className="text-xs text-[#5B6675]">Recebeu</p>
              <p className="font-semibold text-[#1C2430]">{nomeRecebeu}</p>
            </div>
          </div>

          <div className="border-t border-slate-100 pt-4">
            <p className="text-xs text-[#5B6675] mb-2">Volumes desta entrega</p>
            <ul className="space-y-2">
              {itens.map((item) => {
                const v = item.expand?.volume
                const foto = urlFoto(v)
                const recusado = item.resultado === 'recusado'
                return (
                  <li
                    key={item.id}
                    className={[
                      'rounded-xl border p-3 flex items-start gap-3',
                      recusado ? 'border-red-200 bg-red-50/60' : 'border-slate-200',
                    ].join(' ')}
                  >
                    {foto ? (
                      <img
                        src={foto}
                        alt="Foto do volume"
                        className="w-12 h-12 rounded-lg object-cover border border-slate-200 shrink-0"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-lg bg-slate-100 flex items-center justify-center text-slate-400 shrink-0">
                        <FileText className="w-5 h-5" />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate">
                        <IdentificacaoVolume volume={v ?? { tipo: '' }} className="text-sm" />
                      </p>
                      <p className="text-xs text-[#5B6675] mt-0.5">
                        {veConteudo && valorDoVolume(item) > 0
                          ? formatarMoeda(valorDoVolume(item))
                          : ''}
                      </p>
                      <p
                        className={[
                          'text-xs mt-1 flex items-center gap-1 font-semibold',
                          recusado ? 'text-red-700' : 'text-emerald-700',
                        ].join(' ')}
                      >
                        {recusado ? (
                          <>
                            <XCircle className="w-3.5 h-3.5" /> Recusado
                          </>
                        ) : (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5" /> Recebido
                          </>
                        )}
                      </p>
                      {recusado && (
                        <p className="text-xs text-red-700 mt-0.5">
                          Motivo:{' '}
                          {item.motivo_recusa_opcao === 'outro' && item.motivo_recusa_texto
                            ? item.motivo_recusa_texto
                            : (ROTULOS_OPCAO_RECUSA[item.motivo_recusa_opcao || 'outro'] ??
                              'Outro')}
                          {Boolean(
                            item.motivo_recusa_opcao === 'outro' && item.motivo_recusa_texto,
                          ) && ' (Outro)'}
                        </p>
                      )}
                    </div>
                  </li>
                )
              })}
              {itens.length === 0 && <li className="text-[#5B6675]">Nenhum volume listado.</li>}
            </ul>
          </div>

          <div className="border-t border-slate-100 pt-4 flex items-center justify-between">
            <p className="font-semibold text-[#1C2430]">
              Total recebido
              <span className="text-xs font-normal text-[#5B6675] ml-2">
                {recebidos.length} volume(s) recebido(s)
                {recusados.length > 0 ? ` · ${recusados.length} recusado(s)` : ''}
              </span>
            </p>
            <p className="text-lg font-bold text-emerald-700">
              {veConteudo && totalRecebido > 0 ? formatarMoeda(totalRecebido) : ''}
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
