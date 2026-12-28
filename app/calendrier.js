// Dates écrites « 2027-04-12 » et heures « 09:30 », toujours à l'heure du lieu visité : aucun décalage de fuseau.
const utc = j => { const [a, m, d] = j.split('-').map(Number); return Date.UTC(a, m - 1, d); };
export const plus = (j, n) => new Date(utc(j) + n * 86400000).toISOString().slice(0, 10);
export const ecart = (a, b) => Math.round((utc(b) - utc(a)) / 86400000);
export const jours = (debut, fin) => Array.from({ length: Math.max(0, Math.min(ecart(debut, fin), 399)) + 1 }, (_, i) => plus(debut, i));
export const aujourdhui = () => { const d = new Date(); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-'); };
const f = o => { const x = new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', ...o }); return j => x.format(utc(j)); };
export const jourSemaine = f({ weekday: 'long' }), jourCourt = f({ day: 'numeric', month: 'short' }), jourLong = f({ weekday: 'long', day: 'numeric', month: 'long' }), jourAn = f({ day: 'numeric', month: 'long', year: 'numeric' });
export const periode = (a, b) => a === b ? jourAn(a) : a.slice(0, 4) === b.slice(0, 4) ? `${jourCourt(a)} – ${jourAn(b)}` : `${jourAn(a)} – ${jourAn(b)}`;

export const COULEURS = 6;
const parOrdre = (a, b) => a.ordre - b.ordre || (a.id < b.id ? -1 : 1);
export const trierEtapes = l => [...l].sort((a, b) => a.arrivee.localeCompare(b.arrivee) || a.depart.localeCompare(b.depart) || (a.id < b.id ? -1 : 1));
// Étape où l'on dort le soir du jour donné ; le dernier jour, celle que l'on quitte.
export const etapeDuJour = (etapes, j) => etapes.findLast(e => e.arrivee <= j && j < e.depart) || etapes.findLast(e => e.arrivee <= j && j <= e.depart);
export const activitesDu = (activites, j) => activites.filter(a => (a.jour || null) === j).sort(parOrdre);

// Place d'un élément parmi une liste triée : un nombre entre ses deux voisins.
export function ordreEntre(avant, apres) {
  if (avant == null && apres == null) return 1;
  if (avant == null) return apres - 1;
  if (apres == null) return avant + 1;
  return (avant + apres) / 2;
}
// Après la dernière activité prévue plus tôt (ou à la même heure) ; sans heure, à la fin.
export function ordrePourHeure(liste, heure) {
  let i = liste.length;
  if (heure) { i = liste.findIndex(a => a.heure && a.heure > heure); if (i < 0) i = liste.length; }
  return ordreEntre(liste[i - 1]?.ordre, liste[i]?.ordre);
}
// Réservations visibles un jour donné : début, et fin si elle tombe un autre jour.
export const TYPES = {
  vol: ['Vol', 'Départ', 'Arrivée'], train: ['Train ou bus', 'Départ', 'Arrivée'], hotel: ['Hébergement', 'Arrivée', 'Départ'],
  voiture: ['Voiture', 'Prise en charge', 'Retour'], activite: ['Activité', 'Début', 'Fin'], autre: ['Autre', 'Début', 'Fin'],
};
export const reservationsDu = (reservations, j) => reservations.flatMap(r => {
  const [, debut, fin] = TYPES[r.type] || TYPES.autre, l = [];
  if (r.debut === j) l.push({ reservation: r, moment: debut, heure: r.heure_debut });
  if (r.fin && r.fin !== r.debut && r.fin === j) l.push({ reservation: r, moment: fin, heure: r.heure_fin });
  return l;
}).sort((a, b) => a.heure.localeCompare(b.heure));
// Programme d'un jour : l'ordre choisi pour les activités est respecté, les réservations s'y glissent selon l'heure.
export function programme(activites, reservations, j) {
  const suite = activitesDu(activites, j).map(a => ({ activite: a, heure: a.heure }));
  for (const r of reservationsDu(reservations, j).reverse()) {
    const i = suite.findIndex(x => x.heure && r.heure && x.heure >= r.heure);
    suite.splice(!r.heure ? 0 : i < 0 ? suite.length : i, 0, r);
  }
  return suite;
}
