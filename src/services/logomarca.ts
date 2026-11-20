/**
 * Logomarca do programa, por empresa (multi-tenant):
 * - campo file `logomarca` na coleção `empresa` (migração 0042), anexada pelo
 *   Gestor em Configurações;
 * - a URL pública é montada com pb.files.getURL (mesmo padrão das fotos);
 * - PDFs (comprovante/relatórios) convertem a URL em dataURL para embutir;
 * - fallback: o asset local enviado pelo usuário (logo padrão MaloteCerto).
 */
import pb from '@/lib/pocketbase/client'
import logoPadrao from '@/assets/loga-marca-malote-certo-854e4.png'
import { buscarEmpresaPorId } from '@/services/empresas'

export interface DadosLogomarca {
  /** URL pública do arquivo anexado (ou null quando a empresa não tem logo). */
  urlLogomarca: string | null
  idEmpresa: string
  nomeArquivo: string | null
}

/** Busca a logomarca anexada na empresa (null = sem logo, usar fallback). */
export async function buscarLogomarca(idEmpresa: string): Promise<DadosLogomarca> {
  if (!idEmpresa) {
    return { urlLogomarca: null, idEmpresa, nomeArquivo: null }
  }
  try {
    const empresa = await buscarEmpresaPorId(idEmpresa)
    return logomarcaDaEmpresa(empresa)
  } catch {
    return { urlLogomarca: null, idEmpresa, nomeArquivo: null }
  }
}

/** Extrai a URL da logomarca de um registro de empresa já carregado. */
export function logomarcaDaEmpresa(
  empresa: {
    id: string
    logomarca?: string | null
  } | null,
): DadosLogomarca {
  if (!empresa?.logomarca) {
    return { urlLogomarca: null, idEmpresa: empresa?.id || '', nomeArquivo: null }
  }
  return {
    urlLogomarca: pb.files.getURL(
      { id: empresa.id, collectionId: 'pbc_696526266' },
      empresa.logomarca,
    ),
    idEmpresa: empresa.id,
    nomeArquivo: empresa.logomarca,
  }
}

/** URL pública do arquivo na coleção empresa. */
export function urlArquivoEmpresa(idEmpresa: string, nomeArquivo: string): string {
  return pb.files.getURL({ id: idEmpresa, collectionId: 'pbc_696526266' }, nomeArquivo)
}

export { logoPadrao }

/**
 * Converte a logomarca em dataURL (para embutir no PDF via jsPDF addImage).
 * Aceita PNG/JPG; SVG é convertido desenhando em canvas 2x.
 */
export async function logomarcaParaPdf(url: string): Promise<string | null> {
  try {
    const resposta = await fetch(url, { credentials: 'include' })
    if (!resposta.ok) return null
    const blob = await resposta.blob()
    if (blob.type === 'image/svg+xml') {
      return await svgParaPngDataUrl(url)
    }
    return await new Promise<string | null>((resolve) => {
      const leitor = new FileReader()
      leitor.onload = () => resolve(typeof leitor.result === 'string' ? leitor.result : null)
      leitor.onerror = () => resolve(null)
      leitor.readAsDataURL(blob)
    })
  } catch {
    return null
  }
}

/** Desenha o SVG num canvas e devolve dataURL PNG. */
function svgParaPngDataUrl(url: string): Promise<string | null> {
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => {
      const escala = 2
      const canvas = document.createElement('canvas')
      canvas.width = img.width * escala || 512
      canvas.height = img.height * escala || 512
      const ctx = canvas.getContext('2d')
      if (!ctx) {
        resolve(null)
        return
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
      resolve(canvas.toDataURL('image/png'))
    }
    img.onerror = () => resolve(null)
    img.src = url
  })
}
