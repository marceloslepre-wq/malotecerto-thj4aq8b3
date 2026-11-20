/// <reference path="../pb_data/types.d.ts" />

/**
 * Sincroniza users.role com o perfil escolhido (users.perfil):
 * - perfis do sistema: role = slug do perfil (gestor, caixa, motorista,
 *   financeiro) — as regras de API existentes que comparam role continuam
 *   válidas;
 * - perfis customizados: role = "custom" (o select de users.role não aceita
 *   slug arbitrário) — o perfil (relation users.perfil) é a fonte de verdade
 *   das permissões, e o frontend as carrega de lá.
 * Usuário master (dono do SaaS): role permanece "master" sempre.
 * Helpers DENTRO do callback (exigência do JSVM).
 */

onRecordCreateRequest((e) => {
  const perfilId = e.record.getString('perfil') + ''
  if (!perfilId) {
    e.next()
    return
  }

  // Usuário master (dono do SaaS) NUNCA tem seu role alterado por perfil
  if (e.record.getString('role') === 'master') {
    e.next()
    return
  }

  let perfilRec
  try {
    perfilRec = $app.findRecordById('perfis', perfilId)
  } catch (err) {
    // Perfil inexistente: recusa em vez de gravar um role indefinido
    e.error(400, 'Perfil informado não existe.')
    return
  }

  const slug = perfilRec.getString('slug') || ''
  const slugConhecido = ['gestor', 'caixa', 'motorista', 'financeiro']
  if (slugConhecido.indexOf(slug) !== -1) {
    e.record.set('role', slug)
  } else {
    e.record.set('role', 'custom')
  }
  e.next()
}, 'users')

onRecordUpdateRequest((e) => {
  const perfilId = e.record.getString('perfil') + ''
  if (!perfilId) {
    e.next()
    return
  }

  if (e.record.getString('role') === 'master') {
    e.next()
    return
  }

  let perfilRec
  try {
    perfilRec = $app.findRecordById('perfis', perfilId)
  } catch (err) {
    e.next()
    return
  }

  const slug = perfilRec.getString('slug') || ''
  const slugConhecido = ['gestor', 'caixa', 'motorista', 'financeiro']
  if (slugConhecido.indexOf(slug) !== -1) {
    e.record.set('role', slug)
  } else {
    e.record.set('role', 'custom')
  }
  e.next()
}, 'users')
