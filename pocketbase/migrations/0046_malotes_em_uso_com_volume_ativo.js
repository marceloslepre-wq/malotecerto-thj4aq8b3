/// <reference path="../pb_data/types.d.ts" />

/**
 * 0046: corrige malotes marcados como "Disponível" que ainda têm um volume ativo.
 *
 * Até esta versão, quando um malote era recusado numa entrega, o sistema marcava
 * o malote como 'disponivel' mesmo com o volume (e o lacre) ainda em andamento.
 * Consequências: o malote aparecia para um novo lacre e, depois de resolvida a
 * divergência, o Gestor não via o botão "Abrir e liberar malote".
 *
 * Esta migração só ajusta a SITUAÇÃO do malote ('disponivel' -> 'em_uso') quando
 * existe volume do tipo malote_lacre nele em situação ativa. Não apaga nada.
 * Idempotente.
 */
migrate(
  (app) => {
    const ativas = [
      'na_loja',
      'em_entrega',
      'com_motorista',
      'com_financeiro',
      'com_gestor',
      'divergencia',
    ]
    const filtroAtivas = ativas.map((s) => "situacao = '" + s + "'").join(' || ')

    let malotes = []
    try {
      malotes = app.findRecordsByFilter('malotes', "situacao = 'disponivel'", '', 0, 0)
    } catch (_) {
      malotes = []
    }

    for (let i = 0; i < malotes.length; i++) {
      const m = malotes[i]
      let ativos = []
      try {
        ativos = app.findRecordsByFilter(
          'volumes',
          "malote = {:mid} && tipo = 'malote_lacre' && (" + filtroAtivas + ')',
          '',
          1,
          0,
          { mid: m.id },
        )
      } catch (_) {
        ativos = []
      }
      if (ativos.length > 0) {
        app
          .db()
          .newQuery("UPDATE malotes SET situacao = 'em_uso' WHERE id = {:mid}")
          .bind({ mid: m.id })
          .execute()
        console.log('0046: malote ' + m.id + ' voltou para em_uso (volume ' + ativos[0].id + ')')
      }
    }
  },
  (app) => {
    // sem volta
  },
)
