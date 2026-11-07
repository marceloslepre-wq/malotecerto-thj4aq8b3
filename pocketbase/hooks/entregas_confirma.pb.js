// Rota protegida: POST /backend/v1/entregas/{id}/confirmar
// Confirmação dupla: PIN de quem RECEBE, marca cada volume como
// recebido ou recusado (com motivo), grava data/hora e atualiza os volumes.
routerAdd(
  'POST',
  '/backend/v1/entregas/{id}/confirmar',
  (e) => {
    const auth = e.auth
    if (!auth || auth.id === '') {
      throw new ForbiddenError('Faça login para confirmar a entrega.')
    }

    const body = e.requestInfo().body
    const pin = String(body.pin || '').trim()
    if (!pin) throw new BadRequestError('Informe seu PIN para confirmar o recebimento.')
    if (pin !== auth.getString('pin')) {
      throw new BadRequestError('PIN incorreto.')
    }

    const id = e.request.getPathValue('id')
    let entrega
    try {
      entrega = $app.findRecordById('entregas', id)
    } catch (_) {
      throw new NotFoundError('Entrega não encontrada.')
    }

    if (entrega.getString('situacao') !== 'aguardando') {
      throw new BadRequestError('Esta entrega já foi processada.')
    }
    if (entrega.getString('recebeu_por') !== auth.id) {
      throw new ForbiddenError('Somente o destinatário desta entrega pode confirmá-la.')
    }

    // Itens: [{ volume, resultado: 'recebido'|'recusado', motivo_opcao, motivo_texto, lacre_digitado }]
    const itens = Array.isArray(body.itens) ? body.itens : []
    if (itens.length === 0) {
      throw new BadRequestError('Nenhum volume informado.')
    }

    $app.runInTransaction((txApp) => {
      const registrosEV = txApp.findRecordsByFilter(
        'entrega_volumes',
        `entrega = "${id}"`,
        '',
        0,
        0,
      )
      if (registrosEV.length !== itens.length) {
        throw new BadRequestError(
          'Marque todos os volumes antes de confirmar (recebido ou recusado).',
        )
      }

      const agora = new Date().toISOString()
      const novosSituacoes = {
        motorista: 'com_motorista',
        financeiro: 'no_cofre',
        gestor: 'com_gestor',
      }
      const novaSituacao = novosSituacoes[entrega.getString('papel_destino')] || 'com_motorista'

      for (const item of itens) {
        const volumeId = String(item.volume || '')
        const resultado = String(item.resultado || '')
        const registroEV = registrosEV.find((r) => r.getString('volume') === volumeId)
        if (!registroEV) {
          throw new BadRequestError('Volume não pertence a esta entrega.')
        }
        if (!['recebido', 'recusado'].includes(resultado)) {
          throw new BadRequestError('Resultado inválido para um dos volumes.')
        }

        let volume
        try {
          volume = txApp.findRecordById('volumes', volumeId)
        } catch (_) {
          throw new BadRequestError('Volume não encontrado.')
        }
        if (
          volume.getString('situacao') !== 'em_entrega' ||
          volume.getString('entrega_atual') !== id
        ) {
          throw new BadRequestError(
            `${identificacao(volume)} não está mais aguardando confirmação.`,
          )
        }

        if (resultado === 'recebido') {
          // Malote: exige lacre digitado que confira com o cadastrado
          if (volume.getString('tipo') === 'malote_lacre') {
            const lacreDigitado = String(item.lacre_digitado || '').trim()
            if (!lacreDigitado) {
              throw new BadRequestError(
                `${identificacao(volume)}: digite o número do lacre para marcar como recebido.`,
              )
            }
            if (lacreDigitado !== volume.getString('lacre')) {
              throw new BadRequestError('Número do lacre não confere.')
            }
          }
          registroEV.set('resultado', 'recebido')
          registroEV.set('lacre_digitado', String(item.lacre_digitado || ''))
          registroEV.set('motivo_recusa_opcao', '')
          registroEV.set('motivo_recusa_texto', '')
          txApp.save(registroEV)

          volume.set('responsavel_atual', auth.id)
          volume.set('situacao', novaSituacao)
          volume.set('entrega_atual', '')
          txApp.save(volume)
        } else {
          const opcao = String(item.motivo_opcao || '')
          if (
            !['nao_veio', 'lacre_violado', 'lacre_diferente', 'danificado', 'outro'].includes(opcao)
          ) {
            throw new BadRequestError('Escolha o motivo da recusa.')
          }
          const texto = String(item.motivo_texto || '').trim()
          if (opcao === 'outro' && !texto) {
            throw new BadRequestError('Descreva o motivo da recusa.')
          }

          registroEV.set('resultado', 'recusado')
          registroEV.set('motivo_recusa_opcao', opcao)
          registroEV.set('motivo_recusa_texto', texto)
          registroEV.set('lacre_digitado', String(item.lacre_digitado || ''))
          txApp.save(registroEV)

          // Recusado: fica em Divergência; responsável continua quem entregou
          volume.set('situacao', 'divergencia')
          volume.set('divergencia_opcao', opcao)
          volume.set('divergencia_motivo', texto)
          volume.set('entrega_atual', '')
          txApp.save(volume)
        }
      }

      entrega.set('situacao', 'confirmada')
      entrega.set('confirmado_em', agora)
      txApp.save(entrega)
    })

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

    return e.json(200, { ok: true, situacao: 'confirmada' })
  },
  $apis.requireAuth(),
)
