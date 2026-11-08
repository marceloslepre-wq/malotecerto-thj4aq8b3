migrate(
  (app) => {
    // 1. Limpar todas as entregas de teste e seus itens associados
    app.db().newQuery('DELETE FROM lacre_tentativas').execute()
    app.db().newQuery('DELETE FROM entrega_volumes').execute()
    app.db().newQuery('DELETE FROM entregas').execute()

    // 2. Limpar lacres usados e volumes de teste (como ENV-LARISSA-9vKGIn, 123456789, etc)
    app.db().newQuery('DELETE FROM lacres_usados').execute()
    app.db().newQuery('DELETE FROM volumes').execute()

    // 3. Limpar fechamentos de teste
    app.db().newQuery('DELETE FROM fechamentos').execute()

    // 4. Garantir que malotes voltem para disponível
    app
      .db()
      .newQuery("UPDATE malotes SET situacao = 'disponivel' WHERE situacao = 'em_uso'")
      .execute()

    // 5. Adicionar campo de relação entrega_atual na coleção volumes se não existir
    const volumesCol = app.findCollectionByNameOrId('volumes')
    const entregasCol = app.findCollectionByNameOrId('entregas')

    if (!volumesCol.fields.getByName('entrega_atual')) {
      volumesCol.fields.add(
        new RelationField({
          name: 'entrega_atual',
          collectionId: entregasCol.id,
          maxSelect: 1,
          required: false,
        }),
      )
    }

    if (!volumesCol.fields.getByName('responsavel_anterior')) {
      volumesCol.fields.add(
        new RelationField({
          name: 'responsavel_anterior',
          collectionId: '_pb_users_auth_',
          maxSelect: 1,
          required: false,
        }),
      )
    }

    // Regras de acesso (RLS):
    // Na coleção volumes: quem recebe precisa conseguir ler os volumes enquanto a entrega estiver aguardando sua confirmação
    // Regra de leitura (listRule e viewRule):
    // Usuários autenticados podem ver:
    // - volumes que são de sua responsabilidade
    // - OU volumes que foram criados por ele
    // - OU volumes que estão em uma entrega destinada a ele (entrega_atual.recebeu_por = @request.auth.id)
    // - OU usuários gestores que supervisionam tudo
    // Mantendo seguro e sem abrir para terceiros sem relação.
    const volumesRegraLeitura =
      '@request.auth.id != "" && (responsavel_atual = @request.auth.id || criado_por = @request.auth.id || entrega_atual.recebeu_por = @request.auth.id || @request.auth.role = "gestor")'
    volumesCol.listRule = volumesRegraLeitura
    volumesCol.viewRule = volumesRegraLeitura
    app.save(volumesCol)

    // Na coleção entregas:
    // listRule e viewRule: entregou_por = @request.auth.id || recebeu_por = @request.auth.id || @request.auth.role = 'gestor'
    const entregasRegraLeitura =
      '@request.auth.id != "" && (entregou_por = @request.auth.id || recebeu_por = @request.auth.id || @request.auth.role = "gestor")'
    entregasCol.listRule = entregasRegraLeitura
    entregasCol.viewRule = entregasRegraLeitura
    app.save(entregasCol)

    // Na coleção entrega_volumes:
    // listRule e viewRule: entrega.entregou_por = @request.auth.id || entrega.recebeu_por = @request.auth.id || @request.auth.role = 'gestor'
    const evCol = app.findCollectionByNameOrId('entrega_volumes')
    const evRegraLeitura =
      '@request.auth.id != "" && (entrega.entregou_por = @request.auth.id || entrega.recebeu_por = @request.auth.id || @request.auth.role = "gestor")'
    evCol.listRule = evRegraLeitura
    evCol.viewRule = evRegraLeitura
    app.save(evCol)
  },
  (app) => {
    try {
      const volumesCol = app.findCollectionByNameOrId('volumes')
      volumesCol.listRule = '@request.auth.id != ""'
      volumesCol.viewRule = '@request.auth.id != ""'
      app.save(volumesCol)
    } catch (_) {}
    try {
      const entregasCol = app.findCollectionByNameOrId('entregas')
      entregasCol.listRule = '@request.auth.id != ""'
      entregasCol.viewRule = '@request.auth.id != ""'
      app.save(entregasCol)
    } catch (_) {}
    try {
      const evCol = app.findCollectionByNameOrId('entrega_volumes')
      evCol.listRule = '@request.auth.id != ""'
      evCol.viewRule = '@request.auth.id != ""'
      app.save(evCol)
    } catch (_) {}
  },
)
