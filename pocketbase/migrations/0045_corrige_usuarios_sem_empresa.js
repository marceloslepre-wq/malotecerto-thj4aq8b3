/// <reference path="../pb_data/types.d.ts" />

/**
 * 0045: religa à empresa os usuários (não master) sem cliente_id válido.
 *
 * Sintoma: o Motorista Gilvan não via a entrega nº 11 em "Receber", embora a
 * Caixa visse "em entrega para Gilvan / Aguardando". As regras de entregas e
 * entrega_volumes exigem cliente_id = @request.auth.cliente_id; um usuário com
 * cliente_id vazio (ou apontando para empresa inexistente) recebe lista VAZIA,
 * sem erro. O mesmo sintoma aparece no menu: sem cliente_id a logomarca da
 * empresa não carrega e o app mostra a marca genérica.
 *
 * Para cada usuário com role != 'master' e cliente_id vazio/inválido, descobre a
 * empresa, nesta ordem:
 *   1. entregas em que ele é destinatário (recebeu_por) ou remetente (entregou_por);
 *   2. volumes que ele criou ou que estão com ele (criado_por / responsavel_atual);
 *   3. a loja dele;
 *   4. a empresa-mãe (v8dzdhw7smiou73), se existir.
 * Idempotente: usuários já ligados a uma empresa existente não são tocados.
 */
migrate(
  (app) => {
    const ID_EMPRESA_MAE = 'v8dzdhw7smiou73'

    function empresaExiste(id) {
      if (!id) return false
      try {
        app.findRecordById('empresa', id)
        return true
      } catch (_) {
        return false
      }
    }

    function primeiroClienteId(colecao, filtro, params) {
      try {
        const recs = app.findRecordsByFilter(colecao, filtro, '-created', 20, 0, params)
        for (let i = 0; i < recs.length; i++) {
          const cid = recs[i].getString('cliente_id')
          if (empresaExiste(cid)) return cid
        }
      } catch (_) {}
      return ''
    }

    let usuarios = []
    try {
      usuarios = app.findRecordsByFilter('users', "role != 'master'", '', 0, 0)
    } catch (_) {
      usuarios = []
    }

    for (let i = 0; i < usuarios.length; i++) {
      const u = usuarios[i]
      if (empresaExiste(u.getString('cliente_id'))) continue

      const uid = u.id
      let cid = primeiroClienteId(
        'entregas',
        'recebeu_por = {:uid} || entregou_por = {:uid}',
        { uid: uid },
      )
      if (!cid) {
        cid = primeiroClienteId(
          'volumes',
          'criado_por = {:uid} || responsavel_atual = {:uid}',
          { uid: uid },
        )
      }
      if (!cid) {
        const lojaId = u.getString('loja')
        if (lojaId) {
          try {
            const loja = app.findRecordById('lojas', lojaId)
            if (empresaExiste(loja.getString('cliente_id'))) cid = loja.getString('cliente_id')
          } catch (_) {}
        }
      }
      if (!cid && empresaExiste(ID_EMPRESA_MAE)) {
        cid = ID_EMPRESA_MAE
      }
      if (!cid) continue

      // Gravação direta no banco: não dispara hooks de request nem regras de API.
      app
        .db()
        .newQuery('UPDATE users SET cliente_id = {:cid} WHERE id = {:uid}')
        .bind({ cid: cid, uid: uid })
        .execute()
      console.log('0045: usuário ' + uid + ' religado à empresa ' + cid)
    }
  },
  (app) => {
    // sem volta: não desfaz o vínculo com a empresa
  },
)
