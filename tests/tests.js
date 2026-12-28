// Données fictives uniquement.
import * as cal from '../app/calendrier.js';
import { ouvrir } from '../app/db.js';
import { creerDonnees } from '../app/donnees.js';
import { creerSynchro, prochainEnvoi } from '../app/sync.js';
import { creerMonde, fauxServeur } from './faux-serveur.js';
import { testerSql } from './sql.js';
import { testerClient } from './client.js';
import * as arg from '../app/argent.js';
import { ciel } from '../app/services.js';
import * as resto from '../app/restaurants.js';
import * as ia from '../app/ia.js';
import { classer } from '../app/serveur.js';
import { tuilesAutour, choisirTuiles } from '../app/hors-ligne.js';

const res = [], ok = (nom, v, vu) => res.push((v ? 'OK    ' : 'ECHEC ') + nom + (v ? '' : ' -> ' + JSON.stringify(vu)));
const eg = (nom, vu, attendu) => ok(nom, JSON.stringify(vu) === JSON.stringify(attendu), vu);
const id = () => crypto.randomUUID();

// ---------- Calendrier ----------
eg('5 jours', cal.jours('2027-03-26', '2027-03-30').length, 5);
eg('changement d’heure et de mois', cal.jours('2027-03-27', '2027-04-01'), ['2027-03-27', '2027-03-28', '2027-03-29', '2027-03-30', '2027-03-31', '2027-04-01']);
eg('année bissextile', cal.plus('2028-02-28', 1), '2028-02-29');
eg('jour de la semaine sans décalage', cal.jourSemaine('2027-01-01'), 'vendredi');
const et = cal.trierEtapes([{ id: 'b', arrivee: '2027-05-03', depart: '2027-05-06' }, { id: 'a', arrivee: '2027-05-01', depart: '2027-05-03' }]);
eg('jour de trajet : étape d’arrivée', cal.etapeDuJour(et, '2027-05-03').id, 'b');
eg('dernier jour : étape quittée', cal.etapeDuJour(et, '2027-05-06').id, 'b');
eg('jour sans étape', cal.etapeDuJour(et, '2027-05-09'), undefined);
const act = [{ id: '1', jour: 'j', heure: '09:00', ordre: 1 }, { id: '2', jour: 'j', heure: '', ordre: 2 }, { id: '3', jour: 'j', heure: '14:00', ordre: 3 }];
eg('ordre pour 10:00', cal.ordrePourHeure(act, '10:00'), 2.5);
eg('ordre pour 08:00', cal.ordrePourHeure(act, '08:00'), 0);
eg('ordre sans heure', cal.ordrePourHeure(act, ''), 4);
eg('ordre dans une liste vide', cal.ordrePourHeure([], '10:00'), 1);
const resas = [{ type: 'hotel', debut: 'j', heure_debut: '15:00', fin: 'k', heure_fin: '11:00' }, { type: 'vol', debut: 'j', heure_debut: '07:00', fin: 'j', heure_fin: '09:00' }];
eg('programme : réservations à leur heure', cal.programme(act, resas, 'j').map(x => x.activite?.id || x.reservation.type), ['vol', '1', '2', '3', 'hotel']);
eg('programme : départ de l’hôtel', cal.programme(act, resas, 'k').map(x => x.moment), ['Départ']);

// ---------- Restaurants ----------
{ // 2027-05-03 est un lundi
  const o = (t, j, h) => resto.ouvert(t, '2027-05-0' + j, h);
  eg('horaires lus', [o('Tu-Sa 12:00-22:30', 3, '12:30'), o('Tu-Sa 12:00-22:30', 4, '12:30'), o('Mo-Th 12:00-15:00,18:00-23:00; Su off', 3, '16:00'), o('Mo-Th 12:00-15:00,18:00-23:00; Su off', 3, '19:30'), o('Th-Mo 12:00-14:00, 19:00-22:00; Tu-We off', 3, '12:30'), o('Th-Mo 12:00-14:00, 19:00-22:00; Tu-We off', 5, '12:30'), o('09:30-02:00', 5, '19:30'), o('24/7', 5, '19:30'), o('Mo-Su 12:00-23:00; We off', 5, '19:30'), o('Mo,Th-Su 12:00-14:00', 4, '12:30'), o('Mo-Su 12:00-14:00; PH off', 4, '12:30')], [false, true, false, true, true, false, true, true, false, false, true]);
  eg('horaires douteux : on ne se prononce pas', ['Apr-Oct: Mo-Su 12:00-14:00', 'Mo-Fr 12:00+', 'sur réservation', 'Mo-Fr 12:00-14:00 || "appeler"', ''].map(t => o(t, 3, '12:30')), [null, null, null, null, null]);
  const e = { id: 'e', nom: 'Lisbonne', arrivee: '2027-05-01', depart: '2027-05-05', lat: 38.7, lon: -9.1 }, a = (titre, heure, ordre, lat) => ({ id: titre, titre, jour: '2027-05-02', heure, ordre, lat, lon: -9 });
  const l = resto.lieuxDuJour({ etapes: [e], reservations: [{ type: 'vol', titre: 'Vol', debut: '2027-05-02', heure_debut: '08:00', lat: 1, lon: 1 }], activites: [a('Tour', '10:00', 1, 38.69), a('Musée', '15:00', 2, 38.71), a('Sans lieu', '18:00', 3, null)] }, '2027-05-02');
  eg('lieu avant le repas', [l.map(x => x.nom), l[resto.lieuPourRepas(l, '12:30')].nom, l[resto.lieuPourRepas(l, '19:30')].nom, resto.lieuPourRepas([], '12:30')], [['Tour', 'Musée', 'Lisbonne'], 'Tour', 'Musée', -1]);
  ok('distance', Math.abs(resto.distance({ lat: 48.8584, lon: 2.2945 }, { lat: 48.8606, lon: 2.3376 }) - 3165) < 30);
  const r = resto.lireOverpass([{ lat: 38.7, lon: -9.1, tags: { name: 'A', cuisine: 'portuguese;pizza;inconnue', website: 'javascript:alert(1)' } }, { center: { lat: 38.7, lon: -9.1 }, tags: { name: 'B', website: 'exemple.pt', 'diet:vegan': 'yes' } }, { lat: 1, lon: 1, tags: {} }], { lat: 38.7, lon: -9.1 });
  eg('fiches lues, lien piégé écarté', [r.length, r[0].cuisines, r[0].site, r[1].site, r[1].vege], [2, ['portugaise', 'pizzas'], '', 'https://exemple.pt/', true]);
}
// ---------- Captures ----------
{
  const v = { debut: '2027-05-01', fin: '2027-05-04' }, b = o => ({ genre: 'lieu', nom: 'X', ville: '', adresse: '', jour_numero: 0, date: '', heure: '', date_fin: '', heure_fin: '', reference: '', note: '', ...o });
  const l = ia.nettoyer([b({ nom: 'Alfama', jour_numero: 2, date: '0000-00-00', heure: '00:00' }), b({ nom: ' alfama ' }), b({ nom: '' }), b({ nom: 'Lisbonne', ville: 'Lisbonne' }), b({ nom: '3 jours à Lisbonne' }), null, b({ nom: 'Couvent', heure: '09:30', reference: '4.5', note: '98214' }), b({ nom: 'Loin', jour_numero: 9, date: '2027-06-01' }), b({ nom: 'Fiche', date: '2027-05-01', heure: '09:30' }), b({ genre: 'activite', nom: 'Tour', date: '2027-05-03', heure: '14:00' })], v);
  eg('captures : valeurs douteuses écartées', l.map(p => [p.titre, p.genre, p.jour, p.heure, p.note, 'reference' in p]), [['Alfama', 'lieu', '2027-05-02', '', '', false], ['Couvent', 'lieu', null, '', '', false], ['Loin', 'lieu', null, '', '', false], ['Fiche', 'lieu', null, '', '', false], ['Tour', 'activite', '2027-05-03', '14:00', '', false]]);
  const [r, s] = ia.nettoyer([b({ genre: 'hotel', nom: 'Hôtel', date: '2027-05-01', heure: '15:00', date_fin: '2027-05-04', heure_fin: '11:00', reference: 'AB12' }), b({ genre: 'vol', nom: 'Vol', date: '2027-02-30', date_fin: '2027-05-04' })], v);
  eg('captures : réservations', [r.debut, r.heure_debut, r.fin, r.heure_fin, r.reference, s.debut, s.fin], ['2027-05-01', '15:00', '2027-05-04', '11:00', 'AB12', null, null]);
  eg('captures : lieux crédibles', [ia.seRessemblent('Tour de Belém', 'Torre de Belém, Lisbonne'), ia.seRessemblent('Musée du Fado', 'Musée de Cluny'), ia.seRessemblent('Cacila', 'Cacilhas'), ia.seRessemblent('LX Factory', 'LxFactory, Lisbonne')], [true, false, false, true]);
}
// ---------- Argent ----------
eg('montants lus', ['12,50', '1 234,5', '1.234,50', '1,234.50', '12 €', '.5', '0', '-3', 'abc', '1,2,3', ''].map(arg.lireNombre), [12.5, 1234.5, 1234.5, 1234.5, 12, 0.5, null, null, null, null, null]);
eg('10 € en trois : rien ne se perd', [...arg.repartir(1000, ['c', 'a', 'b']).values()].sort(), [333, 333, 334]);
eg('même partage quel que soit l’ordre', JSON.stringify([...arg.repartir(1001, ['c', 'a', 'b'])]), JSON.stringify([...arg.repartir(1001, ['b', 'c', 'a'])]));
const dep = (montant, payeur, parts, o = {}) => ({ montant, payeur, parts, devise: 'EUR', taux: 1, categorie: 'repas', ...o });
const comptes = [dep(90, 'a', ['a', 'b', 'c']), dep(30, 'b', ['a', 'b', 'c']), dep(20, 'a', ['b'], { devise: 'USD', taux: 0.9 })], so = arg.soldes(comptes, 'EUR');
eg('soldes', [so.get('a'), so.get('b'), so.get('c')], [6800, -2800, -4000]);
eg('règlements', arg.reglements(so), [{ de: 'c', a: 'a', somme: 4000 }, { de: 'b', a: 'a', somme: 2800 }]);
const regle = arg.soldes([...comptes, dep(40, 'c', ['a'], { categorie: 'remboursement' }), dep(28, 'b', ['a'], { categorie: 'remboursement' })], 'EUR');
eg('après remboursement : quittes', [...regle.values()], [0, 0, 0]);
eg('un remboursement n’est pas une dépense', arg.total([...comptes, dep(40, 'c', ['a'], { categorie: 'remboursement' })], 'EUR'), 13800);
eg('yens sans centimes, dinars à trois décimales', [arg.unites('JPY'), arg.unites('EUR'), arg.unites('TND')], [1, 100, 1000]);
{ // Au hasard : la somme des soldes est toujours nulle et les règlements soldent tout.
  let bon = true; const g = ['a', 'b', 'c', 'd', 'e'];
  for (let k = 0; k < 300; k++) {
    const s = arg.soldes(Array.from({ length: 12 }, () => dep(Math.ceil(Math.random() * 99999) / 100, g[Math.random() * 5 | 0], g.filter((_, i) => i === (k % 5) || Math.random() < .5), { taux: 0.1 + Math.random() })), 'EUR');
    if ([...s.values()].reduce((x, y) => x + y, 0)) bon = false;
    const l = arg.reglements(new Map(s)); l.forEach(x => { s.set(x.de, s.get(x.de) + x.somme); s.set(x.a, s.get(x.a) - x.somme); });
    if ([...s.values()].some(Boolean) || l.length > 4) bon = false;
  }
  ok('300 groupes au hasard : comptes justes', bon);
}
eg('ciel', [0, 2, 3, 45, 61, 75, 80, 86, 95].map(x => ciel(x).icone), ['soleil', 'eclaircies', 'nuage', 'brouillard', 'pluie', 'neige', 'pluie', 'neige', 'orage']);

// ---------- Passage à la version 2 sur l'appareil ----------
{
  const nom = 'test-' + id();
  await new Promise(o => { const q = indexedDB.open(nom, 1); q.onupgradeneeded = () => ['voyages', 'membres', 'profils', 'etapes', 'activites', 'reservations', 'documents', 'fichiers', 'reglages', 'file'].forEach(m => { const s = q.result.createObjectStore(m, m === 'file' ? { keyPath: 'n', autoIncrement: true } : { keyPath: 'id' }); if (m === 'reglages') { s.put({ id: 'version:x', valeur: 4 }); s.put({ id: 'moi', valeur: { id: 'u' } }); } if (m === 'voyages') s.put({ id: 'x', titre: 'Ancien' }); if (m === 'file') s.add({ table: 'voyages', id: 'x', champs: {} }); if (m === 'fichiers') s.put({ id: 'f' }); }); q.onsuccess = () => { q.result.close(); o(); }; });
  const b = await ouvrir(nom);
  eg('mise à jour de l’appareil : rien n’est perdu', [(await b.un('voyages', 'x')).titre, (await b.tout('file')).length, (await b.tout('fichiers')).length, (await b.reglage('moi')).id, await b.reglage('version:x', 'relire'), (await b.tout('depenses')).length], ['Ancien', 1, 1, 'u', 'relire', 0]);
  b.fermer(); indexedDB.deleteDatabase(nom);
}

// ---------- File ----------
eg('file : réunit ce qui se suit', prochainEnvoi([{ n: 1, table: 'a', id: 'x', creer: true, champs: { t: 1, h: 1 } }, { n: 2, table: 'a', id: 'x', champs: { t: 2 } }, { n: 3, table: 'b', id: 'y', champs: {} }, { n: 4, table: 'a', id: 'x', champs: { t: 3 } }]),
  { table: 'a', id: 'x', creer: true, champs: { t: 2, h: 1 }, numeros: [1, 2] });
eg('erreurs classées', [classer({ code: '42501' }, 403).genre, classer({ message: 'Failed to fetch', code: '' }, 0).genre, classer({ code: 'PGRST301' }, 401).genre, classer({ code: '23514' }, 400).genre, classer({}, 503).genre], ['refus', 'reseau', 'session', 'refus', 'serveur']);

// ---------- Deux appareils ----------
const monde = creerMonde(), bases = [];
for (const p of ['Alice', 'Bruno', 'Chloé']) monde.comptes.push({ id: id(), email: p, mdp: 'x', prenom: p });
async function appareil(i) {
  const nom = 'test-' + id(), base = await ouvrir(nom), messages = [], serveur = fauxServeur(monde, monde.comptes[i]);
  bases.push([nom, base]);
  const sync = creerSynchro({ base, serveur, dire: m => messages.push(m) }), donnees = creerDonnees(base);
  return { base, serveur, sync, donnees, messages, s: sync.synchroniser, lire: (t, x) => base.un(t, x) };
}
const A = await appareil(0), B = await appareil(1), C = await appareil(2);
const V = id(), M = id();
await A.donnees.creer('voyages', { id: V, titre: 'Lisbonne', debut: '2027-05-01', fin: '2027-05-05', note: '' });
await A.donnees.creer('activites', { id: M, voyage: V, titre: 'Musée', jour: '2027-05-02', heure: '10:00', ordre: 1, note: '' });
A.serveur.coupe = true; await A.s();
eg('hors-ligne : rien n’est perdu', [A.sync.etat.phase, (await A.base.tout('file')).length], ['horsligne', 2]);
A.serveur.coupe = false; await A.s();
eg('retour du réseau : file vidée', [A.sync.etat.phase, (await A.base.tout('file')).length, monde.activites.length], ['repos', 0, 1]);
await B.serveur.rejoindre(await A.serveur.inviter(V, 'editeur')); await C.serveur.rejoindre(await A.serveur.inviter(V, 'lecteur'));
await B.s(); await C.s(); await A.s();
ok('l’invité reçoit le voyage', (await B.lire('activites', M))?.titre === 'Musée' && (await B.base.tout('profils')).length === 3);

B.serveur.coupe = true;
await A.donnees.modifier('activites', M, { heure: '11:30' });
await B.donnees.modifier('activites', M, { note: 'Fermé le lundi' });
await A.s(); B.serveur.coupe = false; await B.s(); await A.s();
const [ma, mb] = [await A.lire('activites', M), await B.lire('activites', M)];
eg('deux modifications simultanées sont réunies', [ma.heure, ma.note, mb.heure, mb.note], ['11:30', 'Fermé le lundi', '11:30', 'Fermé le lundi']);

const contenu = B.serveur.contenu; // modification locale faite pendant la réception
B.serveur.contenu = async v => { const r = await contenu(v); B.serveur.contenu = contenu; await B.donnees.modifier('activites', M, { titre: 'Musée des azulejos' }); return r; };
await A.donnees.modifier('activites', M, { heure: '12:00' }); await A.s(); await B.s();
eg('modification pendant la réception conservée', [(await B.lire('activites', M)).titre, (await B.lire('activites', M)).heure], ['Musée des azulejos', '12:00']);
await B.s(); await A.s(); eg('puis partagée', (await A.lire('activites', M)).titre, 'Musée des azulejos');

const N = id(); // coupure juste après l'arrivée au serveur : l'envoi recommence sans doublon
await A.donnees.creer('activites', { id: N, voyage: V, titre: 'Tram 28', jour: null, heure: '', ordre: 1, note: '' });
A.serveur.apresCreer = () => { throw Object.assign(new Error(), { genre: 'reseau' }); };
await A.s(); await A.s(); eg('envoi interrompu : pas de doublon', [monde.activites.filter(a => a.id === N).length, (await A.base.tout('file')).length], [1, 0]);

B.serveur.coupe = true; const annuler = await B.donnees.supprimer('activites', await B.lire('activites', M)); await B.s();
await A.donnees.modifier('activites', M, { note: 'Billets pris' }); await A.s();
B.serveur.coupe = false; await B.s(); await A.s();
eg('suppression hors-ligne', [await A.lire('activites', M), await B.lire('activites', M)], [undefined, undefined]);
await annuler(); await B.s(); await A.s();
eg('suppression annulée, sans perdre le reste', [(await A.lire('activites', M))?.note, (await B.lire('activites', M))?.note], ['Billets pris', 'Billets pris']);

await C.s(); await C.donnees.modifier('activites', M, { titre: 'Piraté' }); await C.s();
eg('lecteur : refusé, prévenu, remis en état', [(await C.lire('activites', M)).titre, monde.activites.find(a => a.id === M).titre, C.messages.length, (await C.base.tout('file')).length], ['Musée des azulejos', 'Musée des azulejos', 1, 0]);

const Cp = id();
await A.donnees.creer('documents', { id: Cp, voyage: V, nom: 'Capture 1', reservation: null, type: 'image/png', taille: 3, a_trier: true, lecture: null }, [{ id: Cp, type: 'image/png', octets: new Uint8Array([1, 2, 3]).buffer }]); await A.s(); await B.s();
await B.donnees.modifier('documents', Cp, { lecture: [{ id: 'p', titre: 'Alfama' }] }); await B.s(); await A.s();
eg('capture envoyée, lue ailleurs, propositions reçues', [(await B.lire('documents', Cp)).a_trier, (await A.lire('documents', Cp)).lecture, (await B.sync.telecharger(await B.lire('documents', Cp))).octets.byteLength], [true, [{ id: 'p', titre: 'Alfama' }], 3]);
const Dp = id();
await A.donnees.creer('depenses', { id: Dp, voyage: V, titre: 'Dîner', montant: 42.5, devise: 'EUR', taux: 1, jour: '2027-05-02', categorie: 'repas', payeur: '*', parts: ['*'], note: '' });
await A.donnees.modifier('voyages', V, { autres: ['Zoé'], budget: 500 }); await A.s(); await C.s();
eg('dépense et budget partagés', [(await C.lire('depenses', Dp))?.montant, (await C.lire('voyages', V)).autres, (await C.lire('voyages', V)).budget], [42.5, ['Zoé'], 500]);

const D = id(), P = id(), octets = new Uint8Array([1, 2, 3]).buffer;
await A.donnees.creer('documents', { id: D, voyage: V, reservation: null, nom: 'billet.pdf', type: 'application/pdf', taille: 3 }, [{ id: D, type: 'application/pdf', octets }]);
await A.donnees.creer('documents', { id: P, voyage: V, reservation: null, nom: 'passeport', type: 'image/jpeg', taille: 3, local: true }, [{ id: P, type: 'image/jpeg', octets }]);
await A.donnees.modifier('documents', P, { nom: 'Passeport' });
await A.s(); await B.base.regler('horsligne:' + V, true); await B.s(); await C.s();
ok('document partagé', monde.fichiers[`${V}/${D}`]?.length === 3 && !!await B.lire('documents', D));
eg('voyage préparé : fichier descendu seul', [new Uint8Array((await B.lire('fichiers', D)).octets).length, await C.lire('fichiers', D)], [3, undefined]);
ok('document de l’appareil jamais envoyé', !JSON.stringify([monde, A.serveur.journal]).includes(P) && (await A.lire('documents', P)).nom === 'Passeport');

const PB = id(); await B.donnees.creer('documents', { id: PB, voyage: V, nom: 'carte', type: 'image/jpeg', taille: 3, local: true }, [{ id: PB, type: 'image/jpeg', octets }]);
for (const x of [1, 2]) await A.serveur.retirer(monde.membres.find(m => m.profil === monde.comptes[x].id).id);
await B.s(); await C.s();
eg('membre retiré : plus rien sur l’appareil', [await C.lire('voyages', V), (await C.base.tout('activites')).length], [undefined, 0]);
ok('sauf s’il y a un document propre à l’appareil', (await B.lire('voyages', V))?.detache && !!await B.lire('fichiers', PB));

const av = await A.donnees.supprimer('voyages', await A.lire('voyages', V)); await A.s();
ok('voyage supprimé', monde.voyages[0].supprime_a);
await av(); await A.s(); ok('suppression du voyage annulée', !monde.voyages[0].supprime_a && (await A.lire('activites', M))?.titre, await A.lire('voyages', V));
for (const [nom, b] of bases) { b.fermer(); indexedDB.deleteDatabase(nom); }

// ---------- Carte hors-ligne ----------
const t = tuilesAutour([{ lat: 38.71, lon: -9.14 }]);
ok('tuiles : zoom 14 au bon endroit', t.some(x => x.z === 14 && x.x === 7776 && x.y === 6278), t.length);
ok('tuiles : plafond respecté', choisirTuiles(Array.from({ length: 80 }, (_, i) => ({ lat: 40 + i / 10, lon: i / 5 }))).length <= 3000);
ok('tuiles : pas de doublon', new Set(t.map(x => [x.z, x.x, x.y].join())).size === t.length);
ok('tuiles : pôles et antiméridien', tuilesAutour([{ lat: 89, lon: 179.99 }]).every(x => x.x >= 0 && x.x < 2 ** x.z && x.y >= 0 && x.y < 2 ** x.z));

await testerClient(ok).catch(e => ok('Client', false, e.message));
await testerSql(ok).catch(e => ok('SQL', false, e.message));
document.getElementById('r').textContent = res.filter(l => l[0] === 'E').length + ' échec(s) sur ' + res.length + '\n\n' + res.join('\n');
