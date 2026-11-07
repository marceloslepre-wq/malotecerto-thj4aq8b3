onRecordCreate((e) => {
  const tipo = e.record.getString('tipo')
  const valor = e.record.getFloat('valor')
  const foto = e.record.getString('foto')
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
  if (!foto) {
    throw new BadRequestError('A foto do volume fechado é obrigatória.')
  }

  if (tipo === 'envelope_banco') {
    // numero_envelope obrigatório (unicidade garantida pelo índice único)
    if (!numeroEnvelope) {
      throw new BadRequestError('Informe o número impresso do envelope.')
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

    // Lacre jamais pode ter sido usado — em nenhum malote, para sempre
    const usados = $app.findRecordsByFilter('lacres_usados', 'lacre = {:lacre}', '', 1, 0, {
      lacre: lacre,
    })
    if (usados.length > 0) {
      throw new BadRequestError('Este número de lacre já foi usado.')
    }

    const malote = $app.findRecordById('malotes', maloteId)
    if (malote.getString('situacao') !== 'disponivel') {
      throw new BadRequestError('Este malote não está Disponível. Escolha outro malote.')
    }

    // Malote precisa pertencer à loja do fechamento
    const fechamento = $app.findRecordById('fechamentos', e.record.getString('fechamento'))
    if (malote.getString('loja') !== fechamento.getString('loja')) {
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
    $app.save(registro)

    // Malote passa a Em uso
    const malote = $app.findRecordById('malotes', maloteId)
    malote.set('situacao', 'em_uso')
    $app.save(malote)
  }

  e.next()
}, 'volumes')
