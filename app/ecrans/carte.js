import { h, icone, appareilApple, tenter } from '../ui.js';
import * as cal from '../calendrier.js';
import { STYLE } from '../hors-ligne.js';
import { teteVoyage, editerActivite, editerEtape } from './itineraire.js';
import { ouvrirReservation } from './documents.js';

const TEINTES = ['#e0402f', '#1668c9', '#12875a', '#8a47c2', '#c96a00', '#0b8296'];
let module, style, vue = null; // vue : carte réutilisée d'un écran à l'autre
const charger = () => module ||= import('../vendor/maplibre/maplibre-gl.mjs').then(m => { m.setWorkerUrl(new URL('../vendor/maplibre/maplibre-gl-worker.mjs', import.meta.url).href); return m; }).catch(e => { module = null; throw e; });
// Noms de lieux en français quand ils existent.
const lireStyle = () => style ||= fetch(STYLE).then(r => { if (!r.ok) throw new Error('carte indisponible'); return r.json(); }).then(s => {
  for (const l of s.layers) if (JSON.stringify(l.layout?.['text-field'] ?? '').includes('name')) l.layout['text-field'] = ['coalesce', ['get', 'name:fr'], ['get', 'name:latin'], ['get', 'name']];
  return s;
}).catch(e => { style = null; throw e; });
async function creer(element, options) {
  const [m, s] = await Promise.all([charger(), lireStyle()]);
  const carte = new m.Map({ container: element, style: structuredClone(s), attributionControl: { compact: true }, locale: { 'NavigationControl.ZoomIn': 'Zoomer', 'NavigationControl.ZoomOut': 'Dézoomer', 'AttributionControl.ToggleAttribution': 'Sources de la carte' }, dragRotate: false, pitchWithRotate: false, ...options });
  carte.touchZoomRotate.disableRotation();
  carte.addControl(new m.NavigationControl({ showCompass: false }), 'top-right');
  return { m, carte };
}
export const allerA = l => h('span', { className: 'aller' },
  appareilApple && h('a', { className: 'bouton', target: '_blank', rel: 'noopener', href: `https://maps.apple.com/?daddr=${l.lat},${l.lon}` }, 'Y aller avec Plans'),
  h('a', { className: 'bouton', target: '_blank', rel: 'noopener', href: `https://www.google.com/maps/dir/?api=1&destination=${l.lat},${l.lon}` }, appareilApple ? 'Google Maps' : 'Y aller'));

const lieuxDe = (c, jour) => [
  ...c.etapes.map((e, i) => ({ genre: 'etape', id: e.id, l: e, titre: e.nom, sous: `${cal.jourCourt(e.arrivee)} – ${cal.jourCourt(e.depart)}`, couleur: i, texte: i + 1, ici: !jour || cal.etapeDuJour(c.etapes, jour) === e, ouvrir: () => editerEtape(c, e) })),
  ...c.activites.map(a => ({ genre: 'activite', id: a.id, l: a, titre: a.titre, sous: a.jour ? `${cal.jourLong(a.jour)} ${a.heure}` : 'À voir', couleur: a.jour ? c.etapes.indexOf(cal.etapeDuJour(c.etapes, a.jour)) : -1, ici: !jour || a.jour === jour, ouvrir: () => editerActivite(c, a) })),
  ...c.reservations.map(r => ({ genre: 'reservation', id: r.id, l: r, titre: r.titre, sous: `${cal.TYPES[r.type][0]}, ${cal.jourCourt(r.debut)}`, type: r.type, couleur: c.etapes.indexOf(cal.etapeDuJour(c.etapes, r.debut)), ici: !jour || r.debut <= jour && jour <= (r.fin || r.debut), ouvrir: () => ouvrirReservation(c, r) })),
].filter(x => x.l.lat != null && x.ici);

function preparer(c) {
  if (vue?.voyage === c.v.id) return vue;
  vue?.instance?.carte.remove();
  const element = h('div', { className: 'carte' }), fiche = h('div', { className: 'fiche', hidden: true });
  const choix = h('select', { 'aria-label': 'Jour affiché', onchange: () => { vue.cadre = ''; remplir(vue.c); } });
  vue = { voyage: c.v.id, element, fiche, choix, bloc: h('div', { className: 'bloc-carte' }, element, h('div', { className: 'filtre' }, choix), fiche), marques: [], cadre: '' };
  const moi = vue;
  creer(element, { center: [5, 45], zoom: 3 }).then(i => {
    moi.instance = i;
    i.carte.on('load', () => { moi.pret = true; if (moi === vue) remplir(moi.c); });
    i.carte.on('click', () => { fiche.hidden = true; });
    i.carte.on('error', e => console.warn('carte', e.error?.message));
    new ResizeObserver(() => i.carte.resize()).observe(element);
  }).catch(e => { console.error(e); moi.echec = true; if (moi === vue) remplir(moi.c); });
  return vue;
}
function remplir(c) {
  const v = vue, jour = c.jours.includes(v.choix.value) ? v.choix.value : '';
  v.c = c;
  v.choix.replaceChildren(h('option', { value: '' }, 'Tout le voyage'), ...c.jours.map(j => h('option', { value: j, selected: j === jour }, cal.jourLong(j))));
  const lieux = lieuxDe(c, jour);
  const montrer = x => { v.fiche.hidden = false; v.fiche.replaceChildren(h('div', {}, h('b', {}, x.titre), h('small', {}, x.sous)), allerA(x.l), c.ecrire && h('button', { onclick: tenter(x.ouvrir) }, 'Modifier'), h('button', { className: 'rond', 'aria-label': 'Fermer', onclick: () => { v.fiche.hidden = true; } }, icone('fermer'))); };
  if (v.echec) {
    v.element.replaceChildren(h('div', { className: 'repli' }, h('p', {}, 'La carte ne peut pas s’afficher ici ou sans réseau. Voici les lieux du voyage :'), h('ul', {}, lieux.map(x => h('li', {}, h('div', {}, h('b', {}, x.titre), h('small', {}, x.sous)), allerA(x.l)))), h('button', { onclick: () => { const p = v.bloc.parentNode; vue = null; if (p) poserCarte(p, c); } }, 'Réessayer')));
    return;
  }
  if (!v.pret) return;
  const { m, carte } = v.instance;
  v.marques.forEach(x => x.remove());
  v.marques = lieux.map(x => {
    const e = h('button', { className: `marque ${x.genre} ${x.couleur < 0 ? 'libre' : 'c' + x.couleur % cal.COULEURS}`, 'aria-label': x.titre, onclick: ev => { ev.stopPropagation(); montrer(x); } }, x.genre === 'etape' ? String(x.texte) : x.genre === 'reservation' ? icone(x.type) : null);
    return new m.Marker({ element: e }).setLngLat([x.l.lon, x.l.lat]).addTo(carte);
  });
  const e = c.etapes.filter(e => e.lat != null);
  const donnees = { type: 'FeatureCollection', features: e.slice(1).map((b, i) => ({ type: 'Feature', properties: { couleur: TEINTES[c.etapes.indexOf(b) % cal.COULEURS] }, geometry: { type: 'LineString', coordinates: [[e[i].lon, e[i].lat], [b.lon, b.lat]] } })) };
  if (carte.getSource('ligne')) carte.getSource('ligne').setData(donnees);
  else {
    carte.addSource('ligne', { type: 'geojson', data: donnees });
    carte.addLayer({ id: 'ligne-bord', type: 'line', source: 'ligne', layout: { 'line-cap': 'round' }, paint: { 'line-color': '#fff', 'line-width': 9 } });
    carte.addLayer({ id: 'ligne', type: 'line', source: 'ligne', layout: { 'line-cap': 'round' }, paint: { 'line-color': ['get', 'couleur'], 'line-width': 5 } });
  }
  const cadre = jour + lieux.map(x => x.l.lat + ',' + x.l.lon).join();
  if (lieux.length && cadre !== v.cadre) { v.cadre = cadre; const b = new m.LngLatBounds(); lieux.forEach(x => b.extend([x.l.lon, x.l.lat])); carte.fitBounds(b, { padding: { top: 90, bottom: 90, left: 50, right: 50 }, maxZoom: 13, duration: 0 }); }
}
export function poserCarte(ou, c) {
  const v = preparer(c);
  if (v.bloc.parentNode !== ou) ou.replaceChildren(v.bloc);
  remplir(c);
}
export function ecranCarte(c) {
  const zone = h('div', { className: 'plein' });
  poserCarte(zone, c);
  return [teteVoyage(c), !c.lieux.length && h('p', { className: 'avis' }, 'Aucun lieu placé. Ajoutez une étape ou un lieu à une activité pour le voir ici.'), zone];
}
// Petite carte dans un formulaire : on déplace la carte sous le repère central.
export async function choisirSurCarte(zone, depart, precis) {
  const element = h('div', { className: 'carte petite' });
  return new Promise((ok, ko) => {
    let i;
    const finir = v => { i?.carte.remove(); zone.replaceChildren(); ok(v); };
    zone.replaceChildren(element, h('div', { className: 'pied' }, h('button', { type: 'button', onclick: () => finir(null) }, 'Annuler'), h('button', { type: 'button', className: 'principal', onclick: () => { if (!i) return; const c = i.carte.getCenter().wrap(); finir({ lat: +c.lat.toFixed(6), lon: +c.lng.toFixed(6) }); } }, 'Placer ici')));
    creer(element, { center: depart ? [depart.lon, depart.lat] : [5, 45], zoom: precis ? 15 : depart ? 11 : 3 }).then(x => { i = x; element.append(h('div', { className: 'viseur' }, icone('lieu'))); if (!element.isConnected) finir(null); })
      .catch(e => { zone.replaceChildren(); ko(new Error('La carte ne peut pas s’afficher sans réseau.')); console.error(e); });
  });
}
