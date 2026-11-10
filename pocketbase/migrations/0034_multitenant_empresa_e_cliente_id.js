/// <reference path="../pb_data/types.d.ts" />

/**
 * 0034_multitenant_empresa_e_cliente_id.js
 *
 * Base multi-tenant do sistema Controle de Envelopes:
 * 1. Cria coleção "empresa" (razao_social, nome_fantasia, cnpj, endereco, telefone, email)
 *    O ID da empresa é o cliente_id.
 * 2. Adiciona o campo cliente_id (relation para 'empresa', maxSelect 1) nas 12 coleções:
 *    users, lojas, malotes, fechamentos, volumes, volume_conteudo,
 *    entregas, entrega_volumes, lacres_usados, lacre_tentativas, historico, alertas, configuracoes
 * 3. Seed / Backfill: cria a empresa do Marcelo (primeiro cliente) e vincula TODOS os registros
 *    existentes de todas as coleções a essa empresa via cliente_id.
 * 4. Unicidade por cliente:
 *    - Remove os índices únicos globais antigos:
 *      * idx_malotes_codigo em malotes
 *      * idx_volumes_numero_envelope em volumes
 *      * idx_volumes_lacre em volumes
 *      * idx_lacres_usados_lacre em lacres_usados
 *      * idx_entregas_numero em entregas
 *    - Cria índices únicos compostos por (cliente_id, campo):
 *      * idx_malotes_cliente_codigo ON malotes (cliente_id, codigo)
 *      * idx_volumes_cliente_numero_envelope ON volumes (cliente_id, numero_envelope)
 *      * idx_volumes_cliente_lacre ON volumes (cliente_id, lacre)
 *      * idx_lacres_usados_cliente_lacre ON lacres_usados (cliente_id, lacre)
 *      * idx_entregas_cliente_numero ON entregas (cliente_id, numero)
 */

migrate(
  (app) => {
    // ─────────────────────────────────────────────────────────────
    // 1. Criar coleção global "empresa" se não existir
    // ─────────────────────────────────────────────────────────────
    let empresaCol
    try {
      empresaCol = app.findCollectionByNameOrId('empresa')
    } catch (_) {
      empresaCol = new Collection({
        name: 'empresa',
        type: 'base',
        listRule: '@request.auth.id != ""',
        viewRule: '@request.auth.id != ""',
        createRule: '@request.auth.role = "gestor"',
        updateRule: '@request.auth.role = "gestor"',
        deleteRule: null,
        fields: [
          { name: 'razao_social', type: 'text', required: true },
          { name: 'nome_fantasia', type: 'text' },
          { name: 'cnpj', type: 'text' },
          { name: 'endereco', type: 'text' },
          { name: 'telefone', type: 'text' },
          { name: 'email', type: 'text' },
          { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
          { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
        ],
        indexes: [
          'CREATE INDEX idx_empresa_razao ON empresa (razao_social)',
          'CREATE INDEX idx_empresa_cnpj ON empresa (cnpj)',
        ],
      })
      app.save(empresaCol)
    }

    const empresaId = app.findCollectionByNameOrId('empresa').id

    // ─────────────────────────────────────────────────────────────
    // 2. Adicionar campo 'cliente_id' em todas as coleções de dados
    // ─────────────────────────────────────────────────────────────
    const colecoesAlvo = [
      '_pb_users_auth_',
      'lojas',
      'malotes',
      'fechamentos',
      'volumes',
      'volume_conteudo',
      'entregas',
      'entrega_volumes',
      'lacres_usados',
      'lacre_tentativas',
      'historico',
      'alertas',
      'configuracoes',
    ]

    for (let i = 0; i < colecoesAlvo.length; i++) {
      const nomeOuId = colecoesAlvo[i]
      try {
        const col = app.findCollectionByNameOrId(nomeOuId)
        if (!col.fields.getByName('cliente_id')) {
          col.fields.add(
            new RelationField({
              name: 'cliente_id',
              collectionId: empresaId,
              maxSelect: 1,
              required: false,
            }),
          )
          app.save(col)
        }
      } catch (err) {
        console.log('Erro ao adicionar cliente_id na coleção ' + nomeOuId + ': ' + err)
      }
    }

    // ─────────────────────────────────────────────────────────────
    // 3. Seed / Backfill da empresa do Marcelo
    // ─────────────────────────────────────────────────────────────
    let marceloEmpresaId = ''
    try {
      const empresas = app.findRecordsByFilter(
        'empresa',
        'email = "marceloslepre@gmail.com"',
        '',
        1,
        0,
      )
      if (empresas.length > 0) {
        marceloEmpresaId = empresas[0].id
      }
    } catch (_) {}

    if (!marceloEmpresaId) {
      const novaEmpresa = new Record(app.findCollectionByNameOrId('empresa'))
      novaEmpresa.set('razao_social', 'Controle de Envelopes LTDA')
      novaEmpresa.set('nome_fantasia', 'Controle de Envelopes')
      novaEmpresa.set('cnpj', '')
      novaEmpresa.set('endereco', 'Vila Velha - ES')
      novaEmpresa.set('telefone', '')
      novaEmpresa.set('email', 'marceloslepre@gmail.com')
      app.save(novaEmpresa)
      marceloEmpresaId = novaEmpresa.id
    }

    // Backfill: vincular todos os registros sem cliente_id à empresa do Marcelo
    const tabelasDb = [
      'users',
      'lojas',
      'malotes',
      'fechamentos',
      'volumes',
      'volume_conteudo',
      'entregas',
      'entrega_volumes',
      'lacres_usados',
      'lacre_tentativas',
      'historico',
      'alertas',
      'configuracoes',
    ]

    for (let i = 0; i < tabelasDb.length; i++) {
      const tabela = tabelasDb[i]
      try {
        app
          .db()
          .newQuery(
            'UPDATE ' +
              tabela +
              ' SET cliente_id = {:clienteId} WHERE cliente_id IS NULL OR cliente_id = ""',
          )
          .bind({ clienteId: marceloEmpresaId })
          .execute()
      } catch (err) {
        console.log('Erro ao rodar backfill na tabela ' + tabela + ': ' + err)
      }
    }

    // ─────────────────────────────────────────────────────────────
    // 4. Unicidade por cliente:
    //    número do envelope, lacre, código do malote e número da entrega
    //    passam a ser únicos DENTRO do mesmo cliente_id.
    // ─────────────────────────────────────────────────────────────

    // 4.1. Malotes: código único por cliente
    try {
      const malotesCol = app.findCollectionByNameOrId('malotes')
      malotesCol.removeIndex('idx_malotes_codigo')
      app.save(malotesCol)
    } catch (e) {
      console.log('Aviso ao remover idx_malotes_codigo da collection: ' + e)
    }
    try {
      app.db().newQuery('DROP INDEX IF EXISTS idx_malotes_codigo').execute()
    } catch (_) {}
    try {
      const malotesCol = app.findCollectionByNameOrId('malotes')
      malotesCol.addIndex('idx_malotes_cliente_codigo', true, 'cliente_id, codigo', '')
      app.save(malotesCol)
    } catch (e) {
      console.log('Aviso ao adicionar idx_malotes_cliente_codigo: ' + e)
    }

    // 4.2. Volumes: numero_envelope único por cliente (quando preenchido)
    try {
      const volumesCol = app.findCollectionByNameOrId('volumes')
      volumesCol.removeIndex('idx_volumes_numero_envelope')
      app.save(volumesCol)
    } catch (e) {
      console.log('Aviso ao remover idx_volumes_numero_envelope: ' + e)
    }
    try {
      app.db().newQuery('DROP INDEX IF EXISTS idx_volumes_numero_envelope').execute()
    } catch (_) {}
    // Criamos o índice parcial composto via SQL bruto para volumes.numero_envelope != ''
    try {
      app
        .db()
        .newQuery(
          "CREATE UNIQUE INDEX IF NOT EXISTS idx_volumes_cliente_numero_envelope ON volumes (cliente_id, numero_envelope) WHERE numero_envelope != '' AND numero_envelope IS NOT NULL",
        )
        .execute()
    } catch (e) {
      console.log('Aviso ao criar idx_volumes_cliente_numero_envelope: ' + e)
    }

    // 4.3. Volumes: lacre único por cliente (quando preenchido)
    try {
      const volumesCol = app.findCollectionByNameOrId('volumes')
      volumesCol.removeIndex('idx_volumes_lacre')
      app.save(volumesCol)
    } catch (e) {
      console.log('Aviso ao remover idx_volumes_lacre: ' + e)
    }
    try {
      app.db().newQuery('DROP INDEX IF EXISTS idx_volumes_lacre').execute()
    } catch (_) {}
    try {
      app
        .db()
        .newQuery(
          "CREATE UNIQUE INDEX IF NOT EXISTS idx_volumes_cliente_lacre ON volumes (cliente_id, lacre) WHERE lacre != '' AND lacre IS NOT NULL",
        )
        .execute()
    } catch (e) {
      console.log('Aviso ao criar idx_volumes_cliente_lacre: ' + e)
    }

    // 4.4. Lacres usados: lacre único por cliente
    try {
      const lacresCol = app.findCollectionByNameOrId('lacres_usados')
      lacresCol.removeIndex('idx_lacres_usados_lacre')
      app.save(lacresCol)
    } catch (e) {
      console.log('Aviso ao remover idx_lacres_usados_lacre: ' + e)
    }
    try {
      app.db().newQuery('DROP INDEX IF EXISTS idx_lacres_usados_lacre').execute()
    } catch (_) {}
    try {
      const lacresCol = app.findCollectionByNameOrId('lacres_usados')
      lacresCol.addIndex('idx_lacres_usados_cliente_lacre', true, 'cliente_id, lacre', '')
      app.save(lacresCol)
    } catch (e) {
      console.log('Aviso ao adicionar idx_lacres_usados_cliente_lacre: ' + e)
    }

    // 4.5. Entregas: número sequencial único por cliente
    try {
      const entregasCol = app.findCollectionByNameOrId('entregas')
      entregasCol.removeIndex('idx_entregas_numero')
      app.save(entregasCol)
    } catch (e) {
      console.log('Aviso ao remover idx_entregas_numero: ' + e)
    }
    try {
      app.db().newQuery('DROP INDEX IF EXISTS idx_entregas_numero').execute()
    } catch (_) {}
    try {
      const entregasCol = app.findCollectionByNameOrId('entregas')
      entregasCol.addIndex('idx_entregas_cliente_numero', true, 'cliente_id, numero', '')
      app.save(entregasCol)
    } catch (e) {
      console.log('Aviso ao adicionar idx_entregas_cliente_numero: ' + e)
    }

    // Índices de busca por cliente_id para performance
    const tabelasParaIndex = [
      'users',
      'lojas',
      'malotes',
      'fechamentos',
      'volumes',
      'entregas',
      'historico',
      'alertas',
    ]
    for (let i = 0; i < tabelasParaIndex.length; i++) {
      const tab = tabelasParaIndex[i]
      try {
        app
          .db()
          .newQuery(
            'CREATE INDEX IF NOT EXISTS idx_' + tab + '_cliente_id ON ' + tab + ' (cliente_id)',
          )
          .execute()
      } catch (_) {}
    }
  },
  (app) => {
    // Reverter: restaurar índices globais se possível e remover campo/coleção
    try {
      app.db().newQuery('DROP INDEX IF EXISTS idx_volumes_cliente_numero_envelope').execute()
      app.db().newQuery('DROP INDEX IF EXISTS idx_volumes_cliente_lacre').execute()
    } catch (_) {}

    try {
      const malotesCol = app.findCollectionByNameOrId('malotes')
      malotesCol.removeIndex('idx_malotes_cliente_codigo')
      malotesCol.addIndex('idx_malotes_codigo', true, 'codigo', '')
      app.save(malotesCol)
    } catch (_) {}

    try {
      const lacresCol = app.findCollectionByNameOrId('lacres_usados')
      lacresCol.removeIndex('idx_lacres_usados_cliente_lacre')
      lacresCol.addIndex('idx_lacres_usados_lacre', true, 'lacre', '')
      app.save(lacresCol)
    } catch (_) {}

    try {
      const entregasCol = app.findCollectionByNameOrId('entregas')
      entregasCol.removeIndex('idx_entregas_cliente_numero')
      entregasCol.addIndex('idx_entregas_numero', true, 'numero', '')
      app.save(entregasCol)
    } catch (_) {}

    const colecoesAlvo = [
      '_pb_users_auth_',
      'lojas',
      'malotes',
      'fechamentos',
      'volumes',
      'volume_conteudo',
      'entregas',
      'entrega_volumes',
      'lacres_usados',
      'lacre_tentativas',
      'historico',
      'alertas',
      'configuracoes',
    ]

    for (let i = 0; i < colecoesAlvo.length; i++) {
      try {
        const col = app.findCollectionByNameOrId(colecoesAlvo[i])
        col.fields.removeByName('cliente_id')
        app.save(col)
      } catch (_) {}
    }

    try {
      const empresaCol = app.findCollectionByNameOrId('empresa')
      app.delete(empresaCol)
    } catch (_) {}
  },
)
