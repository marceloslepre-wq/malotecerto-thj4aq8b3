/// <reference path="../pb_data/types.d.ts" />

/**
 * Trava de segurança: garante que o cron TEMPORÁRIO de limpeza de dados de teste
 * ('limpeza_dados_teste_unico', criado em 23/11/2026 no arquivo
 * limpeza_dados_teste.pb.js) NUNCA mais rode.
 *
 * Aquele cron apagava, a cada minuto, TODOS os registros de malotes, volumes,
 * fechamentos, entregas, histórico etc. O arquivo foi removido do repositório,
 * mas se alguma cópia dele ainda estiver no servidor, os dados continuariam
 * sumindo. Este hook remove o job depois que todos os hooks foram carregados.
 * Se o job não existir, não faz nada.
 */
onBootstrap((e) => {
  e.next()
  try {
    cronRemove('limpeza_dados_teste_unico')
  } catch (_) {}
})
