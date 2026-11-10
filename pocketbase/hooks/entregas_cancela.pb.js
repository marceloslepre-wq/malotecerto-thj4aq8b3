/**
 * Endpoint customizado: POST /backend/v1/entregas/:id/cancelar
 * Cancelar uma entrega que ainda está aguardando confirmação.
 *
 * Regras:
 * - Autenticado
 * - O usuário autenticado DEVE ser quem enviou a entrega (entregou_por)
 * - A entrega DEVE estar com situacao == 'aguardando'
 * - Todos os volumes voltam para 'na_loja' (ou 'com_motorista' se quem enviou era motorista, etc.)
 *   isto é: o volume volta para a situacao anterior e continua com responsavel_atual = entregou_por.
 * - Todos os itens em entrega_volumes continuam registrados como histórico ou são atualizados
 * - A entrega muda para situacao = 'cancelada'
 */

routerAdd('POST', '/backend/v1/entregas/{id}/cancelar', (e) => {
  function jsonErro(status, mensagem) {
    return e.json(status, {
      code: status,
      message: mensagem,
      data: {},
    })
  }

  try {
    const authUser = e.auth
    if (!authUser) {
      return jsonErro(401, 'Usuário não autenticado.')
    }

    const id = e.request.pathValue('id') || ''
    if (!id) {
      return jsonErro(400, 'Identificador da entrega não fornecido na URL.')
    }

    const clienteId = authUser.getString('cliente_id')
    let entrega
    try {
      entrega = $app.findRecordById('entregas', id)
      if (clienteId && entrega.getString('cliente_id') !== clienteId) {
        return jsonErro(404, 'Entrega não encontrada.')
      }
    } catch (_) {
      return jsonErro(404, 'Entrega não encontrada.')
    }

    if (entrega.getString('situacao') !== 'aguardando') {
      return jsonErro(400, 'Apenas entregas aguardando confirmação podem ser canceladas.')
    }

    if (entrega.getString('entregou_por') !== authUser.id) {
      return jsonErro(403, 'Apenas o remetente que criou a entrega pode cancelá-la.')
    }

    // Busca os volumes da entrega
    const itens = $app.findRecordsByFilter(
      'entrega_volumes',
      "entrega = '" + id + "'",
      'created',
      500,
      0,
    )

    // Reverte situação de cada volume para o estado do remetente
    // Se quem entregou era 'caixa' -> volta para 'na_loja'
    // Se era 'motorista' -> 'com_motorista'
    // Se era 'financeiro' -> 'com_financeiro'
    const remetenteRole = authUser.getString('role')
    let situacaoRestaurada = 'na_loja'
    if (remetenteRole === 'motorista') {
      situacaoRestaurada = 'com_motorista'
    } else if (remetenteRole === 'financeiro') {
      situacaoRestaurada = 'com_financeiro'
    }

    $app.runInTransaction((txApp) => {
      const volsIdsArray = []
      for (let i = 0; i < itens.length; i++) {
        const item = itens[i]
        const volumeId = item.getString('volume')
        volsIdsArray.push(volumeId)
        try {
          const volume = txApp.findRecordById('volumes', volumeId)
          volume.set('situacao', situacaoRestaurada)
          volume.set('responsavel_atual', authUser.id)
          try {
            volume.set('entrega_atual', '')
          } catch (_) {}
          txApp.save(volume)
        } catch (_) {}
      }

      entrega.set('situacao', 'cancelada')
      txApp.save(entrega)

      // Registra no histórico permanente
      try {
        const histCol = txApp.findCollectionByNameOrId('historico')
        const hist = new Record(histCol)
        hist.set('usuario', authUser.id)
        hist.set('acao', 'cancelamento_entrega')
        hist.set('entrega_numero', entrega.getInt('numero'))
        hist.set('volumes_ids', volsIdsArray.join(','))
        if (clienteId) {
          hist.set('cliente_id', clienteId)
        }
        hist.set(
          'detalhes',
          'Entrega nº ' +
            entrega.getInt('numero') +
            ' cancelada pelo remetente. Volumes restaurados para a custódia do remetente.',
        )
        txApp.save(hist)
      } catch (_) {}
    })

    return e.json(200, {
      ok: true,
      mensagem: 'Entrega cancelada com sucesso.',
      entrega_id: id,
    })
  } catch (err) {
    const msg = err && err.message ? err.message : 'Erro ao cancelar a entrega.'
    return jsonErro(400, msg)
  }
})
