/// <reference path="../pb_data/types.d.ts" />

/**
 * 0040_perfis_customizaveis.js
 *
 * Perfis de acesso customizáveis por empresa (multi-tenant):
 * 1. Cria a coleção "perfis" com:
 *    - nome (text, required)
 *    - descricao (text)
 *    - cliente_id (relation empresa, opcional — perfis do sistema global da empresa)
 *    - sistema (bool, default false — true nos 5 perfis embutidos)
 *    - permissoes (json — lista de telas/ações que o perfil pode acessar)
 *    - ativo (bool, default true)
 *    Regras: leitura autenticada da mesma empresa; criação/edição só gestor
 *    (ou gestor da empresa-mãe para os perfis globais); sem delete.
 *    Unicidade de nome dentro do mesmo cliente_id.
 * 2. Adiciona campo relation "perfil" (maxSelect 1, opcional) em users.
 *    O campo "role" (text/select) é MANTIDO — hook sincroniza role com o
 *    slug do perfil escolhido.
 * 3. Seed idempotente dos 5 perfis do sistema para CADA empresa existente,
 *    replicando as permissões que cada papel tem hoje:
 *    master (global), gestor, caixa, motorista, financeiro.
 */

migrate(
  (app) => {
    // ─────────────────────────────────────────────────────────────
    // 1. Coleção "perfis"
    // ─────────────────────────────────────────────────────────────
    let perfisCol
    try {
      perfisCol = app.findCollectionByNameOrId('perfis')
    } catch (_) {
      perfisCol = null
    }

    if (!perfisCol) {
      const empresaId = app.findCollectionByNameOrId('empresa').id

      perfisCol = new Collection({
        name: 'perfis',
        type: 'base',
        listRule:
          '@request.auth.id != "" && (cliente_id = @request.auth.cliente_id || @request.auth.role = "master")',
        viewRule:
          '@request.auth.id != "" && (cliente_id = @request.auth.cliente_id || @request.auth.role = "master")',
        createRule:
          '@request.auth.role = "gestor" && @request.auth.cliente_id != "" && cliente_id = @request.auth.cliente_id',
        updateRule:
          '@request.auth.role = "gestor" && @request.auth.cliente_id != "" && cliente_id = @request.auth.cliente_id',
        deleteRule: null,
        fields: [
          { name: 'nome', type: 'text', required: true, max: 100 },
          { name: 'slug', type: 'text', max: 100 },
          { name: 'descricao', type: 'text', max: 300 },
          {
            name: 'cliente_id',
            type: 'relation',
            collectionId: empresaId,
            maxSelect: 1,
            required: false,
          },
          { name: 'sistema', type: 'bool' },
          { name: 'permissoes', type: 'json' },
          { name: 'ativo', type: 'bool' },
          { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
          { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
        ],
        indexes: ['CREATE UNIQUE INDEX idx_perfis_cliente_nome ON perfis (cliente_id, nome)'],
      })
      app.save(perfisCol)
    }

    // Garantias em re-execução: campos e regras mínimas
    if (!perfisCol.fields.getByName('permissoes')) {
      perfisCol.fields.add(new JSONField({ name: 'permissoes', maxSize: 2000000 }))
    }
    if (!perfisCol.fields.getByName('slug')) {
      perfisCol.fields.add(new TextField({ name: 'slug', max: 100 }))
    }
    if (!perfisCol.fields.getByName('sistema')) {
      perfisCol.fields.add(new BoolField({ name: 'sistema' }))
    }
    if (!perfisCol.fields.getByName('ativo')) {
      perfisCol.fields.add(new BoolField({ name: 'ativo' }))
    }
    app.save(perfisCol)

    // ─────────────────────────────────────────────────────────────
    // 2. Campo relation "perfil" em users (maxSelect 1, opcional)
    // ─────────────────────────────────────────────────────────────
    const usersCol = app.findCollectionByNameOrId('users')
    if (!usersCol.fields.getByName('perfil')) {
      usersCol.fields.add(
        new RelationField({
          name: 'perfil',
          collectionId: perfisCol.id,
          maxSelect: 1,
          required: false,
          cascadeDelete: false,
        }),
      )
      app.save(usersCol)
    }

    // ─────────────────────────────────────────────────────────────
    // 3. Seed idempotente: 5 perfis do sistema por empresa
    //    (master é global — sem cliente_id, usado apenas como referência)
    // ─────────────────────────────────────────────────────────────
    const PERMISSOES_POR_PERFIL = {
      master: ['inicio', 'meus_volumes', 'perfil'],
      gestor: [
        'inicio',
        'alertas',
        'onde_estao',
        'entregas',
        'malotes',
        'historico',
        'relatorios',
        'receber',
        'meus_volumes',
        'usuarios',
        'configuracoes',
        'perfil',
        'entregar',
        'fechamento',
        'entrega_comprovante',
      ],
      caixa: ['inicio', 'meus_volumes', 'perfil', 'entregar', 'fechamento', 'entrega_comprovante'],
      motorista: ['inicio', 'meus_volumes', 'perfil', 'entregar', 'receber', 'entrega_comprovante'],
      financeiro: [
        'inicio',
        'meus_volumes',
        'perfil',
        'entregar',
        'receber',
        'entrega_comprovante',
      ],
    }

    const SLUGS = {
      master: 'Master (SaaS)',
      gestor: 'Gestor',
      caixa: 'Caixa',
      motorista: 'Motorista',
      financeiro: 'Financeiro',
    }

    // Empresas existentes (a empresa-mãe incluída)
    const empresas = app.findRecordsByFilter('empresa', '', '-created', 500, 0)

    for (let i = 0; i < empresas.length; i++) {
      const empresa = empresas[i]
      const clienteId = empresa.id

      // perfis do sistema já existentes para esta empresa
      let existentes = []
      try {
        existentes = app.findRecordsByFilter('perfis', 'sistema = true', '', 500, 0)
      } catch (_) {
        existentes = []
      }
      const nomesExistentes = {}
      for (let j = 0; j < existentes.length; j++) {
        nomesExistentes[existentes[j].getString('slug')] = existentes[j]
      }

      // Cada slug do sistema (menos master) é semeado por empresa
      const slugsSistema = ['gestor', 'caixa', 'motorista', 'financeiro']
      for (let s = 0; s < slugsSistema.length; s++) {
        const slug = slugsSistema[s]
        if (nomesExistentes[slug]) continue

        const rec = new Record(perfisCol)
        rec.set('nome', SLUGS[slug])
        rec.set('slug', slug)
        rec.set('descricao', 'Perfil do sistema — não remover.')
        rec.set('cliente_id', clienteId)
        rec.set('sistema', true)
        rec.set('ativo', true)
        rec.set('permissoes', JSON.stringify(PERMISSOES_POR_PERFIL[slug]))
        app.save(rec)
      }
    }

    // Perfil master global (sem cliente_id): referência para o dono do SaaS
    let masterExiste = []
    try {
      masterExiste = app.findRecordsByFilter('perfis', "slug = 'master'", '', 1, 0)
    } catch (_) {
      masterExiste = []
    }
    if (masterExiste.length === 0) {
      const rec = new Record(perfisCol)
      rec.set('nome', SLUGS.master)
      rec.set('slug', 'master')
      rec.set('descricao', 'Dono do SaaS — painel /master.')
      rec.set('cliente_id', '') // global
      rec.set('sistema', true)
      rec.set('ativo', true)
      rec.set('permissoes', JSON.stringify(PERMISSOES_POR_PERFIL.master))
      app.save(rec)
    }
  },
  (app) => {
    // Revert: remove a coleção e o campo relation de users
    try {
      const usersCol = app.findCollectionByNameOrId('users')
      if (usersCol.fields.getByName('perfil')) {
        usersCol.fields.removeByName('perfil')
        app.save(usersCol)
      }
    } catch (_) {}
    try {
      app.delete(app.findCollectionByNameOrId('perfis'))
    } catch (_) {}
  },
)
