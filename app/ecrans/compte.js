import { app } from '../etat.js';
import { h, icone, dialogue, formulaire, tenter, confirmer, dire, installee, appareilApple, pluriel, taille } from '../ui.js';
import { telechargerCarte, signature, CACHE_CARTE } from '../hors-ligne.js';
import { actualiser } from '../app.js';

const PHASES = { repos: 'Vos voyages sont à jour.', envoi: 'Échange en cours…', horsligne: 'Hors-ligne. Vos changements partiront au retour du réseau.', session: 'Votre session a expiré. Reconnectez-vous pour reprendre le partage : rien n’est perdu.', erreur: 'Le service en ligne ne répond pas. Nouvel essai automatique dans une minute.' };
export function ecranCompte() {
  const s = app.sync?.etat;
  return [h('header', { className: 'tete' }, h('a', { className: 'rond', href: '#/', 'aria-label': 'Mes voyages' }, icone('retour')), h('h1', {}, app.moi ? app.moi.prenom || 'Mon compte' : 'Réglages')),
    app.moi && app.serveur ? h('section', { className: 'bloc' }, h('h2', {}, 'Compte'), h('p', {}, app.moi.email), h('p', {}, PHASES[s.phase], app.attente > 0 && ` ${pluriel(app.attente, 'modification')} en attente.`),
      h('div', { className: 'actions' }, s.phase === 'session' ? h('button', { className: 'principal', onclick: tenter(connexion) }, 'Se reconnecter') : h('button', { onclick: tenter(async () => { await app.sync.synchroniser(); dire(PHASES[s.phase]); }) }, 'Actualiser maintenant'), h('button', { className: 'danger discret', onclick: tenter(deconnexion) }, 'Se déconnecter')))
      : h('section', { className: 'bloc' }, h('h2', {}, 'Compte'), app.serveur ? [h('p', {}, 'Un compte permet de retrouver vos voyages partout et de les partager.'), h('div', { className: 'actions' }, h('button', { className: 'principal', onclick: tenter(connexion) }, 'Se connecter'), h('button', { onclick: tenter(inscription) }, 'Créer un compte'))]
        : h('p', {}, 'Le partage n’est pas encore activé. Vos voyages restent sur cet appareil.')),
    !installee() && h('section', { className: 'bloc' }, h('h2', {}, 'Installer l’application'), h('p', {}, 'Facultatif : tout fonctionne aussi dans le navigateur.'), h('ul', {}, h('li', {}, h('b', {}, 'iPhone, iPad : '), 'bouton Partager, puis « Sur l’écran d’accueil ».'), h('li', {}, h('b', {}, 'Safari sur Mac : '), 'menu Fichier, puis « Ajouter au Dock ».'), h('li', {}, h('b', {}, 'Android, Edge, Brave, Chrome : '), 'menu du navigateur, puis « Installer l’application ».'), h('li', {}, h('b', {}, 'Firefox sur ordinateur : '), 'gardez un onglet ou un marque-page.')), appareilApple && app.tables.voyages.length > 0 && !app.moi && h('p', { className: 'avis' }, 'L’application installée démarre vide : elle a son propre stockage. Un compte permet d’y retrouver vos voyages.')),
    h('section', { className: 'bloc' }, h('h2', {}, 'Ce qui sort de cet appareil'), h('p', {}, 'La recherche de lieux envoie le texte tapé à Photon (Allemagne). La carte vient d’OpenFreeMap. La météo (Open-Meteo) reçoit la position de vos étapes, arrondie à un kilomètre ; les taux de change viennent de Frankfurter. La recherche de restaurants envoie le lieu choisi, à une centaine de mètres près, à Overpass (OpenStreetMap). Les captures d’écran sont lues par l’IA de votre ordinateur ; seuls les noms de lieux qu’elle y trouve sont cherchés sur la carte. Vos voyages ne vont en ligne que si vous avez un compte, et jamais les documents marqués « sur cet appareil seulement ».'), h('p', {}, h('small', {}, 'Lieux et carte : © les contributeurs d’OpenStreetMap, OpenMapTiles.')))];
}
export async function proposerCompte(suite = '') {
  const r = await dialogue('Votre compte', finir => [h('p', {}, 'Avez-vous déjà un compte ?'), h('div', { className: 'pied' }, h('button', { type: 'button', onclick: () => finir('non') }, 'Créer un compte'), h('button', { type: 'button', className: 'principal', onclick: () => finir('oui') }, 'Se connecter'))]);
  if (!r || !await (r === 'oui' ? connexion() : inscription())) return;
  if (suite) { const { rejoindre } = await import('./voyages.js'); await rejoindre(suite.split('/').pop()); }
}
const EMAIL = { cle: 'email', nom: 'E-mail', type: 'email', requis: true, auto: 'username', max: 254 };
async function adopter(moi) {
  if (app.moi && app.moi.id !== moi.id) { await app.serveur.deconnecter(); throw new Error(`Cet appareil garde les voyages de ${app.moi.prenom || app.moi.email}. Déconnectez d’abord ce compte.`); }
  const nouveau = !app.moi;
  app.moi = moi; await app.base.regler('moi', moi);
  if (nouveau) app.brancher();
}
async function connexion() {
  const v = await formulaire('Se connecter', [EMAIL, { cle: 'mdp', nom: 'Mot de passe', type: 'password', requis: true, auto: 'current-password' }], { email: app.moi?.email }, { valider: 'Se connecter', controle: async v => { await adopter(await app.serveur.connecter(v.email, v.mdp)); } });
  if (v) { await app.sync.synchroniser(); await actualiser(); }
  return v;
}
async function inscription() {
  const v = await formulaire('Créer un compte', [{ cle: 'prenom', nom: 'Prénom', requis: true, max: 40, auto: 'given-name', aide: 'Visible par les autres voyageurs.' }, EMAIL, { cle: 'mdp', nom: 'Mot de passe', type: 'password', requis: true, taille: 8, auto: 'new-password', aide: 'Huit caractères au moins. Gardez-le : aucun e-mail de récupération n’est envoyé.' }, { cle: 'code', nom: 'Code de groupe', requis: true, max: 20, aide: 'Donné par la personne qui gère l’application.' }], {}, { valider: 'Créer le compte', controle: async v => { await adopter(await app.serveur.inscrire(v.email, v.mdp, v.prenom, v.code)); } });
  if (v) { await app.sync.synchroniser(); await actualiser(); }
  return v;
}
async function deconnexion() {
  await app.sync.synchroniser();
  const locaux = app.tables.documents.filter(d => d.local).length, n = (await app.base.tout('file')).length;
  const pertes = [n && pluriel(n, 'modification non envoyée', 'modifications non envoyées'), locaux && pluriel(locaux, 'document présent seulement ici', 'documents présents seulement ici')].filter(Boolean);
  if (!await confirmer('Se déconnecter ?', pertes.length ? `Seront perdus définitivement : ${pertes.join(' et ')}. Le reste vous attend en ligne.` : 'Les voyages seront effacés de cet appareil et vous attendent en ligne.', pertes.length ? 'Tout effacer' : 'Se déconnecter')) return;
  await app.serveur.deconnecter(); await app.base.vider(); await caches?.delete(CACHE_CARTE);
  app.moi = null; location.hash = '#/'; location.reload();
}

// ---------- Préparer hors-ligne ----------
export async function panneauHorsLigne(c) {
  const partages = c.documents.filter(d => !app.fichiers.has(d.id)), s = signature(c.lieux), pret = app.horsligne[c.v.id], carteLa = pret?.lieux === s && !!s, carteBonne = carteLa && pret.complet;
  const progres = h('progress', { max: 1, value: 0, hidden: true, 'aria-label': 'Téléchargement' }), etat = h('p', { role: 'status' });
  const ligne = (bon, t) => h('li', { className: bon ? 'fait' : 'a-faire' }, t);
  await dialogue('Voyager sans réseau', finir => {
    const bouton = h('button', { type: 'button', className: 'principal', onclick: async () => {
      bouton.disabled = true; progres.hidden = false;
      try {
        for (const [i, d] of partages.entries()) { etat.textContent = `Document ${i + 1} sur ${partages.length}`; await app.sync.telecharger(d); }
        let r = { complet: true, octets: 0 };
        if (c.lieux.length && !carteBonne) { etat.textContent = 'Carte autour de vos lieux…'; r = await telechargerCarte(c.lieux, p => { progres.value = p; }); }
        await app.base.regler('horsligne:' + c.v.id, { lieux: s, quand: new Date().toISOString(), complet: r.complet });
        await actualiser(); finir(); dire(!r.complet ? 'L’essentiel est prêt. Relancez pour une carte plus détaillée.' : r.octets ? `Voyage prêt hors-ligne (${taille(r.octets)} téléchargés).` : 'Voyage prêt hors-ligne.');
      } catch (e) { console.error(e); etat.textContent = e.name === 'QuotaExceededError' ? 'Il n’y a plus assez de place sur cet appareil.' : 'Téléchargement interrompu. Réessayez avec une bonne connexion : ce qui est déjà là est gardé.'; bouton.disabled = false; progres.hidden = true; }
    } }, carteLa && !carteBonne ? 'Télécharger la suite' : 'Télécharger');
    const fini = !partages.length && (carteBonne || !c.lieux.length) && pret;
    return [h('ul', { className: 'controle' }, ligne(true, 'Programme et réservations'), ligne(!partages.length, partages.length ? `${pluriel(partages.length, 'document')} à télécharger` : c.documents.length ? 'Documents' : 'Aucun document à télécharger'), ligne(carteBonne, carteBonne ? 'Carte autour de vos lieux' : carteLa ? 'Carte : l’essentiel est là, les abords de certains lieux manquent (50 Mo au plus par téléchargement)' : c.lieux.length ? 'Carte autour de vos lieux à télécharger (50 Mo au plus)' : 'Carte : placez d’abord des lieux')),
      !installee() && h('p', {}, h('small', {}, 'Ouvrez l’application une fois sans réseau avant de partir, pour vérifier.')), progres, etat, h('div', { className: 'pied' }, h('button', { type: 'button', onclick: () => finir() }, 'Fermer'), !fini && bouton)];
  });
}
