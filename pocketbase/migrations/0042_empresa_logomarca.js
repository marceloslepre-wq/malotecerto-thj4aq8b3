/**
 * 0042: campo de logomarca do programa (file, single) na coleção `empresa`.
 *
 * A logo é por empresa (multi-tenant): cada cliente anexa a sua em
 * Configurações, e o app mostra no menu lateral, na barra do celular, no
 * login e nos PDFs (comprovante de entrega e relatórios). Quando vazia,
 * o app mantém o texto/ícone atual como fallback.
 */
migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('empresa')

    if (!col.fields.getByName('logomarca')) {
      col.fields.add(
        new FileField({
          name: 'logomarca',
          maxSelect: 1,
          maxSize: 2097152, // 2 MB
          mimeTypes: ['image/png', 'image/jpeg', 'image/svg+xml', 'image/webp'],
          thumbs: ['100x100', '300x150'],
        }),
      )
    }

    app.save(col)
  },
  (app) => {
    const col = app.findCollectionByNameOrId('empresa')

    if (col.fields.getByName('logomarca')) {
      col.fields.removeByName('logomarca')
    }

    app.save(col)
  },
)
