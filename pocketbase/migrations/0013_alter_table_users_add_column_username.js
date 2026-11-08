/// <reference path="../pb_data/types.d.ts" />

// 0013 — Adiciona a coluna username na tabela users no SQLite e re-salva a collection
migrate(
  (app) => {
    // 1) Adicionar a coluna diretamente no SQLite físico caso não exista
    try {
      app.db().newQuery("ALTER TABLE `users` ADD COLUMN `username` TEXT DEFAULT ''").execute()
    } catch (err) {
      console.log('0013 ALTER TABLE users ADD COLUMN username: ' + err)
    }

    // 2) Assegurar que a collection users tem o campo no schema
    const users = app.findCollectionByNameOrId('_pb_users_auth_')
    if (!users.fields.getByName('username')) {
      users.fields.add(new TextField({ name: 'username', min: 3, max: 64 }))
    }
    app.save(users)

    // 3) Preencher os usernames existentes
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
      console.log('0013 update usernames SQL: ' + err)
    }
  },
  (app) => {},
)
