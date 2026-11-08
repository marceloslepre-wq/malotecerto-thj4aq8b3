/**
 * Endpoint customizado: POST /backend/v1/malotes/liberar
 * Abre e libera um malote que está com o gestor.
 *
 * Regras:
 * - Autenticado com papel == 'gestor'
 * - Confere PIN do Gestor
 * - Recebe volume_id
 * - O volume DEVE ser tipo == 'malote_lacre'
 * - O volume DEVE estar em situacao == 'com_gestor'
 * - O volume passa a situacao = 'aberto_pelo_gestor'
 * - O lacre do volume é registrado como usado (em lacres_usados)
 * - O malote físico volta para situacao = 'disponivel' para a loja
 * - Grava histórico da ação 'liberacao_malote'
 */

routerAdd('POST', '/backend/v1/malotes/liberar', (e) => {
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

    const role = authUser.getString('role')
    if (role !== 'gestor') {
      return jsonErro(403, 'Apenas o Gestor pode abrir e liberar malotes.')
    }

    const body = e.requestInfo().body || {}
    const volumeId = (body.volume_id || '').toString().trim()
    const pin = (body.pin || '').toString().trim()

    if (!volumeId) {
      return jsonErro(400, 'Identificador do volume não fornecido.')
    }

    const pinCadastrado = authUser.getString('pin')
    if (!pinCadastrado || pin !== pinCadastrado) {
      return jsonErro(400, 'PIN incorreto. Verifique o seu PIN de 4 dígitos.')
    }

    let volume
    try {
      volume = $app.findRecordById('volumes', volumeId)
    } catch (_) {
      return jsonErro(404, 'Volume não encontrado.')
    }

    if (volume.getString('tipo') !== 'malote_lacre') {
      return jsonErro(400, 'Apenas volumes do tipo malote com lacre podem ser liberados.')
    }

    if (volume.getString('situacao') !== 'com_gestor') {
      return jsonErro(400, 'Apenas malotes que estão "Com o gestor" podem ser abertos e liberados.')
    }

    const maloteId = volume.getString('malote')
    const lacre = volume.getString('lacre')

    $app.runInTransaction((txApp) => {
      // 1. Atualiza volume para 'aberto_pelo_gestor'
      volume.set('situacao', 'aberto_pelo_gestor')
      txApp.save(volume)

      // 2. Registra lacre como usado (se ainda não estiver gravado)
      if (lacre) {
        try {
          const lacresCol = txApp.findCollectionByNameOrId('lacres_usados')
          const rec = new Record(lacresCol)
          rec.set('lacre', lacre)
          rec.set('volume', volume.id)
          txApp.save(rec)
        } catch (_) {}
      }

      // 3. Malote físico volta a 'disponivel'
      if (maloteId) {
        try {
          const maloteRec = txApp.findRecordById('malotes', maloteId)
          maloteRec.set('situacao', 'disponivel')
          txApp.save(maloteRec)
        } catch (_) {}
      }

      // 4. Registra no histórico permanente
      try {
        const histCol = txApp.findCollectionByNameOrId('historico')
        const hist = new Record(histCol)
        hist.set('usuario', authUser.id)
        hist.set('acao', 'liberacao_malote')
        hist.set('volumes_ids', volume.id)
        if (maloteId) hist.set('malote', maloteId)
        if (lacre) hist.set('lacre', lacre)
        hist.set(
          'detalhes',
          'Gestor confirmou rompimento do lacre ' +
            (lacre || '—') +
            ' e esvaziamento do malote. Malote liberado como disponível.',
        )
        txApp.save(hist)
      } catch (_) {}
    })

    return e.json(200, {
      ok: true,
      mensagem: 'Malote aberto e liberado com sucesso. Situação atualizada para disponível.',
      volume_id: volume.id,
      malote_id: maloteId,
    })
  } catch (err) {
    const msg = err && err.message ? err.message : 'Erro ao liberar o malote.'
    return jsonErro(400, msg)
  }
})
