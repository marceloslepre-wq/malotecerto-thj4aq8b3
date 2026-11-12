/**
 * Endpoint customizado: POST /backend/v1/master/bootstrap
 * Acesso definitivo do dono do SaaS (perfil master).
 *
 * O que faz (idempotente — pode rodar várias vezes sem duplicar nem quebrar):
 * 1. Garante o usuário marceloslepre@gmail.com como master:
 *    - Se ainda não existe: cria com role "master", sem cliente_id, ativo,
 *      verified, PIN "1234" e senha = valor do segredo USUARIO_MASTER.
 *    - Se já existe (o Dono/Gestor da empresa-mãe): promove a "master",
 *      preservando o histórico de registros (criado_por etc.) — nada é apagado.
 *      cliente_id é zerado (o master não pertence a empresa).
 * 2. Garante a senha = $os.getenv('USUARIO_MASTER') (lida a cada execução — se o
 *    segredo mudar no Skip Cloud, a próxima chamada alinha a senha).
 * 3. Garante PIN "1234" no usuário master.
 * 4. Desativa (não apaga) o acesso provisório master@controleenvelopes.com.
 *
 * Regras:
 * - A rota EXIGE superuser (Authorization com token de superuser). Nenhum usuário
 *   comum pode disparar a promoção/alteração de senha.
 * - A senha nunca aparece em código, migração ou log — só no segredo USUARIO_MASTER.
 * - Nada é apagado: o provisório só recebe ativo=false.
 *
 * Multitenant: o hook multitenant_autofill (onRecordCreateRequest, users) já trata
 * role=master sem forçar cliente_id. Aqui as gravações usam app.save direto
 * (sem request), então nenhum autofill de request roda.
 */

routerAdd('POST', '/backend/v1/master/bootstrap', (e) => {
  function jsonErro(status, mensagem) {
    return e.json(status, {
      code: status,
      message: mensagem,
      data: {},
    })
  }

  try {
    // --- Autenticação: apenas superuser ---
    $apis.requireSuperuserAuth(e)

    // --- Senha do segredo (nunca em texto puro no código) ---
    const senhaMaster = $os.getenv('USUARIO_MASTER') || ''
    if (!senhaMaster) {
      return jsonErro(500, 'Segredo USUARIO_MASTER não configurado no ambiente.')
    }

    // --- Garante o usuário master definitivo ---
    let masterUser = null
    try {
      masterUser = $app.findAuthRecordByEmail('_pb_users_auth_', 'marceloslepre@gmail.com')
    } catch (_) {
      masterUser = null
    }

    let criado = false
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
      criado = true
    } else {
      // Usuário existente (ex.: Dono/Gestor da empresa-mãe) é promovido a master,
      // mantendo nome/username e todo o histórico de registros já criados por ele.
      masterUser.set('role', 'master')
      masterUser.set('cliente_id', '')
      masterUser.set('pin', '1234')
      masterUser.set('ativo', true)
      masterUser.setVerified(true)
      masterUser.setPassword(senhaMaster)
      $app.save(masterUser)
    }

    // --- Desativa (não apaga) o acesso provisório ---
    let provisorioDesativado = false
    let provisorioJaInativo = false
    try {
      const provisorio = $app.findAuthRecordByEmail(
        '_pb_users_auth_',
        'master@controleenvelopes.com',
      )
      if (provisorio.getBool('ativo') !== false) {
        provisorio.set('ativo', false)
        $app.save(provisorio)
        provisorioDesativado = true
      } else {
        provisorioJaInativo = true
      }
    } catch (_) {
      // Provisório não existe (base nova/replay de migração): nada a fazer.
    }

    return e.json(200, {
      ok: true,
      mensagem: 'Acesso master configurado com sucesso.',
      master_email: 'marceloslepre@gmail.com',
      criado: criado,
      provisorio_desativado: provisorioDesativado,
      provisorio_ja_inativo: provisorioJaInativo,
    })
  } catch (err) {
    const msg = err && err.message ? err.message : 'Erro ao configurar o acesso master.'
    return jsonErro(400, msg)
  }
})
