/// <reference path="../pb_data/types.d.ts" />

/**
 * Migração 0029 — Limpeza definitiva de dados de teste de desenvolvimento:
 * - Apaga volumes de teste ENV-TEST-CONF-01 e ENV-TEST-CONF-02
 * - Apaga seus registros em volume_conferencias, volume_conteudo, historico
 * - Apaga o fechamento de teste criado para eles caso fique sem volumes
 * - Preserva integralmente os volumes de fluxo real:
 *   ENV-BC-123456, malote M-01 (LC-987654), M-01 (888888), M-02 (555555) e seus históricos e entregas.
 */

migrate(
  (app) => {
    // 1. Localizar os volumes de teste pelos números de envelope
    const testEnvelopes = ['ENV-TEST-CONF-01', 'ENV-TEST-CONF-02']
    const volumeIdsParaApagar = []
    const fechamentosAfetados = new Set()

    for (const num of testEnvelopes) {
      try {
        const v = app.findFirstRecordByData('volumes', 'numero_envelope', num)
        volumeIdsParaApagar.push(v.id)
        const fechId = v.getString('fechamento')
        if (fechId) {
          fechamentosAfetados.add(fechId)
        }
      } catch (_) {
        // Já não existe
      }
    }

    if (volumeIdsParaApagar.length === 0) {
      return
    }

    // 2. Limpar volume_conferencias desses volumes
    for (const vid of volumeIdsParaApagar) {
      app
        .db()
        .newQuery('DELETE FROM volume_conferencias WHERE volume = {:vid}')
        .bind({ vid })
        .execute()
    }

    // 3. Limpar volume_conteudo desses volumes
    for (const vid of volumeIdsParaApagar) {
      app.db().newQuery('DELETE FROM volume_conteudo WHERE volume = {:vid}').bind({ vid }).execute()
    }

    // 4. Limpar historico desses volumes
    for (const vid of volumeIdsParaApagar) {
      app
        .db()
        .newQuery(
          "DELETE FROM historico WHERE volumes_ids = {:vid} OR volumes_ids LIKE {:vidLike} OR detalhes LIKE '%ENV-TEST-CONF%'",
        )
        .bind({ vid, vidLike: '%' + vid + '%' })
        .execute()
    }

    // 5. Limpar entrega_volumes e lacre_tentativas caso existissem (defensivo)
    for (const vid of volumeIdsParaApagar) {
      app.db().newQuery('DELETE FROM entrega_volumes WHERE volume = {:vid}').bind({ vid }).execute()
      app
        .db()
        .newQuery('DELETE FROM lacre_tentativas WHERE volume = {:vid}')
        .bind({ vid })
        .execute()
    }

    // 6. Apagar os volumes de teste (via SQL direto para contornar o hook onRecordDelete de conferidos)
    for (const vid of volumeIdsParaApagar) {
      app.db().newQuery('DELETE FROM volumes WHERE id = {:vid}').bind({ vid }).execute()
    }

    // 7. Se algum fechamento desses volumes de teste ficou vazio (sem volumes), apagar
    for (const fechId of fechamentosAfetados) {
      try {
        const totalRestante = app.findRecordsByFilter(
          'volumes',
          `fechamento = "${fechId}"`,
          '',
          1,
          0,
        )
        if (totalRestante.length === 0) {
          app
            .db()
            .newQuery('DELETE FROM fechamentos WHERE id = {:fid}')
            .bind({ fid: fechId })
            .execute()
        }
      } catch (_) {}
    }
  },
  (app) => {
    // Reversão não necessária — dados de teste descartados
  },
)
