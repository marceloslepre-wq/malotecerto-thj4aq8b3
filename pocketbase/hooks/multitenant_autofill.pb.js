/**
 * Preenchimento e garantia de cliente_id em todos os novos registros no servidor:
 * "Todo registro novo recebe o cliente_id automaticamente no servidor, nunca vindo da tela."
 * Garante que qualquer cliente_id vindo do corpo da requisição seja SOBRESCRITO / IGNORADO
 * pelo valor da empresa do usuário autenticado.
 *
 * Coleções cobertas:
 * - fechamentos
 * - volumes
 * - volume_conteudo
 * - volume_conferencias
 * - entregas
 * - entrega_volumes
 * - lacres_usados
 * - lacre_tentativas
 * - historico
 * - alertas
 * - lojas
 * - malotes
 * - configuracoes
 * - users
 *
 * NOTA: helpers declarados DENTRO dos handlers/callbacks para compatibilidade com JSVM do PocketBase.
 */

// 1. Coleções operacionais gerais: herdam estritamente de e.auth.cliente_id
const colecoesGerais = [
  'fechamentos',
  'volumes',
  'volume_conteudo',
  'volume_conferencias',
  'entregas',
  'entrega_volumes',
  'lacres_usados',
  'lacre_tentativas',
  'historico',
  'alertas',
  'lojas',
  'malotes',
  'configuracoes',
]

for (let i = 0; i < colecoesGerais.length; i++) {
  const colNome = colecoesGerais[i]
  onRecordCreateRequest((e) => {
    let cid = ''
    if (e.auth) {
      try {
        cid = e.auth.getString('cliente_id')
      } catch (_) {}
    }
    // Se o registro é volume_conteudo e não tem auth, tenta obter do volume
    if (!cid && colNome === 'volume_conteudo') {
      const volId = e.record.getString('volume')
      if (volId) {
        try {
          const volRec = $app.findRecordById('volumes', volId)
          cid = volRec.getString('cliente_id')
        } catch (_) {}
      }
    }
    // Se o registro é volume_conferencias e não tem auth, tenta obter do volume
    if (!cid && colNome === 'volume_conferencias') {
      const volId = e.record.getString('volume')
      if (volId) {
        try {
          const volRec = $app.findRecordById('volumes', volId)
          cid = volRec.getString('cliente_id')
        } catch (_) {}
      }
    }

    if (cid) {
      // Sobrescreve sempre, ignorando qualquer valor enviado do cliente
      e.record.set('cliente_id', cid)
    }
    e.next()
  }, colNome)
}

// 2. Coleção users: herda do gestor autenticado ou da loja atribuída (exceto para usuários com role 'master')
onRecordCreateRequest((e) => {
  const role = e.record.getString('role')
  if (role === 'master') {
    // Usuários master não têm cliente_id
    e.record.set('cliente_id', '')
    e.next()
    return
  }

  let cid = ''
  // Prioridade: gestor logado que está criando o usuário
  if (e.auth) {
    try {
      cid = e.auth.getString('cliente_id')
    } catch (_) {}
  }
  // Se ainda não achou (ex.: bootstrap interno), tenta via loja
  if (!cid) {
    const lojaId = e.record.getString('loja')
    if (lojaId) {
      try {
        const lojaRec = $app.findRecordById('lojas', lojaId)
        cid = lojaRec.getString('cliente_id')
      } catch (_) {}
    }
  }

  if (cid) {
    e.record.set('cliente_id', cid)
  }
  e.next()
}, 'users')
