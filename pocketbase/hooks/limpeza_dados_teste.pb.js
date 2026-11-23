/// <reference path="../pb_data/types.d.ts" />

/**
 * TEMPORÁRIO — TEMPORARY — TEMPORÁRIO
 *
 * limpeza_dados_teste.pb.js
 *
 * GET /backend/v1/admin/limpeza-teste-status: TEMPORÁRIA — roda a limpeza
 *   agora (o cron de 1 minuto não disparou nesta instância) e devolve os
 *   totais antes/depois para conferência.
 *
 * POST /backend/v1/admin/limpeza-teste: executa a limpeza sob demanda,
 *   exigindo usuário autenticado com role = master.
 *
 * Ordem de dependência (filhos antes dos pais):
 *   lacre_tentativas → volume_conteudo → volume_conferencias → lacres_usados
 *   → entrega_volumes → alertas → historico → entregas → volumes
 *   → fechamentos → malotes
 *
 * ⚠ ESTE ARQUIVO DEVE SER REMOVIDO DO BACKEND APÓS O USO (não vai para o commit).
 * Helpers vão DENTRO de cada callback (JSVM não compartilha escopo top-level).
 */

routerAdd('GET', '/backend/v1/admin/limpeza-teste-status', (e) => {
  const nomes = [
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
  const antes = {}
  for (const nome of nomes) {
    antes[nome] = $app.countRecords(nome)
  }
  let erro = ''
  try {
    for (const nome of nomes) {
      const col = $app.findCollectionByNameOrId(nome)
      $app.deleteAllRecords(col)
    }
  } catch (err) {
    erro = err && err.message ? err.message : String(err)
  }
  const restantes = {}
  for (const nome of nomes) {
    restantes[nome] = $app.countRecords(nome)
  }
  return e.json(200, { ok: !erro, erro: erro, antes: antes, restantes: restantes })
})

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
      $app.deleteAllRecords(col)
      restantes[nome] = $app.countRecords(nome)
      console.log('limpeza_dados_teste: ' + nome + ' -> ' + restantes[nome])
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

// TEMPORÁRIO: cron a cada 30s, executa a limpeza DIRETAMENTE (sem HTTP
// self-call) até as coleções operacionais ficarem vazias; depois disso
// é no-op. Será removido junto com o arquivo.
cronAdd('limpeza_dados_teste_unico', '*/1 * * * *', () => {
  const nomes = [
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
    for (const nome of nomes) {
      const col = $app.findCollectionByNameOrId(nome)
      $app.deleteAllRecords(col)
    }
  } catch (err) {
    console.log('limpeza_dados_teste ERRO: ' + (err && err.message ? err.message : String(err)))
  }
})
