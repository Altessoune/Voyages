// Met l'application (jamais les voyages) en réserve pour qu'elle s'ouvre sans réseau.
// Changer VERSION à chaque modification d'un fichier de ce dossier.
const VERSION = 'voyages-app-2';
const CARTE = 'voyages-carte'; // rempli par « Préparer hors-ligne », voir hors-ligne.js
const FICHIERS = ['./', 'app.js', 'db.js', 'calendrier.js', 'donnees.js', 'sync.js', 'config.js', 'serveur.js', 'ui.js', 'etat.js', 'lieux.js', 'hors-ligne.js', 'argent.js', 'services.js', 'restaurants.js', 'ia.js', 'styles.css', 'manifest.webmanifest',
  'ecrans/voyages.js', 'ecrans/itineraire.js', 'ecrans/carte.js', 'ecrans/documents.js', 'ecrans/voyageurs.js', 'ecrans/depenses.js', 'ecrans/bagages.js', 'ecrans/manger.js', 'ecrans/captures.js', 'ecrans/compte.js', 'polices/overpass.woff2', 'icones/180.png', 'icones/192.png', 'icones/512.png',
  'vendor/supabase/supabase.js', 'vendor/maplibre/maplibre-gl.css', 'vendor/maplibre/maplibre-gl.mjs', 'vendor/maplibre/maplibre-gl-worker.mjs',
  'vendor/pdfjs/pdf.min.mjs', 'vendor/pdfjs/pdf.worker.min.mjs', 'vendor/pdfjs/jbig2.wasm', 'vendor/pdfjs/openjpeg.wasm', 'vendor/pdfjs/qcms_bg.wasm'];
self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(FICHIERS.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(l => Promise.all(l.filter(n => n.startsWith('voyages-app-') && n !== VERSION).map(n => caches.delete(n)))).then(() => self.clients.claim())));
async function carte(requete) {
  const c = await caches.open(CARTE), t = requete.url.match(/\/(\d+)\/(\d+)\/(\d+)\.pbf$/);
  // Les adresses des tuiles changent chaque semaine : on les range par position.
  if (t) return await c.match(`https://tiles.openfreemap.org/tuile/${t[1]}/${t[2]}/${t[3]}`) || fetch(requete);
  if (requete.url.includes('/fonts/')) return await c.match(requete.url) || fetch(requete);
  try { return await fetch(requete); } catch (e) { const r = await c.match(requete.url); if (r) return r; throw e; }
}
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (u.hostname === 'tiles.openfreemap.org') return e.respondWith(carte(e.request));
  if (u.origin === location.origin) e.respondWith(caches.open(VERSION).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || fetch(e.request)));
});
