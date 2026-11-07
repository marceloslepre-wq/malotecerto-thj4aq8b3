onRecordCreate((e) => {
  const auth = e.requestInfo().auth
  if (!auth || auth.id === '') {
    throw new ForbiddenError('Faça login para registrar um fechamento.')
  }

  const role = auth.getString('role')
  if (role !== 'caixa' && role !== 'dono') {
    throw new ForbiddenError('Apenas Caixa ou Dono podem registrar fechamentos.')
  }

  // A loja do fechamento é sempre a loja do usuário caixa
  const lojaUsuario = auth.getString('loja')
  if (role === 'caixa' && !lojaUsuario) {
    throw new BadRequestError('Seu usuário não possui loja vinculada. Fale com o Dono.')
  }
  e.record.set('loja', lojaUsuario)

  // criado_por é sempre o usuário logado
  e.record.set('criado_por', auth.id)

  e.next()
}, 'fechamentos')
