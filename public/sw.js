/* Service worker do Controle de Envelopes.
 * Estratégia:
 * - Cache ONLY o shell do app (assets estáticos do build + páginas de navegação)
 *   para permitir abrir offline após instalado.
 * - NUNCA cacheia nada da API do PocketBase (URL configurada em VITE_POCKETBASE_URL,
 *   mais domínios *.goskip.app e /backend/ /api/ /_/) — respostas de rede sempre vivas.
 * - Precache do shell na instalação; runtime cache (stale-while-revalidate) para assets.
 */
const VERSAO_CACHE = 'controle-envelopes-v3'
const SHELL = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/icons/icon.svg',
  '/icons/icon-maskable.svg',
]

// Domínios/paths que NUNCA devem ir para o cache (API PocketBase e backend)
function ehRequisicaoDeApi(url) {
  if (url.pathname.startsWith('/backend/') || url.pathname.startsWith('/api/')) return true
  if (url.pathname.startsWith('/_/')) return true
  const host = url.hostname
  if (host.includes('goskip.app')) return true // backend PocketBase (preview e produção)
  return false
}

self.addEventListener('message', (evento) => {
  // Página pede ativação imediata da nova versão do SW
  if (evento.data && evento.data.type === 'SKIP_WAITING') self.skipWaiting()
})

self.addEventListener('install', (evento) => {
  evento.waitUntil(
    caches
      .open(VERSAO_CACHE)
      .then((cache) => cache.addAll(SHELL))
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (evento) => {
  evento.waitUntil(
    caches
      .keys()
      .then((chaves) =>
        Promise.all(chaves.filter((c) => c !== VERSAO_CACHE).map((c) => caches.delete(c))),
      )
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (evento) => {
  const req = evento.request
  if (req.method !== 'GET') return

  let url
  try {
    url = new URL(req.url)
  } catch (_) {
    return
  }
  if (url.origin !== self.location.origin) {
    // Domínio externo: só bloqueia a API; outros (fontes/CDN) passam direto ao rede
    if (ehRequisicaoDeApi(url)) return
    return
  }
  if (ehRequisicaoDeApi(url)) return

  // Nunca cachear o HTML/JS do próprio app em requisições de script/documento:
  // o navegador pode servir um bundle antigo em vez do novo deploy.
  if (req.mode === 'navigate' || req.destination === 'script' || req.destination === 'style') {
    evento.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok && req.destination === 'document') {
            const copia = res.clone()
            caches
              .open(VERSAO_CACHE)
              .then((c) => c.put('/index.html', copia))
              .catch(() => {})
          }
          return res
        })
        .catch(() => caches.match('/index.html').then((r) => r || caches.match('/'))),
    )
    return
  }

  // Navegações já tratadas acima (rede-primeiro, cache só como fallback offline)
  // Demais assets mesmos domínio: stale-while-revalidate
  evento.respondWith(
    caches.match(req).then((doCache) => {
      const daRede = fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copia = res.clone()
            caches
              .open(VERSAO_CACHE)
              .then((c) => c.put(req, copia))
              .catch(() => {})
          }
          return res
        })
        .catch(() => doCache)
      return doCache || daRede
    }),
  )
})
