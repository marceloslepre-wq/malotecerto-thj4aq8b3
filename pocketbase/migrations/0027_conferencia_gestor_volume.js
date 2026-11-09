/// <reference path="../pb_data/types.d.ts" />

/**
 * Migração 0027 — Situações de conferência e coleção de conferências imutáveis.
 *
 * 1) Estende o campo situacao da coleção volumes com:
 *    - 'conferido'
 *    - 'conferido_com_diferenca'
 *
 * 2) Cria a coleção volume_conferencias para armazenar auditoria detalhada:
 *    - volume (relation -> volumes, required)
 *    - gestor (relation -> users, required)
 *    - valor_declarado (number)
 *    - valor_contado (number)
 *    - diferenca (number)
 *    - documentos_conferidos (json)
 *    - observacao (text)
 *    - resultado (select: 'conferido' | 'conferido_com_diferenca')
 *    - Regras de API: leitura apenas para Gestor e criador do volume; escrita fechada (apenas hooks).
 */

migrate(
  (app) => {
    // 1. Atualizar situações válidas na coleção volumes
    const colVolumes = app.findCollectionByNameOrId('volumes')
    const situacaoField = colVolumes.fields.getByName('situacao')
    if (situacaoField) {
      const novas = ['conferido', 'conferido_com_diferenca']
      let alterou = false
      for (const s of novas) {
        if (!situacaoField.values.includes(s)) {
          situacaoField.values.push(s)
          alterou = true
        }
      }
      if (alterou) {
        app.save(colVolumes)
      }
    }

    // 2. Criar coleção volume_conferencias se não existir
    try {
      app.findCollectionByNameOrId('volume_conferencias')
    } catch (_) {
      const col = new Collection({
        name: 'volume_conferencias',
        type: 'base',
        fields: [
          {
            name: 'volume',
            type: 'relation',
            required: true,
            collectionId: colVolumes.id,
            cascadeDelete: false,
            maxSelect: 1,
          },
          {
            name: 'gestor',
            type: 'relation',
            required: true,
            collectionId: '_pb_users_auth_',
            cascadeDelete: false,
            maxSelect: 1,
          },
          {
            name: 'valor_declarado',
            type: 'number',
          },
          {
            name: 'valor_contado',
            type: 'number',
            required: true,
          },
          {
            name: 'diferenca',
            type: 'number',
          },
          {
            name: 'documentos_conferidos',
            type: 'json',
          },
          {
            name: 'observacao',
            type: 'text',
          },
          {
            name: 'resultado',
            type: 'select',
            required: true,
            values: ['conferido', 'conferido_com_diferenca'],
            maxSelect: 1,
          },
        ],
        indexes: [
          'CREATE INDEX idx_vol_conf_volume ON volume_conferencias (volume)',
          'CREATE INDEX idx_vol_conf_gestor ON volume_conferencias (gestor)',
        ],
        // Leitura: Gestor ou quem cadastrou o volume
        listRule:
          '@request.auth.id != "" && (@request.auth.role = "gestor" || volume.criado_por = @request.auth.id)',
        viewRule:
          '@request.auth.id != "" && (@request.auth.role = "gestor" || volume.criado_por = @request.auth.id)',
        createRule: null,
        updateRule: null,
        deleteRule: null,
      })
      app.save(col)
    }
  },
  (app) => {
    try {
      const col = app.findCollectionByNameOrId('volume_conferencias')
      app.delete(col)
    } catch (_) {}
  },
)
