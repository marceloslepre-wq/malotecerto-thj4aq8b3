/**
 * Endpoint customizado: POST /backend/v1/entregas
 * Cria uma entrega com PIN do remetente e validações estritas de negócio.
 *
 * Regras:
 * - Autenticado
 * - O usuário deve ter PIN configurado e o PIN informado deve bater
 * - Papel de origem deve ter um próximo papel válido:
 *     - caixa -> motorista
 *     - motorista -> financeiro
 *     - financeiro -> gestor
 * - O recebedor deve existir, estar ativo e possuir exatamente o próximo papel do caminho
 * - Lista de volumes obrigatória e NÃO VAZIA (mínimo 1 volume)
 * - Todos os volumes devem:
 *     - existir
 *     - ter responsavel_atual == usuário autenticado
 *     - estar disponíveis para entrega (situacao != 'em_entrega' e != 'cancelado')
 * - Gera o próximo número sequencial de entrega
 * - Insere a entrega e os itens em entrega_volumes em transação
 * - Marca os volumes como situacao = 'em_entrega' e entrega_atual = entrega.id
 */

routerAdd('POST', '/backend/v1/entregas', (e) => {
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
    const recebedorId = (body.recebedor || '').toString().trim()
    const pin = (body.pin || '').toString().trim()
    const volumesIds = Array.isArray(body.volumes) ? body.volumes : []

    // 1. Validação do PIN
    const pinCadastrado = authUser.getString('pin')
    if (!pinCadastrado || pin !== pinCadastrado) {
      return jsonErro(400, 'PIN incorreto. Verifique o seu PIN de 4 dígitos.')
    }

    // 2. Validação da lista de volumes - BLOQUEIO DE ENTREGA VAZIA
    if (!volumesIds || volumesIds.length === 0) {
      return jsonErro(400, 'Selecione ao menos um volume para criar a entrega.')
    }

    // Remove duplicatas
    const volumesUnicos = Array.from(
      new Set(volumesIds.filter((v) => !!v && typeof v === 'string')),
    )
    if (volumesUnicos.length === 0) {
      return jsonErro(400, 'Selecione ao menos um volume válido para criar a entrega.')
    }

    // 3. Validação do papel e fluxo de custódia
    const papelOrigem = authUser.getString('role')
    const fluxoPermitido = {
      caixa: 'motorista',
      motorista: 'financeiro',
      financeiro: 'gestor',
    }
    const proximoPapelEsperado = fluxoPermitido[papelOrigem]

    if (!proximoPapelEsperado) {
      return jsonErro(
        400,
        'Seu perfil (' + papelOrigem + ') não possui permissão para iniciar entregas de custódia.',
      )
    }

    // 4. Validação do destinatário
    if (!recebedorId) {
      return jsonErro(400, 'Selecione o usuário destinatário da entrega.')
    }

    let recebedor
    try {
      recebedor = $app.findRecordById('users', recebedorId)
    } catch (_) {
      return jsonErro(404, 'Usuário destinatário não foi encontrado.')
    }

    if (!recebedor.getBool('ativo')) {
      return jsonErro(400, 'O destinatário selecionado está inativo no sistema.')
    }

    const authClienteId = authUser.getString('cliente_id')
    if (authClienteId && recebedor.getString('cliente_id') !== authClienteId) {
      return jsonErro(403, 'O destinatário selecionado pertence a outra empresa.')
    }

    const papelDestinatario = recebedor.getString('role')
    if (papelDestinatario !== proximoPapelEsperado) {
      return jsonErro(
        400,
        'O destinatário deve ter o perfil de ' +
          proximoPapelEsperado +
          '. O usuário selecionado possui perfil de ' +
          papelDestinatario +
          '.',
      )
    }

    // 5. Validação dos volumes (pertencem ao usuário e estão livres)
    const volumesCarregados = []
    for (let i = 0; i < volumesUnicos.length; i++) {
      const vid = volumesUnicos[i]
      let vol
      try {
        vol = $app.findRecordById('volumes', vid)
      } catch (_) {
        return jsonErro(404, 'Volume "' + vid + '" não foi encontrado no sistema.')
      }

      if (vol.getString('responsavel_atual') !== authUser.id) {
        return jsonErro(403, 'Você não é o responsável atual de todos os volumes selecionados.')
      }

      if (authClienteId && vol.getString('cliente_id') !== authClienteId) {
        return jsonErro(403, 'O volume pertence a outra empresa.')
      }

      const sit = vol.getString('situacao')
      if (sit === 'em_entrega') {
        return jsonErro(400, 'Um ou mais volumes já estão em outra entrega em andamento.')
      }
      if (sit === 'cancelado') {
        return jsonErro(400, 'Volumes cancelados não podem ser entregues.')
      }
      if (sit === 'com_gestor' || sit === 'aberto_pelo_gestor') {
        return jsonErro(400, 'Volumes já recebidos pelo gestor não podem ser entregues.')
      }

      volumesCarregados.push(vol)
    }

    // 6. Determina o cliente_id da entrega a partir do usuário remetente ou dos volumes
    let clienteId = authUser.getString('cliente_id')
    if (!clienteId && volumesCarregados.length > 0) {
      clienteId = volumesCarregados[0].getString('cliente_id')
    }

    // Calcula o próximo número sequencial da entrega DENTRO do mesmo cliente_id
    let proximoNumero = 1
    try {
      let filtroNumero = 'id != ""'
      const paramsFiltro = {}
      if (clienteId) {
        filtroNumero = 'cliente_id = {:clienteId}'
        paramsFiltro.clienteId = clienteId
      }
      const ultimas = $app.findRecordsByFilter(
        'entregas',
        filtroNumero,
        '-numero',
        1,
        0,
        paramsFiltro,
      )
      if (ultimas.length > 0) {
        proximoNumero = ultimas[0].getInt('numero') + 1
      }
    } catch (_) {
      proximoNumero = 1
    }

    const agora = new Date().toISOString().replace('T', ' ').replace('Z', '')
    let entregaCriadaId = ''

    // 7. Persistência em transação
    $app.runInTransaction((txApp) => {
      const entregasCol = txApp.findCollectionByNameOrId('entregas')
      const entrega = new Record(entregasCol)
      entrega.set('numero', proximoNumero)
      entrega.set('entregou_por', authUser.id)
      entrega.set('recebeu_por', recebedor.id)
      entrega.set('papel_destino', proximoPapelEsperado)
      entrega.set('situacao', 'aguardando')
      entrega.set('enviado_em', agora)
      if (clienteId) {
        entrega.set('cliente_id', clienteId)
      }
      txApp.save(entrega)

      entregaCriadaId = entrega.id

      const evCol = txApp.findCollectionByNameOrId('entrega_volumes')
      const volsIdsArray = []
      let maloteIdHist = ''
      let lacreHist = ''

      for (let i = 0; i < volumesCarregados.length; i++) {
        const vol = volumesCarregados[i]
        volsIdsArray.push(vol.id)
        if (vol.getString('tipo') === 'malote_lacre') {
          if (!maloteIdHist) maloteIdHist = vol.getString('malote')
          if (!lacreHist) lacreHist = vol.getString('lacre')
        }

        const item = new Record(evCol)
        item.set('entrega', entrega.id)
        item.set('volume', vol.id)
        item.set('resultado', 'recebido') // valor padrão inicial
        if (clienteId) {
          item.set('cliente_id', clienteId)
        }
        txApp.save(item)

        vol.set('situacao', 'em_entrega')
        try {
          vol.set('entrega_atual', entrega.id)
        } catch (_) {}
        txApp.save(vol)
      }

      // Registra no histórico permanente
      try {
        const histCol = txApp.findCollectionByNameOrId('historico')
        const hist = new Record(histCol)
        hist.set('usuario', authUser.id)
        hist.set('acao', 'envio_entrega')
        hist.set('entrega_numero', proximoNumero)
        hist.set('volumes_ids', volsIdsArray.join(','))
        if (maloteIdHist) hist.set('malote', maloteIdHist)
        if (lacreHist) hist.set('lacre', lacreHist)
        if (clienteId) hist.set('cliente_id', clienteId)
        hist.set(
          'detalhes',
          'Entrega nº ' +
            proximoNumero +
            ' enviada para ' +
            recebedor.getString('name') +
            ' (' +
            proximoPapelEsperado +
            ') com ' +
            volsIdsArray.length +
            ' volume(s)',
        )
        txApp.save(hist)
      } catch (_) {}
    })

    return e.json(200, {
      ok: true,
      mensagem: 'Entrega criada com sucesso.',
      id: entregaCriadaId,
      numero: proximoNumero,
      volumes_qtd: volumesCarregados.length,
    })
  } catch (err) {
    const msg = err && err.message ? err.message : 'Erro ao criar a entrega.'
    return jsonErro(400, msg)
  }
})
