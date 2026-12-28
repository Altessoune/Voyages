import { app, voyage, voyages } from '../etat.js';
import { h, icone, dialogue, formulaire, changements, dire, tenter, confirmer, pluriel, memoireFragile } from '../ui.js';
import { aujourdhui, plus, periode, ecart, COULEURS } from '../calendrier.js';
import { etatSynchro } from '../app.js';
import { proposerCompte } from './compte.js';

// Le voyage en une ligne : un tronçon par étape, long comme sa durée.
export function ligne(c) {
  if (!c.etapes.length) return h('div', { className: 'ligne vierge', 'aria-hidden': 'true' }, h('i', {}), h('i', {}));
  return h('div', { className: 'ligne', 'aria-hidden': 'true' }, c.etapes.map((e, i) => { const s = h('span', { className: 'c' + i % COULEURS }, h('b', {}, e.nom)); s.style.flexGrow = Math.max(1, ecart(e.arrivee, e.depart)); return s; }));
}
const echeance = v => {
  const j = aujourdhui(), avant = ecart(j, v.debut);
  return avant > 0 ? (avant === 1 ? 'Départ demain' : `Départ dans ${avant} jours`) : v.fin >= j ? `Jour ${1 - avant}` : 'Terminé';
};
export function ecranVoyages(introuvable) {
  const j = aujourdhui(), l = voyages(), avenir = l.filter(v => v.fin >= j), passes = l.filter(v => v.fin < j).reverse();
  const carte = v => { const c = voyage(v.id); return h('a', { className: 'voyage', href: `#/v/${v.id}/itineraire` }, h('div', {}, h('h2', {}, v.titre), h('p', {}, periode(v.debut, v.fin))), h('strong', {}, v.detache ? 'Plus partagé' : echeance(v)), ligne(c)); };
  return [
    h('header', { className: 'tete' }, h('h1', {}, 'Voyages'), etatSynchro(), h('a', { className: 'rond', href: '#/compte', 'aria-label': app.moi ? 'Mon compte' : 'Compte et réglages' }, icone(app.moi ? 'voyageurs' : 'reglages'))),
    introuvable && h('p', { className: 'avis' }, 'Ce voyage n’est pas sur cet appareil. ', app.moi ? 'Il a peut-être été supprimé.' : 'Connectez-vous pour le retrouver.'),
    memoireFragile() && !app.moi && l.length > 0 && h('p', { className: 'avis' }, 'Ce navigateur peut effacer vos voyages après une semaine sans visite. Installez l’application pour les garder : Partager, puis « Sur l’écran d’accueil » ou « Ajouter au Dock ».'),
    !l.length && h('div', { className: 'vide' }, h('div', { className: 'ligne vierge', 'aria-hidden': 'true' }, h('i', {}), h('i', {}), h('i', {})), h('h2', {}, 'Où allez-vous ?'), h('p', {}, 'Donnez un nom et des dates. Les étapes, les billets et les idées viendront ensuite.')),
    h('div', { className: 'actions' }, h('button', { className: 'principal', onclick: tenter(nouveau) }, icone('plus'), 'Créer un voyage'), app.serveur && h('button', { onclick: tenter(() => rejoindre('')) }, 'Rejoindre avec un code')),
    avenir.length > 0 && h('section', { className: 'liste' }, avenir.map(carte)),
    passes.length > 0 && h('section', { className: 'liste' }, h('h2', { className: 'titre-section' }, 'Voyages passés'), passes.map(carte)),
  ];
}
const CHAMPS = [{ cle: 'titre', nom: 'Nom du voyage', requis: true, max: 120 }, { cle: 'debut', nom: 'Départ', type: 'date', requis: true, demi: true }, { cle: 'fin', nom: 'Retour', type: 'date', requis: true, demi: true }];
const controle = v => v.fin < v.debut ? 'Le retour doit être après le départ.' : ecart(v.debut, v.fin) > 365 ? 'Un voyage peut durer un an au plus.' : null;
async function nouveau() {
  const v = await formulaire('Nouveau voyage', CHAMPS, { debut: plus(aujourdhui(), 30), fin: plus(aujourdhui(), 36) }, { valider: 'Créer le voyage', controle });
  if (!v) return;
  const id = crypto.randomUUID();
  await app.donnees.creer('voyages', { id, ...v, note: '' });
  location.hash = `#/v/${id}/itineraire`;
}
export async function modifierVoyage(c) {
  const createur = c.role === 'proprietaire';
  const v = await formulaire('Modifier le voyage', [...CHAMPS, { cle: 'note', nom: 'Notes', type: 'note' }], c.v, { controle, extra: createur && (finir => h('button', { type: 'button', className: 'danger discret', onclick: () => finir('supprimer') }, 'Supprimer le voyage')) });
  if (!v) return;
  if (v === 'supprimer') {
    if (!await confirmer('Supprimer ce voyage ?', `« ${c.v.titre} », son programme et ses documents disparaîtront${c.membres.length > 1 ? ' pour tous les voyageurs' : ''}.`, 'Supprimer')) return;
    const annuler = await app.donnees.supprimer('voyages', c.v);
    location.hash = '#/';
    return dire('Voyage supprimé.', ['Annuler', annuler]);
  }
  const ch = changements(c.v, v), n = ecart(c.v.debut, v.debut);
  if (ch.debut || ch.fin) Object.assign(ch, { debut: v.debut, fin: v.fin });
  if (!Object.keys(ch).length) return;
  const actions = [{ table: 'voyages', id: c.v.id, champs: ch }];
  if (n && (c.etapes.length || c.reservations.length || c.activites.some(a => a.jour))) {
    const sens = `${pluriel(Math.abs(n), 'jour')} plus ${n > 0 ? 'tard' : 'tôt'}`;
    const r = await dialogue('Décaler le programme ?', finir => [h('p', {}, `Le départ est maintenant ${sens}. Les étapes, activités et réservations peuvent suivre.`), h('div', { className: 'pied' }, h('button', { type: 'button', onclick: () => finir('non') }, 'Garder les dates'), h('button', { type: 'button', className: 'principal', onclick: () => finir('oui') }, 'Tout décaler'))]);
    if (!r) return;
    if (r === 'oui') {
      c.etapes.forEach(e => actions.push({ table: 'etapes', id: e.id, champs: { arrivee: plus(e.arrivee, n), depart: plus(e.depart, n) } }));
      c.activites.filter(a => a.jour).forEach(a => actions.push({ table: 'activites', id: a.id, champs: { jour: plus(a.jour, n) } }));
      c.reservations.forEach(r => actions.push({ table: 'reservations', id: r.id, champs: { debut: plus(r.debut, n), fin: r.fin ? plus(r.fin, n) : null } }));
    }
  }
  await app.donnees.agir(actions);
}
export async function rejoindre(code) {
  if (!app.moi) return proposerCompte(code ? '#/rejoindre/' + code : '');
  let id;
  const v = await formulaire('Rejoindre un voyage', [{ cle: 'code', nom: 'Code d’invitation', requis: true, max: 20, aide: 'Douze lettres et chiffres, donnés par le créateur du voyage.' }], { code }, { valider: 'Rejoindre', controle: async v => { id = await app.serveur.rejoindre(v.code); } });
  if (!v) return;
  await app.sync.synchroniser(); await app.sync.synchroniser();
  location.hash = `#/v/${id}/itineraire`;
}
export function ecranRejoindre(code) {
  return [h('header', { className: 'tete' }, h('a', { className: 'rond', href: '#/', 'aria-label': 'Mes voyages' }, icone('retour')), h('h1', {}, 'Invitation')),
    h('div', { className: 'vide' }, h('h2', {}, 'On vous invite à un voyage'), h('p', {}, app.serveur ? 'Rejoignez-le pour voir le programme, la carte et les documents.' : 'Une connexion est nécessaire pour rejoindre ce voyage.'),
      app.serveur && h('button', { className: 'principal', onclick: tenter(() => rejoindre(decodeURIComponent(code || ''))) }, app.moi ? 'Rejoindre le voyage' : 'Se connecter ou créer un compte'),
      h('p', {}, h('small', {}, 'Vous utilisez déjà l’application installée sur ce téléphone ? Ouvrez-la et saisissez-y ce code : ', h('b', { className: 'code' }, code || ''))))];
}
