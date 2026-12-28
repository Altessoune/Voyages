import { app, nomDe } from '../etat.js';
import { h, icone, formulaire, changements, tenter, dire, confirmer, pluriel } from '../ui.js';
import { DEVISES, CATEGORIES, nomDevise, montrer, unites, lireNombre, enDevise, total, soldes, reglements, repartir } from '../argent.js';
import { taux, demanderTaux } from '../services.js';
import * as cal from '../calendrier.js';
import { teteVoyage, effacer } from './itineraire.js';

const COULEUR = Object.fromEntries(Object.keys(CATEGORIES).map((k, i) => [k, i]));
export function ecranDepenses(c) {
  demanderTaux();
  const u = unites(c.devise), m = n => montrer(n / u, c.devise), somme = total(c.depenses, c.devise), budget = c.v.budget ? Math.round(c.v.budget * u) : 0, seul = c.personnes.length < 2 && !c.depenses.some(d => d.parts.length > 1);
  const parCategorie = Object.keys(CATEGORIES).map(k => [k, total(c.depenses.filter(d => d.categorie === k), c.devise)]).filter(([, n]) => n).sort((a, b) => b[1] - a[1]);
  const jours = [...new Set(c.depenses.map(d => d.jour))];
  return [teteVoyage(c),
    h('div', { className: 'somme' }, h('strong', {}, m(somme)), h('p', {}, budget ? somme > budget ? h('b', { className: 'depasse' }, `${m(somme - budget)} au-dessus du budget de ${m(budget)}`) : `Il reste ${m(budget - somme)} sur ${m(budget)}` : 'dépensés pour ce voyage')),
    parCategorie.length > 0 && [troncons(parCategorie, budget > somme ? budget - somme : 0),
      h('ul', { className: 'legende' }, parCategorie.map(([k, n]) => h('li', { className: 'c' + COULEUR[k] }, h('span', {}, CATEGORIES[k]), h('b', {}, m(n)))))],
    c.ecrire && h('div', { className: 'actions' }, h('button', { className: 'principal', onclick: tenter(() => editerDepense(c)) }, icone('plus'), 'Ajouter une dépense'), h('button', { onclick: tenter(() => reglerBudget(c)) }, icone('reglages'), 'Budget et devise')),
    !c.depenses.length && h('p', { className: 'avis' }, 'Notez qui a payé et pour qui : l’application calcule qui doit combien à qui. Pour un enfant ou un proche sans compte, ajoutez son prénom dans « Voyageurs ».'),
    !seul && c.depenses.length > 0 && comptes(c, m),
    jours.map(j => h('section', { className: 'depenses' }, h('h2', { className: 'titre-section' }, cal.jourLong(j)), h('ul', {}, c.depenses.filter(d => d.jour === j).map(d => rangee(c, d, m, seul)))))];
}
// Le total en une ligne : un tronçon par catégorie, le reste du budget en gris.
function troncons(l, reste) {
  const s = (classe, n) => { const e = h('span', { className: classe }); e.style.flexGrow = n; return e; };
  return h('div', { className: 'troncons', 'aria-hidden': 'true' }, l.map(([k, n]) => s('c' + COULEUR[k], n)), reste > 0 && s('reste', reste));
}
function rangee(c, d, m, seul) {
  const remb = d.categorie === 'remboursement', tous = d.parts.length === c.personnes.length && c.personnes.every(p => d.parts.includes(p.cle));
  const detail = remb ? 'Remboursement' : seul ? CATEGORIES[d.categorie] : `Payé par ${nomDe(c, d.payeur)}, pour ${tous ? 'tous' : d.parts.map(p => nomDe(c, p)).join(', ')}`;
  const corps = [h('span', { className: 'pastille ' + (remb ? '' : 'c' + COULEUR[d.categorie]) }), h('span', { className: 'quoi' }, h('b', {}, remb ? `${nomDe(c, d.payeur)} à ${nomDe(c, d.parts[0])}` : d.titre), h('small', {}, detail)),
    h('span', { className: 'combien' }, h('b', {}, m(enDevise(d, c.devise))), d.devise !== c.devise && h('small', {}, montrer(d.montant, d.devise)))];
  return h('li', {}, c.ecrire ? h('button', { className: 'depense', onclick: tenter(() => remb ? retirerRemboursement(c, d) : editerDepense(c, d)) }, corps) : h('div', { className: 'depense' }, corps));
}
function comptes(c, m) {
  const s = soldes(c.depenses, c.devise), l = reglements(s), cles = [...new Set([...c.personnes.map(p => p.cle), ...s.keys()])];
  return h('section', { className: 'bloc' }, h('h2', {}, 'Les comptes'),
    h('ul', { className: 'soldes' }, cles.map(p => { const n = s.get(p) || 0; return h('li', {}, h('span', {}, nomDe(c, p)), h('b', { className: n < 0 ? 'doit' : n > 0 ? 'recoit' : '' }, n < 0 ? `doit ${m(-n)}` : n > 0 ? `a avancé ${m(n)}` : 'à jour')); })),
    l.length > 0 && [h('h3', {}, 'Pour être quittes'), h('ul', { className: 'reglements' }, l.map(r => h('li', {}, h('span', {}, h('b', {}, nomDe(c, r.de)), ' donne ', h('b', {}, m(r.somme)), ' à ', h('b', {}, nomDe(c, r.a))),
      c.ecrire && h('button', { 'aria-label': `C’est réglé : ${nomDe(c, r.de)} à ${nomDe(c, r.a)}`, onclick: tenter(() => rembourser(c, r, m)) }, 'C’est réglé'))))]);
}
async function rembourser(c, r, m) {
  if (!await confirmer('Noter ce remboursement ?', `${nomDe(c, r.de)} a donné ${m(r.somme)} à ${nomDe(c, r.a)}. L’application note seulement que c’est fait : elle ne transfère pas d’argent.`, 'Noter', false)) return;
  await app.donnees.creer('depenses', { id: crypto.randomUUID(), voyage: c.v.id, titre: 'Remboursement', montant: r.somme / unites(c.devise), devise: c.devise, taux: 1, jour: cal.aujourdhui(), categorie: 'remboursement', payeur: r.de, parts: [r.a], note: '' });
  dire('Remboursement noté.');
}
async function retirerRemboursement(c, d) {
  if (await confirmer('Annuler ce remboursement ?', `${nomDe(c, d.payeur)} devra de nouveau cette somme à ${nomDe(c, d.parts[0])}.`, 'Annuler le remboursement')) await effacer('depenses', d, 'Remboursement annulé.');
}

export async function editerDepense(c, d) {
  const moi = c.personnes.find(p => p.moi)?.cle || '*', derniere = c.depenses.find(x => x.devise !== c.devise)?.devise;
  // Une personne partie du voyage garde sa place dans les dépenses où elle figure.
  const gens = [...c.personnes, ...[...new Set(d ? [d.payeur, ...d.parts] : [])].filter(k => !c.personnes.some(p => p.cle === k)).map(cle => ({ cle, nom: nomDe(c, cle) }))];
  const j = cal.aujourdhui(), valeurs = d ? { ...d, montant: String(d.montant).replace('.', ',') } : { devise: c.devise, categorie: 'repas', payeur: moi, jour: j >= c.v.debut && j <= c.v.fin ? j : j < c.v.debut ? j : c.v.fin };
  const montant = h('input', { id: 'd-montant', name: 'montant', type: 'text', inputMode: 'decimal', autocomplete: 'off', required: true, maxLength: 20, value: valeurs.montant ?? '' });
  const liste = [...new Set([c.devise, derniere, d?.devise, ...DEVISES].filter(Boolean))];
  const devise = h('select', { id: 'd-devise', name: 'devise', 'aria-label': 'Devise' }, liste.map(x => h('option', { value: x, selected: x === valeurs.devise }, nomDevise(x))));
  const change = h('input', { id: 'd-taux', name: 'taux', type: 'text', inputMode: 'decimal', autocomplete: 'off', maxLength: 20 }), etiquette = h('label', { htmlFor: 'd-taux' }), aide = h('small', {}), blocTaux = h('div', { className: 'champ' }, etiquette, change, aide);
  const partage = h('small', { role: 'status' });
  const cases = gens.map((p, i) => { const e = h('input', { type: 'checkbox', id: 'd-part' + i, name: 'part' + i, checked: d ? d.parts.includes(p.cle) : true, onchange: () => calculer() }); return { p, e }; });
  const choisies = () => cases.filter(x => x.e.checked).map(x => x.p.cle);
  const valeurTaux = () => devise.value === c.devise ? 1 : lireNombre(change.value);
  const calculer = () => {
    const n = lireNombre(montant.value), t = valeurTaux(), l = choisies(), u = unites(c.devise);
    aide.textContent = devise.value !== c.devise && n && t ? `Soit ${montrer(n * t, c.devise)}` : devise.value !== c.devise && !t ? 'Taux du jour inconnu sans réseau : recopiez-le depuis votre banque ou un bureau de change.' : '';
    if (!n || !t || !l.length) { partage.textContent = l.length ? '' : 'Cochez au moins une personne.'; return; }
    partage.textContent = l.length > 1 ? `${montrer(Math.max(...repartir(Math.round(n * t * u), l).values()) / u, c.devise)} par personne` : '';
  };
  const poserTaux = garder => {
    blocTaux.hidden = devise.value === c.devise; change.required = !blocTaux.hidden;
    etiquette.textContent = `Taux : 1 ${devise.value} en ${c.devise}`;
    const t = garder ? d.taux : taux(devise.value, c.devise);
    change.value = t ? String(t).replace('.', ',') : '';
    calculer();
  };
  montant.addEventListener('input', calculer); change.addEventListener('input', calculer); devise.addEventListener('change', () => poserTaux(false)); poserTaux(!!d);
  const v = await formulaire(d ? 'Modifier la dépense' : 'Nouvelle dépense', [
    { cle: 'titre', nom: 'Quoi', requis: true },
    { element: h('div', { className: 'champ demi' }, h('label', { htmlFor: 'd-montant' }, 'Montant'), montant), valeur: () => ({ montant: lireNombre(montant.value) }) },
    { element: h('div', { className: 'champ demi' }, h('label', { htmlFor: 'd-devise' }, 'Devise'), devise), valeur: () => ({ devise: devise.value }) },
    { element: blocTaux, valeur: () => ({ taux: valeurTaux() }) },
    { cle: 'categorie', nom: 'Catégorie', type: 'liste', options: Object.entries(CATEGORIES), demi: true }, { cle: 'jour', nom: 'Date', type: 'date', requis: true, demi: true },
    gens.length > 1 && { cle: 'payeur', nom: 'Payé par', type: 'liste', options: gens.map(p => [p.cle, p.nom]) },
    gens.length > 1 && { element: h('fieldset', { className: 'champ parts' }, h('legend', {}, 'Pour qui (parts égales)'), cases.map(({ p, e }) => h('div', { className: 'case' }, e, h('label', { htmlFor: e.id }, p.nom))), partage), valeur: () => ({ parts: choisies() }) },
    { cle: 'note', nom: 'Notes', type: 'note' }], valeurs,
  { valider: d ? 'Enregistrer' : 'Ajouter', extra: d && (finir => h('button', { type: 'button', className: 'danger discret', onclick: () => finir('supprimer') }, 'Supprimer')),
    controle: v => !v.montant || v.montant >= 1e10 ? 'Le montant doit être un nombre, par exemple 12,50.' : !v.taux || v.taux >= 1e9 ? 'Indiquez le taux de change.' : v.parts && !v.parts.length ? 'Cochez au moins une personne.' : Math.round(v.montant * v.taux * unites(c.devise)) < 1 ? 'Ce montant est trop petit.' : null });
  if (!v) return;
  if (v === 'supprimer') return effacer('depenses', d, `« ${d.titre} » supprimé.`);
  v.montant = +v.montant.toFixed(3); v.payeur ||= gens[0].cle; v.parts ||= [gens[0].cle];
  if (!d) return app.donnees.creer('depenses', { id: crypto.randomUUID(), voyage: c.v.id, ...v });
  if (JSON.stringify([...v.parts].sort()) === JSON.stringify([...d.parts].sort())) delete v.parts;
  const ch = changements(d, v);
  // Montant, devise et taux vont ensemble : jamais le montant de l'un avec le taux de l'autre.
  if ('montant' in ch || 'devise' in ch || 'taux' in ch) Object.assign(ch, { montant: v.montant, devise: v.devise, taux: v.taux });
  if (Object.keys(ch).length) await app.donnees.modifier('depenses', d.id, ch);
}
async function reglerBudget(c) {
  const fige = c.depenses.length > 0;
  const v = await formulaire('Budget et devise', [{ cle: 'budget', nom: `Budget du voyage (facultatif)`, clavier: 'decimal', max: 20 },
    fige ? { element: h('p', { className: 'champ' }, h('small', {}, `Les comptes sont tenus en ${nomDevise(c.devise)}. La devise ne peut plus changer une fois ${pluriel(c.depenses.length, 'dépense notée', 'dépenses notées')}.`)), valeur: () => ({}) }
      : { cle: 'devise', nom: 'Devise des comptes', type: 'liste', options: DEVISES.map(d => [d, nomDevise(d)]), aide: 'Chaque dépense peut ensuite être saisie dans une autre devise.' }],
  { budget: c.v.budget ? String(c.v.budget).replace('.', ',') : '', devise: c.devise }, { controle: v => v.budget && !(lireNombre(v.budget) < 1e10) ? 'Le budget doit être un nombre, par exemple 1500.' : null });
  if (!v) return;
  const ch = changements({ budget: c.v.budget, devise: c.devise }, { ...v, budget: v.budget ? +lireNombre(v.budget).toFixed(3) : null });
  if (Object.keys(ch).length) await app.donnees.modifier('voyages', c.v.id, ch);
}
