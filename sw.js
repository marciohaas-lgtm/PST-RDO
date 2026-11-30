/* RDO Studio – service worker
   - Guarda o app (index.html, manifest e ícones) para abrir OFFLINE.
   - Os dados (projetos, RDOs e fotos) ficam no IndexedDB do navegador; o service worker NÃO mexe neles.
   - Para publicar uma nova versão: substitua o index.html e altere VERSION abaixo. */
const VERSION = 'rdo-studio-r12-pwa-1';
const CACHE = VERSION;
const CORE = ['./', './index.html', './manifest.json', './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png', './icons/apple-touch-icon.png'];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE.map(u => new Request(u, { cache: 'reload' })))));
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k.startsWith('rdo-studio-') && k !== CACHE).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', event => { if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting(); });

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;            // nada externo é interceptado

  // Página: rede primeiro (pega versão nova quando há internet), cache se estiver offline.
  if (req.mode === 'navigate' || (req.headers.get('accept') || '').includes('text/html')) {
    event.respondWith((async () => {
      try {
        const res = await fetch(req, { cache: 'no-store' });
        if (res && res.ok) { const c = await caches.open(CACHE); c.put('./index.html', res.clone()); }
        return res;
      } catch (e) {
        const c = await caches.open(CACHE);
        return (await c.match('./index.html')) || (await c.match('./')) || new Response('<h1>RDO Studio offline</h1><p>Abra o app uma vez com internet para instalar.</p>', { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
      }
    })());
    return;
  }

  // Demais arquivos (ícones, manifest): cache primeiro, atualiza em segundo plano.
  event.respondWith((async () => {
    const c = await caches.open(CACHE), hit = await c.match(req);
    const net = fetch(req).then(res => { if (res && res.ok) c.put(req, res.clone()); return res; }).catch(() => null);
    return hit || (await net) || new Response('', { status: 504 });
  })());
});
