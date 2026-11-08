/// <reference path="../pb_data/types.d.ts" />

migrate(
  (app) => {
    // 1. Coleção volumes:
    // Gestor pode ver e listar todos os volumes.
    // Demais usuários autenticados continuam vendo os seus (responsável atual, criador, etc.)
    const volumes = app.findCollectionByNameOrId('volumes')
    const regraAnterior = volumes.listRule || ''
    volumes.listRule =
      '@request.auth.role = "gestor" || responsavel_atual = @request.auth.id || criado_por = @request.auth.id || @collection.entrega_volumes.entrega.recebeu_por ?= @request.auth.id'
    volumes.viewRule =
      '@request.auth.role = "gestor" || responsavel_atual = @request.auth.id || criado_por = @request.auth.id || @collection.entrega_volumes.entrega.recebeu_por ?= @request.auth.id'
    app.save(volumes)

    // 2. Coleção fechamentos:
    // Gestor pode ver todos os fechamentos da empresa
    const fechamentos = app.findCollectionByNameOrId('fechamentos')
    fechamentos.listRule =
      '@request.auth.role = "gestor" || criado_por = @request.auth.id || loja = @request.auth.loja'
    fechamentos.viewRule =
      '@request.auth.role = "gestor" || criado_por = @request.auth.id || loja = @request.auth.loja'
    app.save(fechamentos)

    // 3. Coleção entregas:
    // Gestor pode ver todas as entregas da empresa
    const entregas = app.findCollectionByNameOrId('entregas')
    entregas.listRule =
      '@request.auth.role = "gestor" || entregou_por = @request.auth.id || recebeu_por = @request.auth.id'
    entregas.viewRule =
      '@request.auth.role = "gestor" || entregou_por = @request.auth.id || recebeu_por = @request.auth.id'
    app.save(entregas)

    // 4. Coleção entrega_volumes:
    // Gestor pode ver todos os itens de entrega
    const entregaVolumes = app.findCollectionByNameOrId('entrega_volumes')
    entregaVolumes.listRule =
      '@request.auth.role = "gestor" || entrega.entregou_por = @request.auth.id || entrega.recebeu_por = @request.auth.id'
    entregaVolumes.viewRule =
      '@request.auth.role = "gestor" || entrega.entregou_por = @request.auth.id || entrega.recebeu_por = @request.auth.id'
    app.save(entregaVolumes)

    // 5. Coleção malotes:
    // Qualquer autenticado pode listar malotes ativos para poder resolver o código do malote em entregas/conferência
    const malotes = app.findCollectionByNameOrId('malotes')
    malotes.listRule = '@request.auth.id != ""'
    malotes.viewRule = '@request.auth.id != ""'
    app.save(malotes)
  },
  (app) => {
    // Reverter regras
    try {
      const malotes = app.findCollectionByNameOrId('malotes')
      malotes.listRule = '@request.auth.role = "gestor" || situacao = "disponivel"'
      malotes.viewRule = '@request.auth.role = "gestor" || situacao = "disponivel"'
      app.save(malotes)
    } catch (_) {}
  },
)
