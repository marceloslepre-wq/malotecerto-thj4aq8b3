/// <reference path="../pb_data/types.d.ts" />

/**
 * Migração 0030 — Criação da coleção `alertas` para a Central de Alertas do Gestor.
 *
 * Campos:
 * - tipo: select ('recusa' | 'lacre_nao_conferiu' | 'conferencia_diferenca')
 * - volume: relation -> volumes (required)
 * - entrega: relation -> entregas (opcional)
 * - motivo: text (required)
 * - usuario_envolvido: relation -> users (quem estava com o volume quando aconteceu)
 * - lido: bool (default false, nunca required)
 * - created / updated: autodate
 *
 * Regras:
 * - Leitura (list/view): apenas Gestor (@request.auth.id != "" && @request.auth.role = "gestor")
 * - Criação: fechada na API (apenas hooks do backend)
 * - Atualização: apenas Gestor, alterando unicamente o campo `lido`
 * - Exclusão: fechada (null)
 */

migrate(
  (app) => {
    try {
      app.findCollectionByNameOrId('alertas')
      return // Já existe
    } catch (_) {}

    const colVolumes = app.findCollectionByNameOrId('volumes')
    const colEntregas = app.findCollectionByNameOrId('entregas')

    const collection = new Collection({
      name: 'alertas',
      type: 'base',
      fields: [
        {
          name: 'tipo',
          type: 'select',
          required: true,
          values: ['recusa', 'lacre_nao_conferiu', 'conferencia_diferenca'],
          maxSelect: 1,
        },
        {
          name: 'volume',
          type: 'relation',
          required: true,
          collectionId: colVolumes.id,
          cascadeDelete: false,
          maxSelect: 1,
        },
        {
          name: 'entrega',
          type: 'relation',
          required: false,
          collectionId: colEntregas.id,
          cascadeDelete: false,
          maxSelect: 1,
        },
        {
          name: 'motivo',
          type: 'text',
          required: true,
        },
        {
          name: 'usuario_envolvido',
          type: 'relation',
          required: false,
          collectionId: '_pb_users_auth_',
          cascadeDelete: false,
          maxSelect: 1,
        },
        {
          name: 'lido',
          type: 'bool',
          required: false,
        },
        {
          name: 'created',
          type: 'autodate',
          onCreate: true,
          onUpdate: false,
        },
        {
          name: 'updated',
          type: 'autodate',
          onCreate: true,
          onUpdate: true,
        },
      ],
      indexes: [
        'CREATE INDEX idx_alertas_tipo ON alertas (tipo)',
        'CREATE INDEX idx_alertas_volume ON alertas (volume)',
        'CREATE INDEX idx_alertas_lido ON alertas (lido)',
        'CREATE INDEX idx_alertas_created ON alertas (created)',
      ],
      listRule: '@request.auth.id != "" && @request.auth.role = "gestor"',
      viewRule: '@request.auth.id != "" && @request.auth.role = "gestor"',
      createRule: null,
      updateRule:
        '@request.auth.id != "" && @request.auth.role = "gestor" && @request.body.tipo:changed = false && @request.body.volume:changed = false && @request.body.entrega:changed = false && @request.body.motivo:changed = false && @request.body.usuario_envolvido:changed = false',
      deleteRule: null,
    })

    app.save(collection)
  },
  (app) => {
    try {
      const col = app.findCollectionByNameOrId('alertas')
      app.delete(col)
    } catch (_) {}
  },
)
