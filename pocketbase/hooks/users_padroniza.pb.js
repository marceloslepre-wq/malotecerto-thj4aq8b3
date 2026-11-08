// Garante que todo usuário (novo ou editado) tenha e-mail visível na API.
// Sem isso o frontend não recebe o e-mail atual na leitura e a tela de
// usuários não consegue comparar/salvar o campo de login corretamente.
// Inclui também: minúsculas + sem espaços no username (padronização).
onRecordCreateRequest((e) => {
  e.record.set('emailVisibility', true)
  const username = String(e.record.getString('username') || '')
    .trim()
    .toLowerCase()
  if (username) {
    e.record.set('username', username)
  }
  e.next()
}, 'users')

onRecordUpdateRequest((e) => {
  if (e.record.getBool('emailVisibility') !== true) {
    e.record.set('emailVisibility', true)
  }
  const username = String(e.record.getString('username') || '')
    .trim()
    .toLowerCase()
  if (username) {
    e.record.set('username', username)
  }
  e.next()
}, 'users')
