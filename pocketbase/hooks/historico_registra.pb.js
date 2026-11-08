/**
 * Registra login de usuários no histórico permanente.
 */
onRecordAuthRequest((e) => {
  if (e.record) {
    try {
      const histCol = $app.findCollectionByNameOrId('historico')
      const hist = new Record(histCol)
      hist.set('usuario', e.record.id)
      hist.set('acao', 'login')
      hist.set('detalhes', 'Login efetuado com sucesso (' + e.record.getString('email') + ')')
      $app.save(hist)
    } catch (_) {}
  }
  e.next()
}, 'users')

/**
 * Registra criação de usuários no histórico permanente.
 */
onRecordAfterCreateSuccess((e) => {
  try {
    const histCol = $app.findCollectionByNameOrId('historico')
    const hist = new Record(histCol)
    let authUserId = ''
    try {
      if (e.auth && e.auth.id) authUserId = e.auth.id
    } catch (_) {}
    if (authUserId) hist.set('usuario', authUserId)

    hist.set('acao', 'cadastro_usuario')
    hist.set(
      'detalhes',
      'Usuário criado: ' +
        e.record.getString('name') +
        ' (' +
        e.record.getString('email') +
        '), papel: ' +
        e.record.getString('role'),
    )
    $app.save(hist)
  } catch (_) {}
  e.next()
}, 'users')

/**
 * Registra alteração de usuários no histórico permanente.
 */
onRecordAfterUpdateSuccess((e) => {
  try {
    const histCol = $app.findCollectionByNameOrId('historico')
    const hist = new Record(histCol)
    let authUserId = ''
    try {
      if (e.auth && e.auth.id) authUserId = e.auth.id
    } catch (_) {}
    if (authUserId) hist.set('usuario', authUserId)

    hist.set('acao', 'alteracao_usuario')
    hist.set(
      'detalhes',
      'Usuário alterado: ' +
        e.record.getString('name') +
        ' (' +
        e.record.getString('email') +
        '), ativo: ' +
        e.record.getBool('ativo') +
        ', papel: ' +
        e.record.getString('role'),
    )
    $app.save(hist)
  } catch (_) {}
  e.next()
}, 'users')

/**
 * Registra cadastro de malotes no histórico permanente.
 */
onRecordAfterCreateSuccess((e) => {
  try {
    const histCol = $app.findCollectionByNameOrId('historico')
    const hist = new Record(histCol)
    let authUserId = ''
    try {
      if (e.auth && e.auth.id) authUserId = e.auth.id
    } catch (_) {}
    if (authUserId) hist.set('usuario', authUserId)

    hist.set('acao', 'cadastro_malote')
    hist.set('malote', e.record.id)
    hist.set(
      'detalhes',
      'Malote cadastrado: código ' +
        e.record.getString('codigo') +
        ' (situação: ' +
        e.record.getString('situacao') +
        ')',
    )
    $app.save(hist)
  } catch (_) {}
  e.next()
}, 'malotes')

/**
 * Registra alteração de malotes no histórico permanente.
 */
onRecordAfterUpdateSuccess((e) => {
  try {
    const histCol = $app.findCollectionByNameOrId('historico')
    const hist = new Record(histCol)
    let authUserId = ''
    try {
      if (e.auth && e.auth.id) authUserId = e.auth.id
    } catch (_) {}
    if (authUserId) hist.set('usuario', authUserId)

    hist.set('acao', 'alteracao_malote')
    hist.set('malote', e.record.id)
    hist.set(
      'detalhes',
      'Malote alterado: código ' +
        e.record.getString('codigo') +
        ' (situação: ' +
        e.record.getString('situacao') +
        ')',
    )
    $app.save(hist)
  } catch (_) {}
  e.next()
}, 'malotes')

/**
 * Registra cadastro de volume no histórico permanente.
 */
onRecordAfterCreateSuccess((e) => {
  try {
    const histCol = $app.findCollectionByNameOrId('historico')
    const hist = new Record(histCol)
    const criadoPor = e.record.getString('criado_por')
    if (criadoPor) hist.set('usuario', criadoPor)
    hist.set('acao', 'cadastro_volume')
    hist.set('volumes_ids', e.record.id)
    const tipo = e.record.getString('tipo')
    if (tipo === 'malote_lacre') {
      const maloteId = e.record.getString('malote')
      const lacre = e.record.getString('lacre')
      if (maloteId) hist.set('malote', maloteId)
      if (lacre) hist.set('lacre', lacre)
      hist.set(
        'detalhes',
        'Volume malote cadastrado com lacre ' +
          (lacre || '—') +
          ', valor R$ ' +
          e.record.getFloat('valor'),
      )
    } else {
      hist.set(
        'detalhes',
        'Volume envelope cadastrado nº ' +
          (e.record.getString('numero_envelope') || '—') +
          ', valor R$ ' +
          e.record.getFloat('valor'),
      )
    }
    $app.save(hist)
  } catch (_) {}
  e.next()
}, 'volumes')
