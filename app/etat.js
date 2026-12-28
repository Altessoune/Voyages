// Copie en mémoire de la base locale, relue après chaque changement.
import { TABLES } from './db.js';
import { trierEtapes, jours } from './calendrier.js';
export const app = { base: null, serveur: null, donnees: null, sync: null, moi: null, attente: 0, tables: Object.fromEntries(TABLES.map(t => [t, []])), fichiers: new Set(), horsligne: {} };
export async function relire() {
  const b = app.base;
  const [l, cles, reglages, file] = await Promise.all([Promise.all(TABLES.map(b.tout)), b.cles('fichiers'), b.tout('reglages'), b.tout('file')]);
  TABLES.forEach((t, i) => { app.tables[t] = l[i].filter(x => !x.supprime_a); });
  app.fichiers = new Set(cles);
  app.horsligne = Object.fromEntries(reglages.filter(r => r.id.startsWith('horsligne:')).map(r => [r.id.slice(10), r.valeur]));
  app.attente = file.length;
}
export const voyages = () => [...app.tables.voyages].sort((a, b) => a.debut.localeCompare(b.debut));
export function voyage(id) {
  const v = app.tables.voyages.find(v => v.id === id);
  if (!v) return null;
  const de = t => app.tables[t].filter(l => l.voyage === id);
  const membres = de('membres').map(m => ({ ...m, prenom: app.tables.profils.find(p => p.id === m.profil)?.prenom || 'Voyageur', moi: m.profil === app.moi?.id }));
  const role = v.detache ? 'lecteur' : membres.find(m => m.moi)?.role || (membres.length ? 'lecteur' : 'proprietaire');
  const c = { v, etapes: trierEtapes(de('etapes')), activites: de('activites'), reservations: de('reservations').sort((a, b) => a.debut.localeCompare(b.debut) || a.heure_debut.localeCompare(b.heure_debut)), documents: de('documents'), membres, role, ecrire: role !== 'lecteur' };
  const dates = new Set(jours(v.debut, v.fin));
  c.activites.forEach(a => a.jour && dates.add(a.jour)); c.reservations.forEach(r => { dates.add(r.debut); r.fin && dates.add(r.fin); }); c.etapes.forEach(e => dates.add(e.arrivee));
  c.jours = [...dates].sort();
  c.lieux = [...c.etapes, ...c.activites, ...c.reservations].filter(x => x.lat != null && x.lon != null);
  return c;
}
