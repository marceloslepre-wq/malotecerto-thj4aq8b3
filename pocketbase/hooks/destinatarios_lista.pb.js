/// <reference path="../pb_data/types.d.ts" />
// GET /backend/v1/destinatarios — lista TODOS os usuários ativos da mesma empresa
// (cliente_id do usuário autenticado), de todos os papéis, para o campo
// "Entregar para:" da criação de entrega (entrega flexível, pode pular etapas).
// O próprio usuário logado é excluído. Isolamento multi-tenant garantido aqui:
// só usuários com o mesmo cliente_id são devolvidos.
routerAdd(
  'GET',
  '/backend/v1/destinatarios',
  (e) => {
    const auth = e.auth
    if (!auth || !auth.id) {
      return e.json(401, { error: 'Não autenticado.' })
    }

    const clienteId = auth.get('cliente_id') + ''
    if (!clienteId) {
      return e.json(200, { destinatarios: [] })
    }

    const usuarios = $app.findRecordsByFilter(
      'users',
      "cliente_id = {:clienteId} && ativo = true && id != {:authId} && role != 'master'",
      '-created',
      500,
      0,
      { clienteId: clienteId, authId: auth.id },
    )

    const destinatarios = []
    for (const u of usuarios) {
      const nome = u.get('name') + ''
      const role = u.get('role') + ''
      let lojaId = ''
      const loja = u.get('loja')
      if (loja) {
        lojaId = loja + ''
      }
      destinatarios.push({
        id: u.id,
        name: nome,
        role: role,
        loja_id: lojaId,
      })
    }

    return e.json(200, { destinatarios: destinatarios })
  },
  $apis.requireAuth(),
)
