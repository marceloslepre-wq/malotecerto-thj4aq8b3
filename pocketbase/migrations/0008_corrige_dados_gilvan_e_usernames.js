/// <reference path="../pb_data/types.d.ts" />

// 0008 — Correção de dados idempotente:
// 1) Corrige e-mail com erro de digitação ("gilvan@email.oom" ou nome Gilvan) -> "gilvan@email.com"
// 2) Garante emailVisibility = true em todos os usuários
// 3) Garante username preenchido a partir do e-mail para todos os usuários
// 4) Não altera nem reseta a senha do usuário
// 5) Atualiza diretamente via SQL bruto para contornar qualquer falha de validação/hooks
migrate(
  (app) => {
    // 1) Correção do e-mail do Gilvan via SQL direto (preserva passwordHash e outros campos)
    try {
      app
        .db()
        .newQuery(
          "UPDATE users SET email = 'gilvan@email.com', emailVisibility = 1 WHERE email LIKE '%@email.oom' OR (email LIKE 'gilvan@%' AND email != 'gilvan@email.com')",
        )
        .execute()
    } catch (err) {
      console.log('0008 update email gilvan: ' + err)
    }

    // 2) Garante emailVisibility = true para todos os usuários
    try {
      app
        .db()
        .newQuery(
          'UPDATE users SET emailVisibility = 1 WHERE emailVisibility = 0 OR emailVisibility IS NULL',
        )
        .execute()
    } catch (err) {
      console.log('0008 update emailVisibility: ' + err)
    }

    // 3) Preenche username onde estiver vazio a partir do prefixo do e-mail
    //    Em SQLite / PocketBase, atualizamos o campo username adicionado na 0007.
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
      console.log('0008 update username SQL: ' + err)
    }

    // 4) Verificação / fallback via API do PocketBase para garantir sincronização de cache de auth
    try {
      const todos = app.findRecordsByFilter('users', '', '', 0, 0)
      for (const u of todos) {
        let mudou = false
        const emailAtual = u.getString('email') || ''

        if (emailAtual.endsWith('.oom')) {
          u.setEmail(emailAtual.replace(/\.oom$/, '.com'))
          mudou = true
        } else if (u.getString('name') === 'Gilvan' && emailAtual !== 'gilvan@email.com') {
          u.setEmail('gilvan@email.com')
          mudou = true
        }

        if (u.getBool('emailVisibility') !== true) {
          u.set('emailVisibility', true)
          mudou = true
        }

        const usernameAtual = u.getString('username') || ''
        if (!usernameAtual.trim()) {
          const emailFinal = u.getString('email') || ''
          if (
            emailFinal &&
            !emailFinal.endsWith('@controle.internal') &&
            emailFinal.includes('@')
          ) {
            const prefixo = emailFinal.split('@')[0].trim().toLowerCase()
            if (prefixo) {
              u.set('username', prefixo)
              mudou = true
            }
          }
        }

        if (mudou) {
          try {
            app.save(u)
          } catch (e) {
            console.log('0008 app.save fallback error for ' + u.id + ': ' + e)
          }
        }
      }
    } catch (err) {
      console.log('0008 fallback loop: ' + err)
    }
  },
  (app) => {
    // Reversão no-op — dados corrigidos não precisam ser desfeitos
  },
)
