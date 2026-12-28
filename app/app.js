import { ouvrir } from './db.js';
import { creerDonnees } from './donnees.js';
import { creerSynchro } from './sync.js';
import { creerServeur } from './serveur.js';
import { app, relire, voyage } from './etat.js';
import { $, h, dire, icone, pluriel, tenter } from './ui.js';
import { ecranVoyages, ecranRejoindre } from './ecrans/voyages.js';
import { ecranItineraire, enDeplacement } from './ecrans/itineraire.js';
import { ecranCarte, poserCarte } from './ecrans/carte.js';
import { ecranDocuments } from './ecrans/documents.js';
import { ecranDepenses } from './ecrans/depenses.js';
import { ecranBagages } from './ecrans/bagages.js';
import { ecranCaptures, lireCaptures } from './ecrans/captures.js';
import { ecranVoyageurs } from './ecrans/voyageurs.js';
import { ecranCompte } from './ecrans/compte.js';

const ECRANS = { itineraire: ['Itinéraire', ecranItineraire], carte: ['Carte', ecranCarte], documents: ['Documents', ecranDocuments], depenses: ['Dépenses', ecranDepenses], bagages: ['Bagages', ecranBagages], voyageurs: ['Voyageurs', ecranVoyageurs] };
const CAPTURES = ['Captures', ecranCaptures]; // ouvert depuis l'itinéraire, hors du menu
const large = matchMedia('(min-width: 960px)');
let affiche = '';

export function dessiner() {
  if (enDeplacement()) return;
  const [zone = '', id, onglet = 'itineraire'] = location.hash.replace(/^#\/?/, '').split('/');
  const c = zone === 'v' && voyage(id), cle = zone + '/' + id + '/' + onglet, defilement = cle === affiche ? scrollY : 0;
  const vue = $('vue');
  // Une mise à jour venue d'un autre appareil ne doit pas faire perdre sa place au clavier.
  const actif = cle === affiche && vue.contains(document.activeElement) && document.activeElement !== vue ? document.activeElement : null;
  const nomDe = e => e.tagName + (e.getAttribute('aria-label') || e.textContent), rangDe = e => [...vue.querySelectorAll('button, a, select, summary, input')].filter(x => nomDe(x) === nomDe(e)).indexOf(e);
  const place = actif && [nomDe(actif), rangDe(actif)], ouverts = cle === affiche && !!vue.querySelector('details[open]');
  document.body.classList.toggle('dans-voyage', !!c);
  vue.classList.toggle('arrivee', cle !== affiche);
  if (c) {
    const e = onglet === 'captures' ? CAPTURES : ECRANS[onglet] || ECRANS.itineraire;
    document.title = `${c.v.titre} – ${e[0]}`;
    $('menu').replaceChildren(h('a', { href: '#/', className: 'accueil' }, icone('retour'), h('span', {}, 'Voyages')), ...Object.entries(ECRANS).map(([k, [nom]]) => h('a', { href: `#/v/${id}/${k}`, 'aria-current': ECRANS[k] === e ? 'page' : null }, icone(k), h('span', {}, nom))));
    vue.replaceChildren(...[e[1](c)].flat(Infinity).filter(Boolean));
    // Grand écran : la carte reste à côté de l'itinéraire.
    const cote = large.matches && e === ECRANS.itineraire;
    $('cote').hidden = !cote;
    if (cote) poserCarte($('cote'), c);
  } else {
    $('menu').replaceChildren(); $('cote').hidden = true;
    document.title = 'Voyages';
    vue.replaceChildren(...[zone === 'compte' ? ecranCompte() : zone === 'rejoindre' ? ecranRejoindre(id) : ecranVoyages(zone === 'v')].flat(Infinity).filter(Boolean));
  }
  if (cle !== affiche) { affiche = cle; vue.focus({ preventScroll: true }); }
  if (ouverts) vue.querySelectorAll('details').forEach(d => { d.open = true; });
  if (place) [...vue.querySelectorAll('button, a, select, summary, input')].filter(e => nomDe(e) === place[0])[place[1]]?.focus({ preventScroll: true });
  scrollTo(0, defilement);
}
let demande;
export const actualiser = async () => { await relire(); cancelAnimationFrame(demande); dessiner(); lireCaptures(); };
app.actualiser = actualiser;

const demarrer = tenter(async () => {
  try { app.base = await ouvrir(); }
  catch (e) { $('vue').replaceChildren(h('div', { className: 'vide' }, h('h1', {}, 'Stockage indisponible'), h('p', {}, 'L’application garde vos voyages sur cet appareil. Quittez la navigation privée ou libérez de la place, puis rechargez la page.'))); throw e; }
  app.moi = await app.base.reglage('moi', null);
  const canal = 'BroadcastChannel' in self ? new BroadcastChannel('voyages') : null; // autres onglets
  app.donnees = creerDonnees(app.base, async () => { await actualiser(); canal?.postMessage(1); if (app.moi) app.sync?.synchroniser(); });
  if (canal) canal.onmessage = () => actualiser();
  await actualiser();
  addEventListener('hashchange', dessiner);
  large.addEventListener('change', dessiner);
  navigator.storage?.persist?.().catch(() => {});
  if ('serviceWorker' in navigator && (location.hostname !== 'localhost' && location.hostname !== '127.0.0.1' || localStorage.getItem('sw'))) navigator.serviceWorker.register('sw.js').catch(console.error);

  app.serveur = await creerServeur().catch(e => { console.error(e); return null; });
  if (!app.serveur) return dessiner();
  app.sync = creerSynchro({
    base: app.base, serveur: app.serveur, dire,
    changer: async quoi => { if (quoi === 'donnees') canal?.postMessage(1); await actualiser(); },
    verrou: f => navigator.locks ? navigator.locks.request('voyages-sync', f) : f(),
  });
  let attente;
  const bientot = () => { clearTimeout(attente); attente = setTimeout(() => { if (app.moi) app.sync.synchroniser(); }, 300); };
  app.brancher = () => { app.serveur.ecouter(bientot); bientot(); app.serveur.purger().catch(() => {}); };
  addEventListener('online', bientot);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) bientot(); });
  setInterval(() => { if (!document.hidden) bientot(); }, 60000);
  if (app.moi) app.brancher();
  dessiner();
});

// Pastille d'état, présente sur chaque écran.
export function etatSynchro() {
  if (!app.serveur || !app.moi) return null;
  const n = app.attente, p = app.sync.etat.phase;
  const [t, classe] = p === 'session' ? ['Reconnectez-vous', 'alerte'] : p === 'erreur' ? ['Partage en pause', 'alerte'] : p === 'horsligne' || !navigator.onLine ? [n ? `Hors-ligne, ${pluriel(n, 'modification')} en attente` : 'Hors-ligne', 'attente'] : p === 'envoi' && n ? ['Envoi…', 'attente'] : n ? [`${pluriel(n, 'modification')} en attente`, 'attente'] : ['À jour', 'bon'];
  return h('a', { className: 'etat ' + classe, href: '#/compte' }, t);
}
demarrer();
