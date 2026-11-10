/// <reference path="../pb_data/types.d.ts" />

/**
 * 0036_perfil_master_e_catalogo_planos.js
 *
 * 1. Adiciona o papel 'master' ao campo select role na coleção users.
 * 2. Atualiza regras de acesso das coleções para suportar o papel 'master':
 *    - users: role master pode listar/ver/atualizar usuários master ou ter acesso a seu próprio usuário
 *    - empresa: master pode listar/ver todas as empresas para o painel /master
 * 3. Cria a coleção global 'plano' (SaaS):
 *    - nome (text, required)
 *    - descricao (text)
 *    - valor_mensal (number)
 *    - limite_usuarios (number)
 *    - limite_lojas (number)
 *    - ativo (bool, default true)
 *    - exclusivo_master (bool, default false)
 *    - cliente_id (relation para empresa, opcional/vazio)
 *    - regras: list/view para master (@request.auth.role = 'master'), create/update só master, delete null
 * 4. Cria a coleção global 'licenca' (SaaS):
 *    - empresa (relation para 'empresa', required, maxSelect 1)
 *    - plano (relation para 'plano', required, maxSelect 1)
 *    - data_inicio (date)
 *    - data_fim (date)
 *    - status (select: ativa, expirada, cancelada, teste)
 *    - ativo (bool)
 *    - cliente_id (relation para 'empresa', opcional)
 *    - regras: list/view/create/update restrita a master (@request.auth.role = 'master'), delete null
 * 5. Cria plano de exemplo "Plano Único" caso nenhum plano exista.
 * 6. Cria usuário master provisório no banco:
 *    - email: 'master@controleenvelopes.com'
 *    - senha: 'Master@2024'
 *    - nome: 'Master'
 *    - role: 'master'
 *    - pin: '0000'
 *    - ativo: true
 *    - cliente_id: '' (vazio)
 */

migrate(
  (app) => {
    // ─────────────────────────────────────────────────────────────
    // 1. Adicionar valor 'master' ao select 'role' na coleção users
    // ─────────────────────────────────────────────────────────────
    const usersCol = app.findCollectionByNameOrId('_pb_users_auth_')
    const roleField = usersCol.fields.getByName('role')
    if (roleField) {
      const valores = roleField.values || []
      if (!valores.includes('master')) {
        valores.push('master')
        roleField.values = valores
        usersCol.fields.add(roleField)
      }
    }

    // Atualiza regras de users para permitir que master consulte seu próprio registro
    // e gerencie contas caso necessário sem exigir cliente_id
    usersCol.listRule =
      '@request.auth.id != "" && (@request.auth.role = "master" || (cliente_id = @request.auth.cliente_id && (@request.auth.role = "gestor" || id = @request.auth.id)))'
    usersCol.viewRule =
      '@request.auth.id != "" && (@request.auth.role = "master" || (cliente_id = @request.auth.cliente_id && (@request.auth.role = "gestor" || id = @request.auth.id)))'
    // Update de users: master pode atualizar seu próprio usuário
    usersCol.updateRule =
      '(@request.auth.role = "master" && id = @request.auth.id) || ((@request.auth.role = "gestor" || id = @request.auth.id) && cliente_id = @request.auth.cliente_id && (@request.auth.role = "gestor" || (@request.body.role:changed = false && @request.body.ativo:changed = false && @request.body.loja:changed = false)))'

    app.save(usersCol)

    // ─────────────────────────────────────────────────────────────
    // 2. Atualizar regras da coleção 'empresa' para master poder listar
    // ─────────────────────────────────────────────────────────────
    const empresaCol = app.findCollectionByNameOrId('empresa')
    empresaCol.listRule =
      '@request.auth.id != "" && (@request.auth.role = "master" || @request.auth.cliente_id = "v8dzdhw7smiou73" || id = @request.auth.cliente_id)'
    empresaCol.viewRule =
      '@request.auth.id != "" && (@request.auth.role = "master" || @request.auth.cliente_id = "v8dzdhw7smiou73" || id = @request.auth.cliente_id)'
    // Criação/edição de empresas: gestor da mãe ou master
    empresaCol.createRule =
      '@request.auth.role = "master" || (@request.auth.role = "gestor" && @request.auth.cliente_id = "v8dzdhw7smiou73")'
    empresaCol.updateRule =
      '@request.auth.role = "master" || (@request.auth.role = "gestor" && @request.auth.cliente_id = "v8dzdhw7smiou73")'
    app.save(empresaCol)

    // ─────────────────────────────────────────────────────────────
    // 3. Criar coleção 'plano' se não existir
    // ─────────────────────────────────────────────────────────────
    let planoCol
    try {
      planoCol = app.findCollectionByNameOrId('plano')
    } catch (_) {
      planoCol = new Collection({
        name: 'plano',
        type: 'base',
        listRule: '@request.auth.id != "" && @request.auth.role = "master"',
        viewRule: '@request.auth.id != "" && @request.auth.role = "master"',
        createRule: '@request.auth.role = "master"',
        updateRule: '@request.auth.role = "master"',
        deleteRule: null,
        fields: [
          { name: 'nome', type: 'text', required: true },
          { name: 'descricao', type: 'text' },
          { name: 'valor_mensal', type: 'number' },
          { name: 'limite_usuarios', type: 'number' },
          { name: 'limite_lojas', type: 'number' },
          { name: 'ativo', type: 'bool' },
          { name: 'exclusivo_master', type: 'bool' },
          {
            name: 'cliente_id',
            type: 'relation',
            collectionId: empresaCol.id,
            maxSelect: 1,
            required: false,
          },
          { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
          { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
        ],
        indexes: ['CREATE INDEX idx_plano_nome ON plano (nome)'],
      })
      app.save(planoCol)
    }

    const planoId = app.findCollectionByNameOrId('plano').id

    // ─────────────────────────────────────────────────────────────
    // 4. Criar coleção 'licenca' se não existir
    // ─────────────────────────────────────────────────────────────
    let licencaCol
    try {
      licencaCol = app.findCollectionByNameOrId('licenca')
    } catch (_) {
      licencaCol = new Collection({
        name: 'licenca',
        type: 'base',
        listRule: '@request.auth.id != "" && @request.auth.role = "master"',
        viewRule: '@request.auth.id != "" && @request.auth.role = "master"',
        createRule: '@request.auth.role = "master"',
        updateRule: '@request.auth.role = "master"',
        deleteRule: null,
        fields: [
          {
            name: 'empresa',
            type: 'relation',
            collectionId: empresaCol.id,
            maxSelect: 1,
            required: true,
          },
          {
            name: 'plano',
            type: 'relation',
            collectionId: planoId,
            maxSelect: 1,
            required: true,
          },
          { name: 'data_inicio', type: 'date' },
          { name: 'data_fim', type: 'date' },
          {
            name: 'status',
            type: 'select',
            values: ['ativa', 'expirada', 'cancelada', 'teste'],
            maxSelect: 1,
          },
          { name: 'ativo', type: 'bool' },
          {
            name: 'cliente_id',
            type: 'relation',
            collectionId: empresaCol.id,
            maxSelect: 1,
            required: false,
          },
          { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
          { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
        ],
        indexes: [
          'CREATE INDEX idx_licenca_empresa ON licenca (empresa)',
          'CREATE INDEX idx_licenca_plano ON licenca (plano)',
          'CREATE INDEX idx_licenca_status ON licenca (status)',
        ],
      })
      app.save(licencaCol)
    }

    // ─────────────────────────────────────────────────────────────
    // 5. Seed de exemplo idempotente: "Plano Único"
    // ─────────────────────────────────────────────────────────────
    try {
      const planosExistentes = app.findRecordsByFilter('plano', '', '', 1, 0)
      if (planosExistentes.length === 0) {
        const planoSeed = new Record(app.findCollectionByNameOrId('plano'))
        planoSeed.set('nome', 'Plano Único')
        planoSeed.set('descricao', 'Acesso completo ao sistema Controle de Envelopes & Malotes')
        planoSeed.set('valor_mensal', 299)
        planoSeed.set('limite_usuarios', 20)
        planoSeed.set('limite_lojas', 5)
        planoSeed.set('ativo', true)
        planoSeed.set('exclusivo_master', false)
        app.save(planoSeed)
      }
    } catch (e) {
      console.log('Aviso ao semear plano inicial: ' + e)
    }

    // ─────────────────────────────────────────────────────────────
    // 6. Criar Usuário Master Provisório
    //    E-mail: master@controleenvelopes.com
    //    Senha: Master@2024
    //    PIN: 0000
    //    Role: master
    //    cliente_id: '' (sem empresa)
    // ─────────────────────────────────────────────────────────────
    const masterEmail = 'master@controleenvelopes.com'
    try {
      const existing = app.findAuthRecordByEmail('_pb_users_auth_', masterEmail)
      existing.set('role', 'master')
      existing.set('name', 'Master')
      existing.set('pin', '0000')
      existing.set('ativo', true)
      existing.set('cliente_id', '')
      app.save(existing)
    } catch (_) {
      const usersAuthCol = app.findCollectionByNameOrId('_pb_users_auth_')
      const masterUser = new Record(usersAuthCol)
      masterUser.setEmail(masterEmail)
      masterUser.setPassword('Master@2024')
      masterUser.setVerified(true)
      masterUser.set('name', 'Master')
      masterUser.set('username', 'master')
      masterUser.set('role', 'master')
      masterUser.set('pin', '0000')
      masterUser.set('ativo', true)
      masterUser.set('cliente_id', '')
      app.save(masterUser)
    }
  },
  (app) => {
    // Reversão
    try {
      const master = app.findAuthRecordByEmail('_pb_users_auth_', 'master@controleenvelopes.com')
      app.delete(master)
    } catch (_) {}
    try {
      const licencaCol = app.findCollectionByNameOrId('licenca')
      app.delete(licencaCol)
    } catch (_) {}
    try {
      const planoCol = app.findCollectionByNameOrId('plano')
      app.delete(planoCol)
    } catch (_) {}
  },
)
