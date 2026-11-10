/// <reference path="../pb_data/types.d.ts" />

/**
 * Migração 0035:
 * 1. Adiciona campo `ativo` (bool, default true) na coleção `empresa`.
 * 2. Adiciona campo `cliente_id` (relação empresa) na coleção `volume_conferencias` e preenche a partir de volumes.
 * 3. Aplica isolamento estrito de cliente_id em todas as coleções do sistema nas apiRules:
 *    - empresa: list/view restrito à empresa mãe (v8dzdhw7smiou73) ou ao próprio id da empresa do usuário; create/update apenas gestor da mãe; delete null.
 *    - users, lojas, malotes, fechamentos, volumes, volume_conteudo, volume_conferencias,
 *      entregas, entrega_volumes, lacres_usados, lacre_tentativas, historico, alertas, configuracoes:
 *      regras de list/view/update com filtro obrigatório por cliente_id = @request.auth.cliente_id.
 * 4. Garante que `historico` tenha create/update/delete nulos (imutável).
 */

migrate(
  (app) => {
    const ID_EMPRESA_MAE = 'v8dzdhw7smiou73'

    // 1. Campo `ativo` na coleção `empresa`
    const empresaCol = app.findCollectionByNameOrId('empresa')
    if (!empresaCol.fields.getByName('ativo')) {
      empresaCol.fields.add(
        new BoolField({
          name: 'ativo',
          required: false,
        }),
      )
    }

    // Regras de acesso da coleção `empresa`:
    // Mãe lista/vê tudo; usuário comum vê apenas seu próprio registro de empresa
    empresaCol.listRule = `@request.auth.id != "" && (@request.auth.cliente_id = "${ID_EMPRESA_MAE}" || id = @request.auth.cliente_id)`
    empresaCol.viewRule = `@request.auth.id != "" && (@request.auth.cliente_id = "${ID_EMPRESA_MAE}" || id = @request.auth.cliente_id)`
    empresaCol.createRule = `@request.auth.role = "gestor" && @request.auth.cliente_id = "${ID_EMPRESA_MAE}"`
    empresaCol.updateRule = `@request.auth.role = "gestor" && @request.auth.cliente_id = "${ID_EMPRESA_MAE}"`
    empresaCol.deleteRule = null

    app.save(empresaCol)

    // Backfill: empresas existentes ficam ativas por padrão
    try {
      app.db().newQuery('UPDATE empresa SET ativo = 1 WHERE ativo IS NULL').execute()
    } catch (_) {}

    // 2. Campo `cliente_id` em `volume_conferencias`
    const volConfCol = app.findCollectionByNameOrId('volume_conferencias')
    if (!volConfCol.fields.getByName('cliente_id')) {
      volConfCol.fields.add(
        new RelationField({
          name: 'cliente_id',
          collectionId: empresaCol.id,
          maxSelect: 1,
          required: false,
        }),
      )
    }
    volConfCol.listRule =
      '@request.auth.id != "" && cliente_id = @request.auth.cliente_id && (@request.auth.role = "gestor" || volume.criado_por = @request.auth.id)'
    volConfCol.viewRule =
      '@request.auth.id != "" && cliente_id = @request.auth.cliente_id && (@request.auth.role = "gestor" || volume.criado_por = @request.auth.id)'
    volConfCol.createRule = null
    volConfCol.updateRule = null
    volConfCol.deleteRule = null
    app.save(volConfCol)

    // Backfill cliente_id em volume_conferencias a partir do volume
    try {
      app
        .db()
        .newQuery(
          "UPDATE volume_conferencias SET cliente_id = (SELECT v.cliente_id FROM volumes v WHERE v.id = volume_conferencias.volume) WHERE (cliente_id IS NULL OR cliente_id = '')",
        )
        .execute()
    } catch (_) {}

    // 3. Regras estritas de isolamento por cliente_id em todas as coleções de dados

    // users
    const usersCol = app.findCollectionByNameOrId('users')
    usersCol.listRule =
      '@request.auth.id != "" && cliente_id = @request.auth.cliente_id && (@request.auth.role = "gestor" || id = @request.auth.id)'
    usersCol.viewRule =
      '@request.auth.id != "" && cliente_id = @request.auth.cliente_id && (@request.auth.role = "gestor" || id = @request.auth.id)'
    usersCol.createRule = '@request.auth.role = "gestor"'
    usersCol.updateRule =
      '(@request.auth.role = "gestor" || id = @request.auth.id) && cliente_id = @request.auth.cliente_id && (@request.auth.role = "gestor" || (@request.body.role:changed = false && @request.body.ativo:changed = false && @request.body.loja:changed = false))'
    usersCol.deleteRule = null
    app.save(usersCol)

    // lojas
    const lojasCol = app.findCollectionByNameOrId('lojas')
    lojasCol.listRule = '@request.auth.id != "" && cliente_id = @request.auth.cliente_id'
    lojasCol.viewRule = '@request.auth.id != "" && cliente_id = @request.auth.cliente_id'
    lojasCol.createRule = '@request.auth.role = "gestor"'
    lojasCol.updateRule = '@request.auth.role = "gestor" && cliente_id = @request.auth.cliente_id'
    lojasCol.deleteRule = null
    app.save(lojasCol)

    // malotes
    const malotesCol = app.findCollectionByNameOrId('malotes')
    malotesCol.listRule = '@request.auth.id != "" && cliente_id = @request.auth.cliente_id'
    malotesCol.viewRule = '@request.auth.id != "" && cliente_id = @request.auth.cliente_id'
    malotesCol.createRule = '@request.auth.role = "gestor"'
    malotesCol.updateRule = '@request.auth.role = "gestor" && cliente_id = @request.auth.cliente_id'
    malotesCol.deleteRule = null
    app.save(malotesCol)

    // fechamentos
    const fechamentosCol = app.findCollectionByNameOrId('fechamentos')
    fechamentosCol.listRule =
      '@request.auth.id != "" && cliente_id = @request.auth.cliente_id && (@request.auth.role = "gestor" || criado_por = @request.auth.id || loja = @request.auth.loja)'
    fechamentosCol.viewRule =
      '@request.auth.id != "" && cliente_id = @request.auth.cliente_id && (@request.auth.role = "gestor" || criado_por = @request.auth.id || loja = @request.auth.loja)'
    fechamentosCol.createRule = '@request.auth.id != ""'
    fechamentosCol.updateRule = null
    fechamentosCol.deleteRule = null
    app.save(fechamentosCol)

    // volumes
    const volumesCol = app.findCollectionByNameOrId('volumes')
    volumesCol.listRule =
      '@request.auth.id != "" && cliente_id = @request.auth.cliente_id && (@request.auth.role = "gestor" || responsavel_atual = @request.auth.id || criado_por = @request.auth.id || @collection.entrega_volumes.entrega.recebeu_por ?= @request.auth.id)'
    volumesCol.viewRule =
      '@request.auth.id != "" && cliente_id = @request.auth.cliente_id && (@request.auth.role = "gestor" || responsavel_atual = @request.auth.id || criado_por = @request.auth.id || @collection.entrega_volumes.entrega.recebeu_por ?= @request.auth.id)'
    volumesCol.createRule = '@request.auth.id != ""'
    volumesCol.updateRule = null
    volumesCol.deleteRule = null
    app.save(volumesCol)

    // volume_conteudo
    const volConteudoCol = app.findCollectionByNameOrId('volume_conteudo')
    volConteudoCol.listRule =
      '@request.auth.id != "" && cliente_id = @request.auth.cliente_id && (@request.auth.role = "gestor" || volume.criado_por = @request.auth.id)'
    volConteudoCol.viewRule =
      '@request.auth.id != "" && cliente_id = @request.auth.cliente_id && (@request.auth.role = "gestor" || volume.criado_por = @request.auth.id)'
    volConteudoCol.createRule = null
    volConteudoCol.updateRule = null
    volConteudoCol.deleteRule = null
    app.save(volConteudoCol)

    // entregas
    const entregasCol = app.findCollectionByNameOrId('entregas')
    entregasCol.listRule =
      '@request.auth.id != "" && cliente_id = @request.auth.cliente_id && (@request.auth.role = "gestor" || entregou_por = @request.auth.id || recebeu_por = @request.auth.id)'
    entregasCol.viewRule =
      '@request.auth.id != "" && cliente_id = @request.auth.cliente_id && (@request.auth.role = "gestor" || entregou_por = @request.auth.id || recebeu_por = @request.auth.id)'
    entregasCol.createRule = null
    entregasCol.updateRule = null
    entregasCol.deleteRule = null
    app.save(entregasCol)

    // entrega_volumes
    const evCol = app.findCollectionByNameOrId('entrega_volumes')
    evCol.listRule =
      '@request.auth.id != "" && cliente_id = @request.auth.cliente_id && (@request.auth.role = "gestor" || entrega.entregou_por = @request.auth.id || entrega.recebeu_por = @request.auth.id)'
    evCol.viewRule =
      '@request.auth.id != "" && cliente_id = @request.auth.cliente_id && (@request.auth.role = "gestor" || entrega.entregou_por = @request.auth.id || entrega.recebeu_por = @request.auth.id)'
    evCol.createRule = null
    evCol.updateRule = null
    evCol.deleteRule = null
    app.save(evCol)

    // lacres_usados
    const luCol = app.findCollectionByNameOrId('lacres_usados')
    luCol.listRule = '@request.auth.id != "" && cliente_id = @request.auth.cliente_id'
    luCol.viewRule = '@request.auth.id != "" && cliente_id = @request.auth.cliente_id'
    luCol.createRule = null
    luCol.updateRule = null
    luCol.deleteRule = null
    app.save(luCol)

    // lacre_tentativas
    const ltCol = app.findCollectionByNameOrId('lacre_tentativas')
    ltCol.listRule = '@request.auth.id != "" && cliente_id = @request.auth.cliente_id'
    ltCol.viewRule = '@request.auth.id != "" && cliente_id = @request.auth.cliente_id'
    ltCol.createRule = null
    ltCol.updateRule = null
    ltCol.deleteRule = null
    app.save(ltCol)

    // historico (permanente, impossível de editar ou apagar por qualquer usuário)
    const histCol = app.findCollectionByNameOrId('historico')
    histCol.listRule = '@request.auth.id != "" && cliente_id = @request.auth.cliente_id'
    histCol.viewRule = '@request.auth.id != "" && cliente_id = @request.auth.cliente_id'
    histCol.createRule = null
    histCol.updateRule = null
    histCol.deleteRule = null
    app.save(histCol)

    // alertas
    const alertasCol = app.findCollectionByNameOrId('alertas')
    alertasCol.listRule =
      '@request.auth.id != "" && @request.auth.role = "gestor" && cliente_id = @request.auth.cliente_id'
    alertasCol.viewRule =
      '@request.auth.id != "" && @request.auth.role = "gestor" && cliente_id = @request.auth.cliente_id'
    alertasCol.updateRule =
      '@request.auth.id != "" && @request.auth.role = "gestor" && cliente_id = @request.auth.cliente_id && @request.body.tipo:changed = false && @request.body.volume:changed = false && @request.body.entrega:changed = false && @request.body.motivo:changed = false && @request.body.usuario_envolvido:changed = false && @request.body.situacao_volume:changed = false && @request.body.dias_parado:changed = false && @request.body.parado_desde:changed = false'
    alertasCol.createRule = null
    alertasCol.deleteRule = null
    app.save(alertasCol)

    // configuracoes
    const configCol = app.findCollectionByNameOrId('configuracoes')
    configCol.listRule =
      '@request.auth.id != "" && @request.auth.role = "gestor" && cliente_id = @request.auth.cliente_id'
    configCol.viewRule =
      '@request.auth.id != "" && @request.auth.role = "gestor" && cliente_id = @request.auth.cliente_id'
    configCol.createRule = '@request.auth.id != "" && @request.auth.role = "gestor"'
    configCol.updateRule =
      '@request.auth.id != "" && @request.auth.role = "gestor" && cliente_id = @request.auth.cliente_id'
    configCol.deleteRule = null
    app.save(configCol)
  },
  (app) => {
    // Reversão
  },
)
