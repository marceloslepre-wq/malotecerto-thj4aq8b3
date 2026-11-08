/// <reference path="../pb_data/types.d.ts" />

migrate(
  (app) => {
    // 1. Adicionar valor 'aberto_pelo_gestor' ao select situacao da coleção volumes
    const volumes = app.findCollectionByNameOrId('volumes')
    const situacaoField = volumes.fields.getByName('situacao')
    if (situacaoField) {
      situacaoField.values = [
        'na_loja',
        'cancelado',
        'com_motorista',
        'no_cofre',
        'com_gestor',
        'em_entrega',
        'divergencia',
        'com_financeiro',
        'aberto_pelo_gestor',
      ]
      situacaoField.maxSelect = 1
    }
    app.save(volumes)

    // 2. Criar coleção historico permanente e imutável
    // Regras: list/view para usuários autenticados, createRule/updateRule/deleteRule null (somente hooks)
    const malotesCol = app.findCollectionByNameOrId('malotes')
    const historico = new Collection({
      name: 'historico',
      type: 'base',
      listRule: '@request.auth.id != ""',
      viewRule: '@request.auth.id != ""',
      createRule: null,
      updateRule: null,
      deleteRule: null,
      fields: [
        {
          name: 'usuario',
          type: 'relation',
          required: false,
          collectionId: '_pb_users_auth_',
          maxSelect: 1,
        },
        {
          name: 'acao',
          type: 'text',
          required: true,
        },
        {
          name: 'volumes_ids',
          type: 'text',
        },
        {
          name: 'malote',
          type: 'relation',
          required: false,
          collectionId: malotesCol.id,
          maxSelect: 1,
        },
        {
          name: 'lacre',
          type: 'text',
        },
        {
          name: 'entrega_numero',
          type: 'number',
        },
        {
          name: 'detalhes',
          type: 'text',
        },
        {
          name: 'created',
          type: 'autodate',
          onCreate: true,
          onUpdate: false,
        },
        {
          name: 'updated',
          type: 'autodate',
          onCreate: true,
          onUpdate: true,
        },
      ],
      indexes: [
        'CREATE INDEX idx_historico_acao ON historico (acao)',
        'CREATE INDEX idx_historico_usuario ON historico (usuario)',
      ],
    })
    app.save(historico)
  },
  (app) => {
    try {
      const historico = app.findCollectionByNameOrId('historico')
      app.delete(historico)
    } catch (_) {}
  },
)
