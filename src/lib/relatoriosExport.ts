import { jsPDF } from 'jspdf'
import type * as XLSXTypes from 'xlsx'
import { logomarcaParaPdf } from '@/services/logomarca'

/**
 * Exportações dos relatórios do Gestor:
 * - Excel (.xlsx) no cliente via SheetJS (xlsx)
 * - PDF no cliente via jsPDF, seguindo o padrão visual de comprovantePdf.ts
 *   (faixa azul, título "Controle de Envelopes").
 */

const AZUL: [number, number, number] = [23, 58, 95]
const AMBAR: [number, number, number] = [252, 211, 77]
const CINZA: [number, number, number] = [91, 102, 117]
const VERMELHO: [number, number, number] = [185, 28, 28]
const TEXTO: [number, number, number] = [28, 36, 48]

const MARGEM = 14
const LARGURA_UTIL = 210 - MARGEM * 2

function baixar(blob: Blob, nomeArquivo: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = nomeArquivo
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}

// ---------------------------------------------------------------------------
// Excel
// ---------------------------------------------------------------------------

/**
 * Gera e baixa a planilha .xlsx (import dinâmico: o xlsx só entra no bundle
 * quando o usuário exporta).
 */
export async function exportarXlsx(
  nomeArquivo: string,
  titulo: string,
  colunas: string[],
  linhas: (string | number)[][],
): Promise<void> {
  const XLSX = (await import('xlsx')) as typeof XLSXTypes
  const wb = XLSX.utils.book_new()

  const aoa: (string | number)[][] = [[titulo], colunas, ...linhas]
  const ws = XLSX.utils.aoa_to_sheet(aoa)

  // Larguras de coluna proporcionais ao maior texto
  ws['!cols'] = colunas.map((c, i) => ({
    wch: Math.max(12, ...[c, ...linhas.map((l) => String(l[i] ?? ''))].map((s) => s.length + 2)),
  }))

  XLSX.utils.book_append_sheet(wb, ws, 'Relatório')
  const saida = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer
  baixar(
    new Blob([saida], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    }),
    nomeArquivo,
  )
}

// ---------------------------------------------------------------------------
// PDF (tabela simples desenhada com jsPDF)
// ---------------------------------------------------------------------------

interface ColunaPdf {
  titulo: string
  largura: number
  alinharDireita?: boolean
}

/**
 * Gera e baixa o PDF de um relatório em tabela, com cabeçalho "Controle de
 * Envelopes" e rodapé de páginas.
 */
export async function exportarRelatorioPdf(opcoes: {
  nomeArquivo: string
  titulo: string
  textoFiltro: string
  colunas: string[]
  larguras: number[]
  alinharDireita?: boolean[]
  linhas: (string | number)[][]
  /** Índices de linha com fundo destacado (ex.: a linha TOTAL). */
  indicesLinhaDestaque?: number[]
  /** URL da logomarca anexada (Configurações); presente = usa no cabeçalho. */
  urlLogomarca?: string | null
}): Promise<void> {
  const { nomeArquivo, titulo, textoFiltro, colunas, larguras, alinharDireita, linhas } = opcoes
  const destaques = new Set(opcoes.indicesLinhaDestaque || [])

  const doc = new jsPDF({ unit: 'mm', format: 'a4' })

  // --- Cabeçalho fixo (padrão comprovantePdf.ts, com logomarca quando anexada)
  const dataUrlLogo = opcoes.urlLogomarca ? await logomarcaParaPdf(opcoes.urlLogomarca) : null
  doc.setFillColor(AZUL[0], AZUL[1], AZUL[2])
  doc.rect(0, 0, 210, 26, 'F')
  doc.setTextColor(255, 255, 255)
  if (dataUrlLogo) {
    const formato = dataUrlLogo.startsWith('data:image/jpeg') ? 'JPEG' : 'PNG'
    doc.addImage(dataUrlLogo, formato, MARGEM, 3, 0, 20, undefined, 'FAST')
  } else {
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(15)
    doc.text('Controle de Envelopes', MARGEM, 12)
  }
  doc.setFontSize(10)
  doc.setFont('helvetica', 'normal')
  doc.setTextColor(AMBAR[0], AMBAR[1], AMBAR[2])
  doc.text(titulo, MARGEM, 19)
  doc.setFontSize(8)
  doc.setTextColor(255, 255, 255)
  doc.text(`Gerado em ${new Date().toLocaleString('pt-BR')}`, 210 - MARGEM, 12, { align: 'right' })

  let y = 34
  if (textoFiltro) {
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8.5)
    doc.setTextColor(CINZA[0], CINZA[1], CINZA[2])
    doc.text(`Filtro: ${textoFiltro}`, MARGEM, y, { maxWidth: LARGURA_UTIL })
    y += 6
  }
  y += 1

  const colunasPdf: ColunaPdf[] = colunas.map((tituloColuna, i) => ({
    titulo: tituloColuna,
    largura: larguras[i],
    alinharDireita: alinharDireita?.[i] ?? false,
  }))

  const desenharCabecalhoTabela = () => {
    doc.setFillColor(AZUL[0], AZUL[1], AZUL[2])
    doc.rect(MARGEM, y, LARGURA_UTIL, 8, 'F')
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(8.5)
    doc.setTextColor(255, 255, 255)
    let x = MARGEM + 2
    for (const c of colunasPdf) {
      doc.text(c.titulo, c.alinharDireita ? x + c.largura - 4 : x, y + 5.4, {
        align: c.alinharDireita ? 'right' : 'left',
      })
      x += c.largura
    }
    y += 8
  }

  desenharCabecalhoTabela()

  linhas.forEach((linha, indice) => {
    const destaque = destaques.has(indice)
    const alturaLinha = 6.5

    if (y + alturaLinha > 282) {
      doc.addPage()
      y = 16
      desenharCabecalhoTabela()
    }

    if (destaque) {
      doc.setFillColor(244, 242, 237)
      doc.rect(MARGEM, y, LARGURA_UTIL, alturaLinha, 'F')
    }

    doc.setFont('helvetica', destaque ? 'bold' : 'normal')
    doc.setFontSize(8.5)
    const cor = destaque ? VERMELHO : TEXTO
    doc.setTextColor(cor[0], cor[1], cor[2])

    let x = MARGEM + 2
    linha.forEach((celula, i) => {
      const c = colunasPdf[i]
      const texto = String(celula ?? '')
      const maxCaracteres = Math.floor(c.largura / 1.6)
      const truncado =
        texto.length > maxCaracteres ? `${texto.slice(0, maxCaracteres - 1)}…` : texto
      doc.text(truncado, c.alinharDireita ? x + c.largura - 4 : x, y + 4.4, {
        align: c.alinharDireita ? 'right' : 'left',
      })
      x += c.largura
    })

    doc.setDrawColor(226, 232, 240)
    doc.line(MARGEM, y + alturaLinha, 210 - MARGEM, y + alturaLinha)
    y += alturaLinha
  })

  // --- Rodapé com paginação
  const totalPaginas = doc.getNumberOfPages()
  for (let p = 1; p <= totalPaginas; p++) {
    doc.setPage(p)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8)
    doc.setTextColor(CINZA[0], CINZA[1], CINZA[2])
    doc.text(
      `Relatório gerado pelo app Controle de Envelopes — página ${p} de ${totalPaginas}`,
      105,
      290,
      { align: 'center' },
    )
  }

  baixar(doc.output('blob'), nomeArquivo)
}

/** Nome de arquivo com período, ex.: movimento-2026-11-01_a_2026-11-30 */
export function nomeArquivoRelatorio(base: string, de: string, ate: string): string {
  if (de && ate) return `${base}-${de}_a_${ate}`
  if (de) return `${base}-a_partir_de_${de}`
  if (ate) return `${base}-ate_${ate}`
  return `${base}-todos_os_periodos`
}
