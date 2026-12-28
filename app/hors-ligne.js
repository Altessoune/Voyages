// Carte disponible sans réseau. Conditions d'OpenFreeMap : 3 000 tuiles et 50 Mo au plus par téléchargement, 4 requêtes à la fois.
// Au-delà, la personne peut lancer un autre téléchargement, qui reprend où le précédent s'est arrêté.
export const CACHE_CARTE = 'voyages-carte', TUILES = 'https://tiles.openfreemap.org', STYLE = TUILES + '/styles/liberty';
const MAX_TUILES = 2950, MAX_OCTETS = 46e6;
export const cleTuile = (z, x, y) => `${TUILES}/tuile/${z}/${x}/${y}`;
const borner = (v, a, b) => Math.min(b, Math.max(a, v));
function autour(points, rayon) {
  const vues = new Map();
  const noter = (z, x, y) => { const n = 2 ** z; if (y < 0 || y >= n) return; x = (x % n + n) % n; vues.set(`${z}/${x}/${y}`, { z, x, y }); };
  for (let z = 0; z <= 1; z++) for (let x = 0; x < 2 ** z; x++) for (let y = 0; y < 2 ** z; y++) noter(z, x, y);
  for (let z = 2; z <= 14; z++) for (const p of points) {
    const n = 2 ** z, r = borner(p.lat, -85.05, 85.05) * Math.PI / 180, R = rayon(z);
    const x = Math.floor((p.lon + 180) / 360 * n), y = Math.floor((1 - Math.asinh(Math.tan(r)) / Math.PI) / 2 * n);
    for (let i = -R; i <= R; i++) for (let j = -R; j <= R; j++) noter(z, x + i, y + j);
  }
  return vues;
}
export const tuilesAutour = points => [...autour(points, z => z === 14 ? 2 : 1).values()];
// D'abord l'essentiel autour de chaque lieu, puis on élargit tant que le plafond le permet.
export function choisirTuiles(points) {
  const l = new Map();
  // Les vues d'ensemble pèsent lourd et servent peu : elles passent après les rues.
  for (const rayon of [() => 0, z => z >= 12 ? 1 : 0, z => z === 14 ? 2 : z >= 8 ? 1 : 0, z => z === 14 ? 2 : z >= 5 ? 1 : 0]) for (const [k, t] of autour(points, rayon)) { if (l.size >= MAX_TUILES) return [...l.values()]; l.set(k, t); }
  return [...l.values()];
}
export const signature = points => points.map(p => p.lat.toFixed(2) + ',' + p.lon.toFixed(2)).sort().filter((x, i, l) => x !== l[i - 1]).join(' ');

export async function telechargerCarte(points, progres) {
  const cache = await caches.open(CACHE_CARTE);
  let octets = 0;
  const prendre = async (url, cle = url) => {
    const r = await fetch(url);
    if (!r.ok && r.status !== 404) throw Object.assign(new Error('carte indisponible'), { genre: 'reseau' });
    const b = await r.arrayBuffer(); octets += Number(r.headers.get('Content-Length')) || b.byteLength; // taille transférée, compressée
    if (r.ok) await cache.put(cle, new Response(b, { headers: { 'Content-Type': r.headers.get('Content-Type') || 'application/octet-stream' } }));
    return b;
  };
  const json = async url => JSON.parse(new TextDecoder().decode(await prendre(url)));
  const style = await json(STYLE), source = await json(style.sources.openmaptiles.url);
  const polices = new Set(style.layers.flatMap(l => { const p = l.layout?.['text-font']; return Array.isArray(p) && p.every(x => typeof x === 'string') ? [p.join(',')] : []; }));
  const fixes = ['.json', '.png', '@2x.json', '@2x.png'].map(x => style.sprite + x).concat([...polices].flatMap(p => ['0-255', '256-511'].map(r => style.glyphs.replace('{fontstack}', encodeURIComponent(p)).replace('{range}', r))));
  const file = [...fixes.map(u => [u]), ...choisirTuiles(points).map(({ z, x, y }) => [source.tiles[0].replace('{z}', z).replace('{x}', x).replace('{y}', y), cleTuile(z, x, y)])];
  const total = file.length; let fait = 0, prochain = 0, complet = true;
  await Promise.all(Array.from({ length: 4 }, async () => {
    while (prochain < total) {
      if (octets > MAX_OCTETS) { complet = false; return; }
      const [url, cle] = file[prochain++];
      if (!cle || !await cache.match(cle)) await prendre(url, cle);
      progres?.(++fait / total);
    }
  }));
  return { octets, complet };
}
