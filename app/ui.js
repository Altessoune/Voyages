export const $ = id => document.getElementById(id);
// Tous les textes passent par des nœuds texte : rien de ce qui est saisi ou reçu ne peut devenir du code.
export function h(balise, props = {}, ...enfants) {
  const e = document.createElement(balise);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false && !(k in e)) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k in e && k !== 'list') e[k] = v; else e.setAttribute(k, v);
  }
  e.append(...enfants.flat(Infinity).filter(n => n != null && n !== false));
  return e;
}
const TRACES = {
  itineraire: 'M6 4v16M6 8h12M6 16h9', carte: 'M9 4 3 6.5v13L9 17l6 3 6-2.5v-13L15 7 9 4zM9 4v13M15 7v13', documents: 'M4 7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v2.5a2.5 2.5 0 0 0 0 5V17a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-2.5a2.5 2.5 0 0 0 0-5zM14 5v14',
  voyageurs: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c0-3.5 2.8-6 6.5-6s6.5 2.5 6.5 6M16 4.5a3.5 3.5 0 0 1 0 6.5M18 14.5c2.2.8 3.5 2.8 3.5 5.5',
  depenses: 'M4 7h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM4 7a2 2 0 0 1 2-2.5h10V7M16.5 13.5h.01', bagages: 'M5 8h14a1.5 1.5 0 0 1 1.5 1.5v9A1.5 1.5 0 0 1 19 20H5a1.5 1.5 0 0 1-1.5-1.5v-9A1.5 1.5 0 0 1 5 8zM9 8V4.5h6V8M8 8v12M16 8v12',
  soleil: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4', eclaircies: 'M8 3v1.5M3 8h1.5M4.5 4.5l1 1M11.5 4.500l-1 1M5.500 10.500A3.500 3.500 0 1 1 11 7M8 19h9a3.500 3.500 0 0 0 .5-7 5 5 0 0 0-9.500-.5A3.800 3.800 0 0 0 8 19z', nuage: 'M7 18h10a4 4 0 0 0 .5-8 5.500 5.500 0 0 0-10.500-.5A4.300 4.300 0 0 0 7 18z', brouillard: 'M4 8h13M7 12h13M4 16h12', pluie: 'M7 14h10a3.500 3.500 0 0 0 .5-7A5.500 5.500 0 0 0 7 6.500 3.800 3.800 0 0 0 7 14zM8 17l-1 3M12.500 17l-1 3M17 17l-1 3', neige: 'M12 3v18M4.200 7.500l15.600 9M19.800 7.500l-15.600 9', orage: 'M7 14h10a3.500 3.500 0 0 0 .5-7A5.500 5.500 0 0 0 7 6.500 3.800 3.800 0 0 0 7 14zM13 12l-3 5h4l-2.500 4',
  couverts: 'M7 3v7.500M4.500 3v5a2.500 2.500 0 0 0 5 0V3M7 10.500V21M17 21v-7M17 14c-2 0-3-1.500-3-5s1.200-6 3-6z',
  capture: 'M4 9V5h4M16 5h4v4M20 15v4h-4M8 19H4v-4M8 15l3-3.500 2 2 1.500-1.500L17 15',
  plus: 'M12 5v14M5 12h14', retour: 'M15 5l-7 7 7 7', fermer: 'M6 6l12 12M18 6 6 18', poignee: 'M5 9h14M5 15h14', reglages: 'M4 8h9M19 8h1M4 16h1M11 16h9M16 5.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM8 13.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z', modifier: 'M5 19l1-4L16.5 4.5a2.1 2.1 0 0 1 3 3L9 18zM14.5 6.5l3 3',
  vol: 'M3 13l18-8-6 16-3.5-6.5zM11.5 14.5 21 5', train: 'M7 3h10a2 2 0 0 1 2 2v10a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3V5a2 2 0 0 1 2-2zM5 11h14M8.5 14.5h.01M15.5 14.5h.01M8 18l-2 3M16 18l2 3', hotel: 'M3 19V6M3 15h18v4M21 15v-2a3 3 0 0 0-3-3h-8v5M6.5 12h.01',
  voiture: 'M4 16v-4l2-5h12l2 5v4zM4 12h16M7 16v2.5M17 16v2.5', activite: 'M12 3l2.7 5.8 6.3.8-4.6 4.3 1.2 6.2L12 17l-5.6 3.1 1.2-6.2L3 9.6l6.3-.8z', autre: 'M6 3h8l4 4v14H6zM14 3v4h4', lieu: 'M12 21c4-4.5 6.5-7.8 6.5-11a6.5 6.5 0 0 0-13 0c0 3.2 2.5 6.5 6.5 11zM12 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4z', telephone: 'M8 3h8a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM11 18h2',
};
export function icone(nom) {
  const ns = 'http://www.w3.org/2000/svg', s = document.createElementNS(ns, 'svg'), p = document.createElementNS(ns, 'path');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'icone'); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', TRACES[nom] || TRACES.autre); s.append(p);
  return s;
}
export const pluriel = (n, un, des = un + 's') => `${n} ${n > 1 ? des : un}`;

let minuterie;
export function dire(texte, action) {
  clearTimeout(minuterie);
  const zone = $('message'), vider = () => zone.replaceChildren();
  // Une fenêtre modale masque le reste de la page : le message s'affiche dedans.
  (document.querySelector('dialog[open]:last-of-type') || document.body).append(zone);
  zone.replaceChildren(h('p', {}, texte, action && h('button', { type: 'button', onclick: () => { vider(); tenter(action[1])(); } }, action[0])));
  minuterie = setTimeout(vider, action ? 9000 : 5000);
}
export const tenter = f => async (...a) => {
  try { return await f(...a); }
  catch (e) { console.error(e); dire(e.name === 'QuotaExceededError' ? 'Il n’y a plus assez de place sur cet appareil.' : e.genre === 'reseau' ? 'Pas de connexion. Réessayez une fois en ligne.' : e.message || 'Une erreur est survenue.'); }
};
let fermeture = Promise.resolve();
// Ouvre la fenêtre ; se résout avec la valeur donnée à finir(), ou null si on la ferme.
export async function dialogue(titre, construire) {
  const d = $('dialogue');
  if (d.open) return null; // double appui
  await fermeture;
  if (d.open) return null;
  let resultat = null, resoudre;
  const promesse = fermeture = new Promise(r => { resoudre = r; });
  const finir = v => { resultat = v ?? null; d.close(); };
  d.replaceChildren(h('header', {}, h('h2', { id: 'titre-dialogue' }, titre), h('button', { type: 'button', className: 'rond', 'aria-label': 'Fermer', onclick: () => finir(null) }, icone('fermer'))), h('div', { className: 'corps' }, construire(finir)));
  d.addEventListener('close', () => { document.body.append($('message')); d.replaceChildren(); resoudre(resultat); }, { once: true });
  d.showModal();
  return promesse;
}
export const confirmer = (titre, texte, oui, danger = true) => dialogue(titre, finir => [h('p', {}, texte), h('div', { className: 'pied' }, h('button', { type: 'button', onclick: () => finir(null) }, 'Annuler'), h('button', { type: 'button', className: danger ? 'danger' : 'principal', onclick: () => finir(true) }, oui))]);

let numero = 0;
// champs : { cle, nom, type, options, requis, aide, max } ; un champ peut fournir son propre élément : { element, valeur() }
export const formulaire = (titre, champs, valeurs, { valider = 'Enregistrer', controle, extra } = {}) => dialogue(titre, finir => {
  const lus = champs.filter(Boolean).map(c => {
    if (c.element) return { bloc: c.element, lire: c.valeur };
    const id = 'champ' + ++numero, v = valeurs[c.cle] ?? '';
    if (c.type === 'case') { const e = h('input', { id, name: c.cle, type: 'checkbox', checked: !!v, disabled: !!c.bloque }); return { bloc: h('div', { className: 'case' }, e, h('label', { htmlFor: id }, c.nom, c.aide && h('small', {}, c.aide))), lire: () => ({ [c.cle]: e.checked }) }; }
    const commun = { id, name: c.cle, required: !!c.requis };
    const e = c.type === 'liste' ? h('select', commun, c.options.map(([val, nom]) => h('option', { value: val, selected: val === v }, nom)))
      : c.type === 'note' ? h('textarea', { ...commun, rows: 3, value: v, maxLength: 10000 })
      : h('input', { ...commun, type: c.type || 'text', value: v, autocomplete: c.auto || 'off', ...(c.type !== 'date' && c.type !== 'time' && { maxLength: c.max || 200 }), ...(c.min && { min: c.min }), ...(c.taille && { minLength: c.taille }), ...(c.clavier && { inputMode: c.clavier }) });
    return { bloc: h('div', { className: 'champ' + (c.demi ? ' demi' : '') }, h('label', { htmlFor: id }, c.nom), e, c.aide && h('small', {}, c.aide)), lire: () => ({ [c.cle]: typeof e.value === 'string' && c.type !== 'password' ? e.value.trim() : e.value }) };
  });
  const erreur = h('p', { className: 'erreur', role: 'alert' }), bouton = h('button', { className: 'principal' }, valider);
  return h('form', { onsubmit: async ev => {
    ev.preventDefault();
    const v = Object.assign({}, ...lus.map(l => l.lire()));
    erreur.textContent = ''; bouton.disabled = true;
    try { const faute = await controle?.(v); if (faute) erreur.textContent = faute; else finir(v); }
    catch (e) { console.error(e); erreur.textContent = e.genre === 'reseau' ? 'Pas de connexion. Réessayez une fois en ligne.' : e.message; }
    finally { bouton.disabled = false; }
  } }, h('div', { className: 'champs' }, lus.map(l => l.bloc)), erreur, h('div', { className: 'pied' }, extra?.(finir), bouton));
});
export const changements = (avant, apres) => Object.fromEntries(Object.entries(apres).filter(([k, v]) => JSON.stringify(avant[k] ?? '') !== JSON.stringify(v ?? '')));

export const installee = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
export const appareilApple = /iPhone|iPad|Macintosh/.test(navigator.userAgent);
const ios = /iPhone|iPad/.test(navigator.userAgent) || /Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1;
// Ces navigateurs peuvent effacer les données d'un site non visité depuis une semaine.
export const memoireFragile = () => !installee() && (ios || /Safari/.test(navigator.userAgent) && !/Chrome|Chromium|Edg|Android/.test(navigator.userAgent));
export const taille = o => o < 1e6 ? Math.max(1, Math.round(o / 1000)) + ' ko' : (o / 1e6).toFixed(1).replace('.', ',') + ' Mo';
