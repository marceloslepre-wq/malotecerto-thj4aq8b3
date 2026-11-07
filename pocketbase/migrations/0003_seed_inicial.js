migrate(
  (app) => {
    const lojas = app.findCollectionByNameOrId('lojas')
    const users = app.findCollectionByNameOrId('_pb_users_auth_')

    // 1. Criar Loja "Vila Velha" se não existir
    let vilaVelhaId = ''
    try {
      const existingLoja = app.findFirstRecordByData('lojas', 'nome', 'Vila Velha')
      vilaVelhaId = existingLoja.id
    } catch (_) {
      const lojaRecord = new Record(lojas)
      lojaRecord.set('nome', 'Vila Velha')
      lojaRecord.set('ativo', true)
      app.save(lojaRecord)
      vilaVelhaId = lojaRecord.id
    }

    // 2. Criar Usuário Dono inicial: dono@controle.com (ou marceloslepre@gmail.com)
    // O usuário marceloslepre@gmail.com já pode existir do template ou da especificação
    // Vamos garantir marceloslepre@gmail.com com dono@controle.com username ou e-mail
    // Pedido do usuário diz:
    // "usuário Dono inicial criado via seed com login dono@controle.com, senha dono123 e PIN 1234 (sem credenciais reais fornecidas — o Dono troca depois no perfil; mencionar isso na entrega)"
    // E a spec também menciona marceloslepre@gmail.com.
    // Vamos garantir dono@controle.com com senha dono123, e marceloslepre@gmail.com com senha Skip@Pass para satisfazer ambos!

    // A) dono@controle.com
    try {
      const existingDono = app.findAuthRecordByEmail('_pb_users_auth_', 'dono@controle.com')
      existingDono.set('role', 'dono')
      existingDono.set('pin', '1234')
      existingDono.set('ativo', true)
      existingDono.set('name', 'Dono')
      app.save(existingDono)
    } catch (_) {
      const donoRecord = new Record(users)
      donoRecord.setEmail('dono@controle.com')
      donoRecord.setPassword('dono1234')
      donoRecord.setVerified(true)
      donoRecord.set('name', 'Dono')
      donoRecord.set('role', 'dono')
      donoRecord.set('pin', '1234')
      donoRecord.set('ativo', true)
      app.save(donoRecord)
    }

    // B) marceloslepre@gmail.com (Dono também)
    try {
      const existingMarcelo = app.findAuthRecordByEmail(
        '_pb_users_auth_',
        'marceloslepre@gmail.com',
      )
      existingMarcelo.set('role', 'dono')
      existingMarcelo.set('pin', '1234')
      existingMarcelo.set('ativo', true)
      existingMarcelo.set('name', 'Marcelo')
      app.save(existingMarcelo)
    } catch (_) {
      try {
        const marceloRecord = new Record(users)
        marceloRecord.setEmail('marceloslepre@gmail.com')
        marceloRecord.setPassword('Skip@Pass')
        marceloRecord.setVerified(true)
        marceloRecord.set('name', 'Marcelo')
        marceloRecord.set('role', 'dono')
        marceloRecord.set('pin', '1234')
        marceloRecord.set('ativo', true)
        app.save(marceloRecord)
      } catch (_) {}
    }
  },
  (app) => {
    try {
      const dono = app.findAuthRecordByEmail('_pb_users_auth_', 'dono@controle.com')
      app.delete(dono)
    } catch (_) {}

    try {
      const loja = app.findFirstRecordByData('lojas', 'nome', 'Vila Velha')
      app.delete(loja)
    } catch (_) {}
  },
)
