import { app } from '../etat.js';
import { h, icone, dialogue, formulaire, tenter, confirmer, dire } from '../ui.js';
import { teteVoyage } from './itineraire.js';
import { proposerCompte } from './compte.js';

const ROLES = { proprietaire: 'Créateur du voyage', editeur: 'Peut modifier', lecteur: 'Lecture seule' };
export function ecranVoyageurs(c) {
  if (!app.serveur) return [teteVoyage(c), h('div', { className: 'vide' }, h('h2', {}, 'Voyager à plusieurs'), h('p', {}, 'Le partage n’est pas encore activé : le service en ligne doit d’abord être créé (voir le guide). Ce voyage reste sur cet appareil et pourra être partagé ensuite.')), sansCompte(c)];
  if (!app.moi) return [teteVoyage(c), h('div', { className: 'vide' }, h('h2', {}, 'Voyager à plusieurs'), h('p', {}, 'Créez un compte pour retrouver ce voyage sur vos autres appareils et inviter vos proches.'), h('button', { className: 'principal', onclick: tenter(() => proposerCompte()) }, 'Se connecter ou créer un compte')), sansCompte(c)];
  const chef = c.role === 'proprietaire' && !c.v.detache;
  return [teteVoyage(c),
    !c.membres.length && h('p', { className: 'avis' }, 'Ce voyage sera partageable dès qu’il aura été envoyé en ligne.'),
    h('ul', { className: 'personnes' }, c.membres.map(m => h('li', {}, h('span', { className: 'initiale' }, m.prenom[0].toUpperCase()), h('span', {}, h('b', {}, m.prenom + (m.moi ? ' (vous)' : '')), h('small', {}, ROLES[m.role])),
      chef && !m.moi && h('select', { 'aria-label': 'Rôle de ' + m.prenom, onchange: tenter(async ev => { try { await app.serveur.changerRole(m.id, ev.target.value); dire('Rôle modifié.'); } finally { await app.sync.synchroniser(); } }) }, ['editeur', 'lecteur'].map(r => h('option', { value: r, selected: r === m.role }, ROLES[r]))),
      chef && !m.moi && h('button', { className: 'rond', 'aria-label': 'Retirer ' + m.prenom, onclick: tenter(async () => { if (await confirmer('Retirer ' + m.prenom + ' ?', 'Cette personne ne verra plus le voyage. Ce qu’elle a déjà enregistré ailleurs lui reste.', 'Retirer')) { await app.serveur.retirer(m.id); await app.sync.synchroniser(); } }) }, icone('fermer'))))),
    sansCompte(c),
    chef && c.membres.length > 0 && h('section', {}, h('h2', { className: 'titre-section' }, 'Inviter'), h('p', {}, 'Un code sert à plusieurs personnes pendant 7 jours. En créer un nouveau annule le précédent.'), h('div', { className: 'actions' }, h('button', { className: 'principal', onclick: tenter(() => inviter(c, 'editeur')) }, 'Inviter à modifier'), h('button', { onclick: tenter(() => inviter(c, 'lecteur')) }, 'Inviter en lecture seule'))),
    !chef && !c.v.detache && c.membres.some(m => m.moi) && h('button', { className: 'danger', onclick: tenter(async () => { if (await confirmer('Quitter ce voyage ?', 'Il disparaîtra de vos appareils. Il faudra un nouveau code pour revenir.', 'Quitter')) { await app.serveur.retirer(c.membres.find(m => m.moi).id); location.hash = '#/'; await app.sync.synchroniser(); } }) }, 'Quitter ce voyage'),
  ];
}
async function inviter(c, role) {
  const brut = await app.serveur.inviter(c.v.id, role), code = brut.match(/.{1,4}/g).join('-'), lien = location.href.split('#')[0] + '#/rejoindre/' + code;
  const texte = `Rejoignez « ${c.v.titre} » : ${lien}\nDans l’application installée : « Rejoindre avec un code », ${code}`;
  await dialogue(role === 'editeur' ? 'Inviter à modifier' : 'Inviter en lecture seule', finir => [h('p', { className: 'grand-code code' }, code), h('p', {}, 'Envoyez le lien, ou dictez ce code. Il est valable 7 jours.'), h('div', { className: 'pied' }, h('button', { type: 'button', onclick: () => finir() }, 'Fermer'),
    h('button', { type: 'button', className: 'principal', onclick: tenter(async () => { if (navigator.share) { try { await navigator.share({ text: texte }); } catch (e) { if (e.name !== 'AbortError') throw e; } } else { await navigator.clipboard.writeText(texte); dire('Invitation copiée.'); } }) }, navigator.share ? 'Envoyer le lien' : 'Copier l’invitation'))]);
}

// Enfants ou proches sans téléphone : ils comptent dans les dépenses et les bagages.
function sansCompte(c) {
  const l = c.v.autres || [];
  if (!l.length && !c.ecrire) return null;
  return h('section', {}, h('h2', { className: 'titre-section' }, 'Voyageurs sans compte'), !l.length && h('p', {}, 'Un enfant, ou un proche qui n’utilise pas l’application ? Ajoutez son prénom pour le compter dans les dépenses et les bagages.'),
    l.length > 0 && h('ul', { className: 'personnes' }, l.map(n => h('li', {}, h('span', { className: 'initiale' }, n[0].toUpperCase()), h('span', {}, h('b', {}, n)), c.ecrire && h('button', { className: 'rond', 'aria-label': 'Retirer ' + n, onclick: tenter(() => retirerSansCompte(c, n)) }, icone('fermer'))))),
    c.ecrire && h('div', { className: 'actions' }, h('button', { onclick: tenter(() => ajouterSansCompte(c)) }, icone('plus'), 'Ajouter un prénom')));
}
async function ajouterSansCompte(c) {
  const l = c.v.autres || [], meme = n => c.personnes.some(p => p.nom.toLowerCase() === n.toLowerCase());
  const v = await formulaire('Voyageur sans compte', [{ cle: 'prenom', nom: 'Prénom', requis: true, max: 40 }], {}, { valider: 'Ajouter', controle: v => !v.prenom ? 'Écrivez un prénom.' : meme(v.prenom) ? 'Ce prénom est déjà dans le voyage. Ajoutez une initiale pour les distinguer.' : l.length >= 20 ? 'Vingt personnes sans compte au plus.' : null });
  if (v) await app.donnees.modifier('voyages', c.v.id, { autres: [...l, v.prenom] });
}
async function retirerSansCompte(c, n) {
  const cle = '+' + n;
  if (c.depenses.some(d => d.payeur === cle || d.parts.includes(cle))) return dire(`${n} figure dans des dépenses : modifiez-les d’abord.`);
  const siens = c.bagages.filter(b => b.personne === cle);
  if (!await confirmer('Retirer ' + n + ' ?', siens.length ? 'Ses bagages passeront dans la liste du groupe.' : 'Ce prénom ne sera plus proposé dans les dépenses et les bagages.', 'Retirer')) return;
  await app.donnees.agir([{ table: 'voyages', id: c.v.id, champs: { autres: c.v.autres.filter(x => x !== n) } }, ...siens.map(b => ({ table: 'bagages', id: b.id, champs: { personne: '' } }))]);
}
