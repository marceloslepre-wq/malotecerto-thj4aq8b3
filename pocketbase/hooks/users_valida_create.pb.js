// Login duplicado: checa ANTES da gravação para devolver mensagem clara em
// pt-BR. A violação do índice UNIQUE parcial de e-mail do PocketBase responde
// 400 genérico "Failed to create record." com data vazio (o índice parcial
// com WHERE não é mapeado de volta para o campo), o que a tela exibia como
// erro sem sentido.
onRecordCreateRequest((e) => {
  const email = (e.record.getString('email') || '').trim().toLowerCase()
  const username = (e.record.getString('username') || '').trim().toLowerCase()

  const condicoes = []
  if (email) condicoes.push('email = {:email}')
  if (username) condicoes.push('username = {:username}')

  if (condicoes.length > 0) {
    let existentes = []
    try {
      existentes = $app.findRecordsByFilter('users', condicoes.join(' || '), '-created', 1, 0, {
        email: email,
        username: username,
      })
    } catch (_) {
      existentes = []
    }
    if (existentes.length > 0) {
      const existente = existentes[0]
      const duplicado =
        email && existente.getString('email') === email ? 'e-mail' : 'nome de usuário'
      const valor = duplicado === 'e-mail' ? email : username
      throw new BadRequestError(
        'Já existe um usuário cadastrado com este ' +
          duplicado +
          ' (' +
          valor +
          '). Escolha outro login.',
      )
    }
  }
  e.next()
}, 'users')

onRecordCreate((e) => {
  const pin = e.record.getString('pin')
  if (!pin || !/^\d{4,6}$/.test(pin)) {
    throw new BadRequestError('O PIN deve conter de 4 a 6 números.')
  }

  const role = e.record.getString('role')
  const loja = e.record.getString('loja')
  if (role === 'caixa' && !loja) {
    throw new BadRequestError('Informe a loja do caixa.')
  }

  // Verifica se o PIN é igual à senha informada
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
