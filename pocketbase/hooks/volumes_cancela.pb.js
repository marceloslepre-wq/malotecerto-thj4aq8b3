/**
 * Endpoint customizado: POST /backend/v1/volumes/:id/cancelar
 * Cancelar um volume cadastrado na loja (por Caixa ou Gestor).
 *
 * Regras:
 * - Autenticado
 * - O volume DEVE estar em situacao == 'na_loja'
 * - Quem cancela deve ser o responsável atual ou gestor
 * - Se for malote, o malote volta para situacao 'disponivel'
 * - O lacre associado NUNCA mais poderá ser reutilizado
 * - volume.situacao passa a 'cancelado'
 * - Motivo do cancelamento é obrigatório
 */

routerAdd('POST', '/backend/v1/volumes/{id}/cancelar', (e) => {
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
      return jsonErro(400, 'Identificador do volume não fornecido na URL.')
    }

    let volume
    try {
      volume = $app.findRecordById('volumes', id)
    } catch (_) {
      return jsonErro(404, 'Volume não encontrado.')
    }

    if (volume.getString('situacao') !== 'na_loja') {
      return jsonErro(
        400,
        'Apenas volumes na situação "Na loja" podem ser cancelados. Volumes já em trânsito ou finalizados não podem ser cancelados.',
      )
    }

    const userRole = authUser.getString('role')
    const responsavelAtual = volume.getString('responsavel_atual')
    const criadoPor = volume.getString('criado_por')

    const podeCancelar =
      userRole === 'gestor' || responsavelAtual === authUser.id || criadoPor === authUser.id

    if (!podeCancelar) {
      return jsonErro(403, 'Você não tem permissão para cancelar este volume.')
    }

    const body = e.requestInfo().body || {}
    const motivo = (body.motivo || '').toString().trim()
    if (!motivo) {
      return jsonErro(400, 'Informe o motivo do cancelamento.')
    }

    const agora = new Date().toISOString().replace('T', ' ').replace('Z', '')

    $app.runInTransaction((txApp) => {
      // Se for malote, o malote volta para situacao 'disponivel'
      const maloteId = volume.getString('malote')
      if (maloteId) {
        try {
          const maloteRec = txApp.findRecordById('malotes', maloteId)
          maloteRec.set('situacao', 'disponivel')
          txApp.save(maloteRec)
        } catch (_) {}
      }

      volume.set('situacao', 'cancelado')
      volume.set('cancelado_motivo', motivo)
      volume.set('cancelado_por', authUser.id)
      volume.set('cancelado_em', agora)
      try {
        volume.set('entrega_atual', '')
      } catch (_) {}

      txApp.save(volume)
    })

    return e.json(200, {
      ok: true,
      mensagem: 'Volume cancelado com sucesso.',
      volume_id: id,
    })
  } catch (err) {
    const msg = err && err.message ? err.message : 'Erro ao cancelar o volume.'
    return jsonErro(400, msg)
  }
})
