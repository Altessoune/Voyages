// Météo (Open-Meteo) et taux de change (Frankfurter), gardés sur l'appareil pour rester lisibles sans réseau.
import { app } from './etat.js';
import { aujourdhui, plus, etapeDuJour } from './calendrier.js';

const HEURE = 3600000, encours = new Set(), echecs = new Map();
// Une seule demande à la fois par clé, et pas de nouvel essai pendant dix minutes après un échec.
async function rafraichir(cle, garde, lire) {
  if (!navigator.onLine || encours.has(cle) || Date.now() - (echecs.get(cle) || 0) < HEURE / 6) return;
  if (garde && Date.now() - garde.quand < 3 * HEURE) return;
  encours.add(cle);
  try { await app.base.regler(cle, { quand: Date.now(), ...await lire() }); await app.actualiser?.(); }
  catch (e) { echecs.set(cle, Date.now()); console.warn('Service indisponible', cle, e.message); }
  finally { encours.delete(cle); }
}
const json = async u => { const r = await fetch(u); if (!r.ok) throw new Error('réponse ' + r.status); return r.json(); };

// ---------- Météo ----------
export const HORIZON = 15; // jours de prévision après aujourd'hui
// Position arrondie à un kilomètre environ : inutile d'en dire plus.
const cleMeteo = e => `meteo:${e.lat.toFixed(2)},${e.lon.toFixed(2)}`;
const CIEL = [[1, 'soleil', 'Ensoleillé'], [2, 'eclaircies', 'Éclaircies'], [3, 'nuage', 'Couvert'], [48, 'brouillard', 'Brouillard'], [67, 'pluie', 'Pluie'], [77, 'neige', 'Neige'], [82, 'pluie', 'Averses'], [86, 'neige', 'Averses de neige'], [99, 'orage', 'Orage']];
export const ciel = code => { const [, icone, nom] = CIEL.find(([max]) => code <= max) || CIEL.at(-1); return { icone, nom }; };
export function demanderMeteo(c) {
  const j = aujourdhui(), limite = plus(j, HORIZON);
  for (const e of c.etapes) if (e.lat != null && e.depart >= j && e.arrivee <= limite) {
    const cle = cleMeteo(e);
    rafraichir(cle, app.meteo[cle], async () => {
      const d = (await json(`https://api.open-meteo.com/v1/forecast?latitude=${e.lat.toFixed(2)}&longitude=${e.lon.toFixed(2)}&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=${HORIZON + 1}`)).daily;
      return { jours: Object.fromEntries(d.time.map((t, i) => [t, { code: d.weather_code[i], max: d.temperature_2m_max[i], min: d.temperature_2m_min[i], pluie: d.precipitation_probability_max[i] }]).filter(([, x]) => x.code != null && x.max != null)) };
    });
  }
}
// Une prévision vieille de plus de cinq jours ne vaut plus rien : on ne l'affiche pas.
export function meteoDu(c, jour) {
  const e = etapeDuJour(c.etapes, jour), m = e?.lat != null && app.meteo[cleMeteo(e)];
  return m && jour >= aujourdhui() && Date.now() - m.quand < 120 * HEURE ? m.jours[jour] : undefined;
}

// ---------- Taux ----------
export const demanderTaux = () => rafraichir('taux', app.taux, async () => ({ valeurs: Object.fromEntries((await json('https://api.frankfurter.dev/v2/rates?base=EUR')).map(x => [x.quote, x.rate])) }));
// Valeur d'une unité de « de » dans « vers », ou null si on ne la connaît pas.
export function taux(de, vers) {
  if (de === vers) return 1;
  const t = { ...app.taux?.valeurs, EUR: 1 };
  return t[de] && t[vers] ? +(t[vers] / t[de]).toPrecision(6) : null;
}
