import { useEffect, useState } from 'react'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Badge } from '@/components/ui/badge'
import {
  Package,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Clock,
  Landmark,
  User,
  Calendar,
  Lock,
  FileText,
  Loader2,
} from 'lucide-react'
import { IdentificacaoVolume } from '@/components/IdentificacaoVolume'
import QuadroMovimentoDaLoja from '@/components/QuadroMovimentoDaLoja'
import { urlFotoVolume } from '@/pages/MeusVolumes'
import {
  formatarData,
  formatarDataHora,
  formatarMoeda,
  rotuloSituacaoVolume,
} from '@/lib/formatters'
import { buscarHistoricoDoVolume, RegistroHistorico, rotuloAcao } from '@/services/historico'
import { usePodeVerConteudo, moedaSe } from '@/lib/privacidade'
import { useAuth } from '@/context/AuthContext'
import { Button } from '@/components/ui/button'
import {
  buscarConteudoDoVolume,
  resumoDocumentos,
  type VolumeConteudo,
} from '@/services/volumeConteudo'
import {
  buscarConferenciaDoVolume,
  type VolumeConferenciaRegistro,
} from '@/services/conferenciaVolume'
import type { Volume } from '@/types/database'

interface VolumeDetalhesModalProps {
  volume: Volume | null
  nomeResponsavel?: string
  nomeCriador?: string
  aberto: boolean
  onOpenChange: (aberto: boolean) => void
  onVolumeAtualizado?: (volume: Volume) => void
  onAbrirConferencia?: (volume: Volume) => void
  onAbrirResolucaoDivergencia?: (volume: Volume) => void
}

export function VolumeDetalhesModal({
  volume,
  nomeResponsavel,
  nomeCriador,
  aberto,
  onOpenChange,
  onAbrirConferencia,
  onAbrirResolucaoDivergencia,
}: VolumeDetalhesModalProps) {
  const { user } = useAuth()
  const veConteudo = usePodeVerConteudo()
  const [historico, setHistorico] = useState<RegistroHistorico[]>([])
  const [carregandoHist, setCarregandoHist] = useState(false)
  // Conteúdo do volume (valor/data/documentos reais) — só Caixa criadora/Gestor conseguem ler
  const [conteudo, setConteudo] = useState<VolumeConteudo | null>(null)
  const [conferencia, setConferencia] = useState<VolumeConferenciaRegistro | null>(null)

  useEffect(() => {
    if (!volume || !aberto) {
      setHistorico([])
      setConteudo(null)
      return
    }

    let ativo = true
    setCarregandoHist(true)

    buscarConteudoDoVolume(volume.id)
      .then((c) => {
        if (ativo) setConteudo(c)
      })
      .catch(() => {
        if (ativo) setConteudo(null)
      })

    if (
      volume.situacao === 'conferido' ||
      volume.situacao === 'conferido_com_diferenca' ||
      volume.situacao === 'aberto_pelo_gestor' ||
      (volume.situacao as string) === 'extraviado'
    ) {
      buscarConferenciaDoVolume(volume.id)
        .then((conf) => {
          if (ativo) setConferencia(conf)
        })
        .catch(() => {
          if (ativo) setConferencia(null)
        })
    } else {
      setConferencia(null)
    }

    buscarHistoricoDoVolume({
      id: volume.id,
      malote: volume.malote,
      lacre: volume.lacre,
    })
      .then((itens) => {
        if (ativo) setHistorico(itens)
      })
      .catch(() => {
        if (ativo) setHistorico([])
      })
      .finally(() => {
        if (ativo) setCarregandoHist(false)
      })

    return () => {
      ativo = false
    }
  }, [volume, aberto])

  if (!volume) return null

  const cancelado = volume.situacao === 'cancelado'
  const divergencia = volume.situacao === 'divergencia'
  const ehMalote = volume.tipo === 'malote_lacre'

  // Valor real do volume: de volume_conteudo quando disponível; cai para o
  // campo do volume (novos volumes têm 0 nele) e 0 esconde a moeda com moedaSe
  const valorReal = veConteudo ? (conteudo?.valor ?? volume.valor ?? 0) : 0
  const resumoDocs = resumoDocumentos(conteudo?.documentos)

  // Montagem das etapas de rastreio
  // Etapa 1: Cadastro na loja
  // Etapas intermediárias: registros do histórico
  // Se não houver histórico detalhado, montamos etapas com base no estado do volume
  const etapasTimeline = construirLinhaDoTempo(
    volume,
    historico,
    nomeCriador,
    nomeResponsavel,
    veConteudo,
    valorReal,
    resumoDocs,
    conferencia,
  )

  return (
    <Dialog open={aberto} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-2xl max-w-lg max-h-[90vh] overflow-y-auto p-5 sm:p-6">
        <DialogHeader className="space-y-1">
          <div className="flex items-center justify-between gap-2">
            <DialogTitle className="text-xl font-bold text-[#173A5F]">
              Detalhe do volume
            </DialogTitle>
            <Badge className={cnBadge(volume.situacao)}>
              {rotuloSituacaoVolume(volume.situacao)}
            </Badge>
          </div>
          <p className="text-xs text-[#5B6675]">
            Rastreamento completo do envelope/malote e cadeia de custódia.
          </p>
        </DialogHeader>

        {/* Botão de Conferência pelo Gestor quando o volume estiver com_gestor (envelope ou malote) */}
        {user?.role === 'gestor' && volume.situacao === 'com_gestor' && onAbrirConferencia && (
          <div className="p-3 rounded-xl bg-purple-50 border border-purple-200 flex items-center justify-between gap-3">
            <div className="text-xs text-purple-950">
              <strong className="block font-bold">
                {volume.tipo === 'malote_lacre'
                  ? 'Malote pronto para conferência e liberação'
                  : 'Envelope pronto para conferência'}
              </strong>
              Confira o dinheiro contado, valide os documentos e assine com seu PIN.
            </div>
            <Button
              type="button"
              onClick={() => onAbrirConferencia(volume)}
              className="bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs rounded-xl h-9 px-4 shrink-0 shadow-sm"
            >
              {volume.tipo === 'malote_lacre' ? 'Conferir e liberar malote' : 'Conferir envelope'}
            </Button>
          </div>
        )}

        {/* Foto e dados principais */}
        <div className="mt-3 flex gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200">
          <div className="w-24 h-24 rounded-lg overflow-hidden bg-white shrink-0 border border-slate-200">
            {typeof volume.foto === 'string' && volume.foto ? (
              <img
                src={urlFotoVolume(volume, '400x400')}
                alt="Foto do volume"
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-slate-400">
                <Package className="w-8 h-8" />
              </div>
            )}
          </div>

          <div className="min-w-0 flex-1 space-y-1">
            <IdentificacaoVolume volume={volume} className="text-base font-bold" />
            <p className="text-xs text-[#5B6675]">
              {ehMalote ? 'Malote com lacre' : 'Envelope do banco'}
            </p>
            {veConteudo && (
              <p className="text-lg font-bold text-[#173A5F]">{moedaSe(veConteudo, valorReal)}</p>
            )}
            {ehMalote && volume.lacre && (
              <p className="text-xs text-[#5B6675] flex items-center gap-1">
                <Lock className="w-3.5 h-3.5 text-slate-400" />
                Lacre: <span className="font-mono font-semibold">{volume.lacre}</span>
              </p>
            )}
          </div>
        </div>

        {/* Movimento da loja: valor, documentos e observação — só Caixa criadora/Gestor */}
        {veConteudo && <QuadroMovimentoDaLoja volume={volume} conteudoPronto={conteudo} />}

        {/* Quadro de Auditoria da Conferência do Gestor (quando já conferido) */}
        {conferencia && (
          <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 space-y-2 text-xs">
            <div className="flex items-center justify-between pb-1.5 border-b border-slate-200">
              <span className="font-bold text-[#173A5F] flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                Conferência do Gestor
              </span>
              <Badge
                className={
                  conferencia.resultado === 'conferido'
                    ? 'bg-emerald-100 text-emerald-700'
                    : 'bg-amber-100 text-amber-700'
                }
              >
                {conferencia.resultado === 'conferido' ? 'Conferido' : 'Conferido com diferença'}
              </Badge>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <span className="text-[#5B6675] block text-[11px]">Valor contado:</span>
                <strong className="text-[#173A5F]">
                  {formatarMoeda(conferencia.valor_contado)}
                </strong>
              </div>
              <div>
                <span className="text-[#5B6675] block text-[11px]">Diferença apurada:</span>
                <strong
                  className={
                    conferencia.diferenca === 0
                      ? 'text-emerald-700'
                      : conferencia.diferenca > 0
                        ? 'text-blue-700'
                        : 'text-red-600'
                  }
                >
                  {conferencia.diferenca === 0
                    ? 'R$ 0,00 (Exato)'
                    : `${conferencia.diferenca > 0 ? '+' : ''}${formatarMoeda(conferencia.diferenca)}`}
                </strong>
              </div>
            </div>
            {conferencia.observacao && (
              <div className="pt-1 text-[11px] text-[#5B6675] bg-white p-2 rounded-lg border border-slate-200">
                <strong>Observação do Gestor:</strong> {conferencia.observacao}
              </div>
            )}
          </div>
        )}

        {/* Informações de custódia atual / encerramento */}
        {(() => {
          const ehEncerrado =
            volume.situacao === 'conferido' ||
            volume.situacao === 'conferido_com_diferenca' ||
            volume.situacao === 'aberto_pelo_gestor' ||
            (volume.situacao as string) === 'extraviado'

          // Nome do responsável pela conferência/encerramento
          const nomeConferente =
            conferencia?.expand?.gestor?.name ||
            conferencia?.expand?.gestor?.username ||
            nomeResponsavel ||
            volume.expand?.responsavel_atual?.name ||
            'Gestor'
          const dataConferencia = conferencia?.created || volume.updated || volume.created

          return (
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div
                className={`p-2.5 rounded-xl border ${
                  ehEncerrado
                    ? 'border-emerald-200 bg-emerald-50/50 col-span-2 sm:col-span-1'
                    : 'border-slate-200 bg-white'
                }`}
              >
                {ehEncerrado ? (
                  <>
                    <span className="text-emerald-800 font-medium block text-[11px]">
                      Encerrado:
                    </span>
                    <span className="font-semibold text-emerald-950 flex items-start gap-1 mt-0.5 text-xs">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                      <span>
                        {(volume.situacao as string) === 'extraviado'
                          ? `encerrado como extraviado em ${formatarDataHora(dataConferencia)}`
                          : `conferido por ${nomeConferente} em ${formatarDataHora(dataConferencia)}`}
                      </span>
                    </span>
                  </>
                ) : (
                  <>
                    <span className="text-[#5B6675] block text-[11px]">Responsável atual:</span>
                    <span className="font-semibold text-[#173A5F] flex items-center gap-1 mt-0.5">
                      <User className="w-3.5 h-3.5 text-blue-600" />
                      {nomeResponsavel || volume.expand?.responsavel_atual?.name || '—'}
                    </span>
                  </>
                )}
              </div>
              <div
                className={`p-2.5 rounded-xl border border-slate-200 bg-white ${
                  ehEncerrado ? 'col-span-2 sm:col-span-1' : ''
                }`}
              >
                <span className="text-[#5B6675] block text-[11px]">Data do movimento:</span>
                <span className="font-semibold text-[#173A5F] flex items-center gap-1 mt-0.5">
                  <Calendar className="w-3.5 h-3.5 text-slate-500" />
                  {formatarData(volume.expand?.fechamento?.data_movimento || volume.created)}
                </span>
              </div>
              {volume.expand?.fechamento?.expand?.loja?.nome && (
                <div className="col-span-2 p-2.5 rounded-xl border border-slate-200 bg-white flex items-center gap-1.5 text-xs text-[#5B6675]">
                  <Landmark className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span>Loja de origem:</span>
                  <strong className="text-[#173A5F]">
                    {volume.expand.fechamento.expand.loja.nome}
                  </strong>
                </div>
              )}
            </div>
          )
        })()}

        {/* Alerta de Divergência com Ação do Gestor ou Cancelamento */}
        {divergencia && (
          <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 space-y-2">
            <div className="font-bold flex items-center justify-between text-red-900">
              <div className="flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
                <span className="text-sm">Volume com Divergência</span>
              </div>
              {user?.role === 'gestor' && onAbrirResolucaoDivergencia && (
                <Button
                  size="sm"
                  type="button"
                  onClick={() => {
                    onOpenChange(false)
                    onAbrirResolucaoDivergencia(volume)
                  }}
                  className="bg-red-600 hover:bg-red-700 text-white font-bold text-xs h-8 px-3 rounded-lg shadow-sm"
                >
                  Resolver divergência
                </Button>
              )}
            </div>
            {volume.divergencia_opcao && (
              <p>
                <strong>Tipo:</strong> {volume.divergencia_opcao}
              </p>
            )}
            {volume.divergencia_motivo && (
              <p className="bg-white/80 p-2 rounded border border-red-100 text-red-950 font-medium">
                <strong>Motivo:</strong> {volume.divergencia_motivo}
              </p>
            )}
            {user?.role === 'gestor' && onAbrirResolucaoDivergencia && (
              <p className="text-[11px] text-red-700 pt-1">
                Como Gestor, você pode resolver este volume escolhendo se ele foi encontrado (voltar
                ao caminho) ou se deve ser encerrado como extraviado.
              </p>
            )}
          </div>
        )}

        {cancelado && (
          <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 space-y-1">
            <div className="font-bold flex items-center gap-1 text-red-900">
              <XCircle className="w-4 h-4 text-red-600" />
              Volume Cancelado
            </div>
            {volume.cancelado_em && (
              <p>
                <strong>Cancelado em:</strong> {formatarDataHora(volume.cancelado_em)}
              </p>
            )}
            {volume.cancelado_motivo && (
              <p>
                <strong>Motivo:</strong> {volume.cancelado_motivo}
              </p>
            )}
          </div>
        )}

        {/* Linha do tempo estilo rastreio de encomenda */}
        <div className="space-y-3 pt-2">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-bold text-[#173A5F]">Linha do tempo (Rastreamento)</h4>
            {carregandoHist && <Loader2 className="w-3.5 h-3.5 animate-spin text-slate-400" />}
          </div>

          <div className="relative pl-6 space-y-5 before:absolute before:left-2.5 before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-200">
            {etapasTimeline.map((etapa, idx) => {
              const ehAtual = etapa.status === 'atual'
              const ehErro = etapa.status === 'erro'
              const ehConcluida = etapa.status === 'concluida'
              const ehFutura = etapa.status === 'futura'

              return (
                <div key={idx} className="relative group">
                  {/* Ícone no eixo vertical */}
                  <div
                    className={[
                      'absolute -left-6 top-0.5 w-5 h-5 rounded-full flex items-center justify-center ring-4 ring-white',
                      ehErro
                        ? 'bg-red-600 text-white'
                        : ehConcluida
                          ? 'bg-emerald-600 text-white'
                          : ehAtual
                            ? 'bg-blue-600 text-white animate-pulse'
                            : 'bg-slate-200 text-slate-400',
                    ].join(' ')}
                  >
                    {ehErro ? (
                      <XCircle className="w-3.5 h-3.5" />
                    ) : ehConcluida ? (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    ) : ehAtual ? (
                      <Clock className="w-3 h-3" />
                    ) : (
                      <div className="w-2 h-2 rounded-full bg-slate-400" />
                    )}
                  </div>

                  {/* Conteúdo do item da linha do tempo */}
                  <div
                    className={[
                      'rounded-xl p-3 border transition-all',
                      etapa.variante === 'perigo'
                        ? 'border-red-300 bg-red-50/90 text-red-900 shadow-xs'
                        : etapa.variante === 'sucesso'
                          ? 'border-emerald-300 bg-emerald-50/90 text-emerald-950 shadow-xs'
                          : ehErro
                            ? 'border-red-200 bg-red-50/70 text-red-900'
                            : ehAtual
                              ? 'border-blue-300 bg-blue-50/80 shadow-sm'
                              : ehConcluida
                                ? 'border-slate-200 bg-white'
                                : 'border-slate-100 bg-slate-50/60 opacity-60',
                    ].join(' ')}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p
                        className={[
                          'text-xs font-bold leading-snug',
                          etapa.variante === 'perigo'
                            ? 'text-red-600'
                            : etapa.variante === 'sucesso'
                              ? 'text-emerald-700'
                              : ehErro
                                ? 'text-red-900'
                                : ehAtual
                                  ? 'text-blue-900'
                                  : ehConcluida
                                    ? 'text-[#173A5F]'
                                    : 'text-slate-500',
                        ].join(' ')}
                      >
                        {etapa.titulo}
                      </p>
                      {etapa.dataHora && (
                        <span className="text-[10px] text-[#5B6675] whitespace-nowrap font-medium">
                          {etapa.dataHora}
                        </span>
                      )}
                    </div>

                    {etapa.detalhes && (
                      <p
                        className={[
                          'text-[11px] mt-1',
                          etapa.variante === 'perigo'
                            ? 'text-red-700'
                            : etapa.variante === 'sucesso'
                              ? 'text-emerald-800'
                              : ehErro
                                ? 'text-red-800'
                                : 'text-[#5B6675]',
                        ].join(' ')}
                      >
                        {etapa.detalhes}
                      </p>
                    )}

                    {ehAtual && !etapa.variante && (
                      <span className="inline-block mt-1 text-[10px] uppercase font-bold text-blue-700 bg-blue-100 px-1.5 py-0.5 rounded">
                        Etapa atual
                      </span>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}

interface EtapaRastreio {
  titulo: string
  detalhes?: string
  dataHora?: string
  status: 'concluida' | 'atual' | 'erro' | 'futura'
  variante?: 'sucesso' | 'alerta' | 'perigo'
}

function construirLinhaDoTempo(
  volume: Volume,
  historico: RegistroHistorico[],
  nomeCriador?: string,
  nomeResponsavel?: string,
  veConteudo?: boolean,
  valorReal?: number,
  resumoDocs?: string,
  conferencia?: VolumeConferenciaRegistro | null,
): EtapaRastreio[] {
  const etapas: EtapaRastreio[] = []

  // 1. Etapa de cadastro (sempre existe)
  const lojaNome = volume.expand?.fechamento?.expand?.loja?.nome || 'Loja'
  const criador = nomeCriador || volume.expand?.criado_por?.name || 'Caixa'
  const detalhesCadastro = [
    `Volume ${volume.tipo === 'envelope_banco' ? 'Envelope' : 'Malote'}`,
    veConteudo && (valorReal || 0) > 0 ? `no valor de ${formatarMoeda(valorReal || 0)}` : '',
    veConteudo && resumoDocs ? `com ${resumoDocs}` : '',
  ]
    .filter(Boolean)
    .join(' ')
  etapas.push({
    titulo: `Cadastrado na loja ${lojaNome} por ${criador}`,
    detalhes: detalhesCadastro,
    dataHora: formatarDataHora(volume.created),
    status: volume.situacao === 'na_loja' ? 'atual' : 'concluida',
  })

  // 2. Incorporar eventos da coleção `historico`
  for (const h of historico) {
    const acao = h.acao
    const dataHoraStr = formatarDataHora(h.created)
    const nomeUser = h.expand?.usuario?.name || 'Responsável'

    if (acao === 'lacre_errado') {
      etapas.push({
        titulo: `Lacre não conferiu na entrega nº ${h.entrega_numero}`,
        detalhes: h.detalhes || `Lacre incorreto informado por ${nomeUser}`,
        dataHora: dataHoraStr,
        status: 'erro',
      })
    } else if (acao === 'recusa_item' || acao === 'recusa_entrega') {
      etapas.push({
        titulo: `Recusado na entrega nº ${h.entrega_numero}`,
        detalhes: h.detalhes || `Volume recusado por ${nomeUser}`,
        dataHora: dataHoraStr,
        status: 'erro',
      })
    } else if (acao === 'confirmacao_entrega') {
      etapas.push({
        titulo: `Recebido por ${nomeUser} (Entrega nº ${h.entrega_numero})`,
        detalhes: h.detalhes || `Confirmação de entrega realizada com sucesso com PIN`,
        dataHora: dataHoraStr,
        status: 'concluida',
      })
    } else if (acao === 'cancelamento_volume') {
      etapas.push({
        titulo: `Cancelado por ${nomeUser}`,
        detalhes: h.detalhes || 'Volume cancelado',
        dataHora: dataHoraStr,
        status: 'erro',
      })
    } else if (acao === 'liberacao_malote') {
      // Se não houver conferência associada, mostramos abertura e liberação
      // Se houver conferência, a conferência gera a etapa colorida de destaque
      if (!conferencia) {
        etapas.push({
          titulo: `Aberto e liberado pelo Gestor (${nomeUser})`,
          detalhes: h.detalhes || 'Malote liberado para novo uso e lacre rompido',
          dataHora: dataHoraStr,
          status: 'concluida',
        })
      }
    } else if (acao === 'conferido') {
      // Extrai valor contado dos detalhes ou da conferencia
      let valorX = conferencia?.valor_contado ?? valorReal ?? 0
      const match =
        (h.detalhes || '').match(/Valor contado:\s*R\$\s*([\d.,]+)/i) ||
        (h.detalhes || '').match(/R\$\s*([\d.,]+)/)
      const valorStr = match ? `R$ ${match[1]}` : formatarMoeda(valorX)

      // Observação da conferência (do registro de conferência ou extraída do histórico)
      const obs = conferencia?.observacao || extrairObservacaoHistorico(h.detalhes)
      const textoDetalhe = [
        h.detalhes || 'Valores e documentos conferidos com sucesso (100% de conformidade).',
        obs && !h.detalhes?.includes(obs) ? `Observação: ${obs}` : '',
      ]
        .filter(Boolean)
        .join(' ')

      etapas.push({
        titulo: `Conferido pelo gestor: ${valorStr}`,
        detalhes: textoDetalhe,
        dataHora: dataHoraStr,
        status: 'concluida',
        variante: 'sucesso',
      })
    } else if (acao === 'conferido_com_diferenca') {
      let difX = conferencia?.diferenca ?? 0
      const match = (h.detalhes || '').match(/Diferença:\s*([+-]?R\$\s*[-\d.,]+|[-\d.,]+)/i)
      let difStr = formatarMoeda(difX)
      if (match) {
        const raw = match[1].trim()
        difStr =
          raw.startsWith('R$') || raw.startsWith('-R$') || raw.startsWith('+R$') ? raw : `R$ ${raw}`
      }

      // Observação da conferência (obrigatória em diferenças)
      const obs = conferencia?.observacao || extrairObservacaoHistorico(h.detalhes)
      const textoDetalhe = [
        h.detalhes || 'Conferência final concluída com divergência registrada.',
        obs && !h.detalhes?.includes(obs) ? `Observação: ${obs}` : '',
      ]
        .filter(Boolean)
        .join(' ')

      etapas.push({
        titulo: `Conferido com diferença de ${difStr}`,
        detalhes: textoDetalhe,
        dataHora: dataHoraStr,
        status: 'concluida',
        variante: 'perigo',
      })
    } else if (acao === 'envio_entrega') {
      etapas.push({
        titulo: `Enviado na entrega nº ${h.entrega_numero} por ${nomeUser}`,
        detalhes: h.detalhes,
        dataHora: dataHoraStr,
        status: 'concluida',
      })
    } else if (acao === 'divergencia_resolvida') {
      etapas.push({
        titulo: `Divergência resolvida: voltou ao caminho`,
        detalhes: h.detalhes || `Resolução confirmada pelo Gestor ${nomeUser}`,
        dataHora: dataHoraStr,
        status: 'concluida',
        variante: 'perigo',
      })
    } else if (acao === 'divergencia_extravio') {
      etapas.push({
        titulo: `Resolvido como extravio`,
        detalhes: h.detalhes || `Volume encerrado como perda pelo Gestor ${nomeUser}`,
        dataHora: dataHoraStr,
        status: 'concluida',
        variante: 'perigo',
      })
    }
  }

  // 3. Etapas previstas/padrão no ciclo da empresa:
  // Loja -> Motorista -> Galpão/Financeiro -> Gestor
  const situacao = volume.situacao

  // Se o volume estiver com motorista e não tiver evento explícito ainda:
  const jaTemMotorista = etapas.some((e) => e.titulo.toLowerCase().includes('motorista'))
  if (!jaTemMotorista && situacao === 'com_motorista') {
    etapas.push({
      titulo: `Retirado pelo motorista ${nomeResponsavel || 'Gilvan'}`,
      detalhes: 'Em trânsito para o galpão',
      status: 'atual',
    })
  }

  // Galpão / Financeiro / Cofre
  const jaTemCofre = etapas.some(
    (e) =>
      e.titulo.toLowerCase().includes('galpão') ||
      e.titulo.toLowerCase().includes('cofre') ||
      e.titulo.toLowerCase().includes('financeiro'),
  )
  if (!jaTemCofre) {
    if (situacao === 'no_cofre' || situacao === 'com_financeiro') {
      etapas.push({
        titulo: `Recebido no cofre do galpão por ${nomeResponsavel || 'Beatriz'}`,
        detalhes: 'Armazenado com segurança no cofre',
        status: 'atual',
      })
    } else if (situacao === 'na_loja' || situacao === 'com_motorista') {
      etapas.push({
        titulo: 'Recebimento no galpão (Financeiro)',
        detalhes: 'Aguardando chegada ao galpão',
        status: 'futura',
      })
    }
  }

  // Gestor
  const jaTemEtapaConferido = etapas.some(
    (e) =>
      e.titulo.toLowerCase().startsWith('conferido pelo gestor') ||
      e.titulo.toLowerCase().startsWith('conferido com diferença'),
  )

  if (!jaTemEtapaConferido) {
    if (situacao === 'conferido') {
      const vX = conferencia?.valor_contado ?? valorReal ?? 0
      const detalhesEtapa = [
        'Conferência final concluída com 100% de conformidade.',
        conferencia?.observacao ? `Observação: ${conferencia.observacao}` : '',
      ]
        .filter(Boolean)
        .join(' ')

      etapas.push({
        titulo: `Conferido pelo gestor: ${formatarMoeda(vX)}`,
        detalhes: detalhesEtapa,
        status: 'concluida',
        variante: 'sucesso',
      })
    } else if (situacao === 'conferido_com_diferenca') {
      const dX = conferencia?.diferenca ?? 0
      const detalhesEtapa = [
        'Conferência final concluída com divergência registrada.',
        conferencia?.observacao ? `Observação: ${conferencia.observacao}` : '',
      ]
        .filter(Boolean)
        .join(' ')

      etapas.push({
        titulo: `Conferido com diferença de ${formatarMoeda(dX)}`,
        detalhes: detalhesEtapa,
        status: 'concluida',
        variante: 'perigo',
      })
    } else if (situacao === 'aberto_pelo_gestor') {
      if (conferencia) {
        if (conferencia.resultado === 'conferido') {
          const detalhesEtapa = [
            'Malote conferido e liberado com 100% de conformidade.',
            conferencia.observacao ? `Observação: ${conferencia.observacao}` : '',
          ]
            .filter(Boolean)
            .join(' ')

          etapas.push({
            titulo: `Conferido pelo gestor: ${formatarMoeda(conferencia.valor_contado)}`,
            detalhes: detalhesEtapa,
            status: 'concluida',
            variante: 'sucesso',
          })
        } else {
          const detalhesEtapa = [
            'Malote conferido com divergência e liberado pelo gestor.',
            conferencia.observacao ? `Observação: ${conferencia.observacao}` : '',
          ]
            .filter(Boolean)
            .join(' ')

          etapas.push({
            titulo: `Conferido com diferença de ${formatarMoeda(conferencia.diferenca)}`,
            detalhes: detalhesEtapa,
            status: 'concluida',
            variante: 'perigo',
          })
        }
      } else {
        etapas.push({
          titulo: `Aberto e liberado pelo gestor ${nomeResponsavel || 'Marcelo'}`,
          detalhes: 'Malote liberado e lacre rompido',
          status: 'concluida',
        })
      }
    } else if (situacao === 'com_gestor') {
      etapas.push({
        titulo: `Entregue ao gestor ${nomeResponsavel || 'Marcelo'}`,
        detalhes: 'Em posse do gestor para conferência final',
        status: 'atual',
      })
    } else if (situacao !== 'cancelado' && situacao !== 'divergencia') {
      etapas.push({
        titulo: 'Entrega final ao Gestor',
        detalhes: 'Conferência e abertura dos volumes',
        status: 'futura',
      })
    }
  }

  // Ajustar o status "atual": o último evento que não for "futura" e que corresponda ao estado atual
  let encontrouAtual = etapas.some((e) => e.status === 'atual')
  if (!encontrouAtual && etapas.length > 0) {
    // A última etapa concluída passa a ser a etapa atual
    for (let i = etapas.length - 1; i >= 0; i--) {
      if (etapas[i].status === 'concluida') {
        etapas[i].status = 'atual'
        break
      }
    }
  }

  return etapas
}

function extrairObservacaoHistorico(detalhes?: string): string {
  if (!detalhes) return ''
  const match = detalhes.match(/Obs:\s*(.+)$/i)
  return match ? match[1].trim() : ''
}

function cnBadge(situacao?: string): string {
  if (situacao === 'divergencia' || situacao === 'cancelado' || situacao === 'extraviado') {
    return 'bg-red-100 text-red-700 hover:bg-red-100'
  }
  if (situacao === 'conferido_com_diferenca') {
    return 'bg-amber-100 text-amber-700 hover:bg-amber-100'
  }
  if (situacao === 'conferido') {
    return 'bg-emerald-100 text-emerald-700 hover:bg-emerald-100'
  }
  if (situacao === 'com_gestor' || situacao === 'aberto_pelo_gestor') {
    return 'bg-purple-100 text-purple-700 hover:bg-purple-100'
  }
  if (situacao === 'no_cofre' || situacao === 'com_financeiro') {
    return 'bg-indigo-100 text-indigo-700 hover:bg-indigo-100'
  }
  if (situacao === 'com_motorista') {
    return 'bg-blue-100 text-blue-700 hover:bg-blue-100'
  }
  return 'bg-emerald-100 text-emerald-700 hover:bg-emerald-100'
}
