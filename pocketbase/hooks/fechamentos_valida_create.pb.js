onRecordCreateRequest((e) => {
  const auth = e.auth
  if (!auth || auth.id === '') {
    throw new ForbiddenError('Faça login para registrar um fechamento.')
  }

  const role = auth.getString('role')
  if (role !== 'caixa' && role !== 'gestor' && role !== 'dono') {
    throw new ForbiddenError('Apenas Caixa ou Gestor podem registrar fechamentos.')
  }

  // A loja do fechamento é a loja do usuário ou a loja informada explicitamente
  let lojaUsuario = auth.getString('loja')
  if (!lojaUsuario && e.record.getString('loja')) {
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

  e.next()
}, 'fechamentos')
