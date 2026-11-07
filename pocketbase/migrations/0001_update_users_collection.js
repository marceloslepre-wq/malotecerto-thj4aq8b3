migrate(
  (app) => {
    const users = app.findCollectionByNameOrId('_pb_users_auth_')

    // role: select (caixa, motorista, financeiro, dono)
    if (!users.fields.getByName('role')) {
      users.fields.add(
        new SelectField({
          name: 'role',
          required: true,
          values: ['caixa', 'motorista', 'financeiro', 'dono'],
          maxSelect: 1,
        }),
      )
    }

    // loja: relation -> lojas, maxSelect 1, opcional a nível de schema (hook valida obrigatório para caixa)
    // Nota: a coleção 'lojas' será criada na migration 0002. Para evitar erro de coleção inexistente,
    // criaremos o campo loja na migration 0002 ou após lojas existir.

    // pin: text (4 a 6 dígitos numéricos)
    if (!users.fields.getByName('pin')) {
      users.fields.add(
        new TextField({
          name: 'pin',
          required: true,
          min: 4,
          max: 6,
        }),
      )
    }

    // ativo: bool (default true) - nunca 'required: true' pois bool false seria rejeitado no PB
    if (!users.fields.getByName('ativo')) {
      users.fields.add(
        new BoolField({
          name: 'ativo',
        }),
      )
    }

    // Regras de acesso
    users.listRule = '@request.auth.role = "dono" || id = @request.auth.id'
    users.viewRule = '@request.auth.role = "dono" || id = @request.auth.id'
    users.createRule = '@request.auth.role = "dono"'
    users.updateRule =
      '(@request.auth.role = "dono" || id = @request.auth.id) && (@request.auth.role = "dono" || (@request.body.role:changed = false && @request.body.ativo:changed = false))'
    users.deleteRule = null // Ninguém apaga

    app.save(users)

    // Índices
    users.addIndex('idx_users_role', false, 'role', '')
    app.save(users)
  },
  (app) => {
    const users = app.findCollectionByNameOrId('_pb_users_auth_')
    users.removeIndex('idx_users_role')
    users.fields.removeByName('role')
    users.fields.removeByName('pin')
    users.fields.removeByName('ativo')
    app.save(users)
  },
)
