// Rota protegida: POST /backend/v1/entregas
// Cria a entrega (situação "aguardando") e move os volumes para "em_entrega".
// Validado aqui: PIN de quem entrega, situação atual dos volumes,
// papel do destinatário e volumes já em outra entrega.
routerAdd(
  'POST',
  '/backend/v1/entregas',
  (e) => {
    const auth = e.auth
    if (!auth || auth.id === '') {
      throw new ForbiddenError('Faça login para entregar volumes.')
    }

    const body = e.requestInfo().body
    const pin = String(body.pin || '').trim()
    const recebedorId = String(body.recebedor || '').trim()
    const idsVolumes = (Array.isArray(body.volumes) ? body.volumes : [])
      .map((v) => String(v || '').trim())
      .filter((v) => v !== '')

    if (!pin) throw new BadRequestError('Informe seu PIN para confirmar a entrega.')
    if (!recebedorId) throw new BadRequestError('Selecione para quem entregar.')
    if (idsVolumes.length === 0) throw new BadRequestError('Selecione ao menos um volume.')

    if (pin !== auth.getString('pin')) {
      throw new BadRequestError('PIN incorreto.')
    }

    // Papel de destino permitido a partir do papel de quem entrega
    const proximoPapel = { caixa: 'motorista', motorista: 'financeiro', financeiro: 'gestor' }[
      auth.getString('role')
    ]
    if (!proximoPapel) {
      throw new BadRequestError('Seu papel não permite entregar volumes.')
    }

    let recebedor
    try {
      recebedor = $app.findRecordById('users', recebedorId)
    } catch (_) {
      throw new BadRequestError('Destinatário não encontrado.')
    }
    if (!recebedor.getBool('ativo')) {
      throw new BadRequestError('O usuário selecionado está inativo.')
    }
    if (recebedor.getString('role') !== proximoPapel) {
      throw new BadRequestError(`Você só pode entregar para um ${rotuloPapel(proximoPapel)}.`)
    }
    if (recebedor.id === auth.id) {
      throw new BadRequestError('Não é possível entregar para você mesmo.')
    }

    // Número sequencial da entrega
    let numero = 1
    try {
      const ultimo = $app.findFirstRecordByFilter('entregas', '', '-numero', 1)
      if (ultimo) numero = ultimo.getInt('numero') + 1
    } catch (_) {}

    const agora = new Date()
    let entregaId = ''

    $app.runInTransaction((txApp) => {
      const colecaoEntregas = txApp.findCollectionByNameOrId('entregas')
      const entrega = new Record(colecaoEntregas)
      entrega.set('numero', numero)
      entrega.set('situacao', 'aguardando')
      entrega.set('entregou_por', auth.id)
      entrega.set('recebeu_por', recebedor.id)
      entrega.set('papel_destino', proximoPapel)
      entrega.set('enviado_em', agora.toISOString())
      txApp.save(entrega)
      entregaId = entrega.id

      const colecaoEV = txApp.findCollectionByNameOrId('entrega_volumes')
      for (const volumeId of idsVolumes) {
        let volume
        try {
          volume = txApp.findRecordById('volumes', volumeId)
        } catch (_) {
          throw new BadRequestError('Volume não encontrado.')
        }

        const situacao = volume.getString('situacao')
        if (situacao === 'em_entrega') {
          throw new BadRequestError(
            `${identificacao(volume)} já está em outra entrega aguardando confirmação.`,
          )
        }
        if (situacao === 'cancelado') {
          throw new BadRequestError(`${identificacao(volume)} está cancelado.`)
        }
        if (situacao === 'divergencia') {
          throw new BadRequestError(
            `${identificacao(volume)} está em divergência — resolva antes de entregar.`,
          )
        }
        if (volume.getString('responsavel_atual') !== auth.id) {
          throw new BadRequestError(
            `${identificacao(volume)} não está mais sob a sua responsabilidade.`,
          )
        }

        const item = new Record(colecaoEV)
        item.set('entrega', entrega.id)
        item.set('volume', volume.id)
        item.set('resultado', 'recebido') // pré-definido; muda na confirmação
        txApp.save(item)

        volume.set('situacao', 'em_entrega')
        volume.set('entrega_atual', entrega.id)
        volume.set('responsavel_anterior', volume.getString('responsavel_atual'))
        txApp.save(volume)
      }
    })

    function rotuloPapel(papel) {
      const rotulos = {
        caixa: 'Caixa',
        motorista: 'Motorista',
        financeiro: 'Financeiro',
        gestor: 'Gestor',
      }
      return rotulos[papel] || papel
    }

    function identificacao(volume) {
      if (volume.getString('tipo') === 'envelope_banco') {
        return `Envelope ${volume.getString('numero_envelope') || '—'}`
      }
      let codigo = '—'
      const maloteId = volume.getString('malote')
      if (maloteId) {
        try {
          codigo = $app.findRecordById('malotes', maloteId).getString('codigo')
        } catch (_) {}
      }
      const lacre = volume.getString('lacre')
      return lacre ? `Malote ${codigo} · Lacre ${lacre}` : `Malote ${codigo}`
    }

    return e.json(200, { ok: true, id: entregaId, numero })
  },
  $apis.requireAuth(),
)
