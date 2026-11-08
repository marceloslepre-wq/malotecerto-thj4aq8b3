/// <reference path="../pb_data/types.d.ts" />
// Habilita o "Manage rule" da coleção users para o papel gestor:
// permite que o Gestor altere e-mail/senha de outro usuário sem oldPassword
// (comportamento de "Manage access" do PocketBase para coleções auth).
migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('users')
    col.manageRule = '@request.auth.role = "gestor"'
    app.save(col)
  },
  (app) => {
    const col = app.findCollectionByNameOrId('users')
    col.manageRule = null
    app.save(col)
  },
)
