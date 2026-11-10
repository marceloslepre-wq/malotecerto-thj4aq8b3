/**
 * Preenchimento automático de cliente_id em novos registros de dados:
 * - lojas (a partir do usuário autenticado se houver)
 * - users (a partir do usuário gestor que está criando ou da loja atribuída)
 * - volume_conteudo (a partir do volume vinculado)
 * - configuracoes (a partir do usuário autenticado)
 *
 * NOTA: helpers declarados DENTRO dos handlers/callbacks para compatibilidade com jsvm.
 */

onRecordCreateRequest((e) => {
  // Lojas criadas pelo gestor
  if (!e.record.getString('cliente_id')) {
    let cid = ''
    if (e.auth) {
      try {
        cid = e.auth.getString('cliente_id')
      } catch (_) {}
    }
    if (cid) {
      e.record.set('cliente_id', cid)
    }
  }
  e.next()
}, 'lojas')

onRecordCreateRequest((e) => {
  // Usuários criados pelo gestor ou com loja
  if (!e.record.getString('cliente_id')) {
    let cid = ''
    // 1. Tenta herdar da loja se informada
    const lojaId = e.record.getString('loja')
    if (lojaId) {
      try {
        const lojaRec = $app.findRecordById('lojas', lojaId)
        cid = lojaRec.getString('cliente_id')
      } catch (_) {}
    }
    // 2. Tenta herdar do usuário autenticado (gestor logado)
    if (!cid && e.auth) {
      try {
        cid = e.auth.getString('cliente_id')
      } catch (_) {}
    }
    if (cid) {
      e.record.set('cliente_id', cid)
    }
  }
  e.next()
}, 'users')

onRecordCreateRequest((e) => {
  // Configurações criadas pelo gestor
  if (!e.record.getString('cliente_id') && e.auth) {
    try {
      const cid = e.auth.getString('cliente_id')
      if (cid) {
        e.record.set('cliente_id', cid)
      }
    } catch (_) {}
  }
  e.next()
}, 'configuracoes')
