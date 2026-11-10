onRecordCreate((e) => {
  const tipo = e.record.getString('tipo')
  const valor = e.record.getFloat('valor')
  const numeroEnvelope = e.record.getString('numero_envelope')
  const lacre = e.record.getString('lacre')
  const maloteId = e.record.getString('malote')
  const situacao = e.record.getString('situacao')

  // Situação inicial sempre na_loja e valores obrigatórios
  if (situacao && situacao !== 'na_loja') {
    throw new BadRequestError('Um volume novo deve ser registrado como "Na loja".')
  }
  if (!situacao) {
    e.record.set('situacao', 'na_loja')
  }
  if (valor <= 0) {
    throw new BadRequestError('O valor do volume deve ser maior que R$ 0,00.')
  }

  // Determina e propaga o cliente_id a partir do fechamento ou do usuário criador
  let clienteId = e.record.getString('cliente_id')
  const fechamentoId = e.record.getString('fechamento')
  let fechamentoRec = null
  if (fechamentoId) {
    try {
      fechamentoRec = $app.findRecordById('fechamentos', fechamentoId)
      if (!clienteId) {
        clienteId = fechamentoRec.getString('cliente_id')
      }
    } catch (_) {}
  }
  if (!clienteId && e.record.getString('criado_por')) {
    try {
      const userCriador = $app.findRecordById('users', e.record.getString('criado_por'))
      clienteId = userCriador.getString('cliente_id')
    } catch (_) {}
  }
  if (clienteId) {
    e.record.set('cliente_id', clienteId)
  }

  if (tipo === 'envelope_banco') {
    // numero_envelope obrigatório (unicidade dentro do cliente_id garantida pelo índice e validação defensiva)
    if (!numeroEnvelope) {
      throw new BadRequestError('Informe o número impresso do envelope.')
    }
    if (clienteId) {
      const envExistente = $app.findRecordsByFilter(
        'volumes',
        'cliente_id = {:clienteId} && numero_envelope = {:num}',
        '',
        1,
        0,
        { clienteId: clienteId, num: numeroEnvelope },
      )
      if (envExistente.length > 0) {
        throw new BadRequestError('Já existe um envelope cadastrado com este número nesta empresa.')
      }
    }
    e.record.set('malote', '')
    e.record.set('lacre', '')
  } else if (tipo === 'malote_lacre') {
    if (!maloteId) {
      throw new BadRequestError('Selecione o malote (apenas os Disponíveis podem ser usados).')
    }
    if (!lacre) {
      throw new BadRequestError('Informe o número do lacre.')
    }

    // Lacre jamais pode ter sido usado dentro deste cliente_id
    let filtroLacre = 'lacre = {:lacre}'
    const paramsLacre = { lacre: lacre }
    if (clienteId) {
      filtroLacre = 'cliente_id = {:clienteId} && lacre = {:lacre}'
      paramsLacre.clienteId = clienteId
    }
    const usados = $app.findRecordsByFilter('lacres_usados', filtroLacre, '', 1, 0, paramsLacre)
    if (usados.length > 0) {
      throw new BadRequestError('Este número de lacre já foi usado.')
    }

    const malote = $app.findRecordById('malotes', maloteId)
    if (malote.getString('situacao') !== 'disponivel') {
      throw new BadRequestError('Este malote não está Disponível. Escolha outro malote.')
    }

    // Malote precisa pertencer à loja do fechamento
    if (!fechamentoRec && fechamentoId) {
      fechamentoRec = $app.findRecordById('fechamentos', fechamentoId)
    }
    if (fechamentoRec && malote.getString('loja') !== fechamentoRec.getString('loja')) {
      throw new BadRequestError('O malote deve pertencer à mesma loja do fechamento.')
    }

    e.record.set('numero_envelope', '')
  } else {
    throw new BadRequestError('Tipo de volume inválido.')
  }

  e.next()
}, 'volumes')

onRecordAfterCreateSuccess((e) => {
  const tipo = e.record.getString('tipo')
  const lacre = e.record.getString('lacre')
  const maloteId = e.record.getString('malote')

  if (tipo === 'malote_lacre' && lacre && maloteId) {
    // Registro permanente do lacre (nunca removido, mesmo após cancelamento)
    const registro = new Record($app.findCollectionByNameOrId('lacres_usados'))
    registro.set('lacre', lacre)
    registro.set('volume', e.record.id)
    const clienteId = e.record.getString('cliente_id')
    if (clienteId) {
      registro.set('cliente_id', clienteId)
    }
    $app.save(registro)

    // Malote passa a Em uso
    const malote = $app.findRecordById('malotes', maloteId)
    malote.set('situacao', 'em_uso')
    $app.save(malote)
  }

  e.next()
}, 'volumes')
