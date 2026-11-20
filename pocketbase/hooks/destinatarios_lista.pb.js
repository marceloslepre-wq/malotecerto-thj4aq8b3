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
      // Nome do perfil para exibição ("Nome — Perfil"): do perfil vinculado,
      // com fallback ao role embutido quando o usuário é antigo (sem perfil).
      let perfilNome = ''
      const perfilId = u.get('perfil') + ''
      if (perfilId) {
        try {
          const p = $app.findRecordById('perfis', perfilId)
          if (p.getBool('ativo')) perfilNome = p.get('nome') + ''
        } catch (_) {}
      }
      if (!perfilNome && role !== 'custom') {
        perfilNome = role
      }
      destinatarios.push({
        id: u.id,
        name: nome,
        role: role,
        perfil: perfilNome,
        loja_id: lojaId,
      })
    }

    return e.json(200, { destinatarios: destinatarios })
  },
  $apis.requireAuth(),
)
