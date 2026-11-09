/// <reference path="../pb_data/types.d.ts" />

/**
 * Migração 0031:
 * 1. Atualizar coleção `alertas`:
 *    - Expandir valores do select `tipo` para incluir 'volume_parado'
 *      (['recusa', 'lacre_nao_conferiu', 'conferencia_diferenca', 'volume_parado'])
 *    - Adicionar campos opcionais para detalhar parada:
 *      - `situacao_volume`: select ou text indicando a situação em que parou (ex: 'na_loja', 'com_motorista', 'no_cofre')
 *      - `dias_parado`: number indicando quantos dias o volume está parado
 *      - `parado_desde`: date indicando desde quando o volume está nessa situação
 *
 * 2. Criar coleção `configuracoes`:
 *    - chave: text (required, unique)
 *    - valor: text ou number ou json
 *    - descricao: text
 *    - Ou coleção base com campos diretos de prazos (dias_na_loja, dias_com_motorista, dias_no_cofre).
 *    Adotamos registro estruturado único ou registros por chave.
 *    Um registro fixo (singleton) ou campos:
 *    - dias_na_loja: number (required, onlyInt, min 1, default 2)
 *    - dias_com_motorista: number (required, onlyInt, min 1, default 1)
 *    - dias_no_cofre: number (required, onlyInt, min 1, default 7)
 *    Regras:
 *    - list/view: '@request.auth.id != "" && @request.auth.role = "gestor"'
 *    - create: '@request.auth.id != "" && @request.auth.role = "gestor"'
 *    - update: '@request.auth.id != "" && @request.auth.role = "gestor"'
 *    - delete: null
 *    Seed inicial:
 *    - id fixo 'cfg_prazos_001', dias_na_loja=2, dias_com_motorista=1, dias_no_cofre=7.
 */

migrate(
  (app) => {
    // 1. Atualizar coleção alertas
    const colAlertas = app.findCollectionByNameOrId('alertas')
    const campoTipo = colAlertas.fields.getByName('tipo')
    if (campoTipo) {
      campoTipo.values = ['recusa', 'lacre_nao_conferiu', 'conferencia_diferenca', 'volume_parado']
      campoTipo.maxSelect = 1
    }

    if (!colAlertas.fields.getByName('situacao_volume')) {
      colAlertas.fields.add(
        new TextField({
          name: 'situacao_volume',
          required: false,
        }),
      )
    }

    if (!colAlertas.fields.getByName('dias_parado')) {
      colAlertas.fields.add(
        new NumberField({
          name: 'dias_parado',
          required: false,
          onlyInt: true,
        }),
      )
    }

    if (!colAlertas.fields.getByName('parado_desde')) {
      colAlertas.fields.add(
        new DateField({
          name: 'parado_desde',
          required: false,
        }),
      )
    }

    // Atualizar updateRule de alertas para incluir os novos campos caso não mudem
    colAlertas.updateRule =
      '@request.auth.id != "" && @request.auth.role = "gestor" && @request.body.tipo:changed = false && @request.body.volume:changed = false && @request.body.entrega:changed = false && @request.body.motivo:changed = false && @request.body.usuario_envolvido:changed = false && @request.body.situacao_volume:changed = false && @request.body.dias_parado:changed = false && @request.body.parado_desde:changed = false'

    app.save(colAlertas)

    // 2. Criar coleção configuracoes
    let colConfig
    try {
      colConfig = app.findCollectionByNameOrId('configuracoes')
    } catch (_) {
      colConfig = new Collection({
        name: 'configuracoes',
        type: 'base',
        fields: [
          {
            name: 'chave',
            type: 'text',
            required: true,
          },
          {
            name: 'dias_na_loja',
            type: 'number',
            required: true,
            onlyInt: true,
            min: 1,
          },
          {
            name: 'dias_com_motorista',
            type: 'number',
            required: true,
            onlyInt: true,
            min: 1,
          },
          {
            name: 'dias_no_cofre',
            type: 'number',
            required: true,
            onlyInt: true,
            min: 1,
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
        indexes: ['CREATE UNIQUE INDEX idx_configuracoes_chave ON configuracoes (chave)'],
        listRule: '@request.auth.id != "" && @request.auth.role = "gestor"',
        viewRule: '@request.auth.id != "" && @request.auth.role = "gestor"',
        createRule: '@request.auth.id != "" && @request.auth.role = "gestor"',
        updateRule: '@request.auth.id != "" && @request.auth.role = "gestor"',
        deleteRule: null,
      })
      app.save(colConfig)
    }

    // Seed padrão para 'prazos_alerta_parado'
    try {
      app.findFirstRecordByData('configuracoes', 'chave', 'prazos_alerta_parado')
    } catch (_) {
      const cfgRec = new Record(colConfig)
      cfgRec.set('chave', 'prazos_alerta_parado')
      cfgRec.set('dias_na_loja', 2)
      cfgRec.set('dias_com_motorista', 1)
      cfgRec.set('dias_no_cofre', 7)
      app.save(cfgRec)
    }
  },
  (app) => {
    try {
      const col = app.findCollectionByNameOrId('configuracoes')
      app.delete(col)
    } catch (_) {}
  },
)
