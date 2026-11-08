/**
 * Redimensiona uma imagem para no máximo maxDimensao px no lado maior,
 * exportando em JPEG com a qualidade especificada (ex: 0.8 = 80%).
 * Se o arquivo for menor que maxDimensao e já for JPEG, ou em caso de falha no canvas,
 * retorna o arquivo original.
 */
export async function redimensionarFotoVolume(
  arquivo: File,
  maxDimensao = 1600,
  qualidade = 0.8,
): Promise<File> {
  // Se não estiver em ambiente com Image/Canvas (SSR/testes sem DOM), retorna arquivo
  if (typeof window === 'undefined' || typeof Image === 'undefined') {
    return arquivo
  }

  return new Promise((resolve) => {
    const url = URL.createObjectURL(arquivo)
    const img = new Image()

    img.onload = () => {
      URL.revokeObjectURL(url)
      let largura = img.width
      let altura = img.height

      // Se já for menor ou igual à dimensão máxima e for jpeg
      if (largura <= maxDimensao && altura <= maxDimensao && arquivo.type === 'image/jpeg') {
        resolve(arquivo)
        return
      }

      if (largura > altura) {
        if (largura > maxDimensao) {
          altura = Math.round((altura * maxDimensao) / largura)
          largura = maxDimensao
        }
      } else {
        if (altura > maxDimensao) {
          largura = Math.round((largura * maxDimensao) / altura)
          altura = maxDimensao
        }
      }

      const canvas = document.createElement('canvas')
      canvas.width = largura
      canvas.height = altura
      const ctx = canvas.getContext('2d')
      if (!ctx) {
        resolve(arquivo)
        return
      }

      ctx.drawImage(img, 0, 0, largura, altura)
      canvas.toBlob(
        (blob) => {
          if (!blob) {
            resolve(arquivo)
            return
          }
          const nomeFinal = arquivo.name.replace(/\.[^.]+$/, '') + '.jpg'
          const arquivoRedimensionado = new File([blob], nomeFinal, {
            type: 'image/jpeg',
            lastModified: Date.now(),
          })
          resolve(arquivoRedimensionado)
        },
        'image/jpeg',
        qualidade,
      )
    }

    img.onerror = () => {
      URL.revokeObjectURL(url)
      resolve(arquivo)
    }

    img.src = url
  })
}
