onRecordCreateRequest((e) => {
  const auth = e.auth
  if (!auth || auth.id === '') {
    throw new ForbiddenError('Faça login para registrar um fechamento.')
  }

  const role = auth.getString('role')
  if (role !== 'caixa' && role !== 'gestor' && role !== 'dono') {
    throw new ForbiddenError('Apenas Caixa ou Gestor podem registrar fechamentos.')
  }

  // No backend, ao criar o fechamento, preencha a loja a partir do cadastro do usuário logado.
  // Não confie no valor enviado pela tela. Para gestor/dono sem loja no cadastro, permite a loja informada.
  let lojaUsuario = ''
  try {
    const userRec = $app.findRecordById('users', auth.id)
    lojaUsuario = userRec.getString('loja')
  } catch (_) {
    lojaUsuario = auth.getString('loja')
  }

  if (!lojaUsuario && (role === 'gestor' || role === 'dono')) {
    lojaUsuario = e.record.getString('loja')
  }

  if (role === 'caixa' && !lojaUsuario) {
    throw new BadRequestError('Seu usuário não possui loja vinculada. Fale com o Gestor.')
  }
  if (!lojaUsuario) {
    throw new BadRequestError('Informe a loja do fechamento.')
  }
  e.record.set('loja', lojaUsuario)

  // criado_por é sempre o usuário logado
  e.record.set('criado_por', auth.id)

  // Preenche cliente_id a partir do usuário autenticado ou da loja
  let clienteId = ''
  try {
    const userRec = $app.findRecordById('users', auth.id)
    clienteId = userRec.getString('cliente_id')
  } catch (_) {
    clienteId = auth.getString('cliente_id')
  }
  if (!clienteId && lojaUsuario) {
    try {
      const lojaRec = $app.findRecordById('lojas', lojaUsuario)
      clienteId = lojaRec.getString('cliente_id')
    } catch (_) {}
  }
  if (clienteId) {
    e.record.set('cliente_id', clienteId)
  }

  // data_movimento é DATA CALENDÁRIO: grava exatamente o dia selecionado na
  // tela ("yyyy-mm-dd"), sempre como meia-noite UTC — nunca um dia deslocado
  // pela serialização de fuso de algum cliente. O resto da string (hora/fuso)
  // é descartado; só o dia calendário importa.
  const brutoDataMovimento = e.record.getString('data_movimento')
  if (brutoDataMovimento) {
    const m = brutoDataMovimento.trim().match(/^(\d{4})-(\d{2})-(\d{2})/)
    if (m) {
      const normalizado = m[1] + '-' + m[2] + '-' + m[3] + ' 00:00:00.000Z'
      if (normalizado !== brutoDataMovimento) {
        e.record.set('data_movimento', normalizado)
      }
    }
  }

  e.next()
}, 'fechamentos')
