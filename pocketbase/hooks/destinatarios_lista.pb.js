/**
 * Endpoint customizado: GET /backend/v1/destinatarios
 * Retorna os usuários aptos a receber a entrega com base no papel do usuário autenticado:
 * - Caixa -> Motoristas ativos
 * - Motorista -> Usuários do Financeiro ativos
 * - Financeiro -> Gestores/Donos ativos
 *
 * Funciona de forma segura no servidor, sem que o cliente precise de acesso
 * irrestrito de leitura a toda a tabela users.
 */

routerAdd('GET', '/backend/v1/destinatarios', (e) => {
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

    const papelOrigem = authUser.getString('role')
    const proximoPorPapel = {
      caixa: 'motorista',
      motorista: 'financeiro',
      financeiro: 'gestor',
    }

    const papelDestino = proximoPorPapel[papelOrigem]
    if (!papelDestino) {
      return e.json(200, {
        ok: true,
        papel_origem: papelOrigem,
        proximo_papel: null,
        destinatarios: [],
      })
    }

    // Busca usuários com o papel de destino e ativos
    const filtro = "role = '" + papelDestino + "' && ativo = true"
    const usuarios = $app.findRecordsByFilter('users', filtro, 'name', 100, 0)

    const resultado = []
    for (let i = 0; i < usuarios.length; i++) {
      const u = usuarios[i]
      // Não inclui o próprio usuário
      if (u.id === authUser.id) continue

      let lojaInfo = null
      const lojaId = u.getString('loja')
      if (lojaId) {
        try {
          const lj = $app.findRecordById('lojas', lojaId)
          lojaInfo = {
            id: lj.id,
            nome: lj.getString('nome'),
          }
        } catch (_) {}
      }

      resultado.push({
        id: u.id,
        name: u.getString('name') || u.getString('username') || 'Usuário',
        role: u.getString('role'),
        loja: lojaInfo,
      })
    }

    return e.json(200, {
      ok: true,
      papel_origem: papelOrigem,
      proximo_papel: papelDestino,
      destinatarios: resultado,
    })
  } catch (err) {
    const msg = err && err.message ? err.message : 'Erro ao listar destinatários da entrega.'
    return jsonErro(400, msg)
  }
})
