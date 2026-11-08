/**
 * Endpoint customizado: POST /backend/v1/lacre-tentativas
 * Registra uma tentativa de conferência de lacre divergente para auditoria.
 *
 * Regras:
 * - Autenticado
 * - O volume deve existir
 * - Lacre digitado é obrigatório
 */

routerAdd('POST', '/backend/v1/lacre-tentativas', (e) => {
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

    const body = e.requestInfo().body || {}
    const volumeId = (body.volume || '').toString().trim()
    const entregaId = (body.entrega || '').toString().trim()
    const lacreDigitado = (body.lacre_digitado || '').toString().trim()

    if (!volumeId) {
      return jsonErro(400, 'Volume não informado.')
    }
    if (!lacreDigitado) {
      return jsonErro(400, 'Lacre digitado não informado.')
    }

    let volume
    try {
      volume = $app.findRecordById('volumes', volumeId)
    } catch (_) {
      return jsonErro(404, 'Volume não encontrado.')
    }

    const lacreEsperado = volume.getString('lacre')

    const ltCol = $app.findCollectionByNameOrId('lacre_tentativas')
    const rec = new Record(ltCol)
    rec.set('volume', volumeId)
    rec.set('usuario', authUser.id)
    rec.set('lacre_esperado', lacreEsperado)
    rec.set('lacre_digitado', lacreDigitado)
    if (entregaId) {
      rec.set('entrega', entregaId)
    }
    $app.save(rec)

    return e.json(200, {
      ok: true,
      mensagem: 'Tentativa de conferência registrada.',
    })
  } catch (err) {
    const msg = err && err.message ? err.message : 'Erro ao registrar tentativa de lacre.'
    return jsonErro(400, msg)
  }
})
