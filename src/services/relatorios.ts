import pb from '@/lib/pocketbase/client'
import type { Fechamento, Malote, Volume, UserRecord } from '@/types/database'
import type { VolumeConteudo } from '@/services/volumeConteudo'
import { buscarNomesUsuarios } from '@/services/nomesUsuarios'

/**
 * Dados dos relatórios do Gestor (tela Relatórios, acesso exclusivo do Gestor).
 *
 * Privacidade: esta tela é só do Gestor, que tem acesso total a volume_conteudo
 * pelas regras da coleção — os valores são lidos diretamente, sem a camada de
 * restrição usada nas telas compartilhadas com Motorista/Financeiro.
 */

// ---------------------------------------------------------------------------
// Relatório 1 — Movimento por período
// ---------------------------------------------------------------------------

export interface FiltrosRelatorio {
  /** yyyy-mm-dd ou '' */
  dataInicio: string
  dataFim: string
  /** id da loja ou '' (todas) */
  lojaId: string
}

export interface LinhaMovimentoDia {
  dia: string // yyyy-mm-dd
  quantidade: number
  valorDeclarado: number
  valorConferido: number
  diferenca: number
}

export interface RelatorioMovimento {
  dias: LinhaMovimentoDia[]
  total: {
    quantidade: number
    valorDeclarado: number
    valorConferido: number
    diferenca: number
  }
}

interface VolumeComConteudo extends Volume {
  conteudo?: VolumeConteudo | null
  expand?: {
    fechamento?: Fechamento
    malote?: Malote
    responsavel_atual?: UserRecord
    responsavel_anterior?: UserRecord
    criado_por?: UserRecord
    cancelado_por?: UserRecord
  }
}

function diaDaDataMovimento(dataMovimento?: string): string {
  if (!dataMovimento) return ''
  return dataMovimento.slice(0, 10)
}

function dentroDoPeriodo(dia: string, filtros: FiltrosRelatorio): boolean {
  if (filtros.dataInicio && dia && dia < filtros.dataInicio) return false
  if (filtros.dataFim && dia && dia > filtros.dataFim) return false
  return true
}

/**
 * Movimento por período: agrupa volume_conteudo por dia do movimento, com
 * quantidade de volumes, valor declarado (conteúdo), valor conferido (confe-
 * rência final) e diferença (contado − declarado). Filtro opcional de loja
 * (loja de origem do fechamento) e de período.
 */
export async function obterMovimentoPorPeriodo(
  filtros: FiltrosRelatorio,
): Promise<RelatorioMovimento> {
  // 1. Conteúdos (base do relatório)
  const conteudos = await pb.collection('volume_conteudo').getFullList<VolumeConteudo>({
    sort: 'data_movimento',
  })

  // 2. Volumes correspondentes (com a loja de origem via fechamento)
  const volumes = await pb.collection('volumes').getFullList<VolumeComConteudo>({
    expand: 'fechamento,fechamento.loja,malote',
    sort: 'created',
  })

  const mapaVolumes = new Map<string, VolumeComConteudo>(volumes.map((v) => [v.id, v]))

  // 3. Conferências finais (valor contado e diferença apurada)
  const conferencias = await pb.collection('volume_conferencias').getFullList<{
    id: string
    volume: string
    valor_contado: number
    diferenca: number
    created: string
  }>({})
  type RegistroConferencia = (typeof conferencias)[number]
  const mapaConferencias = new Map<string, RegistroConferencia>(
    conferencias.map((c) => [c.volume, c]),
  )

  // 4. Agrupamento por dia
  const porDia = new Map<string, LinhaMovimentoDia>()

  for (const conteudo of conteudos) {
    const volume = mapaVolumes.get(conteudo.volume)
    if (!volume) continue

    const lojaOrigem = volume.expand?.fechamento?.loja || ''
    if (filtros.lojaId && lojaOrigem !== filtros.lojaId) continue

    const dia = diaDaDataMovimento(conteudo.data_movimento)
    if (!dentroDoPeriodo(dia, filtros)) continue

    const linha = porDia.get(dia) || {
      dia,
      quantidade: 0,
      valorDeclarado: 0,
      valorConferido: 0,
      diferenca: 0,
    }

    const declarado = Number(conteudo.valor) || 0
    const conferencia = mapaConferencias.get(volume.id)
    const conferido = conferencia ? Number(conferencia.valor_contado) || 0 : 0
    const diferenca = conferencia ? Number(conferencia.diferenca) || 0 : 0

    linha.quantidade += 1
    linha.valorDeclarado += declarado
    linha.valorConferido += conferido
    linha.diferenca += diferenca
    porDia.set(dia, linha)
  }

  const dias = Array.from(porDia.values()).sort((a, b) => a.dia.localeCompare(b.dia))

  const total = dias.reduce(
    (acc, d) => ({
      quantidade: acc.quantidade + d.quantidade,
      valorDeclarado: acc.valorDeclarado + d.valorDeclarado,
      valorConferido: acc.valorConferido + d.valorConferido,
      diferenca: acc.diferenca + d.diferenca,
    }),
    { quantidade: 0, valorDeclarado: 0, valorConferido: 0, diferenca: 0 },
  )

  return { dias, total }
}

// ---------------------------------------------------------------------------
// Relatório 2 — Diferenças e extravios
// ---------------------------------------------------------------------------

export interface LinhaDiferencaExtravio {
  volumeId: string
  identificacao: string
  data: string // data do movimento (ou created, como fallback)
  lojaNome: string
  situacao: 'conferido_com_diferenca' | 'extraviado'
  responsavelNome: string
  valorDeclarado: number
  valorContadoOuPerda: number
  observacoes: string
}

/**
 * Lista os volumes em "Conferido com diferença" ou "Extraviado", com data,
 * loja, responsável atual/último, valor declarado, valor contado (diferença)
 * ou perda (extravio) e observações (da conferência ou da resolução).
 */
export async function obterDiferencasExtravios(
  filtros: FiltrosRelatorio,
): Promise<LinhaDiferencaExtravio[]> {
  const partes: string[] = ['(situacao = "conferido_com_diferenca" || situacao = "extraviado")']
  if (filtros.dataInicio) partes.push(`updated >= "${filtros.dataInicio} 00:00:00.000Z"`)
  if (filtros.dataFim) partes.push(`updated <= "${filtros.dataFim} 23:59:59.999Z"`)
  if (filtros.lojaId) partes.push(`fechamento.loja = "${filtros.lojaId}"`)

  const volumes = await pb.collection('volumes').getFullList<VolumeComConteudo>({
    filter: partes.join(' && '),
    sort: '-updated',
    expand: 'fechamento,fechamento.loja,malote,responsavel_atual,responsavel_anterior',
  })

  if (volumes.length === 0) return []

  const ids = volumes.map((v) => v.id)

  const [conteudosMapa, conferenciasMapa] = await Promise.all([
    pb
      .collection('volume_conteudo')
      .getFullList<VolumeConteudo>({ filter: ids.map((id) => `volume = "${id}"`).join(' || ') })
      .then((lista) => {
        const mapa: Record<string, VolumeConteudo> = {}
        for (const c of lista) mapa[c.volume] = c
        return mapa
      })
      .catch(() => ({}) as Record<string, VolumeConteudo>),
    pb
      .collection('volume_conferencias')
      .getFullList<{ volume: string; observacao: string; diferenca: number }>({
        filter: ids.map((id) => `volume = "${id}"`).join(' || '),
        sort: '-created',
      })
      .then((lista) => {
        const mapa: Record<string, { observacao: string; diferenca: number }> = {}
        for (const c of lista) {
          if (!mapa[c.volume]) mapa[c.volume] = c
        }
        return mapa
      })
      .catch(() => ({}) as Record<string, { observacao: string; diferenca: number }>),
  ])

  const resultado: LinhaDiferencaExtravio[] = []

  for (const volume of volumes) {
    const conteudo = conteudosMapa[volume.id]
    const conferencia = conferenciasMapa[volume.id]

    const identificacao = Identificar.volume(volume)
    const lojaNome = volume.expand?.fechamento?.expand?.loja?.nome || '—'

    // "Com quem estava": responsável atual (ou o último que teve o volume).
    // O expand cobre o nome; para ids sem expand (ex.: usuário desativado),
    // cai no endpoint de nomes já usado nas demais telas.
    let responsavelNome =
      volume.expand?.responsavel_atual?.name || volume.expand?.responsavel_anterior?.name || ''
    if (!responsavelNome) {
      const idsResponsaveis = [volume.responsavel_atual, volume.responsavel_anterior].filter(
        (id): id is string => Boolean(id),
      )
      const nomes = await buscarNomesUsuarios(idsResponsaveis)
      responsavelNome = idsResponsaveis.map((id) => nomes[id]).find((nome) => Boolean(nome)) || '—'
    }

    const dataMovimento =
      diaDaDataMovimento(conteudo?.data_movimento) || volume.created.slice(0, 10)

    const extraviado = volume.situacao === 'extraviado'
    const valorDeclarado = Number(conteudo?.valor ?? volume.valor) || 0
    const valorContadoOuPerda = extraviado
      ? Number(volume.valor_perda) || 0
      : Number(conferencia?.diferenca ?? 0) || 0

    const partesObs: string[] = []
    if (extraviado) {
      if (volume.divergencia_motivo) partesObs.push(volume.divergencia_motivo)
      if (volume.observacao) partesObs.push(volume.observacao)
      if (volume.cancelado_motivo) partesObs.push(volume.cancelado_motivo)
    } else {
      if (conferencia?.observacao) partesObs.push(conferencia.observacao)
      if (conteudo?.observacao) partesObs.push(conteudo.observacao)
      if (volume.observacao) partesObs.push(volume.observacao)
    }

    resultado.push({
      volumeId: volume.id,
      identificacao,
      data: dataMovimento,
      lojaNome,
      situacao: volume.situacao as 'conferido_com_diferenca' | 'extraviado',
      responsavelNome,
      valorDeclarado,
      valorContadoOuPerda,
      observacoes: partesObs.join(' — ') || '',
    })
  }

  return resultado
}

/** Identificação textual do volume (mesmo formato de IdentificacaoVolume). */
const Identificar = {
  volume(volume: VolumeComConteudo): string {
    if (volume.tipo === 'envelope_banco') {
      return `Envelope ${volume.numero_envelope || '—'}`
    }
    const codigo = volume.expand?.malote?.codigo || '—'
    return volume.lacre ? `Malote ${codigo} · Lacre ${volume.lacre}` : `Malote ${codigo}`
  },
}

// ---------------------------------------------------------------------------
// Helpers de formatação de tempo
// ---------------------------------------------------------------------------

/**
 * Formata duração em minutos para formato amigável, ex.: "1d 4h", "6h 20m", "45m" ou "< 1m".
 */
export function formatarDuracaoMinutos(minutos: number): string {
  if (minutos <= 0 || isNaN(minutos)) return '—'
  const mTotal = Math.round(minutos)
  if (mTotal < 1) return '< 1m'
  if (mTotal < 60) return `${mTotal}m`

  const dias = Math.floor(mTotal / (24 * 60))
  const horasRestantes = Math.floor((mTotal % (24 * 60)) / 60)
  const minutosRestantes = mTotal % 60

  if (dias > 0) {
    return horasRestantes > 0 ? `${dias}d ${horasRestantes}h` : `${dias}d`
  }

  return minutosRestantes > 0 ? `${horasRestantes}h ${minutosRestantes}m` : `${horasRestantes}h`
}

// ---------------------------------------------------------------------------
// Relatório 3 — Tempo de cada etapa
// ---------------------------------------------------------------------------

export interface EtapaTempoEstatistica {
  chave: 'na_loja' | 'com_motorista' | 'no_cofre' | 'ate_conferencia'
  nome: string
  descricao: string
  tempoMedioMinutos: number
  tempoMedioFormatado: string
  volumesConcluidos: number
  volumesEmAndamento: number
}

export interface RelatorioTempoEtapas {
  etapas: EtapaTempoEstatistica[]
  totalVolumesAnalisados: number
}

interface RegistroHistoricoBruto {
  id: string
  created: string
  usuario: string
  acao: string
  volumes_ids: string
  malote?: string
  lacre?: string
  entrega_numero?: number
  detalhes?: string
}

interface RegistroEntregaVolumeBruto {
  id: string
  entrega: string
  volume: string
  resultado: 'recebido' | 'recusado'
  motivo_recusa_opcao?: string
  motivo_recusa_texto?: string
  created: string
  updated: string
  expand?: {
    entrega?: {
      id: string
      numero: number
      situacao: string
      entregou_por: string
      recebeu_por: string
      papel_destino: string
      enviado_em: string
      confirmado_em: string
      created: string
    }
  }
}

/**
 * Calcula o tempo médio que os volumes ficam em cada etapa do caminho:
 * 1. Na loja (da criação do volume até a primeira saída da loja, ex: envio ou confirmação com motorista)
 * 2. Com o motorista (da coleta pelo motorista até a entrega/confirmação para o galpão/financeiro)
 * 3. No cofre do galpão (chegada no galpão/financeiro até sair para o gestor ou abertura/conferência)
 * 4. Até a conferência (da criação do volume até a conferência final aprovada/com diferença)
 *
 * Utiliza o histórico permanente imutável da coleção `historico`, cruzando com
 * as entregas e volumes filtrados por período e loja de origem.
 */
export async function obterTempoDeCadaEtapa(
  filtros: FiltrosRelatorio,
): Promise<RelatorioTempoEtapas> {
  // 1. Busca volumes da loja/período
  const partesVol: string[] = ['situacao != "cancelado"']
  if (filtros.lojaId) partesVol.push(`fechamento.loja = "${filtros.lojaId}"`)
  if (filtros.dataInicio) partesVol.push(`created >= "${filtros.dataInicio} 00:00:00.000Z"`)
  if (filtros.dataFim) partesVol.push(`created <= "${filtros.dataFim} 23:59:59.999Z"`)

  const volumes = await pb.collection('volumes').getFullList<VolumeComConteudo>({
    filter: partesVol.join(' && '),
    expand: 'fechamento,fechamento.loja',
    sort: 'created',
  })

  if (volumes.length === 0) {
    return {
      etapas: [
        {
          chave: 'na_loja',
          nome: 'Na loja',
          descricao: 'Da criação do volume até a primeira saída da loja',
          tempoMedioMinutos: 0,
          tempoMedioFormatado: '—',
          volumesConcluidos: 0,
          volumesEmAndamento: 0,
        },
        {
          chave: 'com_motorista',
          nome: 'Com o motorista',
          descricao: 'Da coleta pelo motorista até a entrega no galpão',
          tempoMedioMinutos: 0,
          tempoMedioFormatado: '—',
          volumesConcluidos: 0,
          volumesEmAndamento: 0,
        },
        {
          chave: 'no_cofre',
          nome: 'No cofre do galpão',
          descricao: 'Da chegada no galpão até a saída para o gestor',
          tempoMedioMinutos: 0,
          tempoMedioFormatado: '—',
          volumesConcluidos: 0,
          volumesEmAndamento: 0,
        },
        {
          chave: 'ate_conferencia',
          nome: 'Até a conferência',
          descricao: 'Da criação até a conferência final pelo gestor',
          tempoMedioMinutos: 0,
          tempoMedioFormatado: '—',
          volumesConcluidos: 0,
          volumesEmAndamento: 0,
        },
      ],
      totalVolumesAnalisados: 0,
    }
  }

  const idsVolumes = new Set(volumes.map((v) => v.id))

  // 2. Busca histórico relevante (ações que marcam mudanças de custódia e conferências)
  const filtroAcoes =
    'acao = "cadastro_volume" || acao = "envio_entrega" || acao = "confirmacao_entrega" || acao = "conferido" || acao = "conferido_com_diferenca" || acao = "liberacao_malote"'
  const historicoTodos = await pb.collection('historico').getFullList<RegistroHistoricoBruto>({
    filter: filtroAcoes,
    sort: 'created',
  })

  // Indexa histórico por volume
  const histPorVolume = new Map<string, RegistroHistoricoBruto[]>()
  for (const h of historicoTodos) {
    if (!h.volumes_ids) continue
    const vids = h.volumes_ids.split(',').map((s) => s.trim())
    for (const vid of vids) {
      if (idsVolumes.has(vid)) {
        const arr = histPorVolume.get(vid) || []
        arr.push(h)
        histPorVolume.set(vid, arr)
      }
    }
  }

  // 3. Busca entregas confirmadas de cada volume para determinar papéis de destino com precisão
  const entregaVolumes = await pb
    .collection('entrega_volumes')
    .getFullList<RegistroEntregaVolumeBruto>({
      filter: 'resultado = "recebido"',
      expand: 'entrega',
      sort: 'created',
    })

  const entregasPorVolume = new Map<string, RegistroEntregaVolumeBruto[]>()
  for (const ev of entregaVolumes) {
    if (idsVolumes.has(ev.volume)) {
      const arr = entregasPorVolume.get(ev.volume) || []
      arr.push(ev)
      entregasPorVolume.set(ev.volume, arr)
    }
  }

  // 4. Acumuladores de tempos por etapa (em minutos)
  const temposNaLoja: number[] = []
  let emAndamentoNaLoja = 0

  const temposComMotorista: number[] = []
  let emAndamentoComMotorista = 0

  const temposNoCofre: number[] = []
  let emAndamentoNoCofre = 0

  const temposAteConferencia: number[] = []
  let emAndamentoAteConferencia = 0

  for (const vol of volumes) {
    const eventos = histPorVolume.get(vol.id) || []
    const evs = entregasPorVolume.get(vol.id) || []

    const tCriacao = new Date(vol.created).getTime()

    // Ordena entregas do volume pelo enviado_em / created da entrega
    const evsOrdenadas = [...evs].sort((a, b) => {
      const tA = new Date(a.expand?.entrega?.confirmado_em || a.created).getTime()
      const tB = new Date(b.expand?.entrega?.confirmado_em || b.created).getTime()
      return tA - tB
    })

    // Entregas por papel de destino
    const entregaParaMotorista = evsOrdenadas.find(
      (e) => e.expand?.entrega?.papel_destino === 'motorista',
    )
    const entregaParaFinanceiro = evsOrdenadas.find(
      (e) => e.expand?.entrega?.papel_destino === 'financeiro',
    )
    const entregaParaGestor = evsOrdenadas.find(
      (e) => e.expand?.entrega?.papel_destino === 'gestor',
    )

    // Etapa 1: Na loja (criação até saída da loja)
    // Saída da loja é marcada pelo envio para motorista ou confirmação com motorista
    let tSaidaLoja: number | null = null
    if (entregaParaMotorista?.expand?.entrega?.confirmado_em) {
      tSaidaLoja = new Date(entregaParaMotorista.expand.entrega.confirmado_em).getTime()
    } else if (entregaParaMotorista?.expand?.entrega?.enviado_em) {
      tSaidaLoja = new Date(entregaParaMotorista.expand.entrega.enviado_em).getTime()
    } else {
      // Procura no histórico primeiro envio_entrega
      const envioHist = eventos.find((e) => e.acao === 'envio_entrega')
      if (envioHist) {
        tSaidaLoja = new Date(envioHist.created).getTime()
      }
    }

    if (tSaidaLoja && tSaidaLoja >= tCriacao) {
      const min = (tSaidaLoja - tCriacao) / (1000 * 60)
      temposNaLoja.push(min)
    } else {
      if (vol.situacao === 'na_loja') {
        emAndamentoNaLoja++
      }
    }

    // Etapa 2: Com motorista (da coleta pelo motorista até entrega/confirmação para financeiro)
    let tColetaMotorista: number | null = null
    if (entregaParaMotorista?.expand?.entrega?.confirmado_em) {
      tColetaMotorista = new Date(entregaParaMotorista.expand.entrega.confirmado_em).getTime()
    }
    let tEntregaFinanceiro: number | null = null
    if (entregaParaFinanceiro?.expand?.entrega?.confirmado_em) {
      tEntregaFinanceiro = new Date(entregaParaFinanceiro.expand.entrega.confirmado_em).getTime()
    }

    if (tColetaMotorista && tEntregaFinanceiro && tEntregaFinanceiro >= tColetaMotorista) {
      const min = (tEntregaFinanceiro - tColetaMotorista) / (1000 * 60)
      temposComMotorista.push(min)
    } else if (tColetaMotorista && !tEntregaFinanceiro) {
      if (vol.situacao === 'com_motorista' || vol.situacao === 'em_entrega') {
        emAndamentoComMotorista++
      }
    }

    // Etapa 3: No cofre do galpão (chegada no financeiro até envio/confirmação para gestor)
    let tSaidaCofre: number | null = null
    if (entregaParaGestor?.expand?.entrega?.confirmado_em) {
      tSaidaCofre = new Date(entregaParaGestor.expand.entrega.confirmado_em).getTime()
    } else if (entregaParaGestor?.expand?.entrega?.enviado_em) {
      tSaidaCofre = new Date(entregaParaGestor.expand.entrega.enviado_em).getTime()
    }

    if (tEntregaFinanceiro && tSaidaCofre && tSaidaCofre >= tEntregaFinanceiro) {
      const min = (tSaidaCofre - tEntregaFinanceiro) / (1000 * 60)
      temposNoCofre.push(min)
    } else if (tEntregaFinanceiro && !tSaidaCofre) {
      if (vol.situacao === 'no_cofre' || vol.situacao === 'com_financeiro') {
        emAndamentoNoCofre++
      }
    }

    // Etapa 4: Até a conferência final (criação até conferência)
    let tConferencia: number | null = null
    const evConf = eventos.find(
      (e) => e.acao === 'conferido' || e.acao === 'conferido_com_diferenca',
    )
    if (evConf) {
      tConferencia = new Date(evConf.created).getTime()
    } else if (vol.situacao === 'conferido' || vol.situacao === 'conferido_com_diferenca') {
      tConferencia = new Date(vol.updated).getTime()
    }

    if (tConferencia && tConferencia >= tCriacao) {
      const min = (tConferencia - tCriacao) / (1000 * 60)
      temposAteConferencia.push(min)
    } else {
      if (vol.situacao !== 'conferido' && vol.situacao !== 'conferido_com_diferenca') {
        emAndamentoAteConferencia++
      }
    }
  }

  function media(lista: number[]): number {
    if (lista.length === 0) return 0
    const soma = lista.reduce((a, b) => a + b, 0)
    return Math.round(soma / lista.length)
  }

  const mediaNaLoja = media(temposNaLoja)
  const mediaComMotorista = media(temposComMotorista)
  const mediaNoCofre = media(temposNoCofre)
  const mediaAteConferencia = media(temposAteConferencia)

  return {
    etapas: [
      {
        chave: 'na_loja',
        nome: 'Na loja',
        descricao: 'Da criação do volume até a primeira saída da loja',
        tempoMedioMinutos: mediaNaLoja,
        tempoMedioFormatado: formatarDuracaoMinutos(mediaNaLoja),
        volumesConcluidos: temposNaLoja.length,
        volumesEmAndamento: emAndamentoNaLoja,
      },
      {
        chave: 'com_motorista',
        nome: 'Com o motorista',
        descricao: 'Da coleta pelo motorista até a entrega no galpão',
        tempoMedioMinutos: mediaComMotorista,
        tempoMedioFormatado: formatarDuracaoMinutos(mediaComMotorista),
        volumesConcluidos: temposComMotorista.length,
        volumesEmAndamento: emAndamentoComMotorista,
      },
      {
        chave: 'no_cofre',
        nome: 'No cofre do galpão',
        descricao: 'Da chegada no galpão até a saída para o gestor',
        tempoMedioMinutos: mediaNoCofre,
        tempoMedioFormatado: formatarDuracaoMinutos(mediaNoCofre),
        volumesConcluidos: temposNoCofre.length,
        volumesEmAndamento: emAndamentoNoCofre,
      },
      {
        chave: 'ate_conferencia',
        nome: 'Até a conferência',
        descricao: 'Da criação até a conferência final pelo gestor',
        tempoMedioMinutos: mediaAteConferencia,
        tempoMedioFormatado: formatarDuracaoMinutos(mediaAteConferencia),
        volumesConcluidos: temposAteConferencia.length,
        volumesEmAndamento: emAndamentoAteConferencia,
      },
    ],
    totalVolumesAnalisados: volumes.length,
  }
}

// ---------------------------------------------------------------------------
// Relatório 4 — Por pessoa (Entregou, Recebeu, Recusou)
// ---------------------------------------------------------------------------

export interface LinhaPorPessoa {
  usuarioId: string
  nome: string
  papel: string
  volumesEntregues: number
  volumesRecebidos: number
  volumesRecusados: number
  totalMovimentacoes: number
  motivosRecusa?: string[]
}

export interface RelatorioPorPessoa {
  pessoas: LinhaPorPessoa[]
  total: {
    volumesEntregues: number
    volumesRecebidos: number
    volumesRecusados: number
    totalMovimentacoes: number
  }
}

/**
 * Relatório Por pessoa: lista cada usuário com quantos volumes ele
 * ENTREGOU (remetente em entregas confirmadas), RECEBEU (destinatário em entregas confirmadas)
 * e RECUSOU (recusou recebimento com motivo), cruzando entregas, entrega_volumes
 * e o histórico imutável para o período e loja filtrados.
 */
export async function obterVolumesPorPessoa(
  filtros: FiltrosRelatorio,
): Promise<RelatorioPorPessoa> {
  // 1. Volumes da loja e período (se houver filtro de loja/período)
  const partesVol: string[] = []
  if (filtros.lojaId) partesVol.push(`fechamento.loja = "${filtros.lojaId}"`)
  if (filtros.dataInicio) partesVol.push(`created >= "${filtros.dataInicio} 00:00:00.000Z"`)
  if (filtros.dataFim) partesVol.push(`created <= "${filtros.dataFim} 23:59:59.999Z"`)

  const volumesFiltrados = await pb.collection('volumes').getFullList<VolumeComConteudo>({
    filter: partesVol.length > 0 ? partesVol.join(' && ') : undefined,
    fields: 'id',
  })
  const idsVolumesValidos = new Set(volumesFiltrados.map((v) => v.id))

  // Se filtrou loja/período e não encontrou volumes, retorna vazio
  if (partesVol.length > 0 && idsVolumesValidos.size === 0) {
    return {
      pessoas: [],
      total: {
        volumesEntregues: 0,
        volumesRecebidos: 0,
        volumesRecusados: 0,
        totalMovimentacoes: 0,
      },
    }
  }

  // 2. Busca todos os usuários ativos e conhecidos
  const usuarios = await pb.collection('users').getFullList<UserRecord>({
    sort: 'name',
  })
  const mapaUsuarios = new Map<string, UserRecord>(usuarios.map((u) => [u.id, u]))

  // 3. Busca entregas confirmadas
  const partesEntrega: string[] = ['situacao = "confirmada"']
  if (filtros.dataInicio)
    partesEntrega.push(`confirmado_em >= "${filtros.dataInicio} 00:00:00.000Z"`)
  if (filtros.dataFim) partesEntrega.push(`confirmado_em <= "${filtros.dataFim} 23:59:59.999Z"`)

  const entregas = await pb.collection('entregas').getFullList<{
    id: string
    numero: number
    entregou_por: string
    recebeu_por: string
    confirmado_em: string
  }>({
    filter: partesEntrega.join(' && '),
    sort: 'created',
  })

  const mapaEntregas = new Map<string, (typeof entregas)[number]>(entregas.map((e) => [e.id, e]))

  // 4. Busca entrega_volumes para contabilizar recebidos e recusados por volume
  const itensEntrega = await pb.collection('entrega_volumes').getFullList<{
    id: string
    entrega: string
    volume: string
    resultado: 'recebido' | 'recusado'
    motivo_recusa_opcao?: string
    motivo_recusa_texto?: string
    created: string
  }>({})

  // Contadores por usuário
  const contadores = new Map<
    string,
    {
      entregou: number
      recebeu: number
      recusou: number
      motivosRecusa: Set<string>
    }
  >()

  function obterContador(userId: string) {
    let c = contadores.get(userId)
    if (!c) {
      c = { entregou: 0, recebeu: 0, recusou: 0, motivosRecusa: new Set<string>() }
      contadores.set(userId, c)
    }
    return c
  }

  for (const item of itensEntrega) {
    // Filtro por volume da loja/período
    if (idsVolumesValidos.size > 0 && !idsVolumesValidos.has(item.volume)) {
      continue
    }

    const entrega = mapaEntregas.get(item.entrega)
    if (!entrega) continue // Só considera entregas confirmadas do período

    const remetenteId = entrega.entregou_por
    const destinatarioId = entrega.recebeu_por

    if (item.resultado === 'recebido') {
      if (remetenteId) obterContador(remetenteId).entregou += 1
      if (destinatarioId) obterContador(destinatarioId).recebeu += 1
    } else if (item.resultado === 'recusado') {
      if (destinatarioId) {
        const c = obterContador(destinatarioId)
        c.recusou += 1
        const motivo = item.motivo_recusa_opcao || item.motivo_recusa_texto || ''
        if (motivo) c.motivosRecusa.add(motivo)
      }
    }
  }

  // 5. Cruzar também com histórico permanente para garantir eventos de recusa e confirmação
  const historicoAcoes = await pb.collection('historico').getFullList<RegistroHistoricoBruto>({
    filter: 'acao = "recusa_volume"',
    sort: 'created',
  })

  for (const h of historicoAcoes) {
    if (!h.usuario) continue
    if (filtros.dataInicio && h.created < `${filtros.dataInicio} 00:00:00.000Z`) continue
    if (filtros.dataFim && h.created > `${filtros.dataFim} 23:59:59.999Z`) continue

    // Verifica se os volumes estão dentro do filtro de loja se houver
    if (idsVolumesValidos.size > 0 && h.volumes_ids) {
      const vids = h.volumes_ids.split(',').map((s) => s.trim())
      const algumValido = vids.some((vid) => idsVolumesValidos.has(vid))
      if (!algumValido) continue
    }

    // Se já foi contado pelo entrega_volumes da mesma entrega/volume, evitamos duplicar
    // (O entrega_volumes é a fonte primária; se contadores.recusou for 0 para o usuário e houver recusa no histórico, soma)
    const c = obterContador(h.usuario)
    if (c.recusou === 0) {
      c.recusou += 1
      if (h.detalhes) c.motivosRecusa.add(h.detalhes)
    }
  }

  // 6. Monta a lista final com todos os usuários que tiveram alguma movimentação
  // ou todos os usuários cadastrados
  const pessoas: LinhaPorPessoa[] = []

  for (const [userId, dados] of contadores.entries()) {
    const user = mapaUsuarios.get(userId)
    const totalMovimentacoes = dados.entregou + dados.recebeu + dados.recusou
    if (totalMovimentacoes === 0) continue

    pessoas.push({
      usuarioId: userId,
      nome: user?.name || user?.username || 'Usuário',
      papel: user?.role || '—',
      volumesEntregues: dados.entregou,
      volumesRecebidos: dados.recebeu,
      volumesRecusados: dados.recusou,
      totalMovimentacoes,
      motivosRecusa: Array.from(dados.motivosRecusa),
    })
  }

  // Ordena por maior movimentação total
  pessoas.sort(
    (a, b) => b.totalMovimentacoes - a.totalMovimentacoes || a.nome.localeCompare(b.nome),
  )

  const total = pessoas.reduce(
    (acc, p) => ({
      volumesEntregues: acc.volumesEntregues + p.volumesEntregues,
      volumesRecebidos: acc.volumesRecebidos + p.volumesRecebidos,
      volumesRecusados: acc.volumesRecusados + p.volumesRecusados,
      totalMovimentacoes: acc.totalMovimentacoes + p.totalMovimentacoes,
    }),
    {
      volumesEntregues: 0,
      volumesRecebidos: 0,
      volumesRecusados: 0,
      totalMovimentacoes: 0,
    },
  )

  return { pessoas, total }
}
