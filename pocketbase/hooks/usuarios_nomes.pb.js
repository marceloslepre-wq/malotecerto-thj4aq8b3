/**
 * Endpoint customizado: POST /backend/v1/usuarios-nomes
 * Recebe uma lista de IDs de usuários e retorna um dicionário { [id]: nome }.
 * Apenas usuários autenticados podem consultar.
 * Retorna apenas o campo name (ou username), protegendo email, pin e dados sensíveis.
 */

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

    const body = e.requestInfo().body || {}
    const ids = Array.isArray(body.ids) ? body.ids : []

    const mapa = {}
    for (let i = 0; i < ids.length; i++) {
      const id = ids[i]
      if (!id || typeof id !== 'string') continue
      try {
        const u = $app.findRecordById('users', id)
        mapa[id] = u.getString('name') || u.getString('username') || 'Usuário'
      } catch (_) {
        // Usuário pode ter sido removido
      }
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
