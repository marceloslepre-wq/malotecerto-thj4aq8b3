// Rota protegida: POST /backend/v1/volumes/{id}/cancelar
// Exige autenticação; grava o cancelamento e devolve o malote para Disponível.
routerAdd(
  'POST',
  '/backend/v1/volumes/{id}/cancelar',
  (e) => {
    const auth = e.auth
    if (!auth || auth.id === '') {
      throw new ForbiddenError('Faça login para cancelar um volume.')
    }

    const motivo = String(e.requestInfo().body.motivo || '').trim()
    if (!motivo) {
      throw new BadRequestError('Informe o motivo do cancelamento.')
    }

    const id = e.request.getPathValue('id')
    if (!id) {
      throw new NotFoundError('Volume não encontrado.')
    }

    let registro
    try {
      registro = $app.findRecordById('volumes', id)
    } catch (_) {
      throw new NotFoundError('Volume não encontrado.')
    }

    const situacaoAtual = registro.getString('situacao')
    if (situacaoAtual === 'em_entrega') {
      throw new BadRequestError(
        'Este volume está em entrega aguardando confirmação. Cancele a entrega primeiro.',
      )
    }
    if (situacaoAtual !== 'na_loja' && situacaoAtual !== 'divergencia') {
      throw new BadRequestError('Este volume já foi cancelado.')
    }

    let canceladoPor = auth.id
    const pedidoPor = String(e.requestInfo().body.cancelado_por || '').trim()
    // Apenas gestor pode cancelar em nome de outro usuário
    if (pedidoPor && pedidoPor !== auth.id && auth.getString('role') === 'gestor') {
      canceladoPor = pedidoPor
    }

    $app.runInTransaction((txApp) => {
      registro.set('situacao', 'cancelado')
      registro.set('cancelado_motivo', motivo)
      registro.set('cancelado_por', canceladoPor)
      registro.set('cancelado_em', new Date().toISOString())
      txApp.save(registro)

      // Devolve o malote para Disponível (o lacre permanece em lacres_usados)
      const maloteId = registro.getString('malote')
      if (maloteId) {
        const malote = txApp.findRecordById('malotes', maloteId)
        if (malote.getString('situacao') === 'em_uso') {
          malote.set('situacao', 'disponivel')
          txApp.save(malote)
        }
      }
    })

    return e.json(200, {
      ok: true,
      volume: {
        id: registro.id,
        situacao: registro.getString('situacao'),
        cancelado_motivo: registro.getString('cancelado_motivo'),
        cancelado_por: registro.getString('cancelado_por'),
        cancelado_em: registro.getString('cancelado_em'),
      },
    })
  },
  $apis.requireAuth(),
)
