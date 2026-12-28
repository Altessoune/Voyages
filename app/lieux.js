// Recherche de lieux par Photon (données OpenStreetMap). Seul le texte tapé et la zone du voyage sont envoyés.
import { h, icone, tenter } from './ui.js';
const memoire = new Map();
export async function chercher(texte, proche) {
  const p = new URLSearchParams({ q: texte, limit: '6', lang: 'fr' });
  if (proche) { p.set('lat', proche.lat.toFixed(1)); p.set('lon', proche.lon.toFixed(1)); }
  const cle = String(p);
  if (!memoire.has(cle)) {
    const r = await fetch('https://photon.komoot.io/api/?' + cle);
    if (!r.ok) throw new Error('recherche indisponible');
    memoire.set(cle, (await r.json()).features.map(({ properties: q, geometry: { coordinates: [lon, lat] } }) => {
      const rue = q.street && [q.housenumber, q.street].filter(Boolean).join(' '), nom = q.name || rue || q.city || '';
      return { nom, detail: [...new Set([q.name && rue, q.city, q.state, q.country])].filter(x => x && x !== nom).join(', '), lat: +lat.toFixed(6), lon: +lon.toFixed(6) };
    }).filter((l, i, tous) => l.nom && tous.findIndex(x => x.nom === l.nom && x.detail === l.detail) === i));
  }
  return memoire.get(cle);
}
// Champ « Lieu » pour formulaire() : suggestions pendant la frappe, ou point choisi sur la carte.
export function champLieu(valeurs, { nom = 'Lieu', proche, choisi, requis = false, choisirSurCarte } = {}) {
  let point = valeurs.lat != null ? { lat: valeurs.lat, lon: valeurs.lon } : null, minuterie, demande = 0, actif = -1;
  const etat = h('small', {}), liste = h('ul', { id: 'suggestions', role: 'listbox', hidden: true });
  const dire = t => { etat.textContent = t ?? (point ? 'Placé sur la carte' : ''); };
  const e = h('input', { id: 'champ-lieu', type: 'text', value: valeurs.lieu || '', maxLength: 500, autocomplete: 'off', required: requis, role: 'combobox', 'aria-expanded': 'false', 'aria-controls': 'suggestions' });
  const montrer = l => {
    actif = -1; liste.hidden = !l.length; e.setAttribute('aria-expanded', String(!!l.length));
    liste.replaceChildren(...l.map(x => h('li', { role: 'option', onpointerdown: ev => ev.preventDefault(), onclick: () => prendre(x) }, h('b', {}, x.nom), h('span', {}, x.detail))));
  };
  const prendre = x => { point = { lat: x.lat, lon: x.lon }; e.value = [x.nom, x.detail].filter(Boolean).join(', '); montrer([]); dire(); choisi?.(x); };
  e.addEventListener('input', () => {
    clearTimeout(minuterie); point = null; dire();
    const t = e.value.trim(), n = ++demande;
    if (t.length < 3) return montrer([]);
    minuterie = setTimeout(async () => {
      try { const l = await chercher(t, proche); if (n === demande) { montrer(l); dire(l.length ? null : 'Aucun lieu trouvé. Vous pouvez le placer sur la carte.'); } }
      catch { if (n === demande) dire('Recherche indisponible hors-ligne. Le texte sera gardé tel quel.'); }
    }, 450);
  });
  e.addEventListener('keydown', ev => {
    if (liste.hidden) return;
    const l = [...liste.children];
    if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') { ev.preventDefault(); actif = (actif + (ev.key === 'ArrowDown' ? 1 : -1) + l.length) % l.length; l.forEach((x, i) => x.setAttribute('aria-selected', String(i === actif))); }
    else if (ev.key === 'Enter' && actif >= 0) { ev.preventDefault(); l[actif].click(); }
    else if (ev.key === 'Escape') { ev.preventDefault(); montrer([]); }
  });
  e.addEventListener('blur', () => montrer([]));
  dire();
  const zone = h('div', {});
  const bouton = choisirSurCarte && h('button', { type: 'button', className: 'discret', onclick: tenter(async () => { const p = await choisirSurCarte(zone, point || proche, !!point); if (p) { point = p; dire(); } }) }, icone('lieu'), 'Placer sur la carte');
  return { element: h('div', { className: 'champ lieu' }, h('label', { htmlFor: 'champ-lieu' }, nom), e, liste, h('div', { className: 'sous' }, etat, bouton), zone), valeur: () => ({ lieu: e.value.trim(), lat: point?.lat ?? null, lon: point?.lon ?? null }) };
}
