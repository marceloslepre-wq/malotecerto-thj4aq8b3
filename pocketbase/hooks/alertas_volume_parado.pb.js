/**
 * Hook para monitorar volumes parados além do prazo configurado.
 *
 * Situações monitoradas:
 * - 'na_loja': prazo configurado (padrão: 2 dias)
 * - 'com_motorista': prazo configurado (padrão: 1 dia)
 * - 'no_cofre': prazo configurado (padrão: 7 dias)
 *
 * Não gera alerta para volumes encerrados:
 * ('conferido', 'conferido_com_diferenca', 'aberto_pelo_gestor', 'extraviado', 'cancelado')
 *
 * Idempotência:
 * - Não duplica alerta para o mesmo volume e mesma situação se já existir alerta
 *   (especialmente alerta não lido ou alerta gerado para essa situação e volume).
 *
 * Agendamento:
 * - cronAdd executado a cada hora: '0 * * * *' (job id: 'verificar_volumes_parados')
 * - Rota manual para acionamento imediato / testes: POST /backend/v1/alertas/verificar-parados
 */

cronAdd('verificar_volumes_parados', '0 * * * *', () => {
  function executarChecagem() {
    // 1. Carregar prazos de configuracoes
    let diasNaLoja = 2
    let diasComMotorista = 1
    let diasNoCofre = 7

    try {
      const configRec = $app.findFirstRecordByData('configuracoes', 'chave', 'prazos_alerta_parado')
      if (configRec) {
        const dLoja = configRec.getInt('dias_na_loja')
        const dMotorista = configRec.getInt('dias_com_motorista')
        const dCofre = configRec.getInt('dias_no_cofre')
        if (dLoja >= 1) diasNaLoja = dLoja
        if (dMotorista >= 1) diasComMotorista = dMotorista
        if (dCofre >= 1) diasNoCofre = dCofre
      }
    } catch (_) {}

    const agoraMs = new Date().getTime()
    const msPorDia = 86400000

    // Buscar volumes ativos nas situações monitoradas
    const volumes = $app.findRecordsByFilter(
      'volumes',
      "situacao = 'na_loja' || situacao = 'com_motorista' || situacao = 'no_cofre'",
      '-created',
      500,
      0,
    )

    const alertasCol = $app.findCollectionByNameOrId('alertas')
    let alertasCriados = 0

    for (let i = 0; i < volumes.length; i++) {
      const vol = volumes[i]
      const sit = vol.getString('situacao')

      let limiteDias = 0
      let nomeSituacao = ''
      if (sit === 'na_loja') {
        limiteDias = diasNaLoja
        nomeSituacao = 'Na loja'
      } else if (sit === 'com_motorista') {
        limiteDias = diasComMotorista
        nomeSituacao = 'Com o motorista'
      } else if (sit === 'no_cofre') {
        limiteDias = diasNoCofre
        nomeSituacao = 'No cofre do galpão'
      } else {
        continue
      }

      // Determinar desde quando o volume está nesta situação (updated do volume ou created)
      let dataInicioStr = vol.getString('updated')
      if (!dataInicioStr) {
        dataInicioStr = vol.getString('created')
      }
      if (!dataInicioStr) continue

      // Converter formato de data SQLite/PocketBase: 'YYYY-MM-DD HH:MM:SS.SSSZ'
      const dataInicioNorm = dataInicioStr.replace(' ', 'T')
      const dataInicioMs = new Date(dataInicioNorm).getTime()
      if (isNaN(dataInicioMs)) continue

      const diferencaMs = agoraMs - dataInicioMs
      const diasParado = Math.floor(diferencaMs / msPorDia)

      if (diasParado >= limiteDias) {
        // Verificar idempotência: se já existe alerta do tipo 'volume_parado' para este volume
        // na mesma situacao_volume que ainda não foi lido (ou criado recentemente para essa situação)
        let jaExiste = false
        try {
          const existentes = $app.findRecordsByFilter(
            'alertas',
            "tipo = 'volume_parado' && volume = '" +
              vol.id +
              "' && situacao_volume = '" +
              sit +
              "' && lido = false",
            '-created',
            1,
            0,
          )
          if (existentes && existentes.length > 0) {
            jaExiste = true
          }
        } catch (_) {}

        if (jaExiste) {
          continue
        }

        // Montar identificação legível do volume
        let idVolFormatado = ''
        const tipoVol = vol.getString('tipo')
        if (tipoVol === 'envelope_banco') {
          idVolFormatado = 'Envelope nº ' + (vol.getString('numero_envelope') || vol.id)
        } else {
          idVolFormatado = 'Malote (Lacre ' + (vol.getString('lacre') || '—') + ')'
        }

        // Quem está com o volume
        const responsavelAtualId = vol.getString('responsavel_atual')
        let nomeResponsavel = 'Responsável atual'
        if (responsavelAtualId) {
          try {
            const userRec = $app.findRecordById('users', responsavelAtualId)
            if (userRec) {
              nomeResponsavel = userRec.getString('name')
            }
          } catch (_) {}
        }

        const motivoAlerta =
          idVolFormatado +
          ' parado ' +
          nomeSituacao.toLowerCase() +
          ' há ' +
          diasParado +
          ' dia(s) (limite: ' +
          limiteDias +
          ' dia(s)). Sob custódia de ' +
          nomeResponsavel +
          '.'

        const alerta = new Record(alertasCol)
        alerta.set('tipo', 'volume_parado')
        alerta.set('volume', vol.id)
        alerta.set('motivo', motivoAlerta)
        alerta.set('situacao_volume', sit)
        alerta.set('dias_parado', diasParado)
        alerta.set('parado_desde', dataInicioStr)
        if (responsavelAtualId) {
          alerta.set('usuario_envolvido', responsavelAtualId)
        }
        alerta.set('lido', false)
        $app.save(alerta)
        alertasCriados++
      }
    }

    return {
      ok: true,
      alertasCriados: alertasCriados,
      prazos: {
        dias_na_loja: diasNaLoja,
        dias_com_motorista: diasComMotorista,
        dias_no_cofre: diasNoCofre,
      },
    }
  }

  try {
    executarChecagem()
  } catch (err) {
    console.error('Erro no cron verificar_volumes_parados: ' + (err ? err.message : err))
  }
})

/**
 * Endpoint manual para disparar a checagem ou forçar verificação.
 * POST /backend/v1/alertas/verificar-parados
 * Restrito ao papel Gestor.
 */
routerAdd('POST', '/backend/v1/alertas/verificar-parados', (e) => {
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

    const role = authUser.getString('role')
    if (role !== 'gestor') {
      return jsonErro(403, 'Apenas o Gestor pode disparar a verificação.')
    }

    // 1. Carregar prazos de configuracoes
    let diasNaLoja = 2
    let diasComMotorista = 1
    let diasNoCofre = 7

    try {
      const configRec = $app.findFirstRecordByData('configuracoes', 'chave', 'prazos_alerta_parado')
      if (configRec) {
        const dLoja = configRec.getInt('dias_na_loja')
        const dMotorista = configRec.getInt('dias_com_motorista')
        const dCofre = configRec.getInt('dias_no_cofre')
        if (dLoja >= 1) diasNaLoja = dLoja
        if (dMotorista >= 1) diasComMotorista = dMotorista
        if (dCofre >= 1) diasNoCofre = dCofre
      }
    } catch (_) {}

    const agoraMs = new Date().getTime()
    const msPorDia = 86400000

    const volumes = $app.findRecordsByFilter(
      'volumes',
      "situacao = 'na_loja' || situacao = 'com_motorista' || situacao = 'no_cofre'",
      '-created',
      500,
      0,
    )

    const alertasCol = $app.findCollectionByNameOrId('alertas')
    let alertasCriados = 0

    for (let i = 0; i < volumes.length; i++) {
      const vol = volumes[i]
      const sit = vol.getString('situacao')

      let limiteDias = 0
      let nomeSituacao = ''
      if (sit === 'na_loja') {
        limiteDias = diasNaLoja
        nomeSituacao = 'Na loja'
      } else if (sit === 'com_motorista') {
        limiteDias = diasComMotorista
        nomeSituacao = 'Com o motorista'
      } else if (sit === 'no_cofre') {
        limiteDias = diasNoCofre
        nomeSituacao = 'No cofre do galpão'
      } else {
        continue
      }

      let dataInicioStr = vol.getString('updated')
      if (!dataInicioStr) {
        dataInicioStr = vol.getString('created')
      }
      if (!dataInicioStr) continue

      const dataInicioNorm = dataInicioStr.replace(' ', 'T')
      const dataInicioMs = new Date(dataInicioNorm).getTime()
      if (isNaN(dataInicioMs)) continue

      const diferencaMs = agoraMs - dataInicioMs
      const diasParado = Math.floor(diferencaMs / msPorDia)

      if (diasParado >= limiteDias) {
        let jaExiste = false
        try {
          const existentes = $app.findRecordsByFilter(
            'alertas',
            "tipo = 'volume_parado' && volume = '" +
              vol.id +
              "' && situacao_volume = '" +
              sit +
              "' && lido = false",
            '-created',
            1,
            0,
          )
          if (existentes && existentes.length > 0) {
            jaExiste = true
          }
        } catch (_) {}

        if (jaExiste) {
          continue
        }

        let idVolFormatado = ''
        const tipoVol = vol.getString('tipo')
        if (tipoVol === 'envelope_banco') {
          idVolFormatado = 'Envelope nº ' + (vol.getString('numero_envelope') || vol.id)
        } else {
          idVolFormatado = 'Malote (Lacre ' + (vol.getString('lacre') || '—') + ')'
        }

        const responsavelAtualId = vol.getString('responsavel_atual')
        let nomeResponsavel = 'Responsável atual'
        if (responsavelAtualId) {
          try {
            const userRec = $app.findRecordById('users', responsavelAtualId)
            if (userRec) {
              nomeResponsavel = userRec.getString('name')
            }
          } catch (_) {}
        }

        const motivoAlerta =
          idVolFormatado +
          ' parado ' +
          nomeSituacao.toLowerCase() +
          ' há ' +
          diasParado +
          ' dia(s) (limite: ' +
          limiteDias +
          ' dia(s)). Sob custódia de ' +
          nomeResponsavel +
          '.'

        const alerta = new Record(alertasCol)
        alerta.set('tipo', 'volume_parado')
        alerta.set('volume', vol.id)
        alerta.set('motivo', motivoAlerta)
        alerta.set('situacao_volume', sit)
        alerta.set('dias_parado', diasParado)
        alerta.set('parado_desde', dataInicioStr)
        if (responsavelAtualId) {
          alerta.set('usuario_envolvido', responsavelAtualId)
        }
        alerta.set('lido', false)
        $app.save(alerta)
        alertasCriados++
      }
    }

    return e.json(200, {
      ok: true,
      alertasCriados: alertasCriados,
      prazos: {
        dias_na_loja: diasNaLoja,
        dias_com_motorista: diasComMotorista,
        dias_no_cofre: diasNoCofre,
      },
    })
  } catch (err) {
    const msg = err && err.message ? err.message : 'Erro ao verificar volumes parados.'
    return jsonErro(400, msg)
  }
})
