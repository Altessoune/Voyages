import { app } from '../etat.js';
import { h, icone, dialogue, dire } from '../ui.js';
import * as cal from '../calendrier.js';
import { lieuxDuJour, lieuPourRepas, chercherRestaurants, ouvert, horairesEnClair } from '../restaurants.js';

const REPAS = { dejeuner: ['Déjeuner', '12:30'], diner: ['Dîner', '19:30'] };
export const peutManger = (c, j) => lieuxDuJour(c, j).length > 0 || j === cal.aujourdhui();
const position = () => new Promise((ok, ko) => navigator.geolocation ? navigator.geolocation.getCurrentPosition(p => ok({ lat: p.coords.latitude, lon: p.coords.longitude }), e => ko(new Error(e.code === 1 ? 'La position est refusée pour cette application. Choisissez un lieu du programme, ou autorisez-la dans les réglages du téléphone.' : 'Position introuvable. Choisissez un lieu du programme.')), { timeout: 15000, maximumAge: 120000 }) : ko(new Error('Cet appareil ne donne pas sa position.')));
const aPied = m => { const t = Math.max(1, Math.round(m * 1.3 / 80)); return `${m < 950 ? Math.max(10, Math.round(m / 10) * 10) + ' m' : (m / 1000).toFixed(1).replace('.', ',') + ' km'}${t <= 40 ? `, ${t} min à pied` : ''}`; };

export async function ouManger(c, j) {
  const lieux = lieuxDuJour(c, j), auj = j === cal.aujourdhui();
  let repas = auj && new Date().getHours() >= 15 ? 'diner' : 'dejeuner', choixLieu = null, cuisine = '', resultat = null, montres = 15, demande = 0;
  const choix = await dialogue('Où manger ?', finir => {
    const option = (v, t, s) => h('option', { value: v, selected: s }, t);
    const sRepas = h('select', { id: 'm-repas', onchange: () => { repas = sRepas.value; if (choixLieu === null) { remplirLieux(); charger(); } else afficher(); } }, Object.entries(REPAS).map(([k, [n]]) => option(k, n, k === repas)));
    const sLieu = h('select', { id: 'm-lieu', onchange: () => { choixLieu = sLieu.value; charger(); } }), sCuisine = h('select', { id: 'm-cuisine', onchange: () => { cuisine = sCuisine.value; montres = 15; afficher(); } });
    const etat = h('p', { role: 'status' }), liste = h('ul', { className: 'restos' }), plus = h('button', { type: 'button', hidden: true, onclick: () => { montres += 15; afficher(); } }, 'En voir plus');
    const remplirLieux = () => { const i = lieuPourRepas(lieux, REPAS[repas][1]); sLieu.replaceChildren(...lieux.map((l, k) => option(String(k), [l.heure, l.nom].filter(Boolean).join(' '), k === i)), option('ici', 'Ma position actuelle', i < 0)); };
    async function charger() {
      const moi = ++demande;
      resultat = null; cuisine = ''; montres = 15; liste.replaceChildren(); plus.hidden = true; sCuisine.disabled = true; etat.textContent = 'Recherche en cours…';
      try {
        const r = await chercherRestaurants(sLieu.value === 'ici' ? await position() : lieux[+sLieu.value]);
        if (moi !== demande) return;
        resultat = r;
        const n = new Map(); r.liste.forEach(x => [...x.cuisines, x.vege && 'options végétariennes'].filter(Boolean).forEach(k => n.set(k, (n.get(k) || 0) + 1)));
        sCuisine.replaceChildren(option('', 'Toutes', true), ...[...n].sort((a, b) => b[1] - a[1]).map(([k, x]) => option(k, `${k[0].toUpperCase() + k.slice(1)} (${x})`))); sCuisine.disabled = !n.size;
        afficher();
      } catch (e) { console.error(e); if (moi === demande) etat.textContent = e.genre === 'reseau' ? 'Une connexion est nécessaire pour chercher des restaurants.' : e.message; }
    }
    function afficher() {
      if (!resultat) return;
      const heure = REPAS[repas][1], l = resultat.liste.filter(x => !cuisine || x.cuisines.includes(cuisine) || cuisine === 'options végétariennes' && x.vege).map(x => ({ x, o: ouvert(x.horaires, j, heure) })).sort((a, b) => (a.o === false) - (b.o === false));
      etat.textContent = !l.length ? 'Aucun restaurant connu autour de ce lieu.' : !resultat.complet ? 'Le service détaillé est saturé : cuisine et horaires manquent pour le moment.' : '';
      liste.replaceChildren(...l.slice(0, montres).map(({ x, o }) => h('li', { className: o === false ? 'ferme' : '' },
        h('div', { className: 'quoi' }, h('b', {}, x.nom), h('small', {}, [x.cuisines.length && 'Cuisine : ' + x.cuisines.join(', '), x.vege && 'options végétariennes'].filter(Boolean).join(' ; ')), h('small', {}, aPied(x.distance)),
          h('small', { className: o === true ? 'recoit' : o === false ? 'doit' : '' }, o === true ? `Ouvert à ${heure} ce jour-là` : o === false ? `Fermé à ${heure} ce jour-là` : x.horaires ? '' : 'Horaires inconnus'), x.horaires && h('small', {}, horairesEnClair(x.horaires)),
          h('p', { className: 'aller' }, h('a', { href: 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent([x.nom, x.adresse || `${x.lat},${x.lon}`].join(', ')), target: '_blank', rel: 'noopener noreferrer' }, 'Avis et photos'), x.site && h('a', { href: x.site, target: '_blank', rel: 'noopener noreferrer' }, 'Site web'), x.tel && h('a', { href: 'tel:' + x.tel.replace(/[^\d+]/g, '') }, 'Appeler'))),
        c.ecrire && h('button', { type: 'button', 'aria-label': `Ajouter ${x.nom}`, onclick: () => finir({ x, repas }) }, icone('plus'), 'Ajouter'))));
      plus.hidden = l.length <= montres;
    }
    remplirLieux(); charger();
    const champ = (nom, e, demi) => h('div', { className: 'champ' + (demi ? ' demi' : '') }, h('label', { htmlFor: e.id }, nom), e);
    return [h('div', { className: 'champs' }, champ('Repas', sRepas, true), champ('Cuisine', sCuisine, true), champ('Autour de', sLieu)), etat, liste, plus, h('p', { className: 'credit' }, h('small', {}, 'Horaires à vérifier avant d’y aller. © les contributeurs d’OpenStreetMap'))];
  });
  demande++;
  if (!choix) return;
  const { x } = choix, [nom, heure] = REPAS[choix.repas];
  await app.donnees.creer('activites', { id: crypto.randomUUID(), voyage: c.v.id, titre: `${nom} : ${x.nom}`.slice(0, 200), jour: j, heure, ordre: cal.ordrePourHeure(cal.activitesDu(c.activites, j), heure), lieu: x.adresse || x.nom, lat: +x.lat.toFixed(6), lon: +x.lon.toFixed(6), note: [x.cuisines.length && 'Cuisine ' + x.cuisines.join(', '), x.tel && 'Tél. ' + x.tel, x.horaires && 'Horaires : ' + horairesEnClair(x.horaires), x.site].filter(Boolean).join('\n') });
  dire(`${x.nom} est au programme. Pensez à réserver la table.`);
}
