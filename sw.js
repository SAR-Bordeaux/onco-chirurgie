/* Mode hors ligne — onco-chirurgie (SAR Bordeaux).
   Réseau d'abord (contenu toujours à jour quand le réseau répond), cache en secours.
   Ne touche qu'aux caches de cette appli (préfixe onco-chirurgie-). */
const APP = 'onco-chirurgie';
const CACHE = APP + '-f564bd4-off1';
const SCOPE = new URL(self.registration.scope).pathname;
const PRECACHE = ["", "apple-touch-icon.png", "chu-bordeaux.jpg", "favicon-32.png", "icon-192.png", "icon-512.png", "index.html", "manifest.webmanifest"];
const OWN_ONLY = false;          // portail : ne gérer que ses propres fichiers
const LAZY = /\.(wasm|traineddata|gz)(\.js)?$|\/ocr\//;   // gros fichiers : mis en cache à l'usage
const TIMEOUT_MS = 4000;

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(PRECACHE.map(f =>
    fetch(new Request(SCOPE + f, {cache: 'reload'})).then(r => r.ok && c.put(SCOPE + f, r)).catch(() => {})
  ))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith(APP + '-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
function ownPath(p) {
  if (!p.startsWith(SCOPE)) return false;
  if (!OWN_ONLY) return true;
  const rest = p.slice(SCOPE.length);
  return rest === '' || PRECACHE.includes(rest);   // le portail ne répond jamais pour /infectio-rea/... etc.
}
function key(req) { const u = new URL(req.url); u.search = ''; u.hash = ''; return u.href; }
async function networkFirst(req) {
  const c = await caches.open(CACHE);
  try {
    const net = await Promise.race([fetch(req), new Promise((_, rej) => setTimeout(() => rej('timeout'), TIMEOUT_MS))]);
    if (net && net.ok) c.put(key(req), net.clone());
    return net;
  } catch (err) {
    const hit = await c.match(key(req)) || (req.mode === 'navigate' && await c.match(SCOPE)) || (req.mode === 'navigate' && await c.match(SCOPE + 'index.html'));
    if (hit) return hit;
    throw err;
  }
}
async function cacheFirst(req) {
  const c = await caches.open(CACHE);
  const hit = await c.match(key(req));
  if (hit) return hit;
  const net = await fetch(req);
  if (net && (net.ok || net.type === 'opaque')) c.put(key(req), net.clone());
  return net;
}
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const u = new URL(req.url);
  if (u.origin === location.origin) {
    if (!ownPath(u.pathname)) return;                 // pas à nous : réseau normal
    if (u.pathname.endsWith('/version.json')) return; // contrôle de mise à jour : toujours réseau
    e.respondWith(LAZY.test(u.pathname) ? cacheFirst(req) : networkFirst(req));
  } else if (!OWN_ONLY && /fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)) {
    e.respondWith(cacheFirst(req));                   // polices Google
  }
});
