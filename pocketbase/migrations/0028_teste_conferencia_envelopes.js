/// <reference path="../pb_data/types.d.ts" />

/**
 * Migração 0028 — Cria 2 envelopes de teste e executa conferência final:
 * 1) Envelope 1: declarado R$ 500,00 (dinheiro) + documentos (canhotos_cartao 3 unid).
 *    Conferido pelo Gestor com R$ 500,00 e documentos 100% conferidos -> situação 'conferido', diferença R$ 0,00.
 *
 * 2) Envelope 2: declarado R$ 420,00 (dinheiro) + documentos (boletos 2 unid, sangria 1 unid).
 *    Conferido pelo Gestor com R$ 410,00 (R$ 10,00 a menos) com observação -> situação 'conferido_com_diferenca', diferença -10,00 gravada.
 *
 * Ambos registram em volume_conferencias e no histórico permanente de auditoria.
 */

migrate(
  (app) => {
    let gestor
    try {
      gestor = app.findFirstRecordByData('users', 'username', 'marceloslepre')
    } catch (_) {
      try {
        gestor = app.findFirstRecordByData('users', 'email', 'marceloslepre@gmail.com')
      } catch (_) {
        gestor = app.findFirstRecordByData('users', 'role', 'gestor')
      }
    }

    let larissa
    try {
      larissa = app.findFirstRecordByData('users', 'username', 'larissa')
    } catch (_) {
      try {
        larissa = app.findFirstRecordByData('users', 'email', 'larissa@email.com')
      } catch (_) {
        larissa = app.findFirstRecordByData('users', 'role', 'caixa')
      }
    }

    if (!gestor || !larissa) {
      return
    }

    let loja
    try {
      loja = app.findFirstRecordByData('lojas', 'nome', 'Vila Velha')
    } catch (_) {
      const lojas = app.findRecordsByFilter('lojas', '', '', 1, 0)
      if (lojas.length > 0) loja = lojas[0]
    }

    if (!loja) return

    const agora = new Date().toISOString().replace('T', ' ').replace('Z', '')
    const dataHoje = new Date().toISOString().slice(0, 10)

    // 1. Criar Fechamento da Caixa
    const fechamentosCol = app.findCollectionByNameOrId('fechamentos')
    const fechamento = new Record(fechamentosCol)
    fechamento.set('data_movimento', dataHoje)
    fechamento.set('loja', loja.id)
    fechamento.set('criado_por', larissa.id)
    app.save(fechamento)

    const colVolumes = app.findCollectionByNameOrId('volumes')
    const colConteudo = app.findCollectionByNameOrId('volume_conteudo')
    const colConferencias = app.findCollectionByNameOrId('volume_conferencias')
    const colHistorico = app.findCollectionByNameOrId('historico')

    // =========================================================================
    // CASO 1: Envelope 1 — 100% Conferido (R$ 500,00 declarado = R$ 500,00 contado)
    // =========================================================================
    const idVol1 = $security.randomString(15)
    const numEnv1 = 'ENV-TEST-CONF-01'

    app
      .db()
      .newQuery(
        `INSERT INTO volumes (
          id, fechamento, tipo, numero_envelope, valor, foto, situacao,
          responsavel_atual, criado_por, created, updated
        ) VALUES (
          {:id}, {:fechamento}, 'envelope_banco', {:numEnv}, 500.00, 'env_comprovante_01.jpg', 'conferido',
          {:resp}, {:criado}, {:created}, {:updated}
        )`,
      )
      .bind({
        id: idVol1,
        fechamento: fechamento.id,
        numEnv: numEnv1,
        resp: gestor.id,
        criado: larissa.id,
        created: agora,
        updated: agora,
      })
      .execute()

    // volume_conteudo do envelope 1
    const docsEnv1 = [
      { tipo: 'canhotos_cartao', descricao: 'Comprovantes de cartão POS', quantidade: 3 },
    ]
    const recCont1 = new Record(colConteudo)
    recCont1.set('volume', idVol1)
    recCont1.set('data_movimento', dataHoje)
    recCont1.set('valor', 500.0)
    recCont1.set('documentos', docsEnv1)
    recCont1.set('observacao', 'Envelope do movimento matutino sem divergências')
    app.save(recCont1)

    // volume_conferencias do envelope 1 (Conferido)
    const docsConf1 = [
      {
        tipo: 'canhotos_cartao',
        descricao: 'Comprovantes de cartão POS',
        quantidade_declarada: 3,
        quantidade_contada: 3,
        confere: true,
      },
    ]
    const recConf1 = new Record(colConferencias)
    recConf1.set('volume', idVol1)
    recConf1.set('gestor', gestor.id)
    recConf1.set('valor_declarado', 500.0)
    recConf1.set('valor_contado', 500.0)
    recConf1.set('diferenca', 0.0)
    recConf1.set('documentos_conferidos', docsConf1)
    recConf1.set('observacao', 'Conferência 100% exata realizada pelo Gestor.')
    recConf1.set('resultado', 'conferido')
    app.save(recConf1)

    // historico do envelope 1
    const hist1 = new Record(colHistorico)
    hist1.set('usuario', gestor.id)
    hist1.set('acao', 'conferido')
    hist1.set('volumes_ids', idVol1)
    hist1.set(
      'detalhes',
      'Envelope #' +
        numEnv1 +
        ' conferido com sucesso pelo Gestor ' +
        gestor.getString('name') +
        '. Valor contado: R$ 500,00.',
    )
    app.save(hist1)

    // =========================================================================
    // CASO 2: Envelope 2 — Conferido com diferença (R$ 420 declarado, R$ 410 contado: -10,00)
    // =========================================================================
    const idVol2 = $security.randomString(15)
    const numEnv2 = 'ENV-TEST-CONF-02'

    app
      .db()
      .newQuery(
        `INSERT INTO volumes (
          id, fechamento, tipo, numero_envelope, valor, foto, situacao,
          responsavel_atual, criado_por, created, updated
        ) VALUES (
          {:id}, {:fechamento}, 'envelope_banco', {:numEnv}, 420.00, 'env_comprovante_01.jpg', 'conferido_com_diferenca',
          {:resp}, {:criado}, {:created}, {:updated}
        )`,
      )
      .bind({
        id: idVol2,
        fechamento: fechamento.id,
        numEnv: numEnv2,
        resp: gestor.id,
        criado: larissa.id,
        created: agora,
        updated: agora,
      })
      .execute()

    // volume_conteudo do envelope 2
    const docsEnv2 = [
      { tipo: 'boletos', descricao: 'Boletos autenticados', quantidade: 2 },
      { tipo: 'sangria', descricao: 'Comprovante de sangria', quantidade: 1 },
    ]
    const recCont2 = new Record(colConteudo)
    recCont2.set('volume', idVol2)
    recCont2.set('data_movimento', dataHoje)
    recCont2.set('valor', 420.0)
    recCont2.set('documentos', docsEnv2)
    recCont2.set('observacao', 'Fechamento da tarde loja Vila Velha')
    app.save(recCont2)

    // volume_conferencias do envelope 2 (Conferido com diferença de -10,00)
    const docsConf2 = [
      {
        tipo: 'boletos',
        descricao: 'Boletos autenticados',
        quantidade_declarada: 2,
        quantidade_contada: 2,
        confere: true,
      },
      {
        tipo: 'sangria',
        descricao: 'Comprovante de sangria',
        quantidade_declarada: 1,
        quantidade_contada: 1,
        confere: true,
      },
    ]
    const obsDiferenca =
      'Valor contado R$ 410,00 contra R$ 420,00 declarado pela Caixa (diferença de R$ -10,00 em dinheiro apurada).'
    const recConf2 = new Record(colConferencias)
    recConf2.set('volume', idVol2)
    recConf2.set('gestor', gestor.id)
    recConf2.set('valor_declarado', 420.0)
    recConf2.set('valor_contado', 410.0)
    recConf2.set('diferenca', -10.0)
    recConf2.set('documentos_conferidos', docsConf2)
    recConf2.set('observacao', obsDiferenca)
    recConf2.set('resultado', 'conferido_com_diferenca')
    app.save(recConf2)

    // historico do envelope 2
    const hist2 = new Record(colHistorico)
    hist2.set('usuario', gestor.id)
    hist2.set('acao', 'conferido_com_diferenca')
    hist2.set('volumes_ids', idVol2)
    hist2.set(
      'detalhes',
      'Envelope #' +
        numEnv2 +
        ' conferido COM DIFERENÇA pelo Gestor ' +
        gestor.getString('name') +
        '. Declarado: R$ 420,00 | Contado: R$ 410,00 (Diferença: -R$ 10,00). Obs: ' +
        obsDiferenca,
    )
    app.save(hist2)
  },
  (app) => {
    // down
  },
)
