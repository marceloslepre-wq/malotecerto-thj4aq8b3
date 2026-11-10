/**
 * Endpoint customizado: POST /backend/v1/conferir-lacre
 * Valida o lacre informado para um malote com tolerância a maiúsculas/minúsculas, espaços e hífens.
 * Se inválido, grava a tentativa em lacre_tentativas para auditoria e retorna { ok: true, valido: false, mensagem: "Número do lacre não confere" }.
 * Se válido, retorna { ok: true, valido: true }.
 * Nunca falha em silêncio e nunca expõe o lacre esperado antes da confirmação.
 */

routerAdd('POST', '/backend/v1/conferir-lacre', (e) => {
  function jsonErro(status, mensagem) {
    return e.json(status, {
      code: status,
      message: mensagem,
      data: {},
    })
  }

  function normalizarLacre(val) {
    return (val || '').toString().trim().toUpperCase().replace(/\s+/g, '')
  }

  function lacresBatem(a, b) {
    const na = normalizarLacre(a)
    const nb = normalizarLacre(b)
    if (!na || !nb) return false
    if (na === nb) return true
    // tolerante a hífen opcional (ex: LC-987654 vs LC987654)
    return na.replace(/-/g, '') === nb.replace(/-/g, '')
  }

  try {
    const authUser = e.auth
    if (!authUser) {
      return jsonErro(401, 'Usuário não autenticado.')
    }

    const body = e.requestInfo().body || {}
    const volumeId = (body.volume || '').toString().trim()
    const entregaId = (body.entrega || '').toString().trim()
    const digitado = (body.lacre || '').toString().trim()

    if (!volumeId) {
      return jsonErro(400, 'Volume não informado.')
    }
    if (!digitado) {
      return jsonErro(400, 'Digite o número do lacre do malote.')
    }

    const clienteId = authUser.getString('cliente_id')
    let volume
    try {
      volume = $app.findRecordById('volumes', volumeId)
      if (clienteId && volume.getString('cliente_id') !== clienteId) {
        return jsonErro(404, 'Volume não encontrado.')
      }
    } catch (_) {
      return jsonErro(404, 'Volume não encontrado.')
    }

    const esperado = volume.getString('lacre')
    const confere = lacresBatem(digitado, esperado)

    if (!confere) {
      // Registra a tentativa para auditoria
      try {
        const ltCol = $app.findCollectionByNameOrId('lacre_tentativas')
        const rec = new Record(ltCol)
        rec.set('volume', volumeId)
        rec.set('tentado_por', authUser.id)
        rec.set('lacre_digitado', digitado)
        if (entregaId) {
          rec.set('entrega', entregaId)
        }
        if (clienteId) {
          rec.set('cliente_id', clienteId)
        }
        $app.save(rec)
      } catch (_) {
        // Falha no registro não interrompe resposta
      }

      // Gera alerta para o Gestor: número de lacre não conferiu no recebimento
      try {
        let quemEstavaComVolume = volume.getString('responsavel_atual')
        if (entregaId) {
          try {
            const entRec = $app.findRecordById('entregas', entregaId)
            const remetente = entRec.getString('entregou_por')
            if (remetente) {
              quemEstavaComVolume = remetente
            }
          } catch (_) {}
        }

        const alertasCol = $app.findCollectionByNameOrId('alertas')
        const alertaRec = new Record(alertasCol)
        alertaRec.set('tipo', 'lacre_nao_conferiu')
        alertaRec.set('volume', volumeId)
        if (entregaId) {
          alertaRec.set('entrega', entregaId)
        }
        alertaRec.set(
          'motivo',
          'Lacre digitado não conferiu no recebimento: "' +
            digitado +
            '" (informado por ' +
            authUser.getString('name') +
            ')',
        )
        if (quemEstavaComVolume) {
          alertaRec.set('usuario_envolvido', quemEstavaComVolume)
        }
        alertaRec.set('lido', false)
        if (clienteId) {
          alertaRec.set('cliente_id', clienteId)
        }
        $app.save(alertaRec)
      } catch (_) {
        // Falha no alerta não interrompe resposta
      }

      // Registra no histórico permanente
      try {
        const histCol = $app.findCollectionByNameOrId('historico')
        const hist = new Record(histCol)
        hist.set('usuario', authUser.id)
        hist.set('acao', 'lacre_invalido')
        hist.set('volumes_ids', volumeId)
        if (clienteId) {
          hist.set('cliente_id', clienteId)
        }
        const maloteId = volume.getString('malote')
        if (maloteId) hist.set('malote', maloteId)
        hist.set('lacre', digitado)
        if (entregaId) {
          try {
            const entRec = $app.findRecordById('entregas', entregaId)
            hist.set('entrega_numero', entRec.getInt('numero'))
          } catch (_) {}
        }
        hist.set(
          'detalhes',
          'Tentativa de conferência com lacre incorreto: digitado "' + digitado + '"',
        )
        $app.save(hist)
      } catch (_) {}

      return e.json(200, {
        ok: true,
        valido: false,
        mensagem: 'Número do lacre não confere',
      })
    }

    return e.json(200, {
      ok: true,
      valido: true,
      mensagem: 'Lacre conferido com sucesso.',
    })
  } catch (err) {
    const msg = err && err.message ? err.message : 'Erro ao conferir lacre.'
    return jsonErro(400, msg)
  }
})
