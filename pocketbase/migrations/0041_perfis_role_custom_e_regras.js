/// <reference path="../pb_data/types.d.ts" />

/**
 * 0041_perfis_role_custom_e_regras.js
 *
 * Correções sobre a 0040 para suportar perfis customizados de verdade:
 *
 * 1. users.role é SELECT com valores fixos (caixa|motorista|financeiro|gestor|master):
 *    um slug customizado não cabe. Adiciona o valor "custom" ao select; o hook
 *    de sync grava role="custom" para perfis não-sistema e preserva o perfil
 *    (relation users.perfil) como fonte de verdade.
 *
 * 2. Regra de update de users: a cláusula "(role = gestor || id = auth.id)"
 *    deixava o PRÓPRIO usuário trocar o próprio role/perfil. Blinda: os campos
 *    role/perfil/ativo/pin/loja só mudam via gestor (ou master).
 *
 * 3. Seeds da 0040 não criavam o perfil "Gestor" (findRecordsByFilter sem sort
 *    não retornava no JSVM) e o filtro não isola por empresa: completa os
 *    perfis do sistema que faltam por empresa, checando por cliente_id+slug.
 */

migrate(
  (app) => {
    const perfisCol = app.findCollectionByNameOrId('perfis')
    const usersCol = app.findCollectionByNameOrId('users')

    // ── 1. Valor "custom" no select users.role ─────────────────────────
    const roleField = usersCol.fields.getByName('role')
    const valores = roleField.values || []
    if (!valores.includes('custom')) {
      roleField.values = [...valores, 'custom']
      app.save(usersCol)
    }

    // ── 2. Blindagem da regra de update de users ───────────────────────
    usersCol.updateRule =
      '(@request.auth.role = "master" && id = @request.auth.id) || ' +
      '(@request.auth.role = "gestor" && cliente_id = @request.auth.cliente_id) || ' +
      '(id = @request.auth.id && @request.body.role:changed = false && ' +
      '@request.body.perfil:changed = false && @request.body.ativo:changed = false && ' +
      '@request.body.pin:changed = false && @request.body.loja:changed = false)'
    app.save(usersCol)

    // ── 3. Completar seeds dos perfis do sistema por empresa ───────────
    const PERMISSOES = {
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
    const NOMES = {
      gestor: 'Gestor',
      caixa: 'Caixa',
      motorista: 'Motorista',
      financeiro: 'Financeiro',
    }

    const empresas = app.findRecordsByFilter('empresa', '', '-created', 500, 0)
    for (let i = 0; i < empresas.length; i++) {
      const clienteId = empresas[i].id
      const slugs = ['gestor', 'caixa', 'motorista', 'financeiro']
      for (let s = 0; s < slugs.length; s++) {
        const slug = slugs[s]
        let dup = []
        try {
          dup = app.findRecordsByFilter(
            'perfis',
            'cliente_id = {:cid} && slug = {:slug}',
            '',
            1,
            0,
            { cid: clienteId, slug: slug },
          )
        } catch (_) {
          dup = []
        }
        if (dup.length > 0) continue

        const rec = new Record(perfisCol)
        rec.set('nome', NOMES[slug])
        rec.set('slug', slug)
        rec.set('descricao', 'Perfil do sistema — não remover.')
        rec.set('cliente_id', clienteId)
        rec.set('sistema', true)
        rec.set('ativo', true)
        rec.set('permissoes', JSON.stringify(PERMISSOES[slug]))
        app.save(rec)
      }
    }

    // Perfil master global (sem cliente_id), caso a 0040 não o tenha criado
    let masterDup = []
    try {
      masterDup = app.findRecordsByFilter('perfis', "slug = 'master'", '', 1, 0)
    } catch (_) {
      masterDup = []
    }
    if (masterDup.length === 0) {
      const rec = new Record(perfisCol)
      rec.set('nome', 'Master (SaaS)')
      rec.set('slug', 'master')
      rec.set('descricao', 'Dono do SaaS — painel /master.')
      rec.set('cliente_id', '')
      rec.set('sistema', true)
      rec.set('ativo', true)
      rec.set('permissoes', JSON.stringify(['inicio', 'meus_volumes', 'perfil']))
      app.save(rec)
    }
  },
  (app) => {
    // Revert: remove "custom" do select e restaura a regra antiga de update
    try {
      const usersCol = app.findCollectionByNameOrId('users')
      const roleField = usersCol.fields.getByName('role')
      roleField.values = (roleField.values || []).filter((v) => v !== 'custom')
      usersCol.updateRule =
        '(@request.auth.role = "master" && id = @request.auth.id) || ((@request.auth.role = "gestor" || id = @request.auth.id) && cliente_id = @request.auth.cliente_id && (@request.auth.role = "gestor" || (@request.body.role:changed = false && @request.body.ativo:changed = false && @request.body.loja:changed = false))'
      app.save(usersCol)
    } catch (_) {}
  },
)
