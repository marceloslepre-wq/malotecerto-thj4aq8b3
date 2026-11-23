/// <reference path="../pb_data/types.d.ts" />

/**
 * TEMPORÁRIO — TEMPORARY — TEMPORÁRIO
 *
 * limpeza_dados_teste.pb.js
 *
 * 1) Cron de 1 minuto: executa a limpeza dos dados de teste (aprovada pelo
 *    usuário Marcelo — "Tudo até agora é teste") nos primeiros ticks após o
 *    deploy. Guarda de data: SÓ apaga enquanto hoje < 2026-11-30; depois disso
 *    vira no-op permanente. Com coleções já vazias também é no-op.
 *
 * 2) POST /backend/v1/admin/limpeza-teste: executa a mesma limpeza sob demanda,
 *    exigindo usuário autenticado com role = master.
 *
 * Usa $app (acesso admin interno) — regras de API não se aplicam.
 * Ordem de dependência (filhos antes dos pais):
 *   lacre_tentativas → volume_conteudo → volume_conferencias → lacres_usados
 *   → entrega_volumes → alertas → historico → entregas → volumes
 *   → fechamentos → malotes
 *
 * ⚠ ESTE ARQUIVO DEVE SER REMOVIDO DO BACKEND APÓS O USO (não vai para o commit).
 */

routerAdd('POST', '/backend/v1/admin/limpeza-teste', (e) => {
  const auth = e.auth
  if (!auth || !auth.id) {
    return e.json(401, { error: 'Não autenticado.' })
  }
  if (auth.get('role') + '' !== 'master') {
    return e.json(403, { error: 'Acesso restrito ao master.' })
  }

  // Ordem de dependência (filhos antes dos pais):
  const colecoes = [
    'lacre_tentativas',
    'volume_conteudo',
    'volume_conferencias',
    'lacres_usados',
    'entrega_volumes',
    'alertas',
    'historico',
    'entregas',
    'volumes',
    'fechamentos',
    'malotes',
  ]

  const restantes = {}
  try {
    for (const nome of colecoes) {
      const col = $app.findCollectionByNameOrId(nome)
      $app.deleteAllRecords(col, '')
      restantes[nome] = $app.countRecords(nome, '')
    }
  } catch (err) {
    return e.json(500, {
      error: 'Falha na limpeza: ' + (err && err.message ? err.message : String(err)),
      restantes: restantes,
    })
  }

  return e.json(200, {
    ok: true,
    mensagem: 'Limpeza dos dados de teste concluída.',
    restantes: restantes,
  })
})

cronAdd('limpeza_dados_teste_unico', '* * * * *', () => {
  // Guarda de data: só executa dentro da janela (antes de 30/11/2026).
  const limite = new Date('2026-11-30T00:00:00Z').getTime()
  if (Date.now() >= limite) {
    console.log('limpeza_dados_teste: fora da janela — no-op.')
    return
  }

  // Ordem de dependência (filhos antes dos pais):
  const colecoes = [
    'lacre_tentativas',
    'volume_conteudo',
    'volume_conferencias',
    'lacres_usados',
    'entrega_volumes',
    'alertas',
    'historico',
    'entregas',
    'volumes',
    'fechamentos',
    'malotes',
  ]

  try {
    let aindaRestam = 0
    for (const nome of colecoes) {
      const antes = $app.countRecords(nome, '')
      if (antes > 0) {
        const col = $app.findCollectionByNameOrId(nome)
        $app.deleteAllRecords(col, '')
        const depois = $app.countRecords(nome, '')
        console.log('limpeza_dados_teste: ' + nome + ' ' + antes + ' -> ' + depois)
        aindaRestam = aindaRestam + depois
      }
    }
    if (aindaRestam === 0) {
      console.log('limpeza_dados_teste: todas as coleções operacionais já estão em zero.')
    }
  } catch (err) {
    console.log('limpeza_dados_teste ERRO: ' + (err && err.message ? err.message : String(err)))
  }
})
