/**
 * 0043: anexa a logomarca oficial (asset enviada pelo usuário) à empresa-mãe
 * "Controle de Envelopes LTDA", para que a logo já apareça no app sem ele
 * precisar subir de novo em Configurações. As outras empresas seguem sem logo
 * (o app cai no fallback de texto). Idempotente: pula se já houver logo.
 */
const ID_EMPRESA_MAE = 'v8dzdhw7smiou73'

migrate(
  (app) => {
    const caminhoLogo = 'migrations/assets/logomarca-malote-certo.png'

    let registro = null
    try {
      registro = app.findRecordById('empresa', ID_EMPRESA_MAE)
    } catch (_) {
      // empresa-mãe inexistente neste ambiente: nada a semear
    }
    if (!registro) return
    if (registro.get('logomarca')) return // já anexada — idempotente

    registro.set('logomarca', $filesystem.fileFromPath(caminhoLogo))
    app.save(registro)
  },
  (app) => {
    try {
      const registro = app.findRecordById('empresa', ID_EMPRESA_MAE)
      if (registro.get('logomarca')) {
        registro.set('logomarca', null)
        app.save(registro)
      }
    } catch (_) {
      // nada a desfazer
    }
  },
)
