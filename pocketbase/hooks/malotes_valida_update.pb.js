onRecordUpdate((e) => {
  const oldSituacao = e.record.original().getString('situacao')
  const newSituacao = e.record.getString('situacao')

  // Se o malote estava inativo, não pode ir diretamente para 'em_uso'
  if (oldSituacao === 'inativo' && newSituacao === 'em_uso') {
    throw new BadRequestError(
      'Malote inativo não pode ser colocado em uso diretamente. Reative-o como Disponível primeiro.',
    )
  }

  // Se o malote não tem cliente_id mas tem loja, herda o cliente_id da loja
  if (!e.record.getString('cliente_id') && e.record.getString('loja')) {
    try {
      const lojaRec = $app.findRecordById('lojas', e.record.getString('loja'))
      const cid = lojaRec.getString('cliente_id')
      if (cid) {
        e.record.set('cliente_id', cid)
      }
    } catch (_) {}
  }

  e.next()
}, 'malotes')

onRecordCreate((e) => {
  // Ao criar malote:
  // 1. Herda cliente_id da loja vinculada se não foi enviado explicitamente
  let clienteId = e.record.getString('cliente_id')
  const lojaId = e.record.getString('loja')
  if (!clienteId && lojaId) {
    try {
      const lojaRec = $app.findRecordById('lojas', lojaId)
      clienteId = lojaRec.getString('cliente_id')
      if (clienteId) {
        e.record.set('cliente_id', clienteId)
      }
    } catch (_) {}
  }

  // 2. Valida unicidade de código do malote dentro da empresa
  const codigo = e.record.getString('codigo')
  if (codigo && clienteId) {
    const existentes = $app.findRecordsByFilter(
      'malotes',
      'cliente_id = {:clienteId} && codigo = {:codigo}',
      '',
      1,
      0,
      { clienteId: clienteId, codigo: codigo },
    )
    if (existentes.length > 0) {
      throw new BadRequestError('Já existe um malote com o código "' + codigo + '" nesta empresa.')
    }
  }

  e.next()
}, 'malotes')
