migrate(
  (app) => {
    // 1. Criar coleção lojas
    const lojas = new Collection({
      name: 'lojas',
      type: 'base',
      listRule: '@request.auth.id != ""',
      viewRule: '@request.auth.id != ""',
      createRule: '@request.auth.role = "dono"',
      updateRule: '@request.auth.role = "dono"',
      deleteRule: null, // nada é apagado
      fields: [
        { name: 'nome', type: 'text', required: true },
        { name: 'ativo', type: 'bool' },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE UNIQUE INDEX idx_lojas_nome ON lojas (nome)',
        'CREATE INDEX idx_lojas_ativo ON lojas (ativo)',
      ],
    })
    app.save(lojas)

    const lojasId = app.findCollectionByNameOrId('lojas').id

    // 2. Criar coleção malotes
    const malotes = new Collection({
      name: 'malotes',
      type: 'base',
      listRule: '@request.auth.id != ""',
      viewRule: '@request.auth.id != ""',
      createRule: '@request.auth.role = "dono"',
      updateRule: '@request.auth.role = "dono"',
      deleteRule: null, // nada é apagado
      fields: [
        { name: 'codigo', type: 'text', required: true },
        { name: 'loja', type: 'relation', collectionId: lojasId, required: true, maxSelect: 1 },
        { name: 'descricao', type: 'text' },
        {
          name: 'situacao',
          type: 'select',
          required: true,
          values: ['disponivel', 'em_uso', 'inativo'],
          maxSelect: 1,
        },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE UNIQUE INDEX idx_malotes_codigo ON malotes (codigo)',
        'CREATE INDEX idx_malotes_loja ON malotes (loja)',
        'CREATE INDEX idx_malotes_situacao ON malotes (situacao)',
      ],
    })
    app.save(malotes)

    // 3. Adicionar campo 'loja' na coleção users agora que 'lojas' existe
    const users = app.findCollectionByNameOrId('_pb_users_auth_')
    if (!users.fields.getByName('loja')) {
      users.fields.add(
        new RelationField({
          name: 'loja',
          collectionId: lojasId,
          maxSelect: 1,
        }),
      )
    }
    // Garantir que users não altere a própria loja se não for dono
    users.updateRule =
      '(@request.auth.role = "dono" || id = @request.auth.id) && (@request.auth.role = "dono" || (@request.body.role:changed = false && @request.body.ativo:changed = false && @request.body.loja:changed = false))'
    app.save(users)

    users.addIndex('idx_users_loja', false, 'loja', '')
    app.save(users)
  },
  (app) => {
    const users = app.findCollectionByNameOrId('_pb_users_auth_')
    users.removeIndex('idx_users_loja')
    users.fields.removeByName('loja')
    app.save(users)

    try {
      const malotes = app.findCollectionByNameOrId('malotes')
      app.delete(malotes)
    } catch (_) {}

    try {
      const lojas = app.findCollectionByNameOrId('lojas')
      app.delete(lojas)
    } catch (_) {}
  },
)
