/// <reference path="../pb_data/types.d.ts" />

// 0009 — Garante preenchimento de username de todos os usuários a partir do e-mail
migrate(
  (app) => {
    try {
      app
        .db()
        .newQuery(`
          UPDATE users
          SET username = LOWER(
            CASE
              WHEN INSTR(email, '@') > 1 THEN SUBSTR(email, 1, INSTR(email, '@') - 1)
              ELSE email
            END
          )
          WHERE (username IS NULL OR TRIM(username) = '')
            AND email IS NOT NULL
            AND email != ''
            AND email NOT LIKE '%@controle.internal'
        `)
        .execute()
    } catch (err) {
      console.log('0009 update username SQL: ' + err)
    }

    try {
      const todos = app.findRecordsByFilter('users', '', '', 0, 0)
      for (const u of todos) {
        const usernameAtual = u.getString('username') || ''
        if (!usernameAtual.trim()) {
          const email = u.getString('email') || ''
          if (email && !email.endsWith('@controle.internal') && email.includes('@')) {
            const prefixo = email.split('@')[0].trim().toLowerCase()
            if (prefixo) {
              u.set('username', prefixo)
              try {
                app.save(u)
              } catch (e) {
                console.log('0009 save username ' + u.id + ': ' + e)
              }
            }
          }
        }
      }
    } catch (err) {
      console.log('0009 fallback loop: ' + err)
    }
  },
  (app) => {
    // Reversão no-op
  },
)
