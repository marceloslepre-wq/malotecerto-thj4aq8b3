migrate(
  (app) => {
    // 1. Coleção fechamentos
    const fechamentos = new Collection({
      name: 'fechamentos',
      type: 'base',
      listRule: '@request.auth.id != ""',
      viewRule: '@request.auth.id != ""',
      createRule: '@request.auth.id != ""', // papel validado no hook
      updateRule: null, // fechamento é imutável
      deleteRule: null, // nada é apagado
      fields: [
        { name: 'data_movimento', type: 'date', required: true },
        {
          name: 'loja',
          type: 'relation',
          required: true,
          collectionId: app.findCollectionByNameOrId('lojas').id,
          maxSelect: 1,
        },
        {
          name: 'criado_por',
          type: 'relation',
          required: true,
          collectionId: '_pb_users_auth_',
          maxSelect: 1,
        },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE INDEX idx_fechamentos_loja ON fechamentos (loja)',
        'CREATE INDEX idx_fechamentos_data ON fechamentos (data_movimento)',
        'CREATE INDEX idx_fechamentos_criado_por ON fechamentos (criado_por)',
      ],
    })
    app.save(fechamentos)

    // 3. Coleção volumes (referencia fechamentos e lacres_usados já criados)
    const volumes = new Collection({
      name: 'volumes',
      type: 'base',
      listRule: '@request.auth.id != ""',
      viewRule: '@request.auth.id != ""',
      createRule: '@request.auth.id != ""', // validação de negócio no hook
      updateRule: null, // volume salvo é imutável; cancelamento via rota do hook
      deleteRule: null, // nada é apagado
      fields: [
        {
          name: 'fechamento',
          type: 'relation',
          required: true,
          collectionId: app.findCollectionByNameOrId('fechamentos').id,
          maxSelect: 1,
        },
        {
          name: 'tipo',
          type: 'select',
          required: true,
          values: ['envelope_banco', 'malote_lacre'],
          maxSelect: 1,
        },
        { name: 'numero_envelope', type: 'text' },
        {
          name: 'malote',
          type: 'relation',
          required: false,
          collectionId: app.findCollectionByNameOrId('malotes').id,
          maxSelect: 1,
        },
        { name: 'lacre', type: 'text' },
        { name: 'valor', type: 'number', required: true, min: 0.01 },
        { name: 'documentos', type: 'text' },
        {
          name: 'foto',
          type: 'file',
          required: true,
          maxSelect: 1,
          maxSize: 5242880,
          mimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'],
          thumbs: ['100x100', '300x300'],
        },
        { name: 'observacao', type: 'text' },
        {
          name: 'situacao',
          type: 'select',
          required: true,
          values: ['na_loja', 'cancelado'],
          maxSelect: 1,
        },
        {
          name: 'responsavel_atual',
          type: 'relation',
          required: true,
          collectionId: '_pb_users_auth_',
          maxSelect: 1,
        },
        { name: 'cancelado_motivo', type: 'text' },
        {
          name: 'cancelado_por',
          type: 'relation',
          required: false,
          collectionId: '_pb_users_auth_',
          maxSelect: 1,
        },
        { name: 'cancelado_em', type: 'date' },
        {
          name: 'criado_por',
          type: 'relation',
          required: true,
          collectionId: '_pb_users_auth_',
          maxSelect: 1,
        },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        // Únicos permanentes — valem para sempre, mesmo após cancelamento
        'CREATE UNIQUE INDEX idx_volumes_numero_envelope ON volumes (numero_envelope) WHERE numero_envelope != ""',
        'CREATE UNIQUE INDEX idx_volumes_lacre ON volumes (lacre) WHERE lacre != ""',
        'CREATE INDEX idx_volumes_fechamento ON volumes (fechamento)',
        'CREATE INDEX idx_volumes_malote ON volumes (malote)',
        'CREATE INDEX idx_volumes_responsavel ON volumes (responsavel_atual)',
        'CREATE INDEX idx_volumes_situacao ON volumes (situacao)',
      ],
    })
    app.save(volumes)

    // 2. Coleção lacres_usados (registro permanente; escrita só por hooks)
    const lacresUsados = new Collection({
      name: 'lacres_usados',
      type: 'base',
      listRule: '@request.auth.id != ""',
      viewRule: '@request.auth.id != ""',
      createRule: null, // escrita somente por hooks
      updateRule: null,
      deleteRule: null, // o lacre permanece bloqueado para sempre
      fields: [
        { name: 'lacre', type: 'text', required: true },
        {
          name: 'volume',
          type: 'relation',
          required: true,
          collectionId: app.findCollectionByNameOrId('volumes').id,
          maxSelect: 1,
        },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: ['CREATE UNIQUE INDEX idx_lacres_usados_lacre ON lacres_usados (lacre)'],
    })
    app.save(lacresUsados)
  },
  (app) => {
    try {
      const volumes = app.findCollectionByNameOrId('volumes')
      app.delete(volumes)
    } catch (_) {}
    try {
      const lacres = app.findCollectionByNameOrId('lacres_usados')
      app.delete(lacres)
    } catch (_) {}
    try {
      const fechamentos = app.findCollectionByNameOrId('fechamentos')
      app.delete(fechamentos)
    } catch (_) {}
  },
)
