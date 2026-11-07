// Rota protegida: POST /backend/v1/entregas/{id}/cancelar
// Quem ENTREGOU pode cancelar enquanto a entrega não for confirmada.
// Os volumes voltam para a situação anterior e continuam com ele.
routerAdd(
  'POST',
  '/backend/v1/entregas/{id}/cancelar',
  (e) => {
    const auth = e.auth
    if (!auth || auth.id === '') {
      throw new ForbiddenError('Faça login para cancelar a entrega.')
    }

    const id = e.request.getPathValue('id')
    let entrega
    try {
      entrega = $app.findRecordById('entregas', id)
    } catch (_) {
      throw new NotFoundError('Entrega não encontrada.')
    }

    if (entrega.getString('situacao') !== 'aguardando') {
      throw new BadRequestError('Esta entrega já foi processada e não pode mais ser cancelada.')
    }
    if (entrega.getString('entregou_por') !== auth.id) {
      throw new ForbiddenError('Somente quem entregou pode cancelar a entrega.')
    }

    const situacaoAnterior = {
      motorista: 'na_loja',
      financeiro: 'com_motorista',
      gestor: 'no_cofre',
    }
    const devolve = situacaoAnterior[entrega.getString('papel_destino')] || 'na_loja'

    $app.runInTransaction((txApp) => {
      const itens = txApp.findRecordsByFilter('entrega_volumes', `entrega = "${id}"`, '', 0, 0)
      for (const item of itens) {
        try {
          const volume = txApp.findRecordById('volumes', item.getString('volume'))
          if (
            volume.getString('situacao') === 'em_entrega' &&
            volume.getString('entrega_atual') === id
          ) {
            volume.set('situacao', devolve)
            volume.set('responsavel_atual', volume.getString('responsavel_anterior') || auth.id)
            volume.set('entrega_atual', '')
            txApp.save(volume)
          }
        } catch (_) {}
      }

      entrega.set('situacao', 'cancelada')
      txApp.save(entrega)
    })

    return e.json(200, { ok: true, situacao: 'cancelada' })
  },
  $apis.requireAuth(),
)
