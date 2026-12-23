/**
 * Endpoint customizado: POST /backend/v1/entregas/:id/confirmar
 * Confirmar o recebimento dos volumes pelo usuário de destino.
 *
 * Regras:
 * - Autenticado
 * - O usuário autenticado DEVE ser o recebedor da entrega (recebeu_por)
 * - Confere o PIN do recebedor
 * - Todos os volumes da entrega devem ter resultado informado (recebido ou recusado)
 * - Para cada volume recebido:
 *     - se tipo == 'malote_lacre', confere o lacre digitado contra o gravado no volume
 *     - atualiza situacao para 'com_motorista' / 'com_financeiro' / 'concluido'
 *     - atualiza responsavel_atual para o recebedor
 *     - limpa entrega_atual
 *     - se malote_lacre, grava lacre em lacres_usados e atualiza malote.situacao para 'em_uso'
 * - Para cada volume recusado:
 *     - exige motivo (opcao e, se 'outro', texto)
 *     - devolve volume para responsavel_atual anterior (quem entregou)
 *     - situacao passa a 'divergencia'
 *     - limpa entrega_atual
 *     - se malote, o malote continua 'em_uso' (segue lacrado com o volume em divergência)
 * - Marca a entrega como 'confirmada' com timestamp confirmado_em
 *
 * PocketBase v0.23+:
 * - Rota custom: routerAdd recebe (e)
 * - Path param obtido via: e.request.pathValue("id")
 * - Auth do usuário: e.auth
 * - JSON body: e.requestInfo().body
 */

routerAdd('POST', '/backend/v1/entregas/{id}/confirmar', (e) => {
  // Helpers isolados dentro do handler para não quebrar deploy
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

    const id = e.request.pathValue('id') || ''
    if (!id) {
      return jsonErro(400, 'Identificador da entrega não fornecido na URL.')
    }

    const clienteId = authUser.getString('cliente_id')
    // 1. Busca a entrega
    let entrega
    try {
      entrega = $app.findRecordById('entregas', id)
      if (clienteId && entrega.getString('cliente_id') !== clienteId) {
        return jsonErro(404, 'Entrega não encontrada.')
      }
    } catch (_) {
      return jsonErro(404, 'Entrega não encontrada.')
    }

    // 2. Validações de estado e permissão
    if (entrega.getString('situacao') !== 'aguardando') {
      return jsonErro(400, 'Esta entrega já foi finalizada ou cancelada.')
    }

    if (entrega.getString('recebeu_por') !== authUser.id) {
      return jsonErro(403, 'Esta entrega não é para você. Apenas o destinatário pode confirmar.')
    }

    // 3. Lê o corpo da requisição
    const body = e.requestInfo().body || {}
    const pin = (body.pin || '').toString().trim()
    const itensPayload = Array.isArray(body.itens) ? body.itens : []

    // 4. Confere o PIN do recebedor
    const pinCadastrado = authUser.getString('pin')
    if (!pinCadastrado || pin !== pinCadastrado) {
      return jsonErro(400, 'PIN incorreto. Verifique o seu PIN de 4 dígitos.')
    }

    // 5. Busca os itens da entrega
    const itensBanco = $app.findRecordsByFilter(
      'entrega_volumes',
      "entrega = '" + id + "'",
      'created',
      500,
      0,
    )

    if (itensBanco.length === 0) {
      return jsonErro(400, 'Esta entrega não possui nenhum volume associado.')
    }

    // 6. Confere se todos os itens foram informados no payload
    const mapaPayload = {}
    for (let i = 0; i < itensPayload.length; i++) {
      const it = itensPayload[i]
      if (it && it.volume) {
        mapaPayload[it.volume] = it
      }
    }

    for (let i = 0; i < itensBanco.length; i++) {
      const volId = itensBanco[i].getString('volume')
      if (!mapaPayload[volId]) {
        return jsonErro(400, 'Marque todos os volumes antes de confirmar.')
      }
    }

    // 7. Mapeamento de situação do volume conforme o papel de destino
    //    (entrega flexível: o caminho pode pular etapas — qualquer papel é válido,
    //    inclusive 'caixa', que volta o volume para a loja como 'na_loja')
    const papelDestino = entrega.getString('papel_destino')
    let proximaSituacaoVolume = 'na_loja'
    if (papelDestino === 'motorista') {
      proximaSituacaoVolume = 'com_motorista'
    } else if (papelDestino === 'financeiro') {
      proximaSituacaoVolume = 'com_financeiro'
    } else if (papelDestino === 'gestor') {
      proximaSituacaoVolume = 'com_gestor'
    }

    const agora = new Date().toISOString().replace('T', ' ').replace('Z', '')
    const lacresUsadosCol = $app.findCollectionByNameOrId('lacres_usados')

    // 8. Processa dentro de transação
    $app.runInTransaction((txApp) => {
      for (let i = 0; i < itensBanco.length; i++) {
        const itemRegistro = itensBanco[i]
        const volumeId = itemRegistro.getString('volume')
        const dadosPayload = mapaPayload[volumeId] || {}
        const resultado = dadosPayload.resultado === 'recusado' ? 'recusado' : 'recebido'

        const volume = txApp.findRecordById('volumes', volumeId)
        const isMalote = volume.getString('tipo') === 'malote_lacre'
        const lacreEsperado = volume.getString('lacre')

        function normalizarLacre(val) {
          return (val || '').toString().trim().toUpperCase().replace(/\s+/g, '')
        }
        function lacresBatem(a, b) {
          const na = normalizarLacre(a)
          const nb = normalizarLacre(b)
          if (!na || !nb) return false
          if (na === nb) return true
          return na.replace(/-/g, '') === nb.replace(/-/g, '')
        }

        if (resultado === 'recebido') {
          // Se for malote, confere lacre digitado
          if (isMalote) {
            const lacreDigitado = (dadosPayload.lacre_digitado || '').toString().trim()
            if (!lacreDigitado) {
              throw new Error('Informe o número do lacre para todos os malotes recebidos.')
            }
            if (!lacresBatem(lacreDigitado, lacreEsperado)) {
              throw new Error('Número do lacre não confere com o malote físico.')
            }
            itemRegistro.set('lacre_digitado', lacreDigitado)

            // Registra em lacres_usados se não existir
            try {
              const lacreRec = new Record(lacresUsadosCol)
              lacreRec.set('lacre', lacreDigitado)
              lacreRec.set('volume', volumeId)
              // Mesmo cliente_id do volume: sem ele o índice único (cliente_id, lacre)
              // não pega a duplicata e grava um registro órfão a cada etapa.
              if (volume.getString('cliente_id')) {
                lacreRec.set('cliente_id', volume.getString('cliente_id'))
              }
              txApp.save(lacreRec)
            } catch (_) {
              // Lacre já registrado anteriormente
            }

            // Atualiza situação do malote para em_uso
            const maloteId = volume.getString('malote')
            if (maloteId) {
              try {
                const maloteRec = txApp.findRecordById('malotes', maloteId)
                maloteRec.set('situacao', 'em_uso')
                txApp.save(maloteRec)
              } catch (_) {}
            }
          }

          // Volume aceito: atualiza para nova custódia
          itemRegistro.set('resultado', 'recebido')
          volume.set('situacao', proximaSituacaoVolume)
          volume.set('responsavel_anterior', volume.getString('responsavel_atual'))
          volume.set('responsavel_atual', authUser.id)
          try {
            volume.set('entrega_atual', '')
          } catch (_) {}
        } else {
          // Volume recusado
          const motivoOpcao = (dadosPayload.motivo_opcao || '').toString().trim()
          const motivoTexto = (dadosPayload.motivo_texto || '').toString().trim()

          if (!motivoOpcao) {
            throw new Error('Informe o motivo da recusa para cada volume recusado.')
          }
          if (motivoOpcao === 'outro' && !motivoTexto) {
            throw new Error('Descreva o motivo da recusa quando selecionada a opção Outro.')
          }

          itemRegistro.set('resultado', 'recusado')
          itemRegistro.set('motivo_recusa_opcao', motivoOpcao)
          itemRegistro.set('motivo_recusa_texto', motivoTexto)

          // Volume recusado fica em divergência e volta para o remetente
          volume.set('situacao', 'divergencia')
          volume.set('divergencia_motivo', motivoOpcao + (motivoTexto ? ': ' + motivoTexto : ''))
          volume.set('divergencia_opcao', motivoOpcao)
          volume.set('responsavel_atual', entrega.getString('entregou_por'))
          try {
            volume.set('entrega_atual', '')
          } catch (_) {}

          // Malote recusado CONTINUA "em uso": ele segue lacrado com este volume,
          // que volta ao remetente em divergência. Liberar o malote aqui fazia ele
          // aparecer como Disponível para um novo lacre e, depois que o Gestor
          // resolvia a divergência, o botão "Abrir e liberar malote" não aparecia
          // (a tela exige malote em uso).
        }

        txApp.save(itemRegistro)
        txApp.save(volume)
      }

      // Atualiza entrega
      entrega.set('situacao', 'confirmada')
      entrega.set('confirmado_em', agora)
      txApp.save(entrega)

      // Registra no histórico permanente: confirmação e eventuais recusas
      try {
        const histCol = txApp.findCollectionByNameOrId('historico')
        const volumesRecebidosIds = []
        const volumesRecusadosIds = []

        for (let i = 0; i < itensBanco.length; i++) {
          const vId = itensBanco[i].getString('volume')
          const dp = mapaPayload[vId] || {}
          if (dp.resultado === 'recusado') {
            volumesRecusadosIds.push(vId)
            // Registro individual de recusa
            try {
              const hRecusa = new Record(histCol)
              hRecusa.set('usuario', authUser.id)
              hRecusa.set('acao', 'recusa_volume')
              hRecusa.set('entrega_numero', entrega.getInt('numero'))
              hRecusa.set('volumes_ids', vId)
              if (clienteId) {
                hRecusa.set('cliente_id', clienteId)
              }
              const volRecusado = txApp.findRecordById('volumes', vId)
              if (volRecusado.getString('tipo') === 'malote_lacre') {
                hRecusa.set('malote', volRecusado.getString('malote'))
                hRecusa.set('lacre', volRecusado.getString('lacre'))
              }
              const opt = (dp.motivo_opcao || '').toString()
              const txt = (dp.motivo_texto || '').toString()
              hRecusa.set(
                'detalhes',
                'Volume recusado na Entrega nº ' +
                  entrega.getInt('numero') +
                  '. Motivo: ' +
                  opt +
                  (txt ? ' (' + txt + ')' : ''),
              )
              txApp.save(hRecusa)
            } catch (_) {}
          } else {
            volumesRecebidosIds.push(vId)
          }
        }

        // Geração de Alertas para Gestor em caso de recusa de volumes
        try {
          const alertasCol = txApp.findCollectionByNameOrId('alertas')
          for (let i = 0; i < itensBanco.length; i++) {
            const vId = itensBanco[i].getString('volume')
            const dp = mapaPayload[vId] || {}
            if (dp.resultado === 'recusado') {
              const opt = (dp.motivo_opcao || '').toString()
              const txt = (dp.motivo_texto || '').toString()
              const motivoCompleto =
                'Volume recusado na Entrega nº ' +
                entrega.getInt('numero') +
                ': ' +
                opt +
                (txt ? ' (' + txt + ')' : '')

              const alertaRec = new Record(alertasCol)
              alertaRec.set('tipo', 'recusa')
              alertaRec.set('volume', vId)
              alertaRec.set('entrega', id)
              alertaRec.set('motivo', motivoCompleto)
              // Quem estava com o volume quando aconteceu: entregou_por (o remetente da entrega)
              alertaRec.set('usuario_envolvido', entrega.getString('entregou_por'))
              alertaRec.set('lido', false)
              if (clienteId) {
                alertaRec.set('cliente_id', clienteId)
              }
              txApp.save(alertaRec)
            }
          }
        } catch (_) {}

        // Registro de confirmação da entrega
        const histConfirma = new Record(histCol)
        histConfirma.set('usuario', authUser.id)
        histConfirma.set('acao', 'confirmacao_entrega')
        histConfirma.set('entrega_numero', entrega.getInt('numero'))
        histConfirma.set('volumes_ids', volumesRecebidosIds.join(','))
        if (clienteId) {
          histConfirma.set('cliente_id', clienteId)
        }
        histConfirma.set(
          'detalhes',
          'Entrega nº ' +
            entrega.getInt('numero') +
            ' confirmada com PIN pelo recebedor. Recebidos: ' +
            volumesRecebidosIds.length +
            ', Recusados: ' +
            volumesRecusadosIds.length,
        )
        txApp.save(histConfirma)
      } catch (_) {}
    })

    return e.json(200, {
      ok: true,
      mensagem: 'Entrega confirmada com sucesso.',
      entrega_id: id,
      numero: entrega.getInt('numero'),
    })
  } catch (err) {
    const msg = err && err.message ? err.message : 'Erro ao processar a confirmação da entrega.'
    return jsonErro(400, msg)
  }
})
