/**
 * Endpoint customizado: POST /backend/v1/usuarios-nomes e GET /backend/v1/usuarios-nomes
 * Recebe uma lista de IDs de usuários e retorna um dicionário { [id]: nome }.
 * Apenas usuários autenticados podem consultar.
 * Retorna apenas o campo name (ou username) e SOMENTE de usuários pertencentes
 * à MESMA empresa (cliente_id) do usuário autenticado.
 */

routerAdd('GET', '/backend/v1/usuarios-nomes', (e) => {
  function jsonErro(status, mensagem) {
    return e.json(status, {
      code: status,
      message: mensagem,
      data: {},
    })
  }

  try {
    const authUser = e.auth
    if (!authUser) {
      return jsonErro(401, 'Usuário não autenticado.')
    }

    const clienteId = authUser.getString('cliente_id')
    const idsParam = e.request.url.query().get('ids') || ''
    const ids = idsParam ? idsParam.split(',') : []

    const mapa = {}
    for (let i = 0; i < ids.length; i++) {
      const id = (ids[i] || '').toString().trim()
      if (!id) continue
      try {
        const u = $app.findRecordById('users', id)
        // Só retorna nome se pertencer à mesma empresa
        if (clienteId && u.getString('cliente_id') === clienteId) {
          mapa[id] = u.getString('name') || u.getString('username') || 'Usuário'
        }
      } catch (_) {}
    }

    return e.json(200, {
      ok: true,
      nomes: mapa,
    })
  } catch (err) {
    const msg = err && err.message ? err.message : 'Erro ao consultar nomes de usuários.'
    return jsonErro(400, msg)
  }
})

routerAdd('POST', '/backend/v1/usuarios-nomes', (e) => {
  function jsonErro(status, mensagem) {
    return e.json(status, {
      code: status,
      message: mensagem,
      data: {},
    })
  }

  try {
    const authUser = e.auth
    if (!authUser) {
      return jsonErro(401, 'Usuário não autenticado.')
    }

    const clienteId = authUser.getString('cliente_id')
    const body = e.requestInfo().body || {}
    const ids = Array.isArray(body.ids) ? body.ids : []

    const mapa = {}
    for (let i = 0; i < ids.length; i++) {
      const id = (ids[i] || '').toString().trim()
      if (!id) continue
      try {
        const u = $app.findRecordById('users', id)
        if (clienteId && u.getString('cliente_id') === clienteId) {
          mapa[id] = u.getString('name') || u.getString('username') || 'Usuário'
        }
      } catch (_) {}
    }

    return e.json(200, {
      ok: true,
      nomes: mapa,
    })
  } catch (err) {
    const msg = err && err.message ? err.message : 'Erro ao consultar nomes de usuários.'
    return jsonErro(400, msg)
  }
})
