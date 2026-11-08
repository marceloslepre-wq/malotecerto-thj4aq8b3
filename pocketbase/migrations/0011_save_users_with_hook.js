/// <reference path="../pb_data/types.d.ts" />

// 0011 — Garante que todos os usuários existentes tenham o campo username gravado
migrate(
  (app) => {
    try {
      const records = app.findRecordsByFilter('users', '', '', 0, 0)
      for (const r of records) {
        const email = r.getString('email') || ''
        const username = r.getString('username') || ''
        if (!username && email && email.includes('@')) {
          const prefixo = email.split('@')[0].trim().toLowerCase()
          r.set('username', prefixo)
          r.set('emailVisibility', true)
          app.save(r)
        }
      }
    } catch (e) {
      console.log('0011 error: ' + e)
    }
  },
  (app) => {},
)
