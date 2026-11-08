/// <reference path="../pb_data/types.d.ts" />

migrate(
  (app) => {
    // 1. Garantir que Gestor e autenticados tenham acesso de list e view ao histórico,
    // e que create/update/delete sejam estritamente bloqueados para qualquer cliente API (somente hooks/migrations).
    const historico = app.findCollectionByNameOrId('historico')
    historico.listRule = '@request.auth.id != ""'
    historico.viewRule = '@request.auth.id != ""'
    historico.createRule = null
    historico.updateRule = null
    historico.deleteRule = null
    app.save(historico)

    // 2. Garantir regras de acesso para entregas e volumes
    const volumes = app.findCollectionByNameOrId('volumes')
    volumes.listRule =
      '@request.auth.role = "gestor" || responsavel_atual = @request.auth.id || criado_por = @request.auth.id || @collection.entrega_volumes.entrega.recebeu_por ?= @request.auth.id'
    volumes.viewRule =
      '@request.auth.role = "gestor" || responsavel_atual = @request.auth.id || criado_por = @request.auth.id || @collection.entrega_volumes.entrega.recebeu_por ?= @request.auth.id'
    app.save(volumes)

    const entregas = app.findCollectionByNameOrId('entregas')
    entregas.listRule =
      '@request.auth.role = "gestor" || entregou_por = @request.auth.id || recebeu_por = @request.auth.id'
    entregas.viewRule =
      '@request.auth.role = "gestor" || entregou_por = @request.auth.id || recebeu_por = @request.auth.id'
    app.save(entregas)

    // 3. Backfill das etapas históricas do Envelope ENV-BC-123456 e Malote M-01 caso não constem ainda
    // Localizar usuários e registros
    let larissa
    try {
      larissa = app.findFirstRecordByData('users', 'username', 'larissa')
    } catch (_) {
      try {
        larissa = app.findFirstRecordByData('users', 'email', 'larissa@email.com')
      } catch (_) {}
    }

    let gilvan
    try {
      gilvan = app.findFirstRecordByData('users', 'username', 'gilvan')
    } catch (_) {
      try {
        gilvan = app.findFirstRecordByData('users', 'email', 'gilvan@email.com')
      } catch (_) {}
    }

    let beatriz
    try {
      beatriz = app.findFirstRecordByData('users', 'username', 'beatriz')
    } catch (_) {
      try {
        beatriz = app.findFirstRecordByData('users', 'email', 'beatriz@email.com')
      } catch (_) {}
    }

    let marcelo
    try {
      marcelo = app.findFirstRecordByData('users', 'username', 'marceloslepre')
    } catch (_) {
      try {
        marcelo = app.findFirstRecordByData('users', 'email', 'marceloslepre@gmail.com')
      } catch (_) {}
    }

    let volEnvelope
    let volMalote
    try {
      volEnvelope = app.findFirstRecordByData('volumes', 'numero_envelope', 'ENV-BC-123456')
    } catch (_) {}
    try {
      volMalote = app.findFirstRecordByData('volumes', 'lacre', 'LC-987654')
    } catch (_) {}

    let maloteM01
    try {
      maloteM01 = app.findFirstRecordByData('malotes', 'codigo', 'M-01')
    } catch (_) {}

    const ambosIds = []
    if (volEnvelope) ambosIds.push(volEnvelope.id)
    if (volMalote) ambosIds.push(volMalote.id)
    const ambosStr = ambosIds.join(',')

    // Se já existirem registros para esses volumes, evitamos duplicar
    const registrosExistentes = app.findRecordsByFilter(
      'historico',
      'volumes_ids ~ "ytLBwRkYB7xOVPb" || volumes_ids ~ "E9kvJKo4e3Zbzrv"',
      '',
      10,
      0,
    )

    if (registrosExistentes.length === 0 && ambosIds.length > 0 && larissa && gilvan) {
      // 1. Cadastro dos volumes pela Larissa
      if (volEnvelope) {
        const h1 = new Record(historico)
        h1.set('usuario', larissa.id)
        h1.set('acao', 'cadastro_volume')
        h1.set('volumes_ids', volEnvelope.id)
        h1.set(
          'detalhes',
          'Volume envelope cadastrado nº ENV-BC-123456 na loja Vila Velha por Larissa, valor R$ 350,00',
        )
        app.save(h1)
      }

      if (volMalote && maloteM01) {
        const h2 = new Record(historico)
        h2.set('usuario', larissa.id)
        h2.set('acao', 'cadastro_volume')
        h2.set('volumes_ids', volMalote.id)
        h2.set('malote', maloteM01.id)
        h2.set('lacre', 'LC-987654')
        h2.set(
          'detalhes',
          'Volume malote M-01 cadastrado com lacre LC-987654 na loja Vila Velha por Larissa, valor R$ 1.250,00',
        )
        app.save(h2)
      }

      // 2. Envio da Entrega 1 por Larissa
      const h3 = new Record(historico)
      h3.set('usuario', larissa.id)
      h3.set('acao', 'envio_entrega')
      h3.set('entrega_numero', 1)
      h3.set('volumes_ids', ambosStr)
      if (maloteM01) h3.set('malote', maloteM01.id)
      h3.set('lacre', 'LC-987654')
      h3.set('detalhes', 'Entrega nº 1 enviada para Gilvan (motorista) com 2 volume(s)')
      app.save(h3)

      // 3. Confirmação da Entrega 1 por Gilvan
      const h4 = new Record(historico)
      h4.set('usuario', gilvan.id)
      h4.set('acao', 'confirmacao_entrega')
      h4.set('entrega_numero', 1)
      h4.set('volumes_ids', ambosStr)
      if (maloteM01) h4.set('malote', maloteM01.id)
      h4.set('lacre', 'LC-987654')
      h4.set(
        'detalhes',
        'Retirado pelo motorista Gilvan na loja Vila Velha. Entrega nº 1 confirmada com PIN.',
      )
      app.save(h4)

      // 4. Envio da Entrega 2 por Gilvan para Beatriz
      if (beatriz) {
        const h5 = new Record(historico)
        h5.set('usuario', gilvan.id)
        h5.set('acao', 'envio_entrega')
        h5.set('entrega_numero', 2)
        h5.set('volumes_ids', ambosStr)
        if (maloteM01) h5.set('malote', maloteM01.id)
        h5.set('lacre', 'LC-987654')
        h5.set('detalhes', 'Entrega nº 2 enviada para Beatriz (financeiro) com 2 volume(s)')
        app.save(h5)

        // 5. Confirmação da Entrega 2 por Beatriz (recebido no cofre do galpão)
        const h6 = new Record(historico)
        h6.set('usuario', beatriz.id)
        h6.set('acao', 'confirmacao_entrega')
        h6.set('entrega_numero', 2)
        h6.set('volumes_ids', ambosStr)
        if (maloteM01) h6.set('malote', maloteM01.id)
        h6.set('lacre', 'LC-987654')
        h6.set(
          'detalhes',
          'Recebido no galpão por Beatriz (financeiro). Entrega nº 2 confirmada com PIN.',
        )
        app.save(h6)
      }

      // 6. Envio e Confirmação da Entrega 3 para Gestor Marcelo
      if (beatriz && marcelo) {
        const h7 = new Record(historico)
        h7.set('usuario', beatriz.id)
        h7.set('acao', 'envio_entrega')
        h7.set('entrega_numero', 3)
        h7.set('volumes_ids', ambosStr)
        if (maloteM01) h7.set('malote', maloteM01.id)
        h7.set('lacre', 'LC-987654')
        h7.set('detalhes', 'Entrega nº 3 enviada para Marcelo Lepre (gestor) com 2 volume(s)')
        app.save(h7)

        const h8 = new Record(historico)
        h8.set('usuario', marcelo.id)
        h8.set('acao', 'confirmacao_entrega')
        h8.set('entrega_numero', 3)
        h8.set('volumes_ids', ambosStr)
        if (maloteM01) h8.set('malote', maloteM01.id)
        h8.set('lacre', 'LC-987654')
        h8.set('detalhes', 'Entregue ao gestor Marcelo Lepre. Entrega nº 3 confirmada com PIN.')
        app.save(h8)
      }
    }
  },
  (app) => {
    // down migration
  },
)
