import { app, voyage } from '../etat.js';
import { h, icone, tenter, dire, confirmer, pluriel } from '../ui.js';
import * as cal from '../calendrier.js';
import { surOrdinateur, trouverModele, lireCapture, localiser, normaliser } from '../ia.js';
import { teteVoyage, effacer, editerActivite } from './itineraire.js';
import { convertir, voir, ouvrirReservation } from './documents.js';

const NOMS = { lieu: ['Lieu', 'lieu'], restaurant: ['Restaurant', 'couverts'], activite: ['Activité', 'activite'], hotel: ['Hébergement', 'hotel'], vol: ['Vol', 'vol'], train: ['Train ou bus', 'train'], voiture: ['Voiture', 'voiture'] };
const estReservation = p => 'debut' in p, jourDe = p => (estReservation(p) ? p.debut : p.jour) || '';
export const aTrier = c => c.captures.reduce((n, d) => n + (d.lecture?.length || 0), 0);

// ---------- Lecture par l'IA de l'ordinateur ----------
let lecture = null, reprise = 0;
const enAttente = () => app.tables.documents.filter(d => d.a_trier && !d.lecture && voyage(d.voyage)?.ecrire);
export async function lireCaptures(demandee = false) {
  if (lecture || !demandee && (!app.ia || Date.now() < reprise || !enAttente().length)) return;
  lecture = { fait: 0 };
  const travail = async verrou => {
    if (!verrou) { if (demandee) dire('Un autre onglet lit déjà les captures.'); return; }
    try {
      app.actualiser();
      const modele = await trouverModele();
      for (let d; (d = enAttente()[0]);) {
        const c = voyage(d.voyage), f = await app.base.un('fichiers', d.id) || await app.sync.telecharger(d);
        const l = await localiser(await lireCapture(modele, f.octets, c.v), c.etapes);
        lecture.fait++;
        await app.base.regler('ia', true); // désormais, les captures reçues sont lues dès l'ouverture sur cet ordinateur
        await app.donnees.modifier('documents', d.id, { lecture: l });
      }
    } catch (e) {
      reprise = Date.now() + 300000;
      console.warn('Captures', e);
      if (demandee) throw e.name === 'TimeoutError' ? new Error('L’IA met trop de temps à répondre. Fermez les jeux ou logiciels lourds, puis réessayez.') : e;
    }
  };
  try { await (navigator.locks ? navigator.locks.request('voyages-ia', { ifAvailable: true }, travail) : travail(true)); }
  finally { lecture = null; app.actualiser(); }
}

// ---------- Écran ----------
export function ecranCaptures(c) {
  const attente = c.captures.filter(d => !d.lecture), vides = c.captures.filter(d => d.lecture && !d.lecture.length), l = c.captures.flatMap(d => (d.lecture || []).map(p => ({ d, p }))), n = l.length;
  const jours = [...new Set(l.map(x => jourDe(x.p)))].sort((a, b) => !a - !b || a.localeCompare(b));
  const e = h('input', { type: 'file', accept: 'image/*', multiple: true, onchange: tenter(async () => { const f = [...e.files]; e.value = ''; await ajouterCaptures(c, f); }) });
  return [teteVoyage(c), h('p', {}, h('a', { href: `#/v/${c.v.id}/itineraire` }, 'Retour à l’itinéraire')), h('h2', { className: 'titre-section' }, 'Captures d’écran'),
    h('p', {}, 'Ajoutez vos captures Instagram, TikTok, Google Maps ou de réservations. L’IA de votre ordinateur y cherche les lieux et les dates, puis vous choisissez ce qui entre dans le voyage.'),
    c.ecrire && h('div', { className: 'actions' }, h('label', { className: 'bouton principal fichier' }, icone('plus'), 'Ajouter des captures', e)),
    attente.length > 0 && blocAttente(c, attente),
    n > 0 && h('section', { className: 'propositions' }, h('h2', { className: 'titre-section' }, pluriel(n, 'proposition')), c.ecrire && n > 1 && h('div', { className: 'actions' }, h('button', { onclick: tenter(() => toutAjouter(c, l)) }, 'Tout ajouter')),
      jours.map(j => [h('h3', {}, j ? cal.jourLong(j) : 'Sans date', j && (j < c.v.debut || j > c.v.fin) && h('small', {}, ' hors des dates du voyage')), h('ul', {}, l.filter(x => jourDe(x.p) === j).map(x => proposition(c, x)))])),
    vides.length > 0 && h('section', { className: 'propositions' }, h('h2', { className: 'titre-section' }, 'Rien trouvé'), h('ul', {}, vides.map(d => h('li', {}, h('div', { className: 'quoi' }, h('b', {}, d.nom), h('small', {}, 'Aucun lieu ni réservation reconnu.')), h('div', { className: 'choix' }, boutonVoir(c, d), c.ecrire && h('button', { onclick: tenter(() => app.donnees.modifier('documents', d.id, { lecture: null })) }, 'Relire'), c.ecrire && jeter(d))))))];
}
const boutonVoir = (c, d) => h('button', { className: 'discret', 'aria-label': 'Voir la capture ' + d.nom, onclick: tenter(() => voir(c, d)) }, 'Voir la capture');
const jeter = d => h('button', { className: 'danger discret', 'aria-label': 'Supprimer ' + d.nom, onclick: tenter(() => effacer('documents', d, 'Capture supprimée.')) }, 'Supprimer');
function blocAttente(c, l) {
  const pc = surOrdinateur();
  return h('section', { className: 'bloc' }, h('h2', {}, pluriel(l.length, 'capture') + ' à lire'),
    lecture ? h('p', { role: 'status' }, `Lecture en cours${lecture.fait ? `, ${pluriel(lecture.fait, 'capture lue', 'captures lues')}` : ''}. La première peut prendre une à deux minutes.`)
      : h('p', {}, pc ? 'L’IA installée sur cet ordinateur peut les lire maintenant.' : app.moi ? 'Elles seront lues à la prochaine ouverture de l’application sur l’ordinateur équipé de l’IA. Les propositions apparaîtront ensuite ici.' : 'Créez un compte pour que votre ordinateur puisse les recevoir et les lire.'),
    c.ecrire && pc && !lecture && h('div', { className: 'actions' }, h('button', { className: 'principal', onclick: tenter(() => lireCaptures(true)) }, 'Lire les captures')),
    h('ul', { className: 'docs' }, l.map(d => h('li', {}, h('span', { className: 'quoi' }, d.nom), boutonVoir(c, d), c.ecrire && !lecture && jeter(d)))));
}
const dejaLa = (c, p) => [...c.activites, ...c.reservations].some(x => normaliser(x.titre) === normaliser(p.titre));
function proposition(c, { d, p }) {
  const [nom, i] = NOMS[p.genre] || NOMS.lieu, r = estReservation(p);
  const quand = r ? [p.debut && [cal.jourCourt(p.debut), p.heure_debut].filter(Boolean).join(', '), p.fin && [cal.jourCourt(p.fin), p.heure_fin].filter(Boolean).join(', ')].filter(Boolean).join(' – ') : p.heure;
  return h('li', {}, icone(i), h('div', { className: 'quoi' }, h('b', {}, p.titre), h('small', {}, [nom, quand].filter(Boolean).join(', ')), p.lieu && h('small', {}, p.lieu), p.reference && h('small', {}, `Référence : ${p.reference} (à vérifier sur la capture)`), p.note && h('small', {}, p.note),
    dejaLa(c, p) && h('small', { className: 'doit' }, 'Déjà dans le voyage'), r && !p.debut && h('small', { className: 'doit' }, 'Date à compléter'), p.lat == null && !['vol', 'train'].includes(p.genre) && h('small', {}, 'Lieu non trouvé sur la carte')),
  h('div', { className: 'choix' }, c.ecrire && [h('button', { className: 'principal', 'aria-label': 'Ajouter ' + p.titre, onclick: tenter(() => r && !p.debut ? corriger(c, d, p) : accepter(c, [{ d, p }])) }, 'Ajouter'), h('button', { 'aria-label': 'Corriger ' + p.titre, onclick: tenter(() => corriger(c, d, p)) }, 'Corriger'), h('button', { className: 'discret', 'aria-label': 'Ignorer ' + p.titre, onclick: tenter(() => ignorer(d, p)) }, 'Ignorer')], boutonVoir(c, d)));
}

// ---------- Tri ----------
// Retire des propositions de leurs captures. Une capture entièrement triée est supprimée, sauf si elle a donné une réservation :
// elle y reste jointe, car l'IA peut se tromper d'un chiffre dans une référence.
// reservations : proposition → identifiant de la réservation créée
function retirer(l, reservations = new Map()) {
  const actions = [];
  for (const d of new Set(l.map(x => x.d))) {
    const ids = new Set(l.filter(x => x.d === d).map(x => x.p.id)), reste = (d.lecture || []).filter(p => !ids.has(p.id));
    const x = l.find(x => x.d === d && reservations.has(x.p)), r = x ? reservations.get(x.p) : app.tables.reservations.some(r => r.id === d.reservation) ? d.reservation : null;
    actions.push({ table: 'documents', id: d.id, champs: { lecture: reste, ...(x && { reservation: r, nom: `Capture : ${x.p.titre}`.slice(0, 200) }), ...(!reste.length && (r ? { a_trier: false } : { supprime_a: new Date().toISOString() })) } });
  }
  return actions;
}
export function creations(c, l) {
  const actions = [], activites = [...c.activites];
  for (const { p } of l) {
    const commun = { id: crypto.randomUUID(), voyage: c.v.id, titre: p.titre, lieu: p.lieu, lat: p.lat, lon: p.lon, note: p.note };
    if (estReservation(p)) { actions.push({ table: 'reservations', creer: { ...commun, type: p.genre, debut: p.debut, heure_debut: p.heure_debut, fin: p.fin, heure_fin: p.heure_fin, reference: p.reference } }); continue; }
    const a = { ...commun, jour: p.jour, heure: p.heure, ordre: cal.ordrePourHeure(cal.activitesDu(activites, p.jour), p.heure) };
    activites.push(a); actions.push({ table: 'activites', creer: a });
  }
  return actions;
}
async function accepter(c, l) {
  const nouveaux = creations(c, l), reservations = new Map(l.map((x, i) => [x.p, nouveaux[i]]).filter(([, a]) => a.table === 'reservations').map(([p, a]) => [p, a.creer.id]));
  await app.donnees.agir([...nouveaux, ...retirer(l, reservations)]);
  dire(l.length > 1 ? `${l.length} éléments ajoutés au voyage.` : `« ${l[0].p.titre} » est dans le voyage.`);
}
async function toutAjouter(c, l) {
  const bons = l.filter(({ p }) => !(estReservation(p) && !p.debut) && !dejaLa(c, p)), reste = l.length - bons.length;
  if (!bons.length) return dire('Ces propositions demandent une vérification : ouvrez-les une par une.');
  if (await confirmer('Tout ajouter ?', `${pluriel(bons.length, 'proposition entrera', 'propositions entreront')} dans le voyage.${reste ? ` ${pluriel(reste, 'autre reste', 'autres restent')} à vérifier : sans date, ou déjà dans le voyage.` : ''}`, 'Tout ajouter', false)) await accepter(c, bons);
}
async function corriger(c, d, p) {
  const fait = estReservation(p) ? await ouvrirReservation(c, null, { ...p, type: p.genre, debut: p.debut || c.v.debut }) : await editerActivite(c, null, p.jour, p);
  if (fait) await app.donnees.agir(retirer([{ d, p }], new Map(estReservation(p) ? [[p, fait]] : [])));
}
async function ignorer(d, p) {
  const [{ champs }] = retirer([{ d, p }]);
  await app.donnees.modifier('documents', d.id, champs);
  dire(`« ${p.titre} » ignoré.`, ['Annuler', () => app.donnees.agir([{ table: 'documents', id: d.id, ligne: d, champs: { lecture: d.lecture, a_trier: true, supprime_a: null } }])]);
}
async function ajouterCaptures(c, fichiers) {
  let n = 0;
  for (const f of fichiers) {
    const { type, octets } = await convertir(f);
    if (type === 'application/pdf') throw new Error(`« ${f.name} » est un PDF : ajoutez-le plutôt dans Documents.`);
    const id = crypto.randomUUID();
    await app.donnees.creer('documents', { id, voyage: c.v.id, nom: `Capture ${c.captures.length + ++n}`, reservation: null, type, taille: octets.byteLength, a_trier: true, lecture: null }, [{ id, type, octets }]);
  }
  if (n) dire(pluriel(n, 'capture ajoutée', 'captures ajoutées') + '.');
}
