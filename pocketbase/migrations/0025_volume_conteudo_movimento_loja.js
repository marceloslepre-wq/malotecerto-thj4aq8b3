/// <reference path="../pb_data/types.d.ts" />

migrate(
  (app) => {
    // Coleção separada para o conteúdo do volume (valor, documentos, observação, movimento).
    // Leitura só para o Gestor e para a Caixa que cadastrou o volume.
    // Motorista e Financeiro não têm acesso a esta coleção pela API.
    const volumes = app.findCollectionByNameOrId('volumes')
    const conteudo = new Collection({
      name: 'volume_conteudo',
      type: 'base',
      listRule: '@request.auth.role = "gestor" || volume.criado_por = @request.auth.id',
      viewRule: '@request.auth.role = "gestor" || volume.criado_por = @request.auth.id',
      createRule: null, // escrita somente por hooks
      updateRule: null,
      deleteRule: null,
      fields: [
        {
          name: 'volume',
          type: 'relation',
          required: true,
          collectionId: volumes.id,
          maxSelect: 1,
        },
        { name: 'data_movimento', type: 'date' },
        { name: 'valor', type: 'number', min: 0 },
        // Documentos que vão dentro: [{ tipo, quantidade, descricao }]
        { name: 'documentos', type: 'json', maxSize: 20000 },
        { name: 'observacao', type: 'text' },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: ['CREATE INDEX idx_volume_conteudo_volume ON volume_conteudo (volume)'],
    })
    app.save(conteudo)
  },
  (app) => {
    try {
      const conteudo = app.findCollectionByNameOrId('volume_conteudo')
      app.delete(conteudo)
    } catch (_) {}
  },
)
