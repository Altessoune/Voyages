import { app } from '../etat.js';
import { h, icone, formulaire, changements, dire, tenter, pluriel } from '../ui.js';
import * as cal from '../calendrier.js';
import { champLieu } from '../lieux.js';
import { ligne, modifierVoyage } from './voyages.js';
import { choisirSurCarte } from './carte.js';
import { ouvrirReservation } from './documents.js';
import { panneauHorsLigne } from './compte.js';
import { ouManger, peutManger } from './manger.js';
import { aTrier } from './captures.js';
import { etatSynchro, dessiner } from '../app.js';
import { demanderMeteo, meteoDu, ciel } from '../services.js';

let glisse = null;
export const enDeplacement = () => !!glisse;

export function teteVoyage(c) {
  return h('header', { className: 'tete-voyage' },
    h('div', { className: 'tete' }, h('a', { className: 'rond vers-voyages', href: '#/', 'aria-label': 'Mes voyages' }, icone('retour')), h('h1', {}, c.v.titre), etatSynchro(), c.ecrire && h('button', { className: 'rond', 'aria-label': 'Modifier le voyage', onclick: tenter(() => modifierVoyage(c)) }, icone('modifier'))),
    h('p', { className: 'dates' }, cal.periode(c.v.debut, c.v.fin), c.role === 'lecteur' && h('span', { className: 'badge' }, c.v.detache ? 'Plus partagé avec vous' : 'Lecture seule')));
}
function blocMeteo(c, j) {
  const m = meteoDu(c, j);
  if (!m) return null;
  const { icone: i, nom } = ciel(m.code), max = Math.round(m.max), min = Math.round(m.min);
  return h('p', { className: 'meteo' }, icone(i), h('span', {}, `${nom}, ${min} à ${max} °C${m.pluie >= 20 && ['pluie', 'orage', 'neige', 'nuage', 'eclaircies'].includes(i) ? `, risque de pluie ${m.pluie} %` : ''}`));
}
const creditMeteo = c => c.jours.some(j => meteoDu(c, j)) && h('p', { className: 'credit' }, h('small', {}, 'Météo : ', h('a', { href: 'https://open-meteo.com/', target: '_blank', rel: 'noopener' }, 'Open-Meteo.com')));
function blocsProgramme(c) {
  demanderMeteo(c);
  let etape = null;
  const blocs = [];
  for (const j of c.jours) {
    const e = cal.etapeDuJour(c.etapes, j), i = c.etapes.indexOf(e);
    if (e && e !== etape) blocs.push(panneau(c, e, i));
    etape = e;
    blocs.push(blocJour(c, j, i));
  }
  return [h('section', { className: 'programme' }, blocs), creditMeteo(c)];
}
export function ecranItineraire(c) {
  const idees = cal.activitesDu(c.activites, null);
  return [teteVoyage(c), ligne(c), c.v.note && h('p', { className: 'note' }, c.v.note),
    h('div', { className: 'actions' }, c.ecrire && h('button', { onclick: tenter(() => editerEtape(c)) }, icone('plus'), 'Étape'), c.ecrire && h('button', { onclick: tenter(() => ouvrirReservation(c)) }, icone('plus'), 'Réservation'), c.ecrire && h('a', { className: 'bouton', href: `#/v/${c.v.id}/captures` }, icone('capture'), aTrier(c) ? `Captures : ${aTrier(c)} à trier` : 'Captures'), h('button', { onclick: tenter(() => panneauHorsLigne(c)) }, icone('telephone'), app.horsligne[c.v.id] ? 'Hors-ligne' : 'Préparer hors-ligne')),
    !c.etapes.length && c.ecrire && h('p', { className: 'avis' }, 'Commencez par vos étapes : chaque ville où vous dormez donne sa couleur aux jours et à la carte.'),
    blocsProgramme(c),
    h('section', { className: 'idees', 'data-jour': '' }, h('h2', {}, 'À voir'), h('p', {}, h('small', {}, c.ecrire ? 'Vos idées sans date. Glissez-les vers un jour avec la poignée.' : 'Les idées sans date.')), h('ol', {}, idees.map(a => rang(c, { activite: a, heure: '' }))), c.ecrire && ajout(c, null)),
  ];
}
const panneau = (c, e, i) => {
  const n = cal.ecart(e.arrivee, e.depart);
  return h(c.ecrire ? 'button' : 'div', { className: 'panneau c' + i % cal.COULEURS, id: 'l-' + e.id, onclick: c.ecrire ? tenter(() => editerEtape(c, e)) : null }, h('span', { className: 'numero' }, i + 1), h('span', {}, h('b', {}, e.nom), h('small', {}, `${cal.jourCourt(e.arrivee)} – ${cal.jourCourt(e.depart)}, ${n ? pluriel(n, 'nuit') : 'de passage'}`), e.note && h('small', {}, e.note)));
};
function blocJour(c, j, i) {
  const n = cal.ecart(c.v.debut, j) + 1, hors = j < c.v.debut || j > c.v.fin;
  return h('section', { className: 'jour ' + (i < 0 ? 'sans-etape' : 'c' + i % cal.COULEURS) + (j === cal.aujourdhui() ? ' courant' : ''), 'data-jour': j },
    h('h3', {}, h('span', { className: 'station' }), cal.jourLong(j), h('small', {}, hors ? 'hors des dates du voyage' : j === cal.aujourdhui() ? 'aujourd’hui' : 'jour ' + n)),
    blocMeteo(c, j), h('ol', {}, cal.programme(c.activites, c.reservations, j).map(x => rang(c, x))), h('div', { className: 'ajouts' }, c.ecrire && ajout(c, j), peutManger(c, j) && h('button', { className: 'ajout', 'aria-label': 'Où manger, ' + cal.jourLong(j), onclick: tenter(() => ouManger(c, j)) }, icone('couverts'), 'Où manger ?')));
}
const ajout = (c, j) => h('button', { className: 'ajout', onclick: tenter(() => editerActivite(c, null, j)) }, icone('plus'), j ? 'Ajouter une activité' : 'Ajouter une idée');
function rang(c, x) {
  if (x.reservation) {
    const r = x.reservation, n = c.documents.filter(d => d.reservation === r.id).length;
    return h('li', { className: 'arret reserve' }, h('time', {}, x.heure), h('span', { className: 'point' }, icone(r.type)), h('button', { className: 'contenu', onclick: tenter(() => ouvrirReservation(c, r)) }, h('b', {}, r.titre), h('small', {}, [x.moment, r.reference, n && pluriel(n, 'document')].filter(Boolean).join(', '))));
  }
  const a = x.activite, contenu = [h('b', {}, a.titre), (a.lieu || a.note) && h('small', {}, [a.lieu.split(',')[0], a.note].filter(Boolean).join('. '))];
  return h('li', { className: 'arret', 'data-id': a.id, id: 'l-' + a.id }, h('time', {}, a.heure), h('span', { className: 'point' }),
    c.ecrire ? h('button', { className: 'contenu', onclick: tenter(() => editerActivite(c, a)) }, contenu) : h('div', { className: 'contenu' }, contenu),
    c.ecrire && h('button', { className: 'poignee', 'aria-label': `Déplacer ${a.titre} : flèches haut et bas`, onpointerdown: ev => saisir(ev, c, a), onkeydown: ev => { const d = { ArrowUp: -1, ArrowDown: 1 }[ev.key]; if (d) { ev.preventDefault(); tenter(() => decaler(c, a, d, true))(); } } }, icone('poignee')));
}

// ---------- Déplacement ----------
async function placer(c, a, jour, index) {
  const liste = cal.activitesDu(c.activites, jour).filter(x => x.id !== a.id), avant = liste[index - 1]?.ordre, apres = liste[index]?.ordre, ordre = cal.ordreEntre(avant, apres);
  // Plus de place entre deux nombres trop proches : on renumérote le jour.
  if (ordre === avant || ordre === apres || avant === apres && avant != null) {
    liste.splice(index, 0, a);
    return app.donnees.agir(liste.map((x, i) => ({ table: 'activites', id: x.id, champs: { ordre: i + 1, ...(x.id === a.id && { jour }) } })));
  }
  if ((a.jour || null) === jour && cal.activitesDu(c.activites, jour).indexOf(a) === index) return;
  await app.donnees.modifier('activites', a.id, { ordre, ...((a.jour || null) !== jour && { jour }) });
}
async function decaler(c, a, sens, suivre) {
  const jour = a.jour || null, l = cal.activitesDu(c.activites, jour), i = l.indexOf(a) + sens, jours = [...c.jours, null];
  if (i >= 0 && i < l.length) await placer(c, a, jour, i);
  else { const k = jours.indexOf(jour) + sens; if (k < 0 || k >= jours.length) return; await placer(c, a, jours[k], sens > 0 ? 0 : cal.activitesDu(c.activites, jours[k]).length); }
  if (suivre) document.querySelector(`[data-id="${a.id}"] .poignee`)?.focus();
}
function saisir(ev, c, a) {
  if (ev.button || glisse) return;
  ev.preventDefault();
  const li = ev.currentTarget.closest('li'), r = li.getBoundingClientRect(), dy = ev.clientY - r.top;
  const fantome = li.cloneNode(true); fantome.removeAttribute('id'); fantome.className += ' fantome'; fantome.style.width = r.width + 'px'; fantome.style.left = r.left + 'px'; fantome.style.top = r.top + 'px';
  document.body.append(fantome); li.classList.add('origine');
  let y = ev.clientY, x = ev.clientX, image;
  glisse = a;
  const suivre = () => {
    const bord = 90, v = y < bord ? y - bord : y > innerHeight - bord ? y - innerHeight + bord : 0;
    if (v) scrollBy(0, v / 5);
    fantome.style.top = y - dy + 'px';
    const zone = document.elementsFromPoint(Math.min(Math.max(x, r.left + 5), r.right - 5), y).find(e => e.dataset?.jour !== undefined);
    if (zone) {
      const ol = zone.querySelector('ol'), suivant = [...ol.children].find(e => e !== li && y < e.getBoundingClientRect().top + e.offsetHeight / 2);
      if (li.parentNode !== ol || li.nextElementSibling !== (suivant || null)) ol.insertBefore(li, suivant || null);
    }
    image = requestAnimationFrame(suivre);
  };
  const bouger = e => { if (e.pointerId === ev.pointerId) { x = e.clientX; y = e.clientY; } };
  const finir = async (e, annule) => {
    if (e.pointerId !== undefined && e.pointerId !== ev.pointerId) return;
    cancelAnimationFrame(image); arret.abort(); fantome.remove(); glisse = null;
    const zone = li.closest('[data-jour]'), index = [...li.parentNode.querySelectorAll('[data-id]')].indexOf(li);
    if (!annule) await tenter(() => placer(c, a, zone.dataset.jour || null, index))();
    dessiner();
  };
  const arret = new AbortController(), o = { signal: arret.signal };
  addEventListener('pointermove', bouger, o); addEventListener('pointerup', finir, o); addEventListener('pointercancel', e => finir(e, true), o);
  addEventListener('keydown', e => { if (e.key === 'Escape') finir(e, true); }, o);
  addEventListener('touchmove', e => e.preventDefault(), { ...o, passive: false });
  suivre();
}

// ---------- Formulaires ----------
const supprimerBouton = finir => h('button', { type: 'button', className: 'danger discret', onclick: () => finir('supprimer') }, 'Supprimer');
export async function effacer(table, l, texte) { const annuler = await app.donnees.supprimer(table, l); dire(texte, ['Annuler', annuler]); }

export async function editerEtape(c, e) {
  const derniere = c.etapes.at(-1), valeurs = e || { arrivee: derniere?.depart || c.v.debut, depart: derniere && derniere.depart >= c.v.fin ? cal.plus(derniere.depart, 1) : c.v.fin };
  const lieu = champLieu(e || {}, { nom: 'Ville ou lieu', requis: true, choisirSurCarte });
  const v = await formulaire(e ? 'Modifier l’étape' : 'Nouvelle étape', [lieu, { cle: 'arrivee', nom: 'Arrivée', type: 'date', requis: true, demi: true }, { cle: 'depart', nom: 'Départ', type: 'date', requis: true, demi: true }, { cle: 'note', nom: 'Notes', type: 'note' }], valeurs,
    { valider: e ? 'Enregistrer' : 'Ajouter l’étape', extra: e && supprimerBouton, controle: v => v.depart < v.arrivee ? 'Le départ doit être après l’arrivée.' : null });
  if (!v) return;
  if (v === 'supprimer') return effacer('etapes', e, `Étape « ${e.nom} » supprimée.`);
  v.nom = v.lieu.split(',')[0].trim().slice(0, 200) || v.lieu.slice(0, 200);
  if (!e) return app.donnees.creer('etapes', { id: crypto.randomUUID(), voyage: c.v.id, ...v });
  const ch = changements(e, v); if (Object.keys(ch).length) await app.donnees.modifier('etapes', e.id, ch);
}
export async function editerActivite(c, a, jour, modele) {
  const e = c.etapes.find(e => e.lat != null && cal.etapeDuJour(c.etapes, a?.jour || jour)?.id === e.id) || c.etapes.find(e => e.lat != null);
  const lieu = champLieu(a || modele || {}, { proche: e, choisirSurCarte });
  const jours = [['', 'À voir, sans date'], ...c.jours.map(j => [j, cal.jourLong(j)])];
  const v = await formulaire(a ? 'Modifier l’activité' : jour ? 'Nouvelle activité' : 'Nouvelle idée', [{ cle: 'titre', nom: 'Quoi', requis: true }, lieu, { cle: 'jour', nom: 'Jour', type: 'liste', options: jours, demi: true }, { cle: 'heure', nom: 'Heure (facultatif)', type: 'time', demi: true }, { cle: 'note', nom: 'Notes', type: 'note' }], a || modele || { jour },
    { valider: a ? 'Enregistrer' : 'Ajouter', extra: a && (finir => [supprimerBouton(finir), h('button', { type: 'button', className: 'discret', onclick: () => finir('monter') }, 'Monter'), h('button', { type: 'button', className: 'discret', onclick: () => finir('descendre') }, 'Descendre')]) });
  if (!v) return;
  if (v === 'supprimer') return effacer('activites', a, `« ${a.titre} » supprimé.`);
  if (v === 'monter' || v === 'descendre') return decaler(c, a, v === 'monter' ? -1 : 1);
  v.jour ||= null; if (!v.jour) v.heure = '';
  const voisins = cal.activitesDu(c.activites, v.jour).filter(x => x.id !== a?.id);
  if (!a) { await app.donnees.creer('activites', { id: crypto.randomUUID(), voyage: c.v.id, ...v, ordre: cal.ordrePourHeure(voisins, v.heure) }); return true; }
  const ch = changements(a, v);
  if ('jour' in ch || 'heure' in ch && v.heure) ch.ordre = cal.ordrePourHeure(voisins, v.heure);
  if (Object.keys(ch).length) await app.donnees.modifier('activites', a.id, ch);
}
