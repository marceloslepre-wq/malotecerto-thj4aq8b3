/// <reference path="../pb_data/types.d.ts" />

/**
 * 0037_promove_usuario_master_definitivo.js
 *
 * Substitui (de forma determinística) o bootstrap feito pelo hook
 * master_bootstrap.pb.js (cron/rota), que nunca executou de forma confiável.
 *
 * O que faz (idempotente — rodar de novo é no-op):
 * 1. Promove marceloslepre@gmail.com (id ey1dluu0i9jfhjs) a master:
 *    role='master', cliente_id='' (master não pertence a empresa), ativo=true,
 *    verified=true, pin='1234' e senha = valor do segredo USUARIO_MASTER
 *    (lida com $os.getenv — a senha NUNCA vai em código, log ou texto).
 *    Se o usuário não existir na base (replay em cópia vazia), cria-o.
 * 2. Desativa (ativo=false, sem apagar) o usuário provisório
 *    master@controleenvelopes.com criado na migração 0036.
 *
 * Tudo inline dentro do callback da migração (helpers top-level quebram o JSVM).
 */

migrate(
  (app) => {
    // ─────────────────────────────────────────────────────────────
    // 1. Garantir o usuário master definitivo (marceloslepre@gmail.com)
    // ─────────────────────────────────────────────────────────────
    const senhaMaster = $os.getenv('USUARIO_MASTER') || ''

    let master = null
    try {
      master = app.findAuthRecordByEmail('_pb_users_auth_', 'marceloslepre@gmail.com')
    } catch (_) {
      master = null
    }

    if (!master) {
      // Base nova/replay: usuário não existe — cria com o papel master.
      if (!senhaMaster) {
        console.log(
          '0037: marceloslepre@gmail.com não existe e segredo USUARIO_MASTER ausente — usuário não criado',
        )
      } else {
        const usersCol = app.findCollectionByNameOrId('_pb_users_auth_')
        const novo = new Record(usersCol)
        novo.setEmail('marceloslepre@gmail.com')
        novo.set('username', 'marceloslepre')
        novo.set('name', 'Marcelo Lepre')
        novo.set('role', 'master')
        novo.set('cliente_id', '')
        novo.set('pin', '1234')
        novo.set('ativo', true)
        novo.setVerified(true)
        novo.setPassword(senhaMaster)
        app.save(novo)
        console.log('0037: usuario master marceloslepre@gmail.com criado')
      }
    } else {
      // Usuário existente (Dono/Gestor da empresa-mãe): promove preservando histórico.
      let alterou = false
      if (master.getString('role') !== 'master') {
        master.set('role', 'master')
        alterou = true
      }
      if (master.getString('cliente_id') !== '') {
        master.set('cliente_id', '')
        alterou = true
      }
      if (master.getString('pin') !== '1234') {
        master.set('pin', '1234')
        alterou = true
      }
      if (!master.getBool('ativo')) {
        master.set('ativo', true)
        alterou = true
      }
      if (!master.verified()) {
        master.setVerified(true)
        alterou = true
      }
      if (senhaMaster) {
        // Reaplica a senha do segredo (idempotente: hash bcrypt salgado, sempre regravável).
        master.setPassword(senhaMaster)
        alterou = true
      }
      if (alterou) {
        app.save(master)
        console.log(
          '0037: marceloslepre@gmail.com promovido a master (role/cliente_id/pin/ativo/verified/senha)',
        )
      }
    }

    // ─────────────────────────────────────────────────────────────
    // 2. Desativar (sem apagar) o acesso provisório master@controleenvelopes.com
    // ─────────────────────────────────────────────────────────────
    try {
      const provisorio = app.findAuthRecordByEmail(
        '_pb_users_auth_',
        'master@controleenvelopes.com',
      )
      if (provisorio.getBool('ativo') !== false) {
        provisorio.set('ativo', false)
        app.save(provisorio)
        console.log('0037: usuario provisorio master@controleenvelopes.com desativado')
      }
    } catch (_) {
      // Provisório não existe (base nova/replay): nada a fazer.
    }
  },
  (app) => {
    // Reversão: restaura o estado anterior (role gestor na empresa-mãe) e reativa o provisório.
    try {
      const master = app.findAuthRecordByEmail('_pb_users_auth_', 'marceloslepre@gmail.com')
      master.set('role', 'gestor')
      master.set('cliente_id', 'v8dzdhw7smiou73')
      app.save(master)
    } catch (_) {}
    try {
      const provisorio = app.findAuthRecordByEmail(
        '_pb_users_auth_',
        'master@controleenvelopes.com',
      )
      provisorio.set('ativo', true)
      app.save(provisorio)
    } catch (_) {}
  },
)
