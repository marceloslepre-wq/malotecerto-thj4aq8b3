/**
 * Endpoint customizado: POST /backend/v1/alertas/marcar-todos-lidos
 * Permite ao Gestor marcar todos os alertas pendentes como lidos.
 *
 * Regras:
 * - Autenticado
 * - Role deve ser 'gestor'
 */

routerAdd('POST', '/backend/v1/alertas/marcar-todos-lidos', (e) => {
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

    const role = authUser.getString('role')
    if (role !== 'gestor') {
      return jsonErro(403, 'Apenas o Gestor pode gerenciar alertas.')
    }

    $app
      .db()
      .newQuery(
        'UPDATE alertas SET lido = 1, updated = CURRENT_TIMESTAMP WHERE lido = 0 OR lido IS NULL',
      )
      .execute()

    return e.json(200, {
      ok: true,
      mensagem: 'Todos os alertas foram marcados como lidos.',
    })
  } catch (err) {
    const msg = err && err.message ? err.message : 'Erro ao marcar alertas como lidos.'
    return jsonErro(400, msg)
  }
})
