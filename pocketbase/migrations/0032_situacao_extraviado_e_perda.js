/// <reference path="../pb_data/types.d.ts" />

/**
 * Migração 0032 — Situação 'extraviado' e campo 'valor_perda' na coleção volumes.
 * Permite ao Gestor encerrar volumes extraviados com registro de perda financeira.
 */

migrate(
  (app) => {
    const colVolumes = app.findCollectionByNameOrId('volumes')
    const situacaoField = colVolumes.fields.getByName('situacao')
    if (situacaoField) {
      if (!situacaoField.values.includes('extraviado')) {
        situacaoField.values.push('extraviado')
      }
    }

    if (!colVolumes.fields.getByName('valor_perda')) {
      colVolumes.fields.add(
        new NumberField({
          name: 'valor_perda',
          required: false,
        }),
      )
    }

    app.save(colVolumes)
  },
  (app) => {
    const colVolumes = app.findCollectionByNameOrId('volumes')
    const situacaoField = colVolumes.fields.getByName('situacao')
    if (situacaoField) {
      situacaoField.values = situacaoField.values.filter((v) => v !== 'extraviado')
    }
    const campoPerda = colVolumes.fields.getByName('valor_perda')
    if (campoPerda) {
      colVolumes.fields.removeByName('valor_perda')
    }
    app.save(colVolumes)
  },
)
