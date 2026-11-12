/**
 * Bootstrap do acesso definitivo do dono do SaaS (perfil master).
 *
 * Duas entradas com a MESMA lógica inline (o JSVM do PocketBase não compartilha
 * escopo top-level com callbacks — helpers devem viver dentro de cada callback):
 * 1. cronAdd "master_bootstrap" — roda a cada 5 minutos; se o segredo mudar, o
 *    próximo ciclo alinha a senha (auto-curador, idempotente);
 * 2. POST /backend/v1/master/bootstrap — disparo manual, EXIGINDO superuser.
 *
 * O que faz (idempotente — rodar várias vezes não duplica nem quebra):
 * 1. Garante o usuário marceloslepre@gmail.com como master:
 *    - Se ainda não existe: cria com role "master", sem cliente_id, ativo,
 *      verified, PIN "1234" e senha = valor do segredo USUARIO_MASTER.
 *    - Se já existe (o Dono/Gestor da empresa-mãe): promove a "master",
 *      preservando o histórico de registros (criado_por etc.) — nada é apagado.
 *      cliente_id é zerado (o master não pertence a empresa).
 * 2. Garante a senha = $os.getenv('USUARIO_MASTER') — lida a cada execução.
 * 3. Garante PIN "1234" no usuário master.
 * 4. Desativa (não apaga) o acesso provisório master@controleenvelopes.com.
 *
 * A senha nunca aparece em código, migração ou log — só no segredo USUARIO_MASTER.
 * Os hooks users_valida_* / users_padroniza (onRecordCreate/Update) também rodam
 * em $app.save e são satisfeitos (PIN 4-6 dígitos, role != caixa).
 */

// 1. Gatilho automático: a cada 5 minutos (idempotente: se nada muda, não salva).
cronAdd('master_bootstrap', '*/5 * * * *', () => {
  // --- Senha do segredo (nunca em texto puro no código) ---
  const senhaMaster = $os.getenv('USUARIO_MASTER') || ''
  if (!senhaMaster) {
    // Sem log de erro a cada 5 min: só avisa e sai (pode ser ambiente sem segredo).
    return
  }

  // --- Garante o usuário master definitivo ---
  let masterUser = null
  try {
    masterUser = $app.findAuthRecordByEmail('_pb_users_auth_', 'marceloslepre@gmail.com')
  } catch (_) {
    masterUser = null
  }

  let alteracoes = []
  if (!masterUser) {
    const usersCol = $app.findCollectionByNameOrId('_pb_users_auth_')
    masterUser = new Record(usersCol)
    masterUser.setEmail('marceloslepre@gmail.com')
    masterUser.set('username', 'marceloslepre')
    masterUser.set('name', 'Marcelo Lepre')
    masterUser.set('role', 'master')
    masterUser.set('cliente_id', '')
    masterUser.set('pin', '1234')
    masterUser.set('ativo', true)
    masterUser.setVerified(true)
    masterUser.setPassword(senhaMaster)
    $app.save(masterUser)
    alteracoes.push('usuario master criado')
  } else {
    // Usuário existente (ex.: o Dono/Gestor da empresa-mãe) é promovido a master,
    // mantendo nome/username e todo o histórico de registros já criados por ele.
    if (masterUser.getString('role') !== 'master') {
      masterUser.set('role', 'master')
      alteracoes.push('role=master')
    }
    if (masterUser.getString('cliente_id') !== '') {
      masterUser.set('cliente_id', '')
      alteracoes.push('cliente_id limpo')
    }
    if (masterUser.getString('pin') !== '1234') {
      masterUser.set('pin', '1234')
      alteracoes.push('pin=1234')
    }
    if (!masterUser.getBool('ativo')) {
      masterUser.set('ativo', true)
      alteracoes.push('ativo=true')
    }
    if (!masterUser.verified()) {
      masterUser.setVerified(true)
      alteracoes.push('verified=true')
    }
    if (alteracoes.length > 0) {
      masterUser.setPassword(senhaMaster)
      alteracoes.push('senha alinhada ao segredo USUARIO_MASTER')
      $app.save(masterUser)
    }
  }

  // --- Desativa (não apaga) o acesso provisório ---
  let provisorioDesativado = false
  try {
    const provisorio = $app.findAuthRecordByEmail('_pb_users_auth_', 'master@controleenvelopes.com')
    if (provisorio.getBool('ativo') !== false) {
      provisorio.set('ativo', false)
      $app.save(provisorio)
      provisorioDesativado = true
    }
  } catch (_) {
    // Provisório não existe (base nova/replay de migração): nada a fazer.
  }

  if (alteracoes.length > 0 || provisorioDesativado) {
    const resumo = alteracoes.join(', ') + (provisorioDesativado ? '; provisorio desativado' : '')
    console.log('master_bootstrap: ' + resumo)
  }
})

// 2. Disparo manual (superuser-only), para alinhar sem esperar o próximo ciclo.
routerAdd('POST', '/backend/v1/master/bootstrap', (e) => {
  $apis.requireSuperuserAuth(e)

  // --- Senha do segredo (nunca em texto puro no código) ---
  const senhaMaster = $os.getenv('USUARIO_MASTER') || ''
  if (!senhaMaster) {
    return e.json(400, {
      ok: false,
      mensagem: 'segredo USUARIO_MASTER não configurado',
    })
  }

  // --- Garante o usuário master definitivo ---
  let masterUser = null
  try {
    masterUser = $app.findAuthRecordByEmail('_pb_users_auth_', 'marceloslepre@gmail.com')
  } catch (_) {
    masterUser = null
  }

  let alteracoes = []
  if (!masterUser) {
    const usersCol = $app.findCollectionByNameOrId('_pb_users_auth_')
    masterUser = new Record(usersCol)
    masterUser.setEmail('marceloslepre@gmail.com')
    masterUser.set('username', 'marceloslepre')
    masterUser.set('name', 'Marcelo Lepre')
    masterUser.set('role', 'master')
    masterUser.set('cliente_id', '')
    masterUser.set('pin', '1234')
    masterUser.set('ativo', true)
    masterUser.setVerified(true)
    masterUser.setPassword(senhaMaster)
    $app.save(masterUser)
    alteracoes.push('usuario master criado')
  } else {
    if (masterUser.getString('role') !== 'master') {
      masterUser.set('role', 'master')
      alteracoes.push('role=master')
    }
    if (masterUser.getString('cliente_id') !== '') {
      masterUser.set('cliente_id', '')
      alteracoes.push('cliente_id limpo')
    }
    if (masterUser.getString('pin') !== '1234') {
      masterUser.set('pin', '1234')
      alteracoes.push('pin=1234')
    }
    if (!masterUser.getBool('ativo')) {
      masterUser.set('ativo', true)
      alteracoes.push('ativo=true')
    }
    if (!masterUser.verified()) {
      masterUser.setVerified(true)
      alteracoes.push('verified=true')
    }
    if (alteracoes.length > 0) {
      masterUser.setPassword(senhaMaster)
      alteracoes.push('senha alinhada ao segredo USUARIO_MASTER')
      $app.save(masterUser)
    }
  }

  // --- Desativa (não apaga) o acesso provisório ---
  let provisorioDesativado = false
  try {
    const provisorio = $app.findAuthRecordByEmail('_pb_users_auth_', 'master@controleenvelopes.com')
    if (provisorio.getBool('ativo') !== false) {
      provisorio.set('ativo', false)
      $app.save(provisorio)
      provisorioDesativado = true
    }
  } catch (_) {
    // Provisório não existe (base nova/replay de migração): nada a fazer.
  }

  const resumo = alteracoes.join(', ') + (provisorioDesativado ? '; provisorio desativado' : '')
  console.log('master_bootstrap: ' + (resumo || 'nada a alterar'))
  return e.json(200, {
    ok: true,
    mensagem: resumo || 'nada a alterar',
    master_email: 'marceloslepre@gmail.com',
  })
})
