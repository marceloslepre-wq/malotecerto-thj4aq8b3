/// <reference path="../pb_data/types.d.ts" />

// 0012 — Diagnóstico e gravação explícita do username
migrate(
  (app) => {
    const users = app.findCollectionByNameOrId('_pb_users_auth_')
    const field = users.fields.getByName('username')
    console.log('0012: username field found = ' + !!field)

    const r = app.findFirstRecordByFilter('users', "email = 'gilvan@email.com'")
    if (r) {
      console.log('0012: gilvan record id = ' + r.id + ', email = ' + r.getString('email'))
      r.set('username', 'gilvan')
      try {
        app.save(r)
        console.log('0012: gilvan saved successfully, username now = ' + r.getString('username'))
      } catch (err) {
        console.log('0012: gilvan save error: ' + err)
      }
    }
  },
  (app) => {},
)
