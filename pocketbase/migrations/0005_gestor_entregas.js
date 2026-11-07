migrate(
  (app) => {
    // ============================================================
    // PARTE A — Renomear papel "dono" → "gestor"
    // ============================================================
    const users = app.findCollectionByNameOrId('_pb_users_auth_')

    // 1. Adiciona "gestor" ao select role (se ainda não existir)
    const roleField = users.fields.getByName('role')
    if (roleField && !roleField.values.includes('gestor')) {
      roleField.values.push('gestor')
      app.save(users)
    }

    // 2. Migra registros existentes de dono para gestor
    const donos = app.findRecordsByFilter('users', 'role = "dono"', '', 0, 0)
    for (const registro of donos) {
      registro.set('role', 'gestor')
      app.save(registro)
    }

    // 3. Remove "dono" das opções do select e salva de novo
    const usersAtual = app.findCollectionByNameOrId('_pb_users_auth_')
    const roleAtual = usersAtual.fields.getByName('role')
    if (roleAtual) {
      roleAtual.values = roleAtual.values.filter((v) => v !== 'dono')
      app.save(usersAtual)
    }

    // 4. Regras de API: dono → gestor em todas as coleções
    const substitui = (texto) =>
      String(texto || '').replaceAll('@request.auth.role = "dono"', '@request.auth.role = "gestor"')
    const nomesColecoes = ['users', 'lojas', 'malotes', 'fechamentos', 'volumes', 'lacres_usados']
    for (const nome of nomesColecoes) {
      let colecao
      try {
        colecao = app.findCollectionByNameOrId(nome)
      } catch (_) {
        continue
      }
      let alterou = false
      for (const regra of ['listRule', 'viewRule', 'createRule', 'updateRule', 'deleteRule']) {
        const novo = substitui(colecao[regra])
        if (novo !== colecao[regra]) {
          colecao[regra] = novo
          alterou = true
        }
      }
      if (alterou) app.save(colecao)
    }

    // ============================================================
    // PARTE B — Entregas de volumes com confirmação dupla
    // ============================================================
    const usersId = '_pb_users_auth_'
    const volumesId = app.findCollectionByNameOrId('volumes').id

    // Novas situações de volume (além de na_loja e cancelado)
    const colecaoVolumes = app.findCollectionByNameOrId('volumes')
    const situacaoField = colecaoVolumes.fields.getByName('situacao')
    if (situacaoField) {
      const novosValores = ['com_motorista', 'no_cofre', 'com_gestor', 'em_entrega', 'divergencia']
      for (const valor of novosValores) {
        if (!situacaoField.values.includes(valor)) {
          situacaoField.values.push(valor)
        }
      }
      // Divergência guarda o motivo (texto livre + opção escolhida)
      if (!colecaoVolumes.fields.getByName('divergencia_motivo')) {
        colecaoVolumes.fields.add(new TextField({ name: 'divergencia_motivo', max: 500 }))
      }
      if (!colecaoVolumes.fields.getByName('divergencia_opcao')) {
        colecaoVolumes.fields.add(
          new SelectField({
            name: 'divergencia_opcao',
            maxSelect: 1,
            values: ['nao_veio', 'lacre_violado', 'lacre_diferente', 'danificado', 'outro'],
          }),
        )
      }
      app.save(colecaoVolumes)
    }

    // 5. Coleção entregas — criação só por rota protegida (createRule null)
    const entregas = new Collection({
      name: 'entregas',
      type: 'base',
      listRule: '@request.auth.id != ""',
      viewRule: '@request.auth.id != ""',
      createRule: null, // criação somente por rota protegida no hook
      updateRule: null, // mudança de situação somente por rota protegida
      deleteRule: null, // nada é apagado
      fields: [
        { name: 'numero', type: 'number', required: true },
        {
          name: 'situacao',
          type: 'select',
          required: true,
          values: ['aguardando', 'confirmada', 'cancelada'],
          maxSelect: 1,
        },
        {
          name: 'entregou_por',
          type: 'relation',
          required: true,
          collectionId: usersId,
          maxSelect: 1,
        },
        {
          name: 'recebeu_por',
          type: 'relation',
          required: true,
          collectionId: usersId,
          maxSelect: 1,
        },
        { name: 'enviado_em', type: 'date', required: true },
        { name: 'confirmado_em', type: 'date' },
        {
          name: 'papel_destino',
          type: 'select',
          required: true,
          values: ['motorista', 'financeiro', 'gestor'],
          maxSelect: 1,
        },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE UNIQUE INDEX idx_entregas_numero ON entregas (numero)',
        'CREATE INDEX idx_entregas_recebeu ON entregas (recebeu_por, situacao)',
        'CREATE INDEX idx_entregas_entregou ON entregas (entregou_por)',
      ],
    })
    app.save(entregas)

    // 6. Coleção entrega_volumes — relação N:N com resultado
    const entregaVolumes = new Collection({
      name: 'entrega_volumes',
      type: 'base',
      listRule: '@request.auth.id != ""',
      viewRule: '@request.auth.id != ""',
      createRule: null, // escrita somente por rota protegida
      updateRule: null, // escrita somente por rota protegida
      deleteRule: null, // nada é apagado
      fields: [
        {
          name: 'entrega',
          type: 'relation',
          required: true,
          collectionId: app.findCollectionByNameOrId('entregas').id,
          maxSelect: 1,
        },
        {
          name: 'volume',
          type: 'relation',
          required: true,
          collectionId: volumesId,
          maxSelect: 1,
        },
        {
          name: 'resultado',
          type: 'select',
          required: true,
          values: ['recebido', 'recusado'],
          maxSelect: 1,
        },
        {
          name: 'motivo_recusa_opcao',
          type: 'select',
          maxSelect: 1,
          values: ['nao_veio', 'lacre_violado', 'lacre_diferente', 'danificado', 'outro'],
        },
        { name: 'motivo_recusa_texto', type: 'text', max: 500 },
        { name: 'lacre_digitado', type: 'text', max: 20 },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE INDEX idx_entrega_volumes_entrega ON entrega_volumes (entrega)',
        'CREATE INDEX idx_entrega_volumes_volume ON entrega_volumes (volume)',
        'CREATE UNIQUE INDEX idx_entrega_volumes_unica ON entrega_volumes (entrega, volume)',
      ],
    })
    app.save(entregaVolumes)

    // 7. Coleção lacre_tentativas — auditoria; escrita só por hook; sem update/delete
    const lacreTentativas = new Collection({
      name: 'lacre_tentativas',
      type: 'base',
      listRule: '@request.auth.id != ""',
      viewRule: '@request.auth.id != ""',
      createRule: null, // escrita somente por hook
      updateRule: null,
      deleteRule: null,
      fields: [
        {
          name: 'volume',
          type: 'relation',
          required: true,
          collectionId: volumesId,
          maxSelect: 1,
        },
        {
          name: 'entrega',
          type: 'relation',
          required: false,
          collectionId: app.findCollectionByNameOrId('entregas').id,
          maxSelect: 1,
        },
        {
          name: 'tentado_por',
          type: 'relation',
          required: true,
          collectionId: usersId,
          maxSelect: 1,
        },
        { name: 'lacre_digitado', type: 'text', required: true, max: 20 },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: ['CREATE INDEX idx_lacre_tentativas_volume ON lacre_tentativas (volume)'],
    })
    app.save(lacreTentativas)
  },
  (app) => {
    // Down: desfaz na ordem inversa
    try {
      app.delete(app.findCollectionByNameOrId('lacre_tentativas'))
    } catch (_) {}
    try {
      app.delete(app.findCollectionByNameOrId('entrega_volumes'))
    } catch (_) {}
    try {
      app.delete(app.findCollectionByNameOrId('entregas'))
    } catch (_) {}

    try {
      const colecaoVolumes = app.findCollectionByNameOrId('volumes')
      colecaoVolumes.fields.removeByName('divergencia_opcao')
      colecaoVolumes.fields.removeByName('divergencia_motivo')
      const situacaoField = colecaoVolumes.fields.getByName('situacao')
      if (situacaoField) {
        situacaoField.values = situacaoField.values.filter(
          (v) =>
            !['com_motorista', 'no_cofre', 'com_gestor', 'em_entrega', 'divergencia'].includes(v),
        )
      }
      app.save(colecaoVolumes)
    } catch (_) {}

    try {
      const users = app.findCollectionByNameOrId('_pb_users_auth_')
      const gestores = app.findRecordsByFilter('users', 'role = "gestor"', '', 0, 0)
      for (const registro of gestores) {
        registro.set('role', 'dono')
        app.save(registro)
      }
      const colecao = app.findCollectionByNameOrId('_pb_users_auth_')
      const campoRole = colecao.fields.getByName('role')
      if (campoRole && !campoRole.values.includes('dono')) {
        campoRole.values.push('dono')
        colecao.save(campoRole)
        app.save(colecao)
      }
      // Regras de volta para "dono"
      const reverter = (texto) =>
        String(texto || '').replaceAll(
          '@request.auth.role = "gestor"',
          '@request.auth.role = "dono"',
        )
      for (const nome of ['users', 'lojas', 'malotes', 'fechamentos', 'volumes', 'lacres_usados']) {
        try {
          const colecao2 = app.findCollectionByNameOrId(nome)
          let alterou = false
          for (const regra of ['listRule', 'viewRule', 'createRule', 'updateRule', 'deleteRule']) {
            const novo = reverter(colecao2[regra])
            if (novo !== colecao2[regra]) {
              colecao2[regra] = novo
              alterou = true
            }
          }
          if (alterou) app.save(colecao2)
        } catch (_) {}
      }
    } catch (_) {}
  },
)
