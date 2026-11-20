/// <reference path="../pb_data/types.d.ts" />

/**
 * POST /backend/v1/perfis — CRUD de perfis da empresa (multi-tenant).
 *
 * A coleção já tem regras (list/view/create/update por cliente_id, só gestor),
 * mas esta rota garante:
 * - unicidade de nome (com resposta amigável em pt-BR, já que o PocketBase
 *   responde 400 genérico em violação de índice único);
 * - slug derivado do nome para perfis customizados (role do usuário recebe
 *   esse slug no hook de sync);
 * - perfis do sistema: só editam descricao/permissoes/ativo (nome imutável,
 *   não podem ser desativados).
 */

routerAdd(
  'POST',
  '/backend/v1/perfis',
  (e) => {
    // helpers DENTRO do handler (JSVM não compartilha escopo top-level)
    function jsonErro(status, mensagem) {
      return e.json(status, { code: status, message: mensagem, data: {} })
    }
    function slugify(texto) {
      return (texto || '')
        .toString()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 80)
    }

    const auth = e.auth
    if (!auth || !auth.id) return jsonErro(401, 'Não autenticado.')
    if (auth.getString('role') !== 'gestor') {
      return jsonErro(403, 'Apenas o gestor pode gerenciar perfis.')
    }
    const clienteId = auth.getString('cliente_id')
    if (!clienteId) return jsonErro(403, 'Usuário sem empresa vinculada.')

    const body = e.requestInfo().body || {}
    const acao = (body.acao || '').toString() // criar | editar | desativar | ativar

    if (acao === 'criar') {
      const nome = (body.nome || '').toString().trim()
      if (!nome) return jsonErro(400, 'Informe o nome do perfil.')
      const descricao = (body.descricao || '').toString().trim()
      const permissoes = Array.isArray(body.permissoes) ? body.permissoes : []

      // unicidade de nome dentro da empresa
      const dup = $app.findRecordsByFilter(
        'perfis',
        'cliente_id = {:cid} && nome = {:nome}',
        '',
        1,
        0,
        { cid: clienteId, nome: nome },
      )
      if (dup.length > 0) {
        return jsonErro(400, 'Já existe um perfil com este nome nesta empresa.')
      }

      const rec = new Record($app.findCollectionByNameOrId('perfis'))
      rec.set('nome', nome)
      rec.set('slug', slugify(nome))
      rec.set('descricao', descricao)
      rec.set('cliente_id', clienteId)
      rec.set('sistema', false)
      rec.set('ativo', true)
      rec.set('permissoes', JSON.stringify(permissoes))
      try {
        $app.save(rec)
      } catch (err) {
        return jsonErro(
          400,
          'Não foi possível criar o perfil. Verifique os dados e tente novamente.',
        )
      }
      return e.json(200, {
        ok: true,
        perfil: { id: rec.id, nome: nome, slug: rec.getString('slug') },
      })
    }

    if (acao === 'editar' || acao === 'desativar' || acao === 'ativar') {
      const id = (body.id || '').toString()
      if (!id) return jsonErro(400, 'Perfil não informado.')
      let rec
      try {
        rec = $app.findRecordById('perfis', id)
      } catch (_) {
        return jsonErro(404, 'Perfil não encontrado.')
      }
      if (rec.getString('cliente_id') !== clienteId) {
        return jsonErro(403, 'Perfil de outra empresa.')
      }

      if (acao === 'ativar') {
        rec.set('ativo', true)
        $app.save(rec)
        return e.json(200, { ok: true })
      }

      if (acao === 'desativar') {
        if (rec.getBool('sistema')) {
          return jsonErro(400, 'Perfis do sistema não podem ser desativados.')
        }
        rec.set('ativo', false)
        $app.save(rec)
        return e.json(200, { ok: true })
      }

      // editar
      if (rec.getBool('sistema')) {
        // Perfis do sistema: nome imutável e nunca desativados. Só permissões
        // e descrição podem ser ajustadas pelo gestor.
        const permissoes = Array.isArray(body.permissoes) ? body.permissoes : null
        if (permissoes) rec.set('permissoes', JSON.stringify(permissoes))
        if (body.descricao !== undefined) {
          rec.set('descricao', (body.descricao || '').toString().trim())
        }
        $app.save(rec)
        return e.json(200, {
          ok: true,
          aviso: 'Perfil do sistema: apenas permissões e descrição alteradas.',
        })
      }

      // perfil customizado: nome (com unicidade), descrição, permissões, ativo
      const nome = (body.nome || '').toString().trim()
      if (!nome) return jsonErro(400, 'Informe o nome do perfil.')
      const dup = $app.findRecordsByFilter(
        'perfis',
        'cliente_id = {:cid} && nome = {:nome}',
        '',
        2,
        0,
        { cid: clienteId, nome: nome },
      )
      for (let i = 0; i < dup.length; i++) {
        if (dup[i].id !== id) {
          return jsonErro(400, 'Já existe um perfil com este nome nesta empresa.')
        }
      }
      rec.set('nome', nome)
      rec.set('slug', slugify(nome))
      if (body.descricao !== undefined) {
        rec.set('descricao', (body.descricao || '').toString().trim())
      }
      if (Array.isArray(body.permissoes)) {
        rec.set('permissoes', JSON.stringify(body.permissoes))
      }
      try {
        $app.save(rec)
      } catch (err) {
        return jsonErro(
          400,
          'Não foi possível salvar o perfil. Verifique os dados e tente novamente.',
        )
      }
      return e.json(200, { ok: true })
    }

    return jsonErro(400, 'Ação inválida.')
  },
  $apis.requireAuth(),
)
