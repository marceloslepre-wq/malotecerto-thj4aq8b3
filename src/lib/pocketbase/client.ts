import PocketBase from 'pocketbase'

const pb = new PocketBase(import.meta.env.VITE_POCKETBASE_URL)
pb.autoCancellation(false)

// ---------------------------------------------------------------------------
// Tratamento central de SESSÃO EXPIRADA (401 / token inválido)
//
// Quando qualquer chamada à API do PocketBase falha com 401 fora da tela de
// login (ex.: usuário trocou o próprio e-mail/senha e o PocketBase invalidou
// o token antigo), o app limpava a sessão em silêncio e as listagens ficavam
// vazias, "como se os dados tivessem sumido". Aqui limpamos a sessão local e
// redirecionamos para /login?sessao=expirada, onde a tela de Login exibe o
// aviso "Sua sessão expirou. Entre novamente." — cobre getFullList/getOne/
// create/update/delete usados nos services (src/services/), sem alterar
// nenhum deles.
// ---------------------------------------------------------------------------

let redirecionando = false

export function tratarSessaoExpirada() {
  if (redirecionando) return
  redirecionando = true
  pb.authStore.clear()

  const emLogin = window.location.pathname === '/login'
  if (!emLogin) {
    window.location.assign('/login?sessao=expirada')
  }

  // Libera um novo disparo depois que a navegação acontecer.
  setTimeout(() => {
    redirecionando = false
  }, 1500)
}

// afterSend roda depois de TODA chamada do SDK (getFullList, getOne, create,
// update, delete, authRefresh etc.) — ponto único de cobertura.
pb.afterSend = function (response, data) {
  if (response.status === 401) {
    tratarSessaoExpirada()
  }
  return data
}

export default pb
