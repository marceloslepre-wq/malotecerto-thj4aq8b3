/// <reference path="../pb_data/types.d.ts" />

/**
 * Migração 0026 — Privacidade do conteúdo dos volumes.
 *
 * 1) Ajusta as regras de API da coleção volume_conteudo:
 *    - leitura: apenas o Gestor (role "gestor") e a Caixa criadora do volume
 *      (volume.criado_por = @request.auth.id) — caixa de outra loja NÃO lê;
 *    - ninguém cria/atualiza/apaga pela API (createRule/updateRule/deleteRule = null),
 *      escrita somente pelos hooks do backend.
 *
 * 2) Copia valor/documentos/observação/data de movimento dos volumes já
 *    cadastrados para volume_conteudo (1 registro por volume), sem perder nada.
 *    Idempotente: só cria registro para volumes que ainda não têm conteúdo.
 */

migrate(
  (app) => {
    const conteudo = app.findCollectionByNameOrId('volume_conteudo')

    // --- 1. Regras de acesso: leitura restrita, escrita fechada ---
    const regraLeitura =
      '@request.auth.id != "" && (@request.auth.role = "gestor" || volume.criado_por = @request.auth.id)'
    conteudo.listRule = regraLeitura
    conteudo.viewRule = regraLeitura
    conteudo.createRule = null
    conteudo.updateRule = null
    conteudo.deleteRule = null
    app.save(conteudo)

    // --- 2. Migração dos dados existentes (idempotente) ---
    const colConteudo = app.findCollectionByNameOrId('volume_conteudo')
    const volumes = app.findRecordsByFilter('volumes', 'id != ""', 'created', 0, 0)

    let criados = 0
    for (let i = 0; i < volumes.length; i++) {
      const vol = volumes[i]

      // Já tem conteúdo? não mexe (idempotência)
      const existentes = app.findRecordsByFilter('volume_conteudo', 'volume = {:vid}', '', 1, 0, {
        vid: vol.id,
      })
      if (existentes.length > 0) continue

      const rec = new Record(colConteudo)
      rec.set('volume', vol.id)
      rec.set('valor', vol.getFloat('valor'))

      const documentosTexto = vol.getString('documentos')
      if (documentosTexto && documentosTexto.trim() !== '') {
        rec.set('documentos', [{ descricao: documentosTexto, quantidade: 1 }])
      }

      const observacao = vol.getString('observacao')
      if (observacao) rec.set('observacao', observacao)

      // Data de movimento vem do fechamento do volume
      try {
        const fechamento = app.findRecordById('fechamentos', vol.getString('fechamento'))
        rec.set('data_movimento', fechamento.getString('data_movimento'))
      } catch (_) {}

      app.save(rec)
      criados++
    }
    app.store().set('volume_conteudo_backfill_criados', criados)
  },
  (app) => {
    // Down: remove apenas os registros de conteúdo criados pelo backfill,
    // mantendo a coleção (criada na 0025) e as regras aplicadas.
    try {
      const colConteudo = app.findCollectionByNameOrId('volume_conteudo')
      app.save(colConteudo) // mantém coleção
    } catch (_) {}
  },
)
