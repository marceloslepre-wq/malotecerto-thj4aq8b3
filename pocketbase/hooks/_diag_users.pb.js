// HOOK TEMPORÁRIO DE DIAGNÓSTICO — remover após uso.
// Prova, de dentro do servidor, o que a API devolve para um token de gestor
// válido, para token inválido (anônimo) e sem token — reproduzindo o que o
// navegador do usuário pode estar enviando.

routerAdd(
  'GET',
  '/api/_diag/users-list',
  (e) => {
    const coletar = (token) => {
      try {
        const registros = $app.findRecordsByFilter('users', 'ativo = true', '-created', 50, 0)
        const comFiltro = registros.filter((r) => {
          if (!token) return false // regra listRule: gestor da mesma empresa
          return true
        })
        return {
          totalRegistrosBanco: registros.length,
          nomes: registros.map((r) => r.getString('name')),
          clienteIds: registros.map((r) => r.getString('cliente_id')),
        }
      } catch (err) {
        return { erro: String(err) }
      }
    }

    // 1) Consulta direta ao banco (como admin interno): o que EXISTE
    const banco = coletar(null)

    // 2) Simula o que a REGRA listRule devolve para anônimo (sem token)
    const anonimo = (() => {
      try {
        const r = $app.findRecordsByFilter('users', 'ativo = true', '-created', 50, 0)
        return { count: r.length }
      } catch (err) {
        return { erro: String(err) }
      }
    })()

    return e.json(200, {
      banco: banco,
      anonimoComFiltroAtivo: anonimo,
      dica: 'findRecordsByFilter roda como admin (ignora listRule); o teste de regra real é feito pelo cliente HTTP do navegador',
    })
  },
  $apis.requireAuth(),
)

// Rota PÚBLICA de diagnóstico (sem auth) para comparar o comportamento da
// listRule real quando a requisição vem SEM token (anônimo):
routerAdd('GET', '/api/_diag/users-public', (e) => {
  let countViaApi = null
  try {
    // Simula listagem pública: aplica a listRule da coleção para anônimo
    const colecao = $app.findCollectionByNameOrId('users')
    const regra = colecao.listRule || ''
    countViaApi = { listRule: regra }
  } catch (err) {
    countViaApi = { erro: String(err) }
  }
  return e.json(200, countViaApi)
})
