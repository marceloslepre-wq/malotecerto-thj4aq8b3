/// <reference path="../pb_data/types.d.ts" />

/**
 * licencas_valida.pb.js
 *
 * Sistema de licenças: validações server-side (nunca só no frontend).
 *
 * - Criação de USUÁRIO (users): valida o limite de usuários do plano da
 *   licença da empresa (cliente_id) ANTES de gravar e recusa com mensagem
 *   clara quando atingido. Master não tem limite (plano exclusivo_master
 *   com limites 0 = ilimitado).
 * - Criação de LOJA (lojas): mesma validação com o limite de lojas.
 * - Criação de FECHAMENTO (fechamentos): empresa com licença expirada ou
 *   suspensa não pode criar fechamento novo (nem usuário novo).
 *
 * Entrega, recebimento e conferência NÃO são bloqueados: os volumes que já
 * estão no caminho continuam fluindo mesmo com a licença expirada/suspensa.
 *
 * IMPORTANTE (convenção do projeto): todos os helpers ficam DENTRO dos
 * callbacks — declaração top-level quebra o deploy do JSVM.
 */

// users (criação de usuário): bloqueio de licença + limite de usuários
onRecordCreateRequest((e) => {
  const buscarLicenca = () => {
    const clienteId = e.auth.get('cliente_id') + ''
    if (!clienteId) return null
    const achadas = $app.findRecordsByFilter(
      'licenca',
      'cliente_id = {:cid} && ativo = true',
      '-created',
      1,
      0,
      { cid: clienteId },
    )
    if (achadas.length > 0) return achadas[0]
    const achadas2 = $app.findRecordsByFilter(
      'licenca',
      'empresa = {:cid} && ativo = true',
      '-created',
      1,
      0,
      { cid: clienteId },
    )
    return achadas2.length > 0 ? achadas2[0] : null
  }

  const bloqueioDaLicenca = (licenca) => {
    if (!licenca) return null
    const status = licenca.getString('status') + ''
    if (status === 'expirada' || status === 'suspensa') return status
    const exp = licenca.getDateTime('data_expiracao') + ''
    if (exp) {
      const expData = new Date(exp)
      if (!isNaN(expData.getTime()) && expData.getTime() < Date.now()) return 'expirada'
    }
    return null
  }

  if (e.auth && e.auth.id) {
    const papel = e.auth.get('role') + ''
    if (papel !== 'master') {
      const clienteId = e.auth.get('cliente_id') + ''
      if (clienteId) {
        const licenca = buscarLicenca()

        // Licença expirada ou suspensa: não cria usuário novo
        const bloqueio = bloqueioDaLicenca(licenca)
        if (bloqueio) {
          throw new BadRequestError(
            bloqueio === 'suspensa'
              ? 'Licença suspensa. Não é possível cadastrar novo usuário. Fale com o suporte.'
              : 'Licença expirada. Não é possível cadastrar novo usuário. Renove a licença para continuar.',
          )
        }

        // Limite de usuários do plano
        if (licenca) {
          let plano = null
          try {
            plano = $app.findRecordById('plano', licenca.getString('plano') + '')
          } catch (_) {
            plano = null
          }
          if (plano && !plano.getBool('exclusivo_master')) {
            const limite = plano.getInt('limite_usuarios', 0)
            if (limite > 0) {
              const atuais = $app.countRecords('users', 'cliente_id = {:cid} && ativo = true', {
                cid: clienteId,
              })
              if (atuais >= limite) {
                throw new BadRequestError(
                  'Limite de ' +
                    limite +
                    ' usuários do plano atingido. Fale com o fornecedor para ampliar o plano.',
                )
              }
            }
          }
        }
      }
    }
  }
  e.next()
}, 'users')

// lojas (criação de loja): bloqueio de licença + limite de lojas
onRecordCreateRequest((e) => {
  const buscarLicenca = () => {
    const clienteId = e.auth.get('cliente_id') + ''
    if (!clienteId) return null
    const achadas = $app.findRecordsByFilter(
      'licenca',
      'cliente_id = {:cid} && ativo = true',
      '-created',
      1,
      0,
      { cid: clienteId },
    )
    if (achadas.length > 0) return achadas[0]
    const achadas2 = $app.findRecordsByFilter(
      'licenca',
      'empresa = {:cid} && ativo = true',
      '-created',
      1,
      0,
      { cid: clienteId },
    )
    return achadas2.length > 0 ? achadas2[0] : null
  }

  const bloqueioDaLicenca = (licenca) => {
    if (!licenca) return null
    const status = licenca.getString('status') + ''
    if (status === 'expirada' || status === 'suspensa') return status
    const exp = licenca.getDateTime('data_expiracao') + ''
    if (exp) {
      const expData = new Date(exp)
      if (!isNaN(expData.getTime()) && expData.getTime() < Date.now()) return 'expirada'
    }
    return null
  }

  if (e.auth && e.auth.id) {
    const papel = e.auth.get('role') + ''
    if (papel !== 'master') {
      const clienteId = e.auth.get('cliente_id') + ''
      if (clienteId) {
        const licenca = buscarLicenca()

        const bloqueio = bloqueioDaLicenca(licenca)
        if (bloqueio) {
          throw new BadRequestError(
            bloqueio === 'suspensa'
              ? 'Licença suspensa. Não é possível cadastrar nova loja. Fale com o suporte.'
              : 'Licença expirada. Não é possível cadastrar nova loja. Renove a licença para continuar.',
          )
        }

        if (licenca) {
          let plano = null
          try {
            plano = $app.findRecordById('plano', licenca.getString('plano') + '')
          } catch (_) {
            plano = null
          }
          if (plano && !plano.getBool('exclusivo_master')) {
            const limite = plano.getInt('limite_lojas', 0)
            if (limite > 0) {
              const atuais = $app.countRecords('lojas', 'cliente_id = {:cid} && ativo = true', {
                cid: clienteId,
              })
              if (atuais >= limite) {
                throw new BadRequestError(
                  'Limite de ' +
                    limite +
                    ' lojas do plano atingido. Fale com o fornecedor para ampliar o plano.',
                )
              }
            }
          }
        }
      }
    }
  }
  e.next()
}, 'lojas')

// fechamentos (criação de fechamento): licença expirada/suspensa não cria
onRecordCreateRequest((e) => {
  const buscarLicenca = () => {
    const clienteId = e.auth.get('cliente_id') + ''
    if (!clienteId) return null
    const achadas = $app.findRecordsByFilter(
      'licenca',
      'cliente_id = {:cid} && ativo = true',
      '-created',
      1,
      0,
      { cid: clienteId },
    )
    if (achadas.length > 0) return achadas[0]
    const achadas2 = $app.findRecordsByFilter(
      'licenca',
      'empresa = {:cid} && ativo = true',
      '-created',
      1,
      0,
      { cid: clienteId },
    )
    return achadas2.length > 0 ? achadas2[0] : null
  }

  const bloqueioDaLicenca = (licenca) => {
    if (!licenca) return null
    const status = licenca.getString('status') + ''
    if (status === 'expirada' || status === 'suspensa') return status
    const exp = licenca.getDateTime('data_expiracao') + ''
    if (exp) {
      const expData = new Date(exp)
      if (!isNaN(expData.getTime()) && expData.getTime() < Date.now()) return 'expirada'
    }
    return null
  }

  if (e.auth && e.auth.id) {
    const papel = e.auth.get('role') + ''
    if (papel !== 'master') {
      const clienteId = e.auth.get('cliente_id') + ''
      if (clienteId) {
        const licenca = buscarLicenca()
        const bloqueio = bloqueioDaLicenca(licenca)
        if (bloqueio) {
          throw new BadRequestError(
            bloqueio === 'suspensa'
              ? 'Licença suspensa. Não é possível criar novo fechamento. Fale com o suporte.'
              : 'Licença expirada. Não é possível criar novo fechamento. Renove a licença para continuar.',
          )
        }
      }
    }
  }
  e.next()
}, 'fechamentos')
