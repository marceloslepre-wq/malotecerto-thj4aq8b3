onRecordUpdate((e) => {
  const pin = e.record.getString('pin')
  if (pin && !/^\d{4,6}$/.test(pin)) {
    throw new BadRequestError('O PIN deve conter de 4 a 6 números.')
  }

  const role = e.record.getString('role')
  const loja = e.record.getString('loja')
  if (role === 'caixa' && !loja) {
    throw new BadRequestError('Informe a loja do caixa.')
  }

  // Verifica se o PIN é igual à nova senha se uma senha estiver sendo enviada
  let password = ''
  try {
    const info = e.requestInfo()
    if (info && info.body && info.body.password) {
      password = String(info.body.password)
    }
  } catch (_) {}

  if (password && password.trim() === pin.trim()) {
    throw new BadRequestError('O PIN deve ser diferente da senha.')
  }

  e.next()
}, 'users')
