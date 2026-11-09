/// <reference path="../pb_data/types.d.ts" />

migrate(
  (app) => {
    // Ajustar o malote M-01 para 'disponivel' caso ainda esteja em_transito ou aberto_pelo_gestor
    try {
      const malotes = app.findRecordsByFilter('malotes', 'codigo = "M-01"', '', 1, 0)
      if (malotes.length > 0) {
        const m = malotes[0]
        if (m.getString('situacao') !== 'disponivel') {
          m.set('situacao', 'disponivel')
          app.save(m)
        }
      }
    } catch (err) {
      console.log('Migração 0033 malote M-01: ' + (err ? err.message : err))
    }

    // Ajustar volume do malote M-01 que tenha ficado em 'aberto_pelo_gestor' para 'conferido'
    try {
      const volumesAbertos = app.findRecordsByFilter(
        'volumes',
        'situacao = "aberto_pelo_gestor"',
        '',
        100,
        0,
      )
      for (let i = 0; i < volumesAbertos.length; i++) {
        const vol = volumesAbertos[i]
        vol.set('situacao', 'conferido')
        app.save(vol)
      }
    } catch (err) {
      console.log('Migração 0033 volumes abertos: ' + (err ? err.message : err))
    }
  },
  (app) => {
    // Reversão no-op segura
  },
)
