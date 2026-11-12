/// <reference path="../pb_data/types.d.ts" />

/**
 * 0039_licencas_de_clientes.js
 *
 * Sistema de licenças dos clientes (SaaS multi-tenant):
 * 1. Estende a coleção 'licenca' (criada na 0036) em vez de duplicar:
 *    - numero (text, ex.: LIC-0001, sequencial global)
 *    - data_expiracao (date; vazio = sem expiração, como no plano exclusivo master)
 *    - historico_renovacoes (json, imutável na prática: só o hook de renovação acrescenta)
 *    - status estendido para: ativa, trial, expirada, suspensa, cancelada, teste
 *    - índice único simples em numero (sem WHERE, suportado pelo PocketBase)
 * 2. Cria o plano "Exclusivo Master" (idempotente): valor 0, limites 0 (ilimitados).
 * 3. Garante licença para TODA empresa existente sem licença (idempotente):
 *    - Empresa mãe "Controle de Envelopes LTDA" (v8dzdhw7smiou73): plano exclusivo
 *      master, status ativa, SEM expiração (data_expiracao vazio).
 *    - Demais empresas: primeiro plano não-master do catálogo, status ativa,
 *      expiração em 30 dias (janela inicial), número LIC-XXXX sequencial.
 * 4. Corrige licença pré-existente da empresa mãe para o formato acima.
 * Nada é apagado: a migração só acrescenta/corrige.
 */

migrate(
  (app) => {
    const empresaCol = app.findCollectionByNameOrId('empresa')
    const licencaCol = app.findCollectionByNameOrId('licenca')

    // ── 1. Novos campos na coleção licenca ─────────────────────────
    if (!licencaCol.fields.getByName('numero')) {
      licencaCol.fields.add(new Field({ name: 'numero', type: 'text' }))
    }
    if (!licencaCol.fields.getByName('data_expiracao')) {
      licencaCol.fields.add(new Field({ name: 'data_expiracao', type: 'date' }))
    }
    if (!licencaCol.fields.getByName('historico_renovacoes')) {
      licencaCol.fields.add(new Field({ name: 'historico_renovacoes', type: 'json' }))
    }

    const statusField = licencaCol.fields.getByName('status')
    if (statusField) {
      const atuais = statusField.values || []
      const desejados = ['ativa', 'trial', 'expirada', 'suspensa', 'cancelada', 'teste']
      for (let i = 0; i < desejados.length; i++) {
        if (!atuais.includes(desejados[i])) atuais.push(desejados[i])
      }
      statusField.values = atuais
    }

    // Índice único do número da licença (índice simples, sem WHERE — suportado)
    const indices = licencaCol.indexes ? JSON.parse(JSON.stringify(licencaCol.indexes)) : []
    const idxNumero = 'CREATE UNIQUE INDEX idx_licenca_numero ON licenca (numero)'
    if (!indices.includes(idxNumero)) {
      indices.push(idxNumero)
      licencaCol.indexes = indices
    }
    app.save(licencaCol)

    // ── 2. Plano "Exclusivo Master" (idempotente) ──────────────────
    let planoMaster = null
    const mastersExistentes = app.findRecordsByFilter(
      'plano',
      'exclusivo_master = true',
      '-created',
      1,
      0,
    )
    if (mastersExistentes.length > 0) {
      planoMaster = mastersExistentes[0]
    } else {
      planoMaster = new Record(app.findCollectionByNameOrId('plano'))
      planoMaster.set('nome', 'Exclusivo Master')
      planoMaster.set(
        'descricao',
        'Plano interno da empresa dona do SaaS. Sem expiração e sem limites.',
      )
      planoMaster.set('valor_mensal', 0)
      planoMaster.set('limite_usuarios', 0)
      planoMaster.set('limite_lojas', 0)
      planoMaster.set('ativo', true)
      planoMaster.set('exclusivo_master', true)
      app.save(planoMaster)
    }

    // Primeiro plano não-master do catálogo (para as licenças dos clientes)
    let planoCliente = null
    const todosPlanos = app.findRecordsByFilter(
      'plano',
      'exclusivo_master != true',
      '-created',
      1,
      0,
    )
    if (todosPlanos.length > 0) {
      planoCliente = todosPlanos[0]
    } else {
      planoCliente = new Record(app.findCollectionByNameOrId('plano'))
      planoCliente.set('nome', 'Plano Único')
      planoCliente.set('descricao', 'Acesso completo ao sistema Controle de Envelopes & Malotes')
      planoCliente.set('valor_mensal', 299)
      planoCliente.set('limite_usuarios', 20)
      planoCliente.set('limite_lojas', 5)
      planoCliente.set('ativo', true)
      planoCliente.set('exclusivo_master', false)
      app.save(planoCliente)
    }

    // ── 3. Sequência de números (maior LIC-XXXX existente) ─────────
    let maxSeq = 0
    const licencasExistentes = app.findRecordsByFilter('licenca', '', '-created', 0, 0)
    for (const l of licencasExistentes) {
      const m = /^LIC-(\d+)$/.exec(l.getString('numero') || '')
      if (m) {
        const n = parseInt(m[1], 10)
        if (n > maxSeq) maxSeq = n
      }
    }

    const empresaMaeId = 'v8dzdhw7smiou73'
    const agora = new Date()
    const exp30 = new Date(agora.getTime() + 30 * 24 * 60 * 60 * 1000)
    const exp30Str = exp30.toISOString().replace('T', ' ').slice(0, 19) + 'Z'

    // Backfill de número nas licenças que já existiam sem numero
    for (const l of licencasExistentes) {
      if (!l.getString('numero')) {
        maxSeq++
        l.set('numero', 'LIC-' + String(maxSeq).padStart(4, '0'))
        if (!l.getString('historico_renovacoes')) l.set('historico_renovacoes', '[]')
        app.save(l)
      }
    }

    // ── 4. Licença da empresa mãe: exclusiva master, sem expiração ─
    const licMae = app.findRecordsByFilter('licenca', 'empresa = {:emp}', '-created', 1, 0, {
      emp: empresaMaeId,
    })
    if (licMae.length > 0) {
      const rec = licMae[0]
      rec.set('plano', planoMaster.id)
      rec.set('status', 'ativa')
      rec.set('ativo', true)
      rec.set('data_expiracao', '')
      rec.set('data_fim', '')
      rec.set('cliente_id', empresaMaeId)
      if (!rec.getString('historico_renovacoes')) rec.set('historico_renovacoes', '[]')
      app.save(rec)
    }

    // ── 5. Licença para toda empresa sem licença (idempotente) ─────
    const empresas = app.findRecordsByFilter('empresa', '', '-created', 0, 0)
    for (const emp of empresas) {
      const tem = app.findRecordsByFilter('licenca', 'empresa = {:emp}', '-created', 1, 0, {
        emp: emp.id,
      })
      if (tem.length > 0) continue

      maxSeq++
      const rec = new Record(licencaCol)
      rec.set('empresa', emp.id)
      rec.set('plano', emp.id === empresaMaeId ? planoMaster.id : planoCliente.id)
      rec.set('numero', 'LIC-' + String(maxSeq).padStart(4, '0'))
      rec.set('status', 'ativa')
      rec.set('ativo', true)
      rec.set('cliente_id', emp.id)
      rec.set('historico_renovacoes', '[]')
      rec.set('data_inicio', agora.toISOString().replace('T', ' ').slice(0, 19) + 'Z')
      if (emp.id !== empresaMaeId) {
        rec.set('data_expiracao', exp30Str)
        rec.set('data_fim', exp30Str)
      }
      app.save(rec)
    }
  },
  (app) => {
    // Reversão: remove apenas os campos/índice acrescentados (licenças permanecem)
    try {
      const col = app.findCollectionByNameOrId('licenca')
      const indices = col.indexes ? JSON.parse(JSON.stringify(col.indexes)) : []
      const filtrados = indices.filter(
        (i) => i !== 'CREATE UNIQUE INDEX idx_licenca_numero ON licenca (numero)',
      )
      col.indexes = filtrados
      try {
        col.fields.removeByName('numero')
      } catch (_) {}
      try {
        col.fields.removeByName('data_expiracao')
      } catch (_) {}
      try {
        col.fields.removeByName('historico_renovacoes')
      } catch (_) {}
      app.save(col)
    } catch (_) {}
  },
)
