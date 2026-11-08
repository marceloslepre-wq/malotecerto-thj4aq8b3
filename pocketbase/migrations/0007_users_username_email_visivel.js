/// <reference path="../pb_data/types.d.ts" />

// 0007 — username como identidade de login + e-mails visíveis/editáveis.
//
// IMPORTANTE (lição da rodada anterior): o índice da collection NÃO aceita
// "WHERE" parcial (a aplicação da migração falhava com
// "Failed to create index idx_users_username - SQL logic error: near \"WHERE\"").
// O índice único parcial é criado aqui com SQL bruto (raw), dentro do Run,
// fora do schema da collection. A migração é idempotente.
migrate(
  (app) => {
    const users = app.findCollectionByNameOrId('_pb_users_auth_')

    // ── 1) Campo username (texto, opcional, único) ──────────────────────────
    if (!users.fields.getByName('username')) {
      users.fields.add(new TextField({ name: 'username', min: 3, max: 64 }))
      app.save(users)
    }

    // ── 2) Índice único PARCIAL via SQL bruto (não vai no schema da collection,
    //       porque o PocketBase rejeita índice com WHERE no addIndex) ────────
    const uniqueIdx =
      "CREATE UNIQUE INDEX IF NOT EXISTS idx_users_username ON users (username) WHERE username != ''"
    try {
      app.db().newQuery(uniqueIdx).execute()
    } catch (err) {
      console.log('idx_users_username: ' + err)
    }
    // Índice de lookup rápido por username (idempotente via IF NOT EXISTS)
    try {
      app
        .db()
        .newQuery('CREATE INDEX IF NOT EXISTS idx_users_username_lookup ON users (username)')
        .execute()
    } catch (err) {
      console.log('idx_users_username_lookup: ' + err)
    }

    // ── 3) Identity fields: e-mail + username ───────────────────────────────
    try {
      users.identityFields = ['email', 'username']
      app.save(users)
    } catch (err) {
      console.log('identityFields nao suportado nesta versao: ' + err)
    }

    // ── 4) Backfill: e-mail com typo "gilvan@email.oom" → "gilvan@email.com"
    //       (idempotente: só age se o registro existir com o e-mail antigo)
    try {
      const gilvan = app.findFirstRecordByFilter('users', "email = 'gilvan@email.oom'")
      if (gilvan) {
        gilvan.set('email', 'gilvan@email.com')
        gilvan.set('emailVisibility', true)
        app.save(gilvan)
      }
    } catch (_) {
      // registro não existe: backfill é no-op (idempotente)
    }

    // ── 5) Backfill: emailVisibility=true e username a partir do e-mail ─────
    //       (idempotente: só mexe em quem precisa; username de e-mails
    //       sintéticos @controle.internal não é gerado)
    const todos = app.findRecordsByFilter('users', '', '', 0, 0)
    for (const u of todos) {
      let mudou = false
      if (u.getBool('emailVisibility') !== true) {
        u.set('emailVisibility', true)
        mudou = true
      }
      if (!u.getString('username')) {
        const email = u.getString('email') || ''
        if (email && !email.endsWith('@controle.internal')) {
          u.set('username', email.split('@')[0])
          mudou = true
        }
      }
      if (mudou) {
        try {
          app.save(u)
        } catch (err) {
          console.log("Nao foi possivel normalizar usuario '" + u.id + "': " + err)
        }
      }
    }
  },
  (app) => {
    const users = app.findCollectionByNameOrId('_pb_users_auth_')
    try {
      app.db().newQuery('DROP INDEX IF EXISTS idx_users_username').execute()
      app.db().newQuery('DROP INDEX IF EXISTS idx_users_username_lookup').execute()
    } catch (_) {}
    users.fields.removeByName('username')
    try {
      users.identityFields = ['email']
    } catch (_) {}
    app.save(users)
  },
)
