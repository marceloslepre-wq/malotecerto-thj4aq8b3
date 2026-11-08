/// <reference path="../pb_data/types.d.ts" />

migrate(
  (app) => {
    // Migração 0024:
    // 1. Corrige consistência do malote M-01 com o volume dele.
    // Regra:
    // Se o volume dele está 'aberto_pelo_gestor', o malote deve estar 'disponivel'.
    // Se o volume dele está em uso ativo (ex: 'com_gestor', 'na_loja', 'com_motorista', 'com_financeiro'),
    // o malote deve estar 'em_uso'.
    // Se o malote não tem volume ativo, deve estar 'disponivel'.

    const malotes = app.findRecordsByFilter('malotes', 'codigo = "M-01"', '', 1)
    if (malotes.length > 0) {
      const m01 = malotes[0]
      // Procura volume associado a este malote que não seja cancelado
      const volumes = app.findRecordsByFilter(
        'volumes',
        `malote = "${m01.id}" && situacao != "cancelado"`,
        '-created',
        1,
      )

      if (volumes.length > 0) {
        const vol = volumes[0]
        const sitVol = vol.getString('situacao')
        if (sitVol === 'aberto_pelo_gestor') {
          m01.set('situacao', 'disponivel')
          app.save(m01)
        } else {
          // Volume ainda ativo (ex: com_gestor, na_loja, com_motorista, com_financeiro)
          m01.set('situacao', 'em_uso')
          app.save(m01)
        }
      } else {
        // Sem volume associado: fica disponível
        m01.set('situacao', 'disponivel')
        app.save(m01)
      }
    }
  },
  (app) => {
    // Reversão
  },
)
