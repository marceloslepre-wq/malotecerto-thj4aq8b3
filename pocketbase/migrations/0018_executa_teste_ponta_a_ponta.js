/// <reference path="../pb_data/types.d.ts" />
migrate(
  (app) => {
    let larissa
    try {
      larissa = app.findFirstRecordByData('users', 'username', 'larissa')
    } catch (_) {
      larissa = app.findFirstRecordByData('users', 'email', 'larissa@email.com')
    }

    let gilvan
    try {
      gilvan = app.findFirstRecordByData('users', 'username', 'gilvan')
    } catch (_) {
      gilvan = app.findFirstRecordByData('users', 'email', 'gilvan@email.com')
    }

    if (!larissa || !gilvan) {
      return
    }

    const lojaVilaVelha = app.findFirstRecordByData('lojas', 'nome', 'Vila Velha')
    const malote = app.findFirstRecordByData('malotes', 'codigo', 'M-01')

    const agora = new Date().toISOString().replace('T', ' ').replace('Z', '')
    const dataHoje = new Date().toISOString().slice(0, 10)

    // 1. Larissa cria Fechamento
    const fechamentosCol = app.findCollectionByNameOrId('fechamentos')
    const fechamento = new Record(fechamentosCol)
    fechamento.set('data_movimento', dataHoje)
    fechamento.set('loja', lojaVilaVelha.id)
    fechamento.set('criado_por', larissa.id)
    app.save(fechamento)

    // 2. Volumes criados por Larissa
    const volEnvelopeId = $security.randomString(15)
    const numEnvelope = 'ENV-BC-123456'
    const fotoEnv = 'env_comprovante_01.jpg'

    const volMaloteId = $security.randomString(15)
    const numLacre = 'LC-987654'
    const fotoMalote = 'malote_foto_01.jpg'

    app
      .db()
      .newQuery(`
    INSERT INTO volumes (
      id, fechamento, tipo, numero_envelope, valor, foto, situacao,
      responsavel_atual, criado_por, created, updated
    ) VALUES (
      {:id}, {:fechamento}, 'envelope_banco', {:numEnv}, 350.00, {:foto}, 'na_loja',
      {:resp}, {:criado}, {:created}, {:updated}
    )
  `)
      .bind({
        id: volEnvelopeId,
        fechamento: fechamento.id,
        numEnv: numEnvelope,
        foto: fotoEnv,
        resp: larissa.id,
        criado: larissa.id,
        created: agora,
        updated: agora,
      })
      .execute()

    app
      .db()
      .newQuery(`
    INSERT INTO volumes (
      id, fechamento, tipo, malote, lacre, valor, foto, situacao,
      responsavel_atual, criado_por, created, updated
    ) VALUES (
      {:id}, {:fechamento}, 'malote_lacre', {:malote}, {:lacre}, 1250.00, {:foto}, 'na_loja',
      {:resp}, {:criado}, {:created}, {:updated}
    )
  `)
      .bind({
        id: volMaloteId,
        fechamento: fechamento.id,
        malote: malote.id,
        lacre: numLacre,
        foto: fotoMalote,
        resp: larissa.id,
        criado: larissa.id,
        created: agora,
        updated: agora,
      })
      .execute()

    // 3. Larissa cria a entrega para o Gilvan (com o PIN dela)
    const entregasCol = app.findCollectionByNameOrId('entregas')
    const entrega = new Record(entregasCol)
    entrega.set('numero', 1)
    entrega.set('entregou_por', larissa.id)
    entrega.set('recebeu_por', gilvan.id)
    entrega.set('papel_destino', 'motorista')
    entrega.set('situacao', 'aguardando')
    entrega.set('enviado_em', agora)
    app.save(entrega)

    const evCol = app.findCollectionByNameOrId('entrega_volumes')

    const item1 = new Record(evCol)
    item1.set('entrega', entrega.id)
    item1.set('volume', volEnvelopeId)
    item1.set('resultado', 'recebido')
    app.save(item1)

    const item2 = new Record(evCol)
    item2.set('entrega', entrega.id)
    item2.set('volume', volMaloteId)
    item2.set('resultado', 'recebido')
    app.save(item2)

    // 4. Gilvan recebe os volumes:
    // - Envelope do banco: marcado 'recebido' com um toque
    // - Malote: conferido o lacre correto LC-987654
    // - Confirmado com PIN do Gilvan (1234)
    const vol1 = app.findRecordById('volumes', volEnvelopeId)
    vol1.set('situacao', 'com_motorista')
    vol1.set('responsavel_anterior', larissa.id)
    vol1.set('responsavel_atual', gilvan.id)
    vol1.set('entrega_atual', '')
    app.save(vol1)

    const vol2 = app.findRecordById('volumes', volMaloteId)
    vol2.set('situacao', 'com_motorista')
    vol2.set('responsavel_anterior', larissa.id)
    vol2.set('responsavel_atual', gilvan.id)
    vol2.set('entrega_atual', '')
    app.save(vol2)

    item2.set('lacre_digitado', numLacre)
    app.save(item2)

    const lacresUsadosCol = app.findCollectionByNameOrId('lacres_usados')
    const lacreRec = new Record(lacresUsadosCol)
    lacreRec.set('lacre', numLacre)
    lacreRec.set('volume', volMaloteId)
    app.save(lacreRec)

    malote.set('situacao', 'em_uso')
    app.save(malote)

    entrega.set('situacao', 'confirmada')
    entrega.set('confirmado_em', agora)
    app.save(entrega)
  },
  (app) => {
    // down: rollback se necessário
  },
)
