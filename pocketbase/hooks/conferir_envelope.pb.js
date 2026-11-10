/**
 * Endpoint customizado: POST /backend/v1/volumes/{id}/conferir-envelope
 *
 * Realiza a conferência final do envelope de banco pelo Gestor.
 *
 * Regras:
 * - Autenticado com role == 'gestor'
 * - Volume deve existir e ser do tipo 'envelope_banco'
 * - Volume deve estar na situação 'com_gestor'
 * - Volume NÃO pode estar já conferido ('conferido' ou 'conferido_com_diferenca') ou 'cancelado'
 * - Validação obrigatória do PIN (4 a 6 dígitos) do próprio gestor autenticado
 * - O gestor informa:
 *   - valor_contado (número obrigatório >= 0)
 *   - documentos_conferidos (array de { tipo, quantidade_declarada, quantidade_contada, confere })
 *   - observacao (obrigatória se houver diferença de valor ou se algum documento não conferir)
 * - Resultado:
 *   - Se valor_contado == valor_declarado E todos os documentos conferem:
 *       resultado = 'conferido', situacao = 'conferido'
 *   - Se valor_contado != valor_declarado OU algum documento não confere:
 *       resultado = 'conferido_com_diferenca', situacao = 'conferido_com_diferenca'
 * - Registra em volume_conferencias (imutável)
 * - Atualiza o volume com a nova situação
 * - Registra a ação detalhada no histórico permanente (historico)
 * - Bloqueia alterações posteriores no backend
 */

routerAdd('POST', '/backend/v1/volumes/{id}/conferir-envelope', (e) => {
  // Helpers DENTRO do handler (regra do JSVM)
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
      return jsonErro(403, 'Apenas usuários com papel de Gestor podem conferir envelopes.')
    }

    const id = e.request.pathValue('id') || ''
    if (!id) {
      return jsonErro(400, 'Identificador do volume não fornecido.')
    }

    const clienteId = authUser.getString('cliente_id')
    let volume
    try {
      volume = $app.findRecordById('volumes', id)
      if (clienteId && volume.getString('cliente_id') !== clienteId) {
        return jsonErro(404, 'Volume não encontrado.')
      }
    } catch (_) {
      return jsonErro(404, 'Volume não encontrado.')
    }

    const tipo = volume.getString('tipo')
    if (tipo !== 'envelope_banco') {
      return jsonErro(400, 'Apenas envelopes do banco podem ser conferidos por esta operação.')
    }

    const situacaoAtual = volume.getString('situacao')
    if (situacaoAtual === 'conferido' || situacaoAtual === 'conferido_com_diferenca') {
      return jsonErro(400, 'Este envelope já foi conferido e não pode mais ser alterado.')
    }
    if (situacaoAtual === 'cancelado') {
      return jsonErro(400, 'Volumes cancelados não podem ser conferidos.')
    }
    if (situacaoAtual !== 'com_gestor') {
      return jsonErro(
        400,
        'O envelope deve estar com a situação "Com o gestor" para ser conferido.',
      )
    }

    const body = e.requestInfo().body || {}
    const pin = (body.pin || '').toString().trim()
    if (!pin) {
      return jsonErro(400, 'PIN do Gestor é obrigatório.')
    }
    if (!/^\d{4,6}$/.test(pin)) {
      return jsonErro(400, 'O PIN deve conter de 4 a 6 dígitos numéricos.')
    }

    const userPin = authUser.getString('pin')
    if (!userPin || userPin.trim() !== pin) {
      return jsonErro(400, 'PIN incorreto. Tente novamente.')
    }

    if (
      body.valor_contado === undefined ||
      body.valor_contado === null ||
      body.valor_contado === ''
    ) {
      return jsonErro(400, 'O valor contado em dinheiro é obrigatório.')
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
    const temDivergencia = diferencaDeValor || algumDocDivergente

    const observacao = (body.observacao || '').toString().trim()
    if (temDivergencia && !observacao) {
      return jsonErro(
        400,
        'A observação é obrigatória quando houver diferença no valor ou inconsistência nos documentos.',
      )
    }

    const resultado = temDivergencia ? 'conferido_com_diferenca' : 'conferido'

    $app.runInTransaction((txApp) => {
      // 1. Atualizar o volume
      volume.set('situacao', resultado)
      txApp.save(volume)

      // 2. Criar registro imutável em volume_conferencias
      const colConf = txApp.findCollectionByNameOrId('volume_conferencias')
      const recConf = new Record(colConf)
      recConf.set('volume', volume.id)
      recConf.set('gestor', authUser.id)
      recConf.set('valor_declarado', valorDeclarado)
      recConf.set('valor_contado', valorContadoArredondado)
      recConf.set('diferenca', diferenca)
      recConf.set('documentos_conferidos', docsConferidosFinal)
      recConf.set('observacao', observacao)
      recConf.set('resultado', resultado)
      if (clienteId) {
        recConf.set('cliente_id', clienteId)
      }
      txApp.save(recConf)

      // 3. Registrar no histórico permanente (historico)
      try {
        const histCol = txApp.findCollectionByNameOrId('historico')
        const hist = new Record(histCol)
        hist.set('usuario', authUser.id)
        hist.set('acao', resultado)
        hist.set('volumes_ids', volume.id)
        if (clienteId) {
          hist.set('cliente_id', clienteId)
        }

        const numEnv = volume.getString('numero_envelope')
        const idEnvelope = numEnv ? '#' + numEnv : volume.id

        let detalheTexto = ''
        if (!temDivergencia) {
          detalheTexto =
            'Envelope ' +
            idEnvelope +
            ' conferido com sucesso pelo Gestor ' +
            authUser.getString('name') +
            '. Valor contado: R$ ' +
            valorContadoArredondado.toFixed(2).replace('.', ',') +
            '.'
        } else {
          const sinal = diferenca >= 0 ? '+' : ''
          detalheTexto =
            'Envelope ' +
            idEnvelope +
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

        hist.set('detalhes', detalheTexto)
        txApp.save(hist)
      } catch (_) {}

      // 4. Se a conferência terminou com diferença, gera alerta para a Central de Alertas
      if (resultado === 'conferido_com_diferenca') {
        try {
          const alertasCol = txApp.findCollectionByNameOrId('alertas')
          const alertaRec = new Record(alertasCol)
          alertaRec.set('tipo', 'conferencia_diferenca')
          alertaRec.set('volume', volume.id)
          if (clienteId) {
            alertaRec.set('cliente_id', clienteId)
          }
          // Quem entregou ao gestor (responsável anterior) ou responsavel_atual antes de gestor
          const respAnterior = volume.getString('responsavel_anterior')
          if (respAnterior) {
            alertaRec.set('usuario_envolvido', respAnterior)
          } else {
            alertaRec.set('usuario_envolvido', volume.getString('criado_por'))
          }
          const sinal = diferenca >= 0 ? '+' : ''
          const motivoDiferenca =
            'Conferência final terminou com diferença de ' +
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
        resultado === 'conferido'
          ? 'Envelope conferido com sucesso!'
          : 'Envelope conferido com registro de diferença.',
      volume_id: volume.id,
      resultado: resultado,
      valor_declarado: valorDeclarado,
      valor_contado: valorContadoArredondado,
      diferenca: diferenca,
    })
  } catch (err) {
    const msg = err && err.message ? err.message : 'Erro ao conferir envelope.'
    return jsonErro(400, msg)
  }
})
