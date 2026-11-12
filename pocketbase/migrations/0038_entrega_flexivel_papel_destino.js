/// <reference path="../pb_data/types.d.ts" />
// 0038 — Entrega flexível: papéis de destino ampliados
//
// O campo entregas.papel_destino era um select com apenas ['motorista','financeiro','gestor'].
// Com a entrega flexível (pular etapas do fluxo), o remetente pode ser de qualquer
// papel e o destinatário também — inclusive caixa (ex.: gestor devolve à caixa).
// A migração adiciona 'caixa' às opções do select (idempotente).

migrate(
  (app) => {
    const colecao = app.findCollectionByNameOrId('entregas')
    const campo = colecao.fields.getByName('papel_destino')
    if (campo && campo.type === 'select') {
      const valores = campo.values || []
      if (!valores.includes('caixa')) {
        campo.values = valores.concat(['caixa'])
        app.save(colecao)
      }
    }
  },
  (app) => {
    // Down: apenas remove 'caixa' se não houver entregas usando esse valor
    const temUso = app.findRecordsByFilter('entregas', "papel_destino = 'caixa'", '-', 1, 0)
    if (temUso.length === 0) {
      const colecao = app.findCollectionByNameOrId('entregas')
      const campo = colecao.fields.getByName('papel_destino')
      if (campo && campo.type === 'select') {
        campo.values = (campo.values || []).filter((v) => v !== 'caixa')
        app.save(colecao)
      }
    }
  },
)
