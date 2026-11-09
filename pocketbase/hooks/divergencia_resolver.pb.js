/**
 * Endpoint customizado: POST /backend/v1/volumes/{id}/resolver-divergencia
 *
 * Permite ao Gestor resolver uma divergência aberta em um volume.
 *
 * Opções:
 * 1) "voltar_ao_caminho":
 *    - O volume retorna à situação imediatamente anterior à divergência.
 *    - Reconstitui o rastreio/responsável para que continue o fluxo normal de entregas.
 * 2) "extraviado":
 *    - O volume é encerrado definitivamente na situação "extraviado".
 *    - Registra o valor declarado como perda (campo valor_perda).
 *    - O volume fica bloqueado para novas alterações/exclusão (mesma regra de bloqueio dos conferidos).
 *
 * Requisitos:
 * - Apenas usuário autenticado com papel "gestor"
 * - Volume deve estar na situação "divergencia"
 * - Observação obrigatória (justificativa da resolução)
 * - Validação obrigatória do PIN do Gestor (4 a 6 dígitos numéricos)
 * - Registro no histórico permanente com detalhes, data/hora e identificação do Gestor
 */

routerAdd('POST', '/backend/v1/volumes/{id}/resolver-divergencia', (e) => {
  // Helpers DENTRO do handler (regra do JSVM PocketBase)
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
      return jsonErro(403, 'Apenas o Gestor pode resolver divergências de volumes.')
    }

    const id = e.request.pathValue('id') || ''
    if (!id) {
      return jsonErro(400, 'Identificador do volume não fornecido.')
    }

    let volume
    try {
      volume = $app.findRecordById('volumes', id)
    } catch (_) {
      return jsonErro(404, 'Volume não encontrado.')
    }

    const situacaoAtual = volume.getString('situacao')
    if (situacaoAtual !== 'divergencia') {
      return jsonErro(
        400,
        'Apenas volumes na situação "Divergência" podem ter sua divergência resolvida.',
      )
    }

    const body = e.requestInfo().body || {}
    const acao = (body.acao || '').toString().trim()
    if (acao !== 'voltar_ao_caminho' && acao !== 'extraviado') {
      return jsonErro(
        400,
        'Ação inválida. Escolha "voltar_ao_caminho" (encontrado) ou "extraviado".',
      )
    }

    const observacao = (body.observacao || '').toString().trim()
    if (!observacao) {
      return jsonErro(400, 'A observação da resolução é obrigatória.')
    }

    const pin = (body.pin || '').toString().trim()
    if (!pin) {
      return jsonErro(400, 'PIN do Gestor é obrigatório.')
    }
    if (!/^\d{4,6}$/.test(pin)) {
      return jsonErro(400, 'O PIN deve conter de 4 a 6 dígitos numéricos.')
    }

    const userPin = authUser.getString('pin')
    if (!userPin || userPin.trim() !== pin) {
      return jsonErro(400, 'PIN incorreto. Verifique o seu PIN de 4 a 6 dígitos.')
    }

    // Busca valor declarado a partir de volume_conteudo (ou cai para volume.valor)
    let valorDeclarado = 0
    try {
      const conteudos = $app.findRecordsByFilter(
        'volume_conteudo',
        'volume = {:vid}',
        '-created',
        1,
        0,
        { vid: volume.id },
      )
      if (conteudos.length > 0) {
        valorDeclarado = conteudos[0].getFloat('valor')
      } else {
        valorDeclarado = volume.getFloat('valor')
      }
    } catch (_) {
      valorDeclarado = volume.getFloat('valor')
    }
    valorDeclarado = round2(valorDeclarado)

    let proximaSituacao = ''
    let detalheHistorico = ''
    let acaoHistorico = ''

    if (acao === 'extraviado') {
      proximaSituacao = 'extraviado'
      acaoHistorico = 'divergencia_extravio'
      const valorFormatado = valorDeclarado.toFixed(2).replace('.', ',')
      detalheHistorico =
        'Resolvido como extravio: R$ ' +
        valorFormatado +
        ' perdidos — ' +
        observacao +
        ' (Resolvido pelo Gestor ' +
        authUser.getString('name') +
        ')'
    } else {
      // voltar_ao_caminho: determinar a situação anterior através do histórico ou das relações do volume
      // 1. Procurar última entrega do volume ou histórico
      let situacaoAnterior = ''
      let responsavelAnterior = volume.getString('responsavel_anterior')
      const respAtual = volume.getString('responsavel_atual')

      // Verificar histórico de eventos do volume
      try {
        const histRecords = $app.findRecordsByFilter(
          'historico',
          'volumes_ids ~ {:vid}',
          '-created',
          10,
          0,
          { vid: volume.id },
        )

        // Procurar eventos anteriores à recusa/divergência
        for (let i = 0; i < histRecords.length; i++) {
          const hAcao = histRecords[i].getString('acao')
          if (hAcao === 'envio_entrega') {
            // O volume estava com o remetente dessa entrega ou com o motorista
            // Se foi enviado para alguém, estava com quem enviou
            const remetenteId = histRecords[i].getString('usuario')
            if (remetenteId) {
              try {
                const uRec = $app.findRecordById('users', remetenteId)
                const uRole = uRec.getString('role')
                if (uRole === 'caixa') situacaoAnterior = 'na_loja'
                else if (uRole === 'motorista') situacaoAnterior = 'com_motorista'
                else if (uRole === 'financeiro') situacaoAnterior = 'no_cofre'
                else if (uRole === 'gestor') situacaoAnterior = 'com_gestor'
              } catch (_) {}
            }
            break
          } else if (hAcao === 'confirmacao_entrega') {
            const recebedorId = histRecords[i].getString('usuario')
            if (recebedorId) {
              try {
                const uRec = $app.findRecordById('users', recebedorId)
                const uRole = uRec.getString('role')
                if (uRole === 'motorista') situacaoAnterior = 'com_motorista'
                else if (uRole === 'financeiro') situacaoAnterior = 'no_cofre'
                else if (uRole === 'gestor') situacaoAnterior = 'com_gestor'
                else if (uRole === 'caixa') situacaoAnterior = 'na_loja'
              } catch (_) {}
            }
            break
          }
        }
      } catch (_) {}

      // Se ainda não determinou, deduzir do responsável atual / anterior
      if (!situacaoAnterior) {
        const usuarioRefId = respAtual || responsavelAnterior || volume.getString('criado_por')
        if (usuarioRefId) {
          try {
            const uRec = $app.findRecordById('users', usuarioRefId)
            const uRole = uRec.getString('role')
            if (uRole === 'motorista') situacaoAnterior = 'com_motorista'
            else if (uRole === 'financeiro') situacaoAnterior = 'no_cofre'
            else if (uRole === 'gestor') situacaoAnterior = 'com_gestor'
            else situacaoAnterior = 'na_loja'
          } catch (_) {
            situacaoAnterior = 'na_loja'
          }
        } else {
          situacaoAnterior = 'na_loja'
        }
      }

      proximaSituacao = situacaoAnterior
      acaoHistorico = 'divergencia_resolvida'
      detalheHistorico =
        'Divergência resolvida: voltou ao caminho (' +
        proximaSituacao +
        ') — ' +
        observacao +
        ' (Resolvido pelo Gestor ' +
        authUser.getString('name') +
        ')'
    }

    $app.runInTransaction((txApp) => {
      // 1. Atualizar volume
      volume.set('situacao', proximaSituacao)
      if (acao === 'extraviado') {
        volume.set('valor_perda', valorDeclarado)
      } else {
        // Limpar dados de divergência para permitir novo trânsito
        volume.set('divergencia_motivo', '')
        volume.set('divergencia_opcao', '')
      }
      txApp.save(volume)

      // 2. Registrar no histórico imutável
      try {
        const histCol = txApp.findCollectionByNameOrId('historico')
        const hist = new Record(histCol)
        hist.set('usuario', authUser.id)
        hist.set('acao', acaoHistorico)
        hist.set('volumes_ids', volume.id)
        if (volume.getString('tipo') === 'malote_lacre') {
          hist.set('malote', volume.getString('malote'))
          hist.set('lacre', volume.getString('lacre'))
        }
        hist.set('detalhes', detalheHistorico)
        txApp.save(hist)
      } catch (_) {}

      // 3. Marcar alertas abertos deste volume como lidos
      try {
        const alertasCol = txApp.findCollectionByNameOrId('alertas')
        const alertasAbertos = txApp.findRecordsByFilter(
          alertasCol.id,
          'volume = {:vid} && lido = false',
          '-created',
          20,
          0,
          { vid: volume.id },
        )
        for (let i = 0; i < alertasAbertos.length; i++) {
          alertasAbertos[i].set('lido', true)
          txApp.save(alertasAbertos[i])
        }
      } catch (_) {}
    })

    return e.json(200, {
      ok: true,
      mensagem:
        acao === 'extraviado'
          ? 'Volume encerrado como extraviado com sucesso.'
          : 'Divergência resolvida! O volume voltou ao caminho normal de entregas.',
      volume_id: volume.id,
      acao: acao,
      situacao: proximaSituacao,
      valor_perda: acao === 'extraviado' ? valorDeclarado : 0,
    })
  } catch (err) {
    const msg = err && err.message ? err.message : 'Erro ao processar resolução de divergência.'
    return jsonErro(400, msg)
  }
})
