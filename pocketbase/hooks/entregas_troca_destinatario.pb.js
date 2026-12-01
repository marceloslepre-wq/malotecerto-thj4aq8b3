/// <reference path="../pb_data/types.d.ts" />
/**
 * Endpoint customizado: POST /backend/v1/entregas/{id}/trocar-destinatario
 * Troca o destinatário de uma entrega que ainda NÃO foi confirmada.
 *
 * Regras (opção simples, SEM migração de schema):
 * - Autenticado
 * - Quem pode trocar: quem enviou a entrega (entregou_por) OU usuário de papel
 *   'gestor' da mesma empresa (cliente_id)
 * - A entrega DEVE estar com situacao == 'aguardando' (confirmada/cancelada recusa)
 * - PIN de quem troca é conferido
 * - Novo destinatário: usuário ATIVO da MESMA empresa (cliente_id), mesmo papel
 *   de destino (mesmo role do destinatário atual), diferente do atual, diferente
 *   de quem troca e diferente de quem enviou
 * - Só muda recebeu_por na entrega (sem campos novos). papel_destino permanece.
 * - Volumes permanecem com quem enviou (responsavel_atual continua entregou_por,
 *   situacao 'em_entrega', entrega_atual segue a mesma entrega)
 * - Grava histórico permanente ('alteracao_destinatario') com volumes_ids da
 *   entrega — assim o registro aparece na linha do tempo de cada volume, que
 *   consulta o histórico por volumes_ids/malote/lacre.
 *
 * PocketBase v0.23+ JSVM: rota custom recebe (e) com e.auth,
 * e.request.pathValue("id") e e.requestInfo().body. Helpers DENTRO do handler.
 */

routerAdd('POST', '/backend/v1/entregas/{id}/trocar-destinatario', (e) => {
  function jsonErro(status, mensagem) {
    return e.json(status, { code: status, message: mensagem, data: {} })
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

    // 1. Busca a entrega (isolamento multi-tenant)
    let entrega
    try {
      entrega = $app.findRecordById('entregas', id)
      if (clienteId && entrega.getString('cliente_id') !== clienteId) {
        return jsonErro(404, 'Entrega não encontrada.')
      }
    } catch (_) {
      return jsonErro(404, 'Entrega não encontrada.')
    }

    // 2. Situação: só aguardando pode trocar (confirmada/cancelada recusa)
    if (entrega.getString('situacao') !== 'aguardando') {
      return jsonErro(
        400,
        'Apenas entregas aguardando confirmação podem ter o destinatário trocado.',
      )
    }

    // 3. Permissão: quem enviou OU gestor da mesma empresa
    const ehRemetente = entrega.getString('entregou_por') === authUser.id
    const ehGestor = authUser.getString('role') === 'gestor'
    if (!ehRemetente && !ehGestor) {
      return jsonErro(403, 'Apenas quem enviou a entrega ou o Gestor pode trocar o destinatário.')
    }

    // 4. Corpo da requisição
    const body = e.requestInfo().body || {}
    const novoDestinatarioId = (body.novo_destinatario || '').toString().trim()
    const pin = (body.pin || '').toString().trim()

    // 5. PIN de quem troca
    const pinCadastrado = authUser.getString('pin')
    if (!pinCadastrado || pin !== pinCadastrado) {
      return jsonErro(400, 'PIN incorreto. Verifique o seu PIN de 4 dígitos.')
    }

    // 6. Valida o novo destinatário
    if (!novoDestinatarioId) {
      return jsonErro(400, 'Selecione o novo destinatário da entrega.')
    }

    const recebedorAnteriorId = entrega.getString('recebeu_por')

    if (novoDestinatarioId === recebedorAnteriorId) {
      return jsonErro(400, 'O novo destinatário deve ser diferente do atual.')
    }

    if (novoDestinatarioId === authUser.id) {
      return jsonErro(400, 'Não é possível direcionar a entrega para você mesmo.')
    }

    if (novoDestinatarioId === entrega.getString('entregou_por')) {
      return jsonErro(400, 'Não é possível direcionar a entrega para quem a enviou.')
    }

    let novoRecebedor
    try {
      novoRecebedor = $app.findRecordById('users', novoDestinatarioId)
    } catch (_) {
      return jsonErro(404, 'Usuário destinatário não foi encontrado.')
    }

    if (!novoRecebedor.getBool('ativo')) {
      return jsonErro(400, 'O destinatário selecionado está inativo no sistema.')
    }

    if (clienteId && novoRecebedor.getString('cliente_id') !== clienteId) {
      return jsonErro(403, 'O destinatário selecionado pertence a outra empresa.')
    }

    const papelNovo = novoRecebedor.getString('role')
    if (papelNovo === 'master') {
      return jsonErro(400, 'Não é possível direcionar a entrega para o administrador do sistema.')
    }

    // Mesmo papel de destino (mesma lista de hoje): o novo usuário precisa ter o
    // mesmo role do destinatário atual da entrega.
    let papelAnterior = ''
    try {
      const recebedorAnterior = $app.findRecordById('users', recebedorAnteriorId)
      papelAnterior = recebedorAnterior.getString('role')
    } catch (_) {}
    if (papelAnterior && papelNovo !== papelAnterior) {
      return jsonErro(400, 'O novo destinatário precisa ser do mesmo papel de destino da entrega.')
    }

    // Nomes para o histórico
    function nomeDoUsuario(idUsuario, fallback) {
      try {
        const u = $app.findRecordById('users', idUsuario)
        return u.getString('name')
      } catch (_) {
        return fallback
      }
    }

    const nomeAnterior = nomeDoUsuario(recebedorAnteriorId, 'destinatário anterior')
    const nomeNovo = novoRecebedor.getString('name')
    const nomeQuemTrocou = authUser.getString('name')

    const agora = new Date().toISOString().replace('T', ' ').replace('Z', '')

    // 7. Persistência em transação
    $app.runInTransaction((txApp) => {
      const itens = txApp.findRecordsByFilter(
        'entrega_volumes',
        'entrega = {:entregaId}',
        'created',
        500,
        0,
        { entregaId: id },
      )

      const volsIdsArray = []
      let maloteIdHist = ''
      let lacreHist = ''

      for (let i = 0; i < itens.length; i++) {
        const volumeId = itens[i].getString('volume')
        volsIdsArray.push(volumeId)

        // Volumes continuam com quem enviou e na mesma entrega — nada muda neles
        // (responsavel_atual segue entregou_por, situacao 'em_entrega').
        try {
          const vol = txApp.findRecordById('volumes', volumeId)
          if (!maloteIdHist && vol.getString('tipo') === 'malote_lacre') {
            maloteIdHist = vol.getString('malote')
            lacreHist = vol.getString('lacre')
          }
        } catch (_) {}
      }

      // Entrega: aponta para o novo destinatário (só recebeu_por muda)
      entrega.set('recebeu_por', novoRecebedor.id)
      txApp.save(entrega)

      // Histórico permanente + linha do tempo dos volumes (via volumes_ids)
      try {
        const histCol = txApp.findCollectionByNameOrId('historico')
        const hist = new Record(histCol)
        hist.set('usuario', authUser.id)
        hist.set('acao', 'alteracao_destinatario')
        hist.set('entrega_numero', entrega.getInt('numero'))
        hist.set('volumes_ids', volsIdsArray.join(','))
        if (maloteIdHist) hist.set('malote', maloteIdHist)
        if (lacreHist) hist.set('lacre', lacreHist)
        if (clienteId) hist.set('cliente_id', clienteId)
        hist.set(
          'detalhes',
          'Destinatário alterado de ' +
            nomeAnterior +
            ' para ' +
            nomeNovo +
            ' por ' +
            nomeQuemTrocou +
            ' em ' +
            agora,
        )
        txApp.save(hist)
      } catch (_) {}
    })

    return e.json(200, {
      ok: true,
      mensagem: 'Destinatário alterado para ' + nomeNovo + '.',
      entrega_id: id,
      numero: entrega.getInt('numero'),
      novo_destinatario: novoRecebedor.id,
    })
  } catch (err) {
    const msg = err && err.message ? err.message : 'Erro ao trocar o destinatário da entrega.'
    return jsonErro(400, msg)
  }
})
