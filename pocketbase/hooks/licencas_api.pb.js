/// <reference path="../pb_data/types.d.ts" />

/**
 * licencas_api.pb.js
 *
 * Rotas custom do painel do master para gerir licenças de clientes:
 *
 * - GET  /backend/v1/master/licencas            → lista com empresa, plano e uso atual
 * - GET  /backend/v1/master/licencas/{id}       → detalhe (uso x limite + renovações)
 * - POST /backend/v1/master/licencas/{id}/renovar  → estende a expiração em 30 dias
 *          e registra no histórico de renovações (imutável)
 *
 * Somente usuários role = "master" acessam. cliente_id nunca vem da tela:
 * é o da licença/empresa no banco. Histórico é só-append (nunca reescrito).
 */

routerAdd(
  'GET',
  '/backend/v1/master/licencas',
  (e) => {
    const auth = e.auth
    if (!auth || !auth.id) return e.json(401, { error: 'Não autenticado.' })
    if (auth.get('role') + '' !== 'master') {
      return e.json(403, { error: 'Acesso restrito ao master.' })
    }

    const licencas = $app.findRecordsByFilter('licenca', '', '-created', 500, 0)
    const hoje = Date.now()
    const lista = []
    for (const lic of licencas) {
      const empresaId = lic.getString('empresa') + ''
      let empresa = null
      try {
        empresa = $app.findRecordById('empresa', empresaId)
      } catch (_) {
        empresa = null
      }

      let plano = null
      try {
        plano = $app.findRecordById('plano', lic.getString('plano') + '')
      } catch (_) {
        plano = null
      }

      let status = lic.getString('status') + ''
      const expStr = (lic.getString('data_expiracao') + '').trim()
      let expiradaPorData = false
      if (expStr) {
        const expData = new Date(expStr)
        if (!isNaN(expData.getTime()) && expData.getTime() < hoje) expiradaPorData = true
      }
      if (expiradaPorData && status === 'ativa' && !lic.getString('data_expiracao')) {
        // não deve acontecer, mas mantém coerência
        status = status
      }

      // Uso atual
      const cid = lic.getString('cliente_id') + '' || empresaId
      const usuariosEmUso = $app.countRecords('users', 'cliente_id = {:cid} && ativo = true', {
        cid: cid,
      })
      const lojasEmUso = $app.countRecords('lojas', 'cliente_id = {:cid} && ativo = true', {
        cid: cid,
      })

      lista.push({
        id: lic.id,
        numero: lic.getString('numero') + '',
        status: status,
        empresa_id: empresaId,
        empresa_nome: empresa ? empresa.getString('nome') + '' : '(empresa removida)',
        empresa_cnpj: empresa ? empresa.getString('cnpj') + '' : '',
        plano_id: plano ? plano.id : '',
        plano_nome: plano ? plano.getString('nome') + '' : '-',
        plano_exclusivo_master: plano ? plano.getBool('exclusivo_master') : false,
        valor_mensal: plano ? plano.getInt('valor_mensal', 0) : 0,
        limite_usuarios: plano ? plano.getInt('limite_usuarios', 0) : 0,
        limite_lojas: plano ? plano.getInt('limite_lojas', 0) : 0,
        data_expiracao: expStr,
        expirada_por_data: expiradaPorData,
        uso_usuarios: usuariosEmUso,
        uso_lojas: lojasEmUso,
        created: lic.getDateTime('created') + '',
      })
    }
    return e.json(200, { licencas: lista })
  },
  $apis.requireAuth(),
)

routerAdd(
  'GET',
  '/backend/v1/master/licencas/{id}',
  (e) => {
    const auth = e.auth
    if (!auth || !auth.id) return e.json(401, { error: 'Não autenticado.' })
    if (auth.get('role') + '' !== 'master') {
      return e.json(403, { error: 'Acesso restrito ao master.' })
    }
    const id = e.request.getPathValue('id')
    let lic = null
    try {
      lic = $app.findRecordById('licenca', id)
    } catch (_) {
      return e.json(404, { error: 'Licença não encontrada.' })
    }

    const empresaId = lic.getString('empresa') + ''
    let empresa = null
    try {
      empresa = $app.findRecordById('empresa', empresaId)
    } catch (_) {
      empresa = null
    }
    let plano = null
    try {
      plano = $app.findRecordById('plano', lic.getString('plano') + '')
    } catch (_) {
      plano = null
    }

    const expStr = (lic.getString('data_expiracao') + '').trim()
    const hoje = Date.now()
    let expiradaPorData = false
    if (expStr) {
      const expData = new Date(expStr)
      if (!isNaN(expData.getTime()) && expData.getTime() < hoje) expiradaPorData = true
    }

    const cid = lic.getString('cliente_id') + '' || empresaId
    const usoUsuarios = $app.countRecords('users', 'cliente_id = {:cid} && ativo = true', {
      cid: cid,
    })
    const usoLojas = $app.countRecords('lojas', 'cliente_id = {:cid} && ativo = true', { cid: cid })

    // Histórico de renovações (json)
    let renovacoes = []
    const raw = (lic.getString('historico_renovacoes') + '').trim()
    if (raw) {
      try {
        const parsed = JSON.parse(raw)
        if (Array.isArray(parsed)) renovacoes = parsed
      } catch (_) {
        renovacoes = []
      }
    }

    return e.json(200, {
      licenca: {
        id: lic.id,
        numero: lic.getString('numero') + '',
        status: lic.getString('status') + '',
        empresa_id: empresaId,
        empresa_nome: empresa ? empresa.getString('nome') + '' : '(empresa removida)',
        empresa_cnpj: empresa ? empresa.getString('cnpj') + '' : '',
        plano_id: plano ? plano.id : '',
        plano_nome: plano ? plano.getString('nome') + '' : '-',
        plano_exclusivo_master: plano ? plano.getBool('exclusivo_master') : false,
        valor_mensal: plano ? plano.getInt('valor_mensal', 0) : 0,
        limite_usuarios: plano ? plano.getInt('limite_usuarios', 0) : 0,
        limite_lojas: plano ? plano.getInt('limite_lojas', 0) : 0,
        data_inicio: (lic.getString('data_inicio') + '').trim(),
        data_expiracao: expStr,
        expirada_por_data: expiradaPorData,
        uso_usuarios: usoUsuarios,
        uso_lojas: usoLojas,
        historico_renovacoes: renovacoes,
        created: lic.getDateTime('created') + '',
      },
    })
  },
  $apis.requireAuth(),
)

routerAdd(
  'POST',
  '/backend/v1/master/licencas/{id}/renovar',
  (e) => {
    const auth = e.auth
    if (!auth || !auth.id) return e.json(401, { error: 'Não autenticado.' })
    if (auth.get('role') + '' !== 'master') {
      return e.json(403, { error: 'Acesso restrito ao master.' })
    }
    const id = e.request.getPathValue('id')
    let lic = null
    try {
      lic = $app.findRecordById('licenca', id)
    } catch (_) {
      return e.json(404, { entrada: null, error: 'Licença não encontrada.' })
    }

    const corpo = e.requestInfo().body || {}
    const dias = corpo.dias ? parseInt(corpo.dias, 10) : 30
    const qtdDias = isNaN(dias) || dias <= 0 ? 30 : dias

    // Base da nova expiração: a expiração atual se ainda válida; senão, de hoje
    const expStr = (lic.getString('data_expiracao') + '').trim()
    let base = new Date()
    if (expStr) {
      const atual = new Date(expStr)
      if (!isNaN(atual.getTime()) && atual.getTime() > Date.now()) base = atual
    }
    const nova = new Date(base.getTime() + qtdDias * 24 * 60 * 60 * 1000)
    const novaStr = nova.toISOString().replace('T', ' ').slice(0, 19) + 'Z'

    // Histórico de renovações (só-append, imutável)
    let renovacoes = []
    const raw = (lic.getString('historico_renovacoes') + '').trim()
    if (raw) {
      try {
        const parsed = JSON.parse(raw)
        if (Array.isArray(parsed)) renovacoes = parsed
      } catch (_) {
        renovacoes = []
      }
    }
    renovacoes.push({
      quando: new Date().toISOString(),
      por: auth.get('name') + '' || auth.get('email') + '' || 'master',
      dias: qtdDias,
      de: expStr || null,
      para: novaStr,
    })

    lic.set('data_expiracao', novaStr)
    lic.set('data_fim', novaStr)
    if (lic.getString('status') + '' === 'expirada') {
      lic.set('status', 'ativa')
    }
    lic.set('historico_renovacoes', JSON.stringify(renovacoes))
    $app.save(lic)

    return e.json(200, {
      ok: true,
      data_expiracao: novaStr,
      status: lic.getString('status') + '',
      renovacoes: renovacoes,
    })
  },
  $apis.requireAuth(),
)
