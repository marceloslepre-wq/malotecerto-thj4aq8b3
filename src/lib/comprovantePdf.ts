import { jsPDF } from 'jspdf'
import { formatarDataHora, formatarMoeda } from '@/lib/formatters'
import { logomarcaParaPdf } from '@/services/logomarca'
import { ROTULOS_OPCAO_RECUSA } from '@/types/entregas'
import { IdentificacaoVolume } from '@/components/IdentificacaoVolume'
import type { Entrega, EntregaVolume } from '@/types/entregas'

export interface DadosComprovantePdf {
  entrega: Entrega
  itens: EntregaVolume[]
  nomeEntregou: string
  nomeRecebeu: string
  /** Nome de quem confirmou o recebimento (com PIN) — default: quem recebeu. */
  nomeConfirmou?: string
  /** Valores reais por volume (id do volume → R$). Vazio = PDF sem valores. */
  valores?: Record<string, number>
  /** Quando true (Caixa/Gestor), o PDF inclui os valores em R$. */
  veConteudo: boolean
  /** URL da logomarca anexada (Configurações); presente = usa no cabeçalho. */
  urlLogomarca?: string | null
}

const AZUL = [23, 58, 95] as const
const CINZA = [91, 102, 117] as const
const VERDE = [4, 120, 87] as const
const VERMELHO = [185, 28, 28] as const

const MARGEM = 14
const LARGURA_UTIL = 210 - MARGEM * 2

/** Motivo da recusa em texto, igual ao mostrado na tela. */
function textoMotivoRecusa(item: EntregaVolume): string {
  if (item.motivo_recusa_opcao === 'outro' && item.motivo_recusa_texto) {
    return item.motivo_recusa_texto
  }
  return ROTULOS_OPCAO_RECUSA[item.motivo_recusa_opcao || 'outro'] ?? 'Outro'
}

function valorDoItem(item: EntregaVolume, valores: Record<string, number>): number {
  const vid = typeof item.volume === 'string' ? item.volume : item.expand?.volume?.id || ''
  const doConteudo = valores[vid]
  if (doConteudo !== undefined) return doConteudo
  return 0
}

/**
 * Gera o PDF do comprovante de entrega no navegador.
 * Regra de privacidade: valores em R$ SÓ quando veConteudo (Caixa/Gestor);
 * para Motorista e Financeiro o PDF sai sem nenhum valor.
 */
export async function gerarPdfComprovante(dados: DadosComprovantePdf): Promise<jsPDF> {
  const { entrega, itens, nomeEntregou, nomeRecebeu, nomeConfirmou, valores, veConteudo } = dados
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const mapaValores = valores || {}

  // Faixa superior com a logomarca (quando anexada) ou o nome da empresa
  const dataUrlLogo = dados.urlLogomarca ? await logomarcaParaPdf(dados.urlLogomarca) : null
  doc.setFillColor(...AZUL)
  doc.rect(0, 0, 210, 26, 'F')
  doc.setTextColor(255, 255, 255)
  if (dataUrlLogo) {
    // PNG/JPG: formato 'PNG'/'JPEG' inferido pelo prefixo do dataURL
    const formato = dataUrlLogo.startsWith('data:image/jpeg') ? 'JPEG' : 'PNG'
    doc.addImage(dataUrlLogo, formato, MARGEM, 3, 0, 20, undefined, 'FAST')
  } else {
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(15)
    doc.text('Controle de Envelopes', MARGEM, 12)
  }
  doc.setFontSize(10)
  doc.setFont('helvetica', 'normal')
  doc.setTextColor(252, 211, 77)
  doc.text('Comprovante de entrega', MARGEM, 19)
  doc.setFontSize(14)
  doc.setFont('helvetica', 'bold')
  doc.setTextColor(255, 255, 255)
  doc.text(`Entrega nº ${entrega.numero}`, 210 - MARGEM, 16, { align: 'right' })

  let y = 38
  const rotulo = (texto: string) => {
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8)
    doc.setTextColor(...CINZA)
    doc.text(texto, MARGEM, y)
  }
  const valorLinha = (texto: string, cor: readonly [number, number, number] = [28, 36, 48]) => {
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(10)
    doc.setTextColor(...cor)
    doc.text(texto, MARGEM, y + 4.5)
  }

  // Dados principais
  rotulo('Situação')
  valorLinha(
    entrega.situacao === 'confirmada'
      ? 'Confirmada'
      : entrega.situacao === 'cancelada'
        ? 'Cancelada'
        : 'Aguardando confirmação',
  )
  rotulo('')
  doc.setFontSize(8)
  doc.setTextColor(...CINZA)
  doc.text('Destino', 110, y)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(10)
  doc.setTextColor(28, 36, 48)
  const destinos: Record<string, string> = {
    caixa: 'Caixa',
    motorista: 'Motorista',
    financeiro: 'Financeiro',
    gestor: 'Gestor',
  }
  doc.text(destinos[entrega.papel_destino] || entrega.papel_destino, 110, y + 4.5)

  y += 13
  rotulo('Enviada em')
  valorLinha(formatarDataHora(entrega.enviado_em))
  rotulo('')
  doc.setFontSize(8)
  doc.setTextColor(...CINZA)
  doc.text('Confirmada em', 110, y)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(10)
  doc.setTextColor(28, 36, 48)
  doc.text(entrega.confirmado_em ? formatarDataHora(entrega.confirmado_em) : '—', 110, y + 4.5)

  y += 13
  rotulo('Entregou')
  valorLinha(nomeEntregou)
  rotulo('')
  doc.setFontSize(8)
  doc.setTextColor(...CINZA)
  doc.text('Recebeu', 110, y)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(10)
  doc.setTextColor(28, 36, 48)
  doc.text(nomeRecebeu, 110, y + 4.5)

  y += 18
  doc.setDrawColor(226, 232, 240)
  doc.line(MARGEM, y, 210 - MARGEM, y)
  y += 7
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(10)
  doc.setTextColor(28, 36, 48)
  doc.text('Volumes desta entrega', MARGEM, y)
  y += 6

  const recebidos = itens.filter((i) => i.resultado === 'recebido')
  const recusados = itens.filter((i) => i.resultado === 'recusado')

  const linhaVolume = (item: EntregaVolume) => {
    const v = item.expand?.volume
    const identificacao = v ? IdentificacaoVolume.resumo(v) : 'Volume'
    const recusado = item.resultado === 'recusado'

    if (y > 275) {
      doc.addPage()
      y = 20
    }

    doc.setFillColor(recusado ? 254 : 248, recusado ? 242 : 250, recusado ? 242 : 252)
    doc.setDrawColor(recusado ? 254 : 226, recusado ? 226 : 232, recusado ? 226 : 240)
    doc.roundedRect(MARGEM, y - 4, LARGURA_UTIL, 14, 2, 2, 'FD')

    doc.setFont('helvetica', 'bold')
    doc.setFontSize(9.5)
    doc.setTextColor(28, 36, 48)
    doc.text(identificacao, MARGEM + 3, y + 1)

    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8.5)
    if (recusado) {
      doc.setTextColor(...VERMELHO)
      doc.text(`Recusado — Motivo: ${textoMotivoRecusa(item)}`, MARGEM + 3, y + 6)
    } else {
      doc.setTextColor(...VERDE)
      doc.text('Recebido', MARGEM + 3, y + 6)
      if (veConteudo) {
        const val = valorDoItem(item, mapaValores)
        if (val > 0) {
          doc.setTextColor(...CINZA)
          doc.text(formatarMoeda(val), 210 - MARGEM - 3, y + 6, { align: 'right' })
        }
      }
    }
    y += 18
  }

  recebidos.forEach(linhaVolume)
  recusados.forEach(linhaVolume)
  if (itens.length === 0) {
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(9)
    doc.setTextColor(...CINZA)
    doc.text('Nenhum volume listado.', MARGEM, y)
    y += 8
  }

  // Total (somente para quem vê conteúdo)
  if (veConteudo) {
    if (y > 270) {
      doc.addPage()
      y = 20
    }
    doc.setDrawColor(226, 232, 240)
    doc.line(MARGEM, y, 210 - MARGEM, y)
    y += 7
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(11)
    doc.setTextColor(28, 36, 48)
    doc.text('Total recebido', MARGEM, y)
    const total = recebidos.reduce((s, i) => s + valorDoItem(i, mapaValores), 0)
    doc.setFontSize(13)
    doc.setTextColor(...VERDE)
    doc.text(formatarMoeda(total), 210 - MARGEM, y, { align: 'right' })
    y += 7
  }

  // Frase de confirmação com PIN
  if (y > 280) {
    doc.addPage()
    y = 20
  }
  y += 4
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(10)
  doc.setTextColor(28, 36, 48)
  const quemConfirmou = nomeConfirmou || nomeRecebeu
  doc.text(
    `Confirmado com PIN por ${quemConfirmou} em ${formatarDataHora(entrega.confirmado_em)}`,
    MARGEM,
    y,
    { maxWidth: LARGURA_UTIL },
  )

  // Rodapé em todas as páginas
  const totalPaginas = doc.getNumberOfPages()
  for (let p = 1; p <= totalPaginas; p++) {
    doc.setPage(p)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8)
    doc.setTextColor(...CINZA)
    doc.text(
      `Comprovante gerado pelo app Controle de Envelopes — página ${p} de ${totalPaginas}`,
      105,
      290,
      { align: 'center' },
    )
  }

  return doc
}

/** Nome de arquivo padrão do comprovante. */
export function nomeArquivoComprovante(entrega: Entrega): string {
  return `comprovante-entrega-${entrega.numero}.pdf`
}
