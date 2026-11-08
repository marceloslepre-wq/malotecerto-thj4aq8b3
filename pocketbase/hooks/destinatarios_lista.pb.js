// Rota protegida: GET /backend/v1/destinatarios
// Descobre o papel do usuário logado, calcula o próximo papel do caminho:
//   caixa -> motorista
//   motorista -> financeiro
//   financeiro -> gestor
// Devolve apenas id, name, role e loja (se houver, com id e nome) dos usuários ativos desse papel.
// Nunca devolve email, pin, senha nem outros campos confidenciais.

routerAdd(
  'GET',
  '/backend/v1/destinatarios',
  (e) => {
    const auth = e.auth
    if (!auth || !auth.id) {
      throw new ForbiddenError('Faça login para listar destinatários.')
    }

    const mapaProximo = {
      caixa: 'motorista',
      motorista: 'financeiro',
      financeiro: 'gestor',
    }

    const papelAtual = auth.getString('role')
    const proximoPapel = mapaProximo[papelAtual]

    if (!proximoPapel) {
      return e.json(200, {
        ok: true,
        papel_origem: papelAtual,
        proximo_papel: null,
        destinatarios: [],
      })
    }

    // Busca usuários ativos do próximo papel
    // No PocketBase v0.23+, findRecordsByFilter com limit=0 traz todos
    const records = $app.findRecordsByFilter(
      'users',
      `role = "${proximoPapel}" && ativo = true`,
      'name',
      0,
      0,
    )

    const destinatarios = []
    for (const u of records) {
      // Evita devolver a si mesmo caso haja alguma inconsistência de papéis
      if (u.id === auth.id) continue

      let lojaInfo = null
      const lojaId = u.getString('loja')
      if (lojaId) {
        try {
          const l = $app.findRecordById('lojas', lojaId)
          lojaInfo = {
            id: l.id,
            nome: l.getString('nome'),
          }
        } catch (_) {}
      }

      destinatarios.push({
        id: u.id,
        name: u.getString('name') || u.getString('username') || 'Sem nome',
        role: u.getString('role'),
        loja: lojaInfo,
      })
    }

    return e.json(200, {
      ok: true,
      papel_origem: papelAtual,
      proximo_papel: proximoPapel,
      destinatarios,
    })
  },
  $apis.requireAuth(),
)
