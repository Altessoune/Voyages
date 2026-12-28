import { app } from '../etat.js';
import { $, h, icone, formulaire, changements, tenter, dire, memoireFragile, taille, pluriel } from '../ui.js';
import * as cal from '../calendrier.js';
import { champLieu } from '../lieux.js';
import { teteVoyage, effacer } from './itineraire.js';
import { allerA, choisirSurCarte } from './carte.js';

const MAX = 10485760;
export function ecranDocuments(c) {
  const j = cal.aujourdhui(), finie = r => (r.fin || r.debut) < j, avenir = c.reservations.filter(r => !finie(r)), passees = c.reservations.filter(finie);
  const connues = new Set(c.reservations.map(r => r.id)), libres = c.documents.filter(d => !connues.has(d.reservation));
  const zone = h('section', { className: 'depot' }, h('h2', { className: 'titre-section' }, 'Autres documents'), libres.length ? h('ul', { className: 'docs' }, libres.map(d => pastille(c, d))) : h('p', {}, h('small', {}, 'Assurance, passeport, plan… Ce qui ne dépend d’aucune réservation.')), c.ecrire && choixFichier(c, null, 'Ajouter un document'));
  if (c.ecrire) recevoirDepot(zone, c, null);
  return [teteVoyage(c),
    c.ecrire && h('div', { className: 'actions' }, h('button', { className: 'principal', onclick: tenter(() => ouvrirReservation(c)) }, icone('plus'), 'Ajouter une réservation')),
    !c.reservations.length && h('p', { className: 'avis' }, 'Vols, trains, hôtels : ajoutez une réservation, puis joignez-y le billet pour l’avoir sous la main, même sans réseau.'),
    h('section', { className: 'billets' }, avenir.map(r => billet(c, r))), zone,
    passees.length > 0 && h('details', {}, h('summary', {}, pluriel(passees.length, 'réservation passée', 'réservations passées')), h('section', { className: 'billets' }, passees.map(r => billet(c, r))))];
}
const quand = (j, x) => [cal.jourCourt(j), x].filter(Boolean).join(', ');
function billet(c, r) {
  const [nom, a, b] = cal.TYPES[r.type], i = c.etapes.indexOf(cal.etapeDuJour(c.etapes, r.debut));
  const e = h('article', { className: 'billet ' + (i < 0 ? 'sans-etape' : 'c' + i % cal.COULEURS) },
    h('button', { className: 'recto', onclick: tenter(() => ouvrirReservation(c, r)) }, icone(r.type), h('span', {}, h('small', {}, nom), h('b', {}, r.titre))),
    h('dl', {}, h('div', {}, h('dt', {}, a), h('dd', {}, quand(r.debut, r.heure_debut))), r.fin && h('div', {}, h('dt', {}, b), h('dd', {}, quand(r.fin, r.heure_fin))), r.reference && h('div', {}, h('dt', {}, 'Référence'), h('dd', { className: 'code' }, r.reference))),
    r.lieu && h('p', { className: 'adresse' }, r.lieu, r.lat != null && allerA(r)), r.note && h('p', { className: 'note' }, r.note),
    h('div', { className: 'talon' }, h('ul', { className: 'docs' }, c.documents.filter(d => d.reservation === r.id).map(d => pastille(c, d))), c.ecrire && choixFichier(c, r.id, 'Joindre un billet')));
  if (c.ecrire) recevoirDepot(e, c, r.id);
  return e;
}
function pastille(c, d) {
  const la = app.fichiers.has(d.id);
  return h('li', {}, h('button', { className: 'doc', onclick: tenter(() => voir(c, d)) }, icone('autre'), h('span', {}, h('b', {}, d.nom), h('small', {}, d.local ? 'Sur cet appareil seulement' : la ? taille(d.taille) + ', disponible hors-ligne' : taille(d.taille) + ', à télécharger'))),
    c.ecrire && h('button', { className: 'rond', 'aria-label': 'Modifier ' + d.nom, onclick: tenter(() => editerDocument(c, d)) }, icone('modifier')));
}
function choixFichier(c, reservation, texte) {
  const e = h('input', { type: 'file', accept: 'application/pdf,image/*', multiple: true, onchange: tenter(async () => { const l = [...e.files]; e.value = ''; await ajouter(c, l, reservation); }) });
  return h('label', { className: 'bouton fichier' }, icone('plus'), texte, e);
}
function recevoirDepot(zone, c, reservation) {
  const dedans = ev => [...ev.dataTransfer?.types || []].includes('Files');
  zone.addEventListener('dragover', ev => { if (dedans(ev)) { ev.preventDefault(); zone.classList.add('survol'); } });
  zone.addEventListener('dragleave', ev => { if (!zone.contains(ev.relatedTarget)) zone.classList.remove('survol'); });
  zone.addEventListener('drop', tenter(async ev => { if (!dedans(ev)) return; ev.preventDefault(); zone.classList.remove('survol'); await ajouter(c, [...ev.dataTransfer.files], reservation); }));
}
// Photos ramenées à une taille raisonnable ; les petits PNG (captures de QR codes) restent intacts.
export async function convertir(f) {
  const debut = new Uint8Array(await f.slice(0, 1024).arrayBuffer());
  if (String.fromCharCode(...debut).includes('%PDF-')) { if (f.size > MAX) throw new Error(`« ${f.name} » dépasse 10 Mo.`); return { type: 'application/pdf', octets: await f.arrayBuffer() }; }
  if (debut[0] === 0x89 && debut[1] === 0x50 && f.size < 1500000) return { type: 'image/png', octets: await f.arrayBuffer() };
  let b; try { b = await createImageBitmap(f); } catch { throw new Error(`« ${f.name} » n’est ni un PDF ni une image lisible.`); }
  const e = Math.min(1, 2400 / Math.max(b.width, b.height)), t = h('canvas', { width: Math.max(1, Math.round(b.width * e)), height: Math.max(1, Math.round(b.height * e)) }), x = t.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, t.width, t.height); x.drawImage(b, 0, 0, t.width, t.height); b.close();
  const blob = await new Promise(r => t.toBlob(r, 'image/jpeg', 0.88));
  if (!blob) throw new Error('L’image n’a pas pu être enregistrée.');
  return { type: 'image/jpeg', octets: await blob.arrayBuffer() };
}
async function ajouter(c, fichiers, reservation) {
  for (const f of fichiers) {
    const { type, octets } = await convertir(f), fragile = memoireFragile();
    if (!octets.byteLength) throw new Error(`« ${f.name} » est vide.`);
    const v = await formulaire('Ajouter le document', [{ cle: 'nom', nom: 'Nom', requis: true }, { cle: 'reservation', nom: 'Réservation', type: 'liste', options: choixReservations(c) },
      { cle: 'local', nom: 'Garder sur cet appareil seulement', type: 'case', bloque: fragile, aide: fragile ? 'Indisponible ici : ce navigateur peut effacer ses données. Installez d’abord l’application.' : 'Jamais envoyé en ligne ni partagé. Conseillé pour un passeport.' }],
    { nom: f.name.replace(/\.[^.]{1,5}$/, '').slice(0, 200) || 'Document', reservation }, { valider: 'Ajouter' });
    if (!v) continue;
    const id = crypto.randomUUID();
    await app.donnees.creer('documents', { id, voyage: c.v.id, nom: v.nom, reservation: v.reservation || null, type, taille: octets.byteLength, ...(v.local && { local: true }) }, [{ id, type, octets }]);
    dire('Document ajouté.');
  }
}
const choixReservations = c => [['', 'Aucune'], ...c.reservations.map(r => [r.id, `${r.titre} (${cal.jourCourt(r.debut)})`])];
async function editerDocument(c, d) {
  const connue = c.reservations.some(r => r.id === d.reservation);
  const v = await formulaire('Modifier le document', [{ cle: 'nom', nom: 'Nom', requis: true }, { cle: 'reservation', nom: 'Réservation', type: 'liste', options: choixReservations(c) }], { nom: d.nom, reservation: connue ? d.reservation : '' }, { extra: finir => h('button', { type: 'button', className: 'danger discret', onclick: () => finir('supprimer') }, 'Supprimer') });
  if (!v) return;
  if (v === 'supprimer') return effacer('documents', d, `« ${d.nom} » supprimé.`);
  v.reservation ||= null;
  const ch = changements(d, v); if (Object.keys(ch).length) await app.donnees.modifier('documents', d.id, ch);
}
// modele : valeurs proposées pour une nouvelle réservation. Rend l'identifiant si elle est créée.
export async function ouvrirReservation(c, r, modele) {
  if (r && !c.ecrire) { location.hash = `#/v/${c.v.id}/documents`; return; }
  const jour = c.v.debut, lieu = champLieu(r || modele || {}, { nom: 'Adresse', proche: c.etapes.find(e => e.lat != null), choisirSurCarte });
  const v = await formulaire(r ? 'Modifier la réservation' : 'Nouvelle réservation', [{ cle: 'type', nom: 'Type', type: 'liste', options: Object.entries(cal.TYPES).map(([k, [n]]) => [k, n]) }, { cle: 'titre', nom: 'Nom', requis: true, aide: 'Par exemple : Paris – Lisbonne, ou le nom de l’hôtel.' },
    { cle: 'debut', nom: 'Début', type: 'date', requis: true, demi: true }, { cle: 'heure_debut', nom: 'Heure locale', type: 'time', demi: true }, { cle: 'fin', nom: 'Fin', type: 'date', demi: true }, { cle: 'heure_fin', nom: 'Heure locale', type: 'time', demi: true },
    { cle: 'reference', nom: 'Référence de réservation' }, lieu, { cle: 'note', nom: 'Notes', type: 'note' }], r || modele || { type: 'vol', debut: jour },
  { valider: r ? 'Enregistrer' : 'Ajouter la réservation', extra: r && (finir => h('button', { type: 'button', className: 'danger discret', onclick: () => finir('supprimer') }, 'Supprimer')), controle: v => v.fin && v.fin < v.debut ? 'La fin doit être après le début.' : v.heure_fin && !v.fin ? 'Indiquez aussi la date de fin.' : null });
  if (!v) return;
  if (v === 'supprimer') return effacer('reservations', r, `« ${r.titre} » supprimé. Ses documents restent dans « Autres documents ».`);
  v.fin ||= null;
  if (!r) { const id = crypto.randomUUID(); await app.donnees.creer('reservations', { id, voyage: c.v.id, ...v }); return id; }
  const ch = changements(r, v); if (Object.keys(ch).length) await app.donnees.modifier('reservations', r.id, ch);
}

// ---------- Visionneuse ----------
let lecteurPdf;
const pdfjs = () => lecteurPdf ||= import('../vendor/pdfjs/pdf.min.mjs').then(m => { m.GlobalWorkerOptions.workerSrc = new URL('../vendor/pdfjs/pdf.worker.min.mjs', import.meta.url).href; return m; });
export async function voir(c, d) {
  const f = await app.base.un('fichiers', d.id) || await recuperer(d), v = $('visionneuse'), pages = h('div', { className: 'pages' });
  const nom = d.nom.replace(/[\\/:*?"<>|]/g, '-') + { 'application/pdf': '.pdf', 'image/png': '.png' , 'image/jpeg': '.jpg' }[f.type], fichier = new File([f.octets], nom, { type: f.type }), url = URL.createObjectURL(fichier);
  const partager = navigator.canShare?.({ files: [fichier] }) ? h('button', { onclick: tenter(async () => { try { await navigator.share({ files: [fichier] }); } catch (e) { if (e.name !== 'AbortError') throw e; } }) }, 'Partager') : h('a', { className: 'bouton', href: url, download: nom }, 'Enregistrer');
  v.replaceChildren(h('header', {}, h('h2', {}, d.nom), h('button', { onclick: () => { v.classList.toggle('grand'); } }, 'Agrandir'), partager, h('button', { className: 'rond', 'aria-label': 'Fermer', onclick: () => v.close() }, icone('fermer'))), pages);
  let veille, doc;
  v.classList.remove('grand');
  v.addEventListener('close', () => { document.body.append($('message')); v.replaceChildren(); URL.revokeObjectURL(url); veille?.release().catch(() => {}); doc?.destroy?.(); }, { once: true });
  v.showModal();
  navigator.wakeLock?.request('screen').then(w => { if (v.open) veille = w; else w.release(); }, () => {}); // l'écran reste allumé devant le portique
  if (f.type !== 'application/pdf') { pages.append(h('img', { src: url, alt: d.nom })); return; }
  pages.append(h('p', {}, 'Ouverture…'));
  try {
    const tache = (await pdfjs()).getDocument({ data: new Uint8Array(f.octets.slice(0)), wasmUrl: new URL('../vendor/pdfjs/', import.meta.url).href, isEvalSupported: false });
    doc = tache; const p = await tache.promise;
    pages.replaceChildren();
    for (let n = 1; n <= p.numPages && v.open; n++) {
      const page = await p.getPage(n), largeur = Math.min(1600, Math.max(900, innerWidth * devicePixelRatio * 1.5)), viewport = page.getViewport({ scale: largeur / page.getViewport({ scale: 1 }).width });
      const t = h('canvas', { width: Math.floor(viewport.width), height: Math.floor(viewport.height), role: 'img', 'aria-label': `Page ${n} sur ${p.numPages}` });
      pages.append(t);
      await page.render({ canvas: t, canvasContext: t.getContext('2d'), viewport }).promise;
    }
  } catch (e) { console.error(e); if (v.open) pages.replaceChildren(h('p', {}, /password/i.test(e.name + e.message) ? 'Ce PDF est protégé par un mot de passe.' : 'Ce PDF ne peut pas être affiché ici.', ' Utilisez « Partager » ou « Enregistrer » pour l’ouvrir ailleurs.')); }
}
async function recuperer(d) {
  if (!app.sync || !app.moi) throw new Error('Ce document n’est pas sur cet appareil.');
  dire('Téléchargement du document…');
  const f = await app.sync.telecharger(d);
  app.fichiers.add(d.id);
  return f;
}
