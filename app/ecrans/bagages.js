import { app, nomDe } from '../etat.js';
import { h, icone, formulaire, changements, tenter, dire, pluriel } from '../ui.js';
import * as cal from '../calendrier.js';
import { HORIZON, demanderMeteo, meteoDu, ciel } from '../services.js';
import { teteVoyage, effacer } from './itineraire.js';

const RAYONS = { papiers: 'Papiers et argent', vetements: 'Vêtements', toilette: 'Toilette', sante: 'Santé', appareils: 'Appareils', autre: 'Autres' };
const TYPE = {
  papiers: ['Pièce d’identité ou passeport', 'Carte bancaire', 'Carte européenne d’assurance maladie', 'Attestation d’assurance', 'Permis de conduire'],
  vetements: ['Sous-vêtements', 'Hauts', 'Pantalons ou shorts', 'Pull ou veste', 'Pyjama', 'Chaussures de marche', 'Vêtement de pluie'],
  toilette: ['Brosse à dents et dentifrice', 'Gel douche et shampoing', 'Déodorant'],
  sante: ['Médicaments habituels et ordonnance', 'Pansements', 'Crème solaire'],
  appareils: ['Chargeur de téléphone', 'Batterie externe', 'Adaptateur de prise'],
  autre: ['Lunettes de soleil', 'Gourde', 'Clés de la maison'],
};
let filtre = { voyage: null, qui: '' };
export function ecranBagages(c) {
  demanderMeteo(c);
  if (filtre.voyage !== c.v.id || filtre.qui.length > 1 && !c.personnes.some(p => p.cle === filtre.qui) && filtre.qui !== 'commun') filtre = { voyage: c.v.id, qui: '' };
  const l = c.bagages.filter(b => !filtre.qui || (filtre.qui === 'commun' ? !b.personne : b.personne === filtre.qui)), faits = l.filter(b => b.fait).length, plusieurs = c.personnes.length > 1;
  return [teteVoyage(c), climat(c),
    plusieurs && c.bagages.length > 0 && h('select', { className: 'choix', 'aria-label': 'Afficher les bagages de', onchange: ev => { filtre.qui = ev.target.value; dessinerEncore(); } }, [['', 'Tous les bagages'], ['commun', 'Pour le groupe'], ...c.personnes.map(p => [p.cle, `À prendre par ${p.nom}`])].map(([k, n]) => h('option', { value: k, selected: k === filtre.qui }, n))),
    c.bagages.length > 0 && h('div', { className: 'avancee' }, h('p', {}, faits === l.length && l.length ? 'Tout est prêt.' : `${faits} sur ${l.length} dans la valise`), h('progress', { max: l.length || 1, value: faits, 'aria-label': 'Bagages prêts' })),
    c.ecrire && h('div', { className: 'actions' }, h('button', { className: c.bagages.length ? 'principal' : '', onclick: tenter(() => ajouter(c)) }, icone('plus'), 'Ajouter'), !c.bagages.length && h('button', { className: 'principal', onclick: tenter(() => listeType(c)) }, 'Partir d’une liste type')),
    !c.bagages.length && h('p', { className: 'avis' }, c.ecrire ? 'Partez d’une liste type, puis retirez ce qui ne sert pas. La liste est visible par tous les voyageurs.' : 'La liste de bagages est vide.'),
    Object.entries(RAYONS).map(([k, nom]) => { const r = l.filter(b => b.categorie === k); return r.length > 0 && h('section', { className: 'rayon' }, h('h2', { className: 'titre-section' }, nom), h('ul', {}, r.map(b => objet(c, b, plusieurs)))); })];
}
const dessinerEncore = () => import('../app.js').then(m => m.dessiner());
function objet(c, b, plusieurs) {
  const e = h('input', { type: 'checkbox', id: 'b-' + b.id, 'aria-label': b.titre, checked: b.fait, disabled: !c.ecrire, onchange: tenter(() => app.donnees.modifier('bagages', b.id, { fait: e.checked })) });
  return h('li', { className: b.fait ? 'fait' : '' }, e, h('label', { htmlFor: e.id }, b.titre, plusieurs && b.personne && h('small', {}, nomDe(c, b.personne))), c.ecrire && h('button', { className: 'rond', 'aria-label': 'Modifier ' + b.titre, onclick: tenter(() => editer(c, b)) }, icone('modifier')));
}
// Ce qu'il fera à chaque étape, ou la date à laquelle on le saura.
function climat(c) {
  const j = cal.aujourdhui(), l = c.etapes.filter(e => e.lat != null && e.depart >= j);
  if (!l.length) return null;
  return h('section', { className: 'bloc climat' }, h('h2', {}, 'Quel temps fera-t-il ?'), h('ul', {}, l.map(e => {
    const p = cal.jours(e.arrivee, e.depart).map(x => meteoDu(c, x)).filter(Boolean), des = cal.plus(e.arrivee, -HORIZON);
    if (!p.length) return h('li', {}, h('span', {}, h('b', {}, e.nom), h('small', {}, des > j ? `Prévisions à partir du ${cal.jourCourt(des)}` : navigator.onLine ? 'Prévisions indisponibles pour le moment' : 'Prévisions au retour du réseau')));
    const pluie = p.filter(x => ['pluie', 'orage'].includes(ciel(x.code).icone)).length, neige = p.filter(x => ciel(x.code).icone === 'neige').length, tri = p.map(x => ciel(x.code).icone), i = tri.toSorted((a, b) => tri.filter(x => x === b).length - tri.filter(x => x === a).length)[0];
    return h('li', {}, icone(i), h('span', {}, h('b', {}, e.nom), h('small', {}, `${Math.round(Math.min(...p.map(x => x.min)))} à ${Math.round(Math.max(...p.map(x => x.max)))} °C, ${neige ? pluriel(neige, 'jour') + ' de neige' : pluie ? pluriel(pluie, 'jour') + ' de pluie' : 'pas de pluie prévue'}`)));
  })), h('p', { className: 'credit' }, h('small', {}, 'Météo : ', h('a', { href: 'https://open-meteo.com/', target: '_blank', rel: 'noopener' }, 'Open-Meteo.com'))));
}
const pourQui = c => c.personnes.length > 1 && { cle: 'personne', nom: 'Qui le prend', type: 'liste', options: [['', 'Pour le groupe'], ...c.personnes.map(p => [p.cle, p.nom])], demi: true };
const rayon = { cle: 'categorie', nom: 'Rayon', type: 'liste', options: Object.entries(RAYONS), demi: true };
const suivant = c => Math.max(0, ...c.bagages.map(b => b.ordre)) + 1;
async function ajouter(c) {
  const v = await formulaire('Ajouter aux bagages', [{ cle: 'titres', nom: 'Objets, un par ligne', type: 'note', requis: true }, rayon, pourQui(c)], { categorie: 'vetements', personne: filtre.qui === 'commun' ? '' : filtre.qui }, { valider: 'Ajouter', controle: v => { const l = lignes(v.titres); return !l.length ? 'Écrivez au moins un objet.' : l.length > 60 ? '60 objets au plus à la fois.' : null; } });
  if (v) await creer(c, lignes(v.titres).map(titre => ({ titre, categorie: v.categorie, personne: v.personne || '' })));
}
const lignes = t => t.split('\n').map(x => x.trim().slice(0, 200)).filter(Boolean);
const creer = (c, l) => { const n = suivant(c); return app.donnees.agir(l.map((x, i) => ({ table: 'bagages', creer: { id: crypto.randomUUID(), voyage: c.v.id, fait: false, ordre: n + i, ...x } }))); };
async function listeType(c) {
  const options = c.personnes.length > 1 && [['', 'Une seule pour le groupe'], ['*tous', 'Une par personne'], ...c.personnes.map(p => [p.cle, 'Seulement ' + p.nom])];
  const v = options ? await formulaire('Liste type', [{ cle: 'qui', nom: 'Pour qui', type: 'liste', options }], { qui: '*tous' }, { valider: 'Créer la liste' }) : { qui: '' };
  if (!v) return;
  const qui = v.qui === '*tous' ? c.personnes.map(p => p.cle) : [v.qui];
  await creer(c, Object.entries(TYPE).flatMap(([categorie, l]) => l.flatMap(titre => qui.map(personne => ({ titre, categorie, personne })))));
  dire('Liste créée. Retirez ce qui ne sert pas.');
}
async function editer(c, b) {
  const v = await formulaire('Modifier', [{ cle: 'titre', nom: 'Objet', requis: true }, rayon, pourQui(c)], b, { extra: finir => h('button', { type: 'button', className: 'danger discret', onclick: () => finir('supprimer') }, 'Supprimer') });
  if (!v) return;
  if (v === 'supprimer') return effacer('bagages', b, `« ${b.titre} » retiré.`);
  const ch = changements(b, v); if (Object.keys(ch).length) await app.donnees.modifier('bagages', b.id, ch);
}
