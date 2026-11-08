/// <reference path="../pb_data/types.d.ts" />

migrate(
  (app) => {
    // Ajuste das regras de acesso da coleção volumes
    // Garante que o destinatário de qualquer entrega pendente possa listar e visualizar os volumes
    // e acessar suas fotos (via viewRule), cobrindo caixa, motorista, financeiro e gestor.
    const volumes = app.findCollectionByNameOrId('volumes')
    volumes.listRule =
      '@request.auth.id != "" && (responsavel_atual = @request.auth.id || criado_por = @request.auth.id || entrega_atual.recebeu_por = @request.auth.id || @request.auth.role = "gestor")'
    volumes.viewRule =
      '@request.auth.id != "" && (responsavel_atual = @request.auth.id || criado_por = @request.auth.id || entrega_atual.recebeu_por = @request.auth.id || @request.auth.role = "gestor")'
    app.save(volumes)

    // Ajuste das regras de acesso da coleção entrega_volumes
    const ev = app.findCollectionByNameOrId('entrega_volumes')
    ev.listRule =
      '@request.auth.id != "" && (entrega.entregou_por = @request.auth.id || entrega.recebeu_por = @request.auth.id || @request.auth.role = "gestor")'
    ev.viewRule =
      '@request.auth.id != "" && (entrega.entregou_por = @request.auth.id || entrega.recebeu_por = @request.auth.id || @request.auth.role = "gestor")'
    app.save(ev)

    // Ajuste das regras de acesso da coleção malotes
    // Todos os usuários autenticados podem listar e visualizar malotes para conferência de códigos
    const malotes = app.findCollectionByNameOrId('malotes')
    malotes.listRule = '@request.auth.id != ""'
    malotes.viewRule = '@request.auth.id != ""'
    app.save(malotes)
  },
  (app) => {
    // no-op revert
  },
)
