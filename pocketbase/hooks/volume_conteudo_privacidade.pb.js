/**
 * volume_conteudo — criação e privacidade no servidor.
 *
 * 1) Todo volume novo ganha automaticamente um registro em volume_conteudo
 *    (valor, documentos, observação, data de movimento) — criado pelo hook,
 *    nunca pela tela. A coleção não tem createRule/updateRule/deleteRule na API.
 *
 * 2) Privacidade nas respostas da coleção volumes: motorista e financeiro
 *    recebem valor, documentos e observação sempre vazios. Caixa (criador)
 *    e Gestor continuam vendo tudo.
 *
 * IMPORTANTE (JSVM): helpers ficam DENTRO de cada handler — o PocketBase não
 * compartilha escopo top-level com os callbacks. onRecordEnrich cobre list,
 * view e EXPAND (ex.: volume dentro de entrega_volumes), então o valor não
 * vaza por nenhuma rota.
 */

// Criação do conteúdo do volume no backend a partir do cadastro feito pela tela
onRecordAfterCreateSuccess((e) => {
  const vol = e.record

  // Evita duplicar conteúdo (ex.: reprocessamento)
  let jaTem = false
  try {
    jaTem =
      $app.findRecordsByFilter('volume_conteudo', 'volume = {:vid}', '', 1, 0, {
        vid: vol.id,
      }).length > 0
  } catch (_) {}

  if (!jaTem) {
    const col = $app.findCollectionByNameOrId('volume_conteudo')
    const rec = new Record(col)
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
      const fech = $app.findRecordById('fechamentos', vol.getString('fechamento'))
      rec.set('data_movimento', fech.getString('data_movimento'))
    } catch (_) {}

    $app.save(rec)
  }

  e.next()
}, 'volumes')

// Respostas de volumes: list, view e expand (cobre entrega_volumes expand volume)
onRecordEnrich((e) => {
  const auth = e.auth
  const papel = auth ? auth.getString('role') : ''
  if (papel === 'gestor' || papel === 'caixa') {
    e.next()
    return
  }

  const esvazia = function (registro) {
    if (!registro) return
    registro.set('valor', 0)
    registro.set('documentos', '')
    registro.set('observacao', '')
  }

  esvazia(e.record)

  // Volumes que chegam expandidos dentro de outro registro (ex.: entrega_volumes)
  const exp = e.record && e.record.expand ? e.record.expand : null
  if (exp) {
    if (exp.volumes) {
      for (const v of exp.volumes) esvazia(v)
    }
    if (exp.volume) esvazia(exp.volume)
  }

  e.next()
}, 'volumes')
