onRecordAuthRequest((e) => {
  if (e.record) {
    const ativo = e.record.getBool('ativo')
    if (ativo === false) {
      throw new BadRequestError('Usuário inativo. Fale com o Dono.')
    }
  }
  e.next()
}, 'users')
