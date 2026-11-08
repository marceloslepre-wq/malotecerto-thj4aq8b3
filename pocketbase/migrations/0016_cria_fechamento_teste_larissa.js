migrate(
  (app) => {
    // 1. Busca usuário Larissa
    let larissa
    try {
      larissa = app.findFirstRecordByData('users', 'username', 'larissa')
    } catch (_) {
      larissa = app.findFirstRecordByData('users', 'email', 'larissa@email.com')
    }
    if (!larissa) return

    const lojaVilaVelha = app.findFirstRecordByData('lojas', 'nome', 'Vila Velha')

    // 2. Cria fechamento teste
    const fechamentosCol = app.findCollectionByNameOrId('fechamentos')
    const fechamento = new Record(fechamentosCol)
    fechamento.set('data_movimento', '2026-11-08')
    fechamento.set('loja', lojaVilaVelha.id)
    fechamento.set('criado_por', larissa.id)
    app.save(fechamento)

    // 3. Cria volume teste na tabela volumes via SQL direto para popular o campo foto
    // O campo foto no SQLite do PocketBase armazena o nome do arquivo string (ex: "envelope_larissa.jpg")
    const volumeId = $security.randomString(15)
    const numeroEnv = 'ENV-LARISSA-' + $security.randomString(6)
    const nomeFoto = 'envelope_larissa_' + $security.randomString(8) + '.jpg'
    const agora = new Date().toISOString().replace('T', ' ').replace('Z', '')

    app
      .db()
      .newQuery(`
      INSERT INTO volumes (
        id, fechamento, tipo, numero_envelope, valor, foto, situacao,
        responsavel_atual, criado_por, created, updated
      ) VALUES (
        {:id}, {:fechamento}, 'envelope_banco', {:numEnv}, 250.00, {:foto}, 'na_loja',
        {:resp}, {:criado}, {:created}, {:updated}
      )
    `)
      .bind({
        id: volumeId,
        fechamento: fechamento.id,
        numEnv: numeroEnv,
        foto: nomeFoto,
        resp: larissa.id,
        criado: larissa.id,
        created: agora,
        updated: agora,
      })
      .execute()
  },
  (app) => {},
)
