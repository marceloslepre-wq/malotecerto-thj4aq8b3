migrate(
  (app) => {
    const colecaoVolumes = app.findCollectionByNameOrId('volumes')
    const situacaoField = colecaoVolumes.fields.getByName('situacao')
    if (situacaoField) {
      // Valores a garantir: na_loja, cancelado, com_motorista, no_cofre, com_financeiro, com_gestor, em_entrega, divergencia
      const valoresDesejados = ['com_financeiro', 'com_gestor', 'no_cofre']
      let alterou = false
      for (const val of valoresDesejados) {
        if (!situacaoField.values.includes(val)) {
          situacaoField.values.push(val)
          alterou = true
        }
      }
      if (alterou) {
        app.save(colecaoVolumes)
      }
    }
  },
  (app) => {
    try {
      const colecaoVolumes = app.findCollectionByNameOrId('volumes')
      const situacaoField = colecaoVolumes.fields.getByName('situacao')
      if (situacaoField) {
        situacaoField.values = situacaoField.values.filter((v) => v !== 'com_financeiro')
        app.save(colecaoVolumes)
      }
    } catch (_) {}
  },
)
