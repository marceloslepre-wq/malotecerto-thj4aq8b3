// Rota protegida: POST /backend/v1/lacre-tentativas
// Grava cada tentativa ERRADA de lacre (quem tentou, quando, número digitado).
// Coleção lacre_tentativas tem createRule null — escrita só por esta rota.
routerAdd(
  'POST',
  '/backend/v1/lacre-tentativas',
  (e) => {
    const auth = e.auth
    if (!auth || auth.id === '') {
      throw new ForbiddenError('Faça login.')
    }

    const body = e.requestInfo().body
    const volumeId = String(body.volume || '').trim()
    const entregaId = String(body.entrega || '').trim()
    const lacreDigitado = String(body.lacre_digitado || '').trim()

    if (!volumeId) throw new BadRequestError('Volume não informado.')
    if (!lacreDigitado) throw new BadRequestError('Lacre não informado.')

    let volume
    try {
      volume = $app.findRecordById('volumes', volumeId)
    } catch (_) {
      throw new NotFoundError('Volume não encontrado.')
    }

    const colecao = $app.findCollectionByNameOrId('lacre_tentativas')
    const tentativa = new Record(colecao)
    tentativa.set('volume', volume.id)
    if (entregaId) tentativa.set('entrega', entregaId)
    tentativa.set('tentado_por', auth.id)
    tentativa.set('lacre_digitado', lacreDigitado)
    $app.save(tentativa)

    return e.json(200, { ok: true })
  },
  $apis.requireAuth(),
)
