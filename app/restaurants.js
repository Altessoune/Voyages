// Restaurants d'OpenStreetMap autour d'un point : Overpass (cuisine, horaires, site), sinon Photon (nom et adresse seulement).
import { programme, etapeDuJour } from './calendrier.js';

// ---------- Où sera-t-on à l'heure du repas ? ----------
const SANS_INTERET = ['vol', 'train', 'voiture'];
// Lieux du jour, dans l'ordre du programme, puis la ville de l'étape.
export function lieuxDuJour(c, jour) {
  const l = programme(c.activites, c.reservations, jour).filter(x => !x.reservation || !SANS_INTERET.includes(x.reservation.type)).map(x => ({ heure: x.heure, l: x.activite || x.reservation })).filter(x => x.l.lat != null).map(x => ({ nom: x.l.titre, heure: x.heure, lat: x.l.lat, lon: x.l.lon }));
  const e = etapeDuJour(c.etapes, jour);
  if (e?.lat != null) l.push({ nom: e.nom, heure: '', lat: e.lat, lon: e.lon });
  return l;
}
// Dernier lieu prévu avant le repas ; à défaut, le premier de la journée, puis la ville.
export function lieuPourRepas(lieux, heure) {
  const avant = lieux.findLastIndex(x => x.heure && x.heure <= heure);
  return avant >= 0 ? avant : lieux.length ? 0 : -1;
}
export function distance(a, b) {
  const r = Math.PI / 180, x = (b.lon - a.lon) * r * Math.cos((a.lat + b.lat) / 2 * r), y = (b.lat - a.lat) * r;
  return Math.hypot(x, y) * 6371000;
}

// ---------- Horaires ----------
const JOURS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
const minutes = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
// Vrai ou faux si les horaires se lisent sans doute possible, null sinon (saisons, jours fériés, texte libre…).
export function ouvert(horaires, jour, heure) {
  if (!horaires) return null;
  if (horaires.trim() === '24/7') return true;
  const j = (new Date(jour + 'T00:00:00Z').getUTCDay() + 6) % 7, m = minutes(heure);
  let plages = null;
  for (const regle of horaires.split(';').map(x => x.trim()).filter(Boolean)) {
    if (/^(PH|SH)(,(PH|SH))* /.test(regle)) continue;
    const r = regle.match(/^(?:((?:Mo|Tu|We|Th|Fr|Sa|Su)(?:-(?:Mo|Tu|We|Th|Fr|Sa|Su))?(?:, ?(?:Mo|Tu|We|Th|Fr|Sa|Su|PH)(?:-(?:Mo|Tu|We|Th|Fr|Sa|Su))?)*) )?(off|closed|\d\d?:\d\d ?- ?\d\d?:\d\d(?:, ?\d\d?:\d\d ?- ?\d\d?:\d\d)*)$/);
    if (!r) return null;
    const concerne = !r[1] || r[1].split(',').some(p => { const [a, b = a] = p.trim().split('-').map(x => JOURS.indexOf(x)); return a >= 0 && (a <= b ? j >= a && j <= b : j >= a || j <= b); });
    if (concerne) plages = /\d/.test(r[2]) ? r[2].split(',').map(p => p.split('-').map(x => minutes(x.trim()))) : [];
  }
  return plages ? plages.some(([a, b]) => m >= a && m < (b <= a ? b + 1440 : b)) : false;
}
const FR = { Mo: 'lun.', Tu: 'mar.', We: 'mer.', Th: 'jeu.', Fr: 'ven.', Sa: 'sam.', Su: 'dim.', PH: 'jours fériés', SH: 'vacances', off: 'fermé', closed: 'fermé' };
export const horairesEnClair = t => t.replace(/\b(Mo|Tu|We|Th|Fr|Sa|Su|PH|SH|off|closed)\b/g, x => FR[x]).replace(/\s*;\s*/g, ' ; ').replace(/,\s*/g, ', ').slice(0, 200);

// ---------- Recherche ----------
export const CUISINES = { african: 'africaine', american: 'américaine', argentinian: 'argentine', asian: 'asiatique', barbecue: 'grillades', brazilian: 'brésilienne', breakfast: 'petit-déjeuner', brunch: 'brunch', burger: 'burgers', chicken: 'poulet', chinese: 'chinoise', couscous: 'couscous', crepe: 'crêpes', ethiopian: 'éthiopienne', fish: 'poisson', french: 'française', fusion: 'fusion', german: 'allemande', greek: 'grecque', grill: 'grillades', ice_cream: 'glaces', indian: 'indienne', international: 'internationale', italian: 'italienne', italian_pizza: 'pizzas', japanese: 'japonaise', kebab: 'kebab', korean: 'coréenne', lebanese: 'libanaise', local: 'régionale', mediterranean: 'méditerranéenne', mexican: 'mexicaine', moroccan: 'marocaine', noodle: 'nouilles', oriental: 'orientale', pasta: 'pâtes', peruvian: 'péruvienne', pizza: 'pizzas', portuguese: 'portugaise', ramen: 'ramen', regional: 'régionale', salad: 'salades', sandwich: 'sandwichs', savoyard: 'savoyarde', seafood: 'fruits de mer', soup: 'soupes', spanish: 'espagnole', steak_house: 'viandes', sushi: 'sushis', tapas: 'tapas', thai: 'thaïlandaise', turkish: 'turque', vegan: 'végane', vegetarian: 'végétarienne', vietnamese: 'vietnamienne' };
const oui = v => v === 'yes' || v === 'only';
// Les fiches sont écrites par des inconnus : seule une vraie adresse web est acceptée comme lien.
const siteSur = u => { try { const x = new URL(/^https?:/i.test(u) ? u : 'https://' + u); return /^https?:$/.test(x.protocol) && x.hostname.includes('.') ? x.href : ''; } catch { return ''; } };
export function lireOverpass(elements, centre) {
  return elements.filter(x => x.tags?.name && !x.tags['disused:amenity']).map(({ tags: t, ...x }) => {
    const p = { lat: x.lat ?? x.center?.lat, lon: x.lon ?? x.center?.lon }, rue = t['addr:street'] ? [t['addr:housenumber'], t['addr:street']].filter(Boolean).join(' ') : '', site = t.website || t['contact:website'] || '';
    return { nom: t.name.slice(0, 150), ...p, distance: distance(centre, p), adresse: [rue, t['addr:city']].filter(Boolean).join(', ').slice(0, 300), cuisines: [...new Set((t.cuisine || '').split(/[;,]/).map(k => CUISINES[k.trim().toLowerCase()]).filter(Boolean))],
      horaires: (t.opening_hours || '').slice(0, 300), site: site && siteSur(site.split(';')[0].trim()), tel: (t.phone || t['contact:phone'] || '').split(';')[0].trim().slice(0, 40), vege: oui(t['diet:vegetarian']) || oui(t['diet:vegan']) };
  }).filter(x => x.lat != null);
}
const memoire = new Map();
async function overpass(p, rayon) {
  const q = `[out:json][timeout:10];nwr[amenity=restaurant][name](around:${rayon},${p.lat},${p.lon});out tags center 400;`;
  const r = await fetch('https://overpass-api.de/api/interpreter', { method: 'POST', body: new URLSearchParams({ data: q }), signal: AbortSignal.timeout(12000) });
  if (!r.ok) throw new Error('Overpass ' + r.status);
  const d = await r.json();
  if (d.remark && !d.elements.length) throw new Error(d.remark); // délai dépassé côté serveur
  return lireOverpass(d.elements, p);
}
async function photon(p, rayon) {
  const r = await fetch(`https://photon.komoot.io/reverse?lat=${p.lat}&lon=${p.lon}&radius=${rayon / 1000}&limit=50&lang=fr&osm_tag=amenity:restaurant`, { signal: AbortSignal.timeout(12000) });
  if (!r.ok) throw new Error('Photon ' + r.status);
  return (await r.json()).features.filter(f => f.properties.name).map(({ properties: q, geometry: { coordinates: [lon, lat] } }) => ({ nom: q.name.slice(0, 150), lat, lon, distance: distance(p, { lat, lon }), adresse: [[q.housenumber, q.street].filter(Boolean).join(' '), q.city].filter(Boolean).join(', '), cuisines: [], horaires: '', site: '', tel: '', vege: false }));
}
// { liste, complet } ; complet est faux quand seuls les noms et adresses sont connus.
export async function chercherRestaurants(lieu) {
  const p = { lat: +lieu.lat.toFixed(3), lon: +lieu.lon.toFixed(3) }, cle = p.lat + ',' + p.lon; // à une centaine de mètres près
  if (memoire.has(cle)) return memoire.get(cle);
  let r;
  for (const [f, complet] of [[overpass, true], [photon, false]]) {
    try {
      let liste = await f(p, 700);
      if (liste.length < 6) liste = await f(p, 4000); // village ou campagne
      r = { complet, liste: liste.sort((a, b) => a.distance - b.distance) };
      break;
    } catch (e) { console.warn('Restaurants', e.message); }
  }
  if (!r) throw Object.assign(new Error('La recherche de restaurants ne répond pas. Réessayez dans un moment.'), navigator.onLine ? {} : { genre: 'reseau' });
  if (r.complet) memoire.set(cle, r);
  return r;
}
