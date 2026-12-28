import { app } from '../etat.js';
import { h, icone, dialogue, tenter, confirmer, dire } from '../ui.js';
import { teteVoyage } from './itineraire.js';
import { proposerCompte } from './compte.js';

const ROLES = { proprietaire: 'Créateur du voyage', editeur: 'Peut modifier', lecteur: 'Lecture seule' };
export function ecranVoyageurs(c) {
  if (!app.serveur) return [teteVoyage(c), h('div', { className: 'vide' }, h('h2', {}, 'Voyager à plusieurs'), h('p', {}, 'Le partage n’est pas encore activé : le service en ligne doit d’abord être créé (voir le guide). Ce voyage reste sur cet appareil et pourra être partagé ensuite.'))];
  if (!app.moi) return [teteVoyage(c), h('div', { className: 'vide' }, h('h2', {}, 'Voyager à plusieurs'), h('p', {}, 'Créez un compte pour retrouver ce voyage sur vos autres appareils et inviter vos proches.'), h('button', { className: 'principal', onclick: tenter(() => proposerCompte()) }, 'Se connecter ou créer un compte'))];
  const chef = c.role === 'proprietaire' && !c.v.detache;
  return [teteVoyage(c),
    !c.membres.length && h('p', { className: 'avis' }, 'Ce voyage sera partageable dès qu’il aura été envoyé en ligne.'),
    h('ul', { className: 'personnes' }, c.membres.map(m => h('li', {}, h('span', { className: 'initiale' }, m.prenom[0].toUpperCase()), h('span', {}, h('b', {}, m.prenom + (m.moi ? ' (vous)' : '')), h('small', {}, ROLES[m.role])),
      chef && !m.moi && h('select', { 'aria-label': 'Rôle de ' + m.prenom, onchange: tenter(async ev => { try { await app.serveur.changerRole(m.id, ev.target.value); dire('Rôle modifié.'); } finally { await app.sync.synchroniser(); } }) }, ['editeur', 'lecteur'].map(r => h('option', { value: r, selected: r === m.role }, ROLES[r]))),
      chef && !m.moi && h('button', { className: 'rond', 'aria-label': 'Retirer ' + m.prenom, onclick: tenter(async () => { if (await confirmer('Retirer ' + m.prenom + ' ?', 'Cette personne ne verra plus le voyage. Ce qu’elle a déjà enregistré ailleurs lui reste.', 'Retirer')) { await app.serveur.retirer(m.id); await app.sync.synchroniser(); } }) }, icone('fermer'))))),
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
