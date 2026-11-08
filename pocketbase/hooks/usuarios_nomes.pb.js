// Rota protegida: GET /backend/v1/usuarios-nomes?ids=id1,id2
// Retorna um mapa de { [id]: name } apenas com id e name dos usuários solicitados.
// Permite que qualquer usuário autenticado (Caixa, Motorista, Financeiro) veja os nomes
// de quem entregou, recebeu ou cadastrou/cancelou volumes, sem expor email, pin, senha ou outros dados.

routerAdd(
  'GET',
  '/backend/v1/usuarios-nomes',
  (e) => {
    const auth = e.auth
    if (!auth || !auth.id) {
      throw new ForbiddenError('Faça login para consultar nomes de usuários.')
    }

    const idsParam = String(e.request.url.query().get('ids') || '').trim()
    if (!idsParam) {
      return e.json(200, { ok: true, nomes: {} })
    }

    const ids = idsParam
      .split(',')
      .map((id) => id.trim())
      .filter((id) => id.length > 0)

    const nomes = {}
    for (const id of ids) {
      try {
        const u = $app.findRecordById('users', id)
        nomes[id] = u.getString('name') || u.getString('username') || 'Usuário'
      } catch (_) {}
    }

    return e.json(200, {
      ok: true,
      nomes,
    })
  },
  $apis.requireAuth(),
)
