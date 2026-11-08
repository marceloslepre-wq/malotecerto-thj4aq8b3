/// <reference path="../pb_data/types.d.ts" />

// Hook para normalizar e preencher dados do usuário:
// 1) Quando um usuário é criado ou atualizado com e-mail, e sem username informado,
//    preenche automaticamente o username com a parte anterior ao @.
// 2) Assegura emailVisibility = true para permitir que a aplicação leia o e-mail do usuário.
onRecordCreate((e) => {
  const email = e.record.getString('email') || ''
  if (!e.record.getString('username')) {
    if (email && !email.endsWith('@controle.internal') && email.includes('@')) {
      const prefixo = email.split('@')[0].trim().toLowerCase()
      if (prefixo && prefixo.length >= 3) {
        e.record.set('username', prefixo)
      }
    }
  }
  e.record.set('emailVisibility', true)
  e.next()
}, 'users')

onRecordUpdate((e) => {
  const email = e.record.getString('email') || ''
  if (!e.record.getString('username')) {
    if (email && !email.endsWith('@controle.internal') && email.includes('@')) {
      const prefixo = email.split('@')[0].trim().toLowerCase()
      if (prefixo && prefixo.length >= 3) {
        e.record.set('username', prefixo)
      }
    }
  }
  e.record.set('emailVisibility', true)
  e.next()
}, 'users')
