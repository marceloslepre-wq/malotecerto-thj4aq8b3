migrate(
  (app) => {
    // 1. Atualizar campo foto na coleção volumes:
    // obrigatório, 1 arquivo, só imagens (jpg, png, webp, heic/heif), max 10MB (10 * 1024 * 1024 = 10485760 bytes)
    const volumes = app.findCollectionByNameOrId('volumes')
    const fotoField = volumes.fields.getByName('foto')
    if (fotoField) {
      fotoField.required = true
      fotoField.maxSelect = 1
      fotoField.maxSize = 10485760
      fotoField.mimeTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']
    }
    app.save(volumes)

    // 2. Limpar fechamentos vazios sem volumes associados deixados por tentativas anteriores
    app
      .db()
      .newQuery(`
      DELETE FROM fechamentos
      WHERE id NOT IN (SELECT DISTINCT fechamento FROM volumes WHERE fechamento IS NOT NULL AND fechamento != '')
    `)
      .execute()
  },
  (app) => {
    // Reverter tamanho da foto para 5MB se necessário
    try {
      const volumes = app.findCollectionByNameOrId('volumes')
      const fotoField = volumes.fields.getByName('foto')
      if (fotoField) {
        fotoField.maxSize = 5242880
      }
      app.save(volumes)
    } catch (_) {}
  },
)
