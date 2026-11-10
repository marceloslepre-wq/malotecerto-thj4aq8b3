/**
 * Endpoint customizado: POST /backend/v1/volumes/{id}/liberar-malote
 * e POST /backend/v1/malotes/liberar
 *
 * Abre o malote que está "Com o gestor" APÓS conferência completa (valores e documentos)
 * e libera o malote para nova utilização.
 *
 * Regras:
 * - Apenas usuário com papel "gestor"
 * - Volume deve ser do tipo "malote_lacre"
 * - Volume deve estar na situação "com_gestor"
 * - Volume NÃO pode estar já cancelado ou já aberto_pelo_gestor/conferido
 * - Validação obrigatória do PIN (4 a 6 dígitos) do próprio gestor autenticado
 * - O gestor informa na conferência:
 *   - valor_contado (número obrigatório >= 0)
 *   - documentos_conferidos (array de { tipo, quantidade_declarada, quantidade_contada, confere })
 *   - observacao (obrigatória se houver diferença de valor ou se algum documento não conferir)
 * - Resultado da conferência:
 *   - Se valor_contado == valor_declarado E todos os documentos conferem: 'conferido'
 *   - Caso contrário: 'conferido_com_diferenca'
 * - Transação atômica:
 *   1. Grava o registro de auditoria em volume_conferencias
 *   2. Atualiza a situação do volume para 'aberto_pelo_gestor' (mantendo a imutabilidade posterior)
 *   3. Registra o lacre em lacres_usados
 *   4. Atualiza o malote físico para situacao = 'disponivel' (pronto para novo lacre)
 *   5. Registra 2 eventos no histórico permanente:
 *      a) A conferência com resultado ('conferido' ou 'conferido_com_diferenca'), valores e diferença apurada
 *      b) A liberação do malote ('liberacao_malote')
 */

function handleLiberarMalote(e) {
  function jsonErro(status, mensagem) {
    return e.json(status, {
      code: status,
      message: mensagem,
      data: {},
    })
  }

  function round2(num) {
    return Math.round(Number(num) * 100) / 100
  }

  try {
    const authUser = e.auth
    if (!authUser) {
      return jsonErro(401, 'Usuário não autenticado.')
    }

    const role = authUser.getString('role')
    if (role !== 'gestor') {
      return jsonErro(403, 'Apenas o Gestor pode conferir e liberar malotes.')
    }

    const body = e.requestInfo().body || {}
    let pathVolId = ''
    try {
      pathVolId = (e.request.pathValue('id') || '').toString().trim()
    } catch (_) {}

    const volumeId = pathVolId || (body.volume_id || '').toString().trim()
    if (!volumeId) {
      return jsonErro(400, 'Identificador do volume não fornecido.')
    }

    const pin = (body.pin || '').toString().trim()
    if (!pin) {
      return jsonErro(400, 'PIN do Gestor é obrigatório.')
    }
    if (!/^\d{4,6}$/.test(pin)) {
      return jsonErro(400, 'O PIN deve conter de 4 a 6 dígitos numéricos.')
    }

    const pinCadastrado = authUser.getString('pin')
    if (!pinCadastrado || pin !== pinCadastrado) {
      return jsonErro(400, 'PIN incorreto. Verifique o seu PIN de 4 a 6 dígitos.')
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

    if (volume.getString('tipo') !== 'malote_lacre') {
      return jsonErro(
        400,
        'Apenas volumes do tipo malote com lacre podem ser conferidos e liberados nesta operação.',
      )
    }

    const situacaoAtual = volume.getString('situacao')
    if (
      situacaoAtual === 'conferido' ||
      situacaoAtual === 'conferido_com_diferenca' ||
      situacaoAtual === 'aberto_pelo_gestor'
    ) {
      return jsonErro(400, 'Este malote já foi conferido e aberto pelo Gestor.')
    }

    if (situacaoAtual === 'cancelado') {
      return jsonErro(400, 'Volumes cancelados não podem ser conferidos.')
    }

    if (situacaoAtual !== 'com_gestor') {
      return jsonErro(
        400,
        'Apenas malotes que estão "Com o gestor" podem ser conferidos e liberados.',
      )
    }

    if (
      body.valor_contado === undefined ||
      body.valor_contado === null ||
      body.valor_contado === ''
    ) {
      return jsonErro(400, 'O valor contado em dinheiro é obrigatório para conferência do malote.')
    }

    const valorContado = Number(body.valor_contado)
    if (isNaN(valorContado) || valorContado < 0) {
      return jsonErro(400, 'Valor contado inválido. Deve ser um número maior ou igual a zero.')
    }

    // Busca valor declarado a partir de volume_conteudo (ou cai para volume.valor)
    let valorDeclarado = 0
    let documentosDeclarados = []
    try {
      const conteudos = $app.findRecordsByFilter(
        'volume_conteudo',
        'volume = {:vid}',
        '-created',
        1,
        0,
        {
          vid: volume.id,
        },
      )
      if (conteudos.length > 0) {
        valorDeclarado = conteudos[0].getFloat('valor')
        const docsRaw = conteudos[0].get('documentos')
        if (Array.isArray(docsRaw)) {
          documentosDeclarados = docsRaw
        }
      } else {
        valorDeclarado = volume.getFloat('valor')
      }
    } catch (_) {
      valorDeclarado = volume.getFloat('valor')
    }

    valorDeclarado = round2(valorDeclarado)
    const valorContadoArredondado = round2(valorContado)
    const diferenca = round2(valorContadoArredondado - valorDeclarado)

    // Processa documentos conferidos
    const docsConferidosIn = Array.isArray(body.documentos_conferidos)
      ? body.documentos_conferidos
      : []
    let algumDocDivergente = false

    const docsConferidosFinal = docsConferidosIn.map((item) => {
      const confere = item.confere === true || item.confere === 'true'
      const qtdContada = Number(item.quantidade_contada || 0)
      const qtdDeclarada = Number(item.quantidade_declarada || 0)
      if (!confere || qtdContada !== qtdDeclarada) {
        algumDocDivergente = true
      }
      return {
        tipo: item.tipo || 'outros',
        descricao: item.descricao || '',
        quantidade_declarada: qtdDeclarada,
        quantidade_contada: qtdContada,
        confere: confere && qtdContada === qtdDeclarada,
      }
    })

    const diferencaDeValor = Math.abs(diferenca) > 0.001
    const algumDocNaoConfere = docsConferidosFinal.some(function (d) {
      return !d.confere || d.quantidade_contada !== d.quantidade_declarada
    })
    const temDivergencia = diferencaDeValor || algumDocNaoConfere

    const observacao = (body.observacao || '').toString().trim()
    if (temDivergencia && !observacao) {
      return jsonErro(
        400,
        'A observação é obrigatória quando houver diferença no valor ou inconsistência nos documentos do malote.',
      )
    }

    const resultadoConferencia = temDivergencia ? 'conferido_com_diferenca' : 'conferido'
    const maloteId = volume.getString('malote')
    const lacre = volume.getString('lacre')

    $app.runInTransaction((txApp) => {
      // 1. Criar registro imutável em volume_conferencias
      const colConf = txApp.findCollectionByNameOrId('volume_conferencias')
      const recConf = new Record(colConf)
      recConf.set('volume', volume.id)
      recConf.set('gestor', authUser.id)
      recConf.set('valor_declarado', valorDeclarado)
      recConf.set('valor_contado', valorContadoArredondado)
      recConf.set('diferenca', diferenca)
      recConf.set('documentos_conferidos', docsConferidosFinal)
      recConf.set('observacao', observacao)
      recConf.set('resultado', resultadoConferencia)
      txApp.save(recConf)

      // 2. Atualiza volume para a situação resultante da conferência: 'conferido' ou 'conferido_com_diferenca'
      volume.set('situacao', resultadoConferencia)
      txApp.save(volume)

      // 3. Registra lacre como usado (se ainda não estiver gravado)
      if (lacre) {
        try {
          const lacresCol = txApp.findCollectionByNameOrId('lacres_usados')
          const rec = new Record(lacresCol)
          rec.set('lacre', lacre)
          rec.set('volume', volume.id)
          if (clienteId) {
            rec.set('cliente_id', clienteId)
          }
          txApp.save(rec)
        } catch (_) {}
      }

      // 4. Malote físico volta a 'disponivel'
      if (maloteId) {
        try {
          const maloteRec = txApp.findRecordById('malotes', maloteId)
          maloteRec.set('situacao', 'disponivel')
          txApp.save(maloteRec)
        } catch (_) {}
      }

      // 5. Registra no histórico permanente: conferência (com valores/diferença) + liberação
      try {
        const histCol = txApp.findCollectionByNameOrId('historico')

        // 5a. Histórico da conferência do malote
        const histConf = new Record(histCol)
        histConf.set('usuario', authUser.id)
        histConf.set('acao', resultadoConferencia)
        histConf.set('volumes_ids', volume.id)
        if (maloteId) histConf.set('malote', maloteId)
        if (lacre) histConf.set('lacre', lacre)
        if (clienteId) {
          histConf.set('cliente_id', clienteId)
        }

        let detalheConf = ''
        const descMalote = lacre ? 'Malote lacre ' + lacre : 'Malote ' + volume.id
        if (!temDivergencia) {
          detalheConf =
            descMalote +
            ' conferido com sucesso pelo Gestor ' +
            authUser.getString('name') +
            '. Valor contado: R$ ' +
            valorContadoArredondado.toFixed(2).replace('.', ',') +
            '.'
        } else {
          const sinal = diferenca >= 0 ? '+' : ''
          detalheConf =
            descMalote +
            ' conferido COM DIFERENÇA pelo Gestor ' +
            authUser.getString('name') +
            '. Declarado: R$ ' +
            valorDeclarado.toFixed(2).replace('.', ',') +
            ' | Contado: R$ ' +
            valorContadoArredondado.toFixed(2).replace('.', ',') +
            ' (Diferença: ' +
            sinal +
            'R$ ' +
            diferenca.toFixed(2).replace('.', ',') +
            '). ' +
            (algumDocDivergente ? 'Documentos com divergência. ' : '') +
            'Obs: ' +
            observacao
        }
        histConf.set('detalhes', detalheConf)
        txApp.save(histConf)

        // 5b. Histórico da abertura do lacre e liberação do malote
        const histLib = new Record(histCol)
        histLib.set('usuario', authUser.id)
        histLib.set('acao', 'liberacao_malote')
        histLib.set('volumes_ids', volume.id)
        if (maloteId) histLib.set('malote', maloteId)
        if (lacre) histLib.set('lacre', lacre)
        if (clienteId) {
          histLib.set('cliente_id', clienteId)
        }
        histLib.set(
          'detalhes',
          'Gestor ' +
            authUser.getString('name') +
            ' confirmou rompimento do lacre ' +
            (lacre || '—') +
            ' e abertura do malote após conferência (' +
            (temDivergencia ? 'com diferença' : 'aprovada') +
            '). Malote liberado como disponível.',
        )
        txApp.save(histLib)
      } catch (_) {}

      // 6. Se conferência do malote teve diferença, gera alerta para a Central de Alertas
      if (resultadoConferencia === 'conferido_com_diferenca') {
        try {
          const alertasCol = txApp.findCollectionByNameOrId('alertas')
          const alertaRec = new Record(alertasCol)
          alertaRec.set('tipo', 'conferencia_diferenca')
          alertaRec.set('volume', volume.id)
          if (clienteId) {
            alertaRec.set('cliente_id', clienteId)
          }
          const respAnterior = volume.getString('responsavel_anterior')
          if (respAnterior) {
            alertaRec.set('usuario_envolvido', respAnterior)
          } else {
            alertaRec.set('usuario_envolvido', volume.getString('criado_por'))
          }
          const sinal = diferenca >= 0 ? '+' : ''
          const motivoDiferenca =
            'Conferência do malote terminou com diferença de ' +
            sinal +
            'R$ ' +
            diferenca.toFixed(2).replace('.', ',') +
            ' (Declarado: R$ ' +
            valorDeclarado.toFixed(2).replace('.', ',') +
            ' | Contado: R$ ' +
            valorContadoArredondado.toFixed(2).replace('.', ',') +
            ')' +
            (observacao ? '. Obs: ' + observacao : '')

          alertaRec.set('motivo', motivoDiferenca)
          alertaRec.set('lido', false)
          txApp.save(alertaRec)
        } catch (_) {}
      }
    })

    return e.json(200, {
      ok: true,
      mensagem:
        resultadoConferencia === 'conferido'
          ? 'Malote conferido e liberado com sucesso. Situação do malote atualizada para disponível.'
          : 'Malote conferido com registro de diferença e liberado como disponível.',
      volume_id: volume.id,
      malote_id: maloteId,
      resultado: resultadoConferencia,
      valor_declarado: valorDeclarado,
      valor_contado: valorContadoArredondado,
      diferenca: diferenca,
    })
  } catch (err) {
    const msg = err && err.message ? err.message : 'Erro ao conferir e liberar o malote.'
    return jsonErro(400, msg)
  }
}

routerAdd('POST', '/backend/v1/malotes/liberar', handleLiberarMalote)
routerAdd('POST', '/backend/v1/volumes/{id}/liberar-malote', handleLiberarMalote)
