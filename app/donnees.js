// Toute modification passe par ici : écrite sur l'appareil et mise en file d'envoi dans la même opération.
export const COLONNES = {
  voyages: ['titre', 'debut', 'fin', 'note', 'devise', 'budget', 'autres', 'supprime_a'],
  etapes: ['nom', 'arrivee', 'depart', 'lieu', 'lat', 'lon', 'note', 'supprime_a'],
  activites: ['titre', 'jour', 'heure', 'ordre', 'lieu', 'lat', 'lon', 'note', 'supprime_a'],
  reservations: ['type', 'titre', 'debut', 'heure_debut', 'fin', 'heure_fin', 'reference', 'lieu', 'lat', 'lon', 'note', 'supprime_a'],
  documents: ['reservation', 'nom', 'lecture', 'a_trier', 'supprime_a'],
  depenses: ['titre', 'montant', 'devise', 'taux', 'jour', 'categorie', 'payeur', 'parts', 'note', 'supprime_a'],
  bagages: ['titre', 'categorie', 'personne', 'fait', 'ordre', 'supprime_a'],
};
const CREATION = { documents: ['type', 'taille'] };
export const creerDonnees = (base, prevenir = () => {}) => {
  const voyageDe = (table, l) => table === 'voyages' ? l.id : l.voyage;
  // actions : [{ table, creer: ligne } | { table, id, champs }]
  async function agir(actions, fichiers = []) {
    await base.ecrire(s => {
      fichiers.forEach(f => s.fichiers.put(f));
      for (const a of actions) {
        const utiles = l => Object.fromEntries([...COLONNES[a.table], ...(a.creer && CREATION[a.table] || [])].filter(c => l[c] !== undefined).map(c => [c, l[c]]));
        if (a.creer) {
          s[a.table].put(a.creer);
          if (!a.creer.local) s.file.add({ table: a.table, id: a.creer.id, voyage: voyageDe(a.table, a.creer), creer: true, champs: utiles(a.creer) });
        } else s[a.table].get(a.id).onsuccess = e => {
          const avant = e.target.result || a.ligne;
          if (!avant) return;
          s[a.table].put({ ...avant, ...a.champs });
          if (!avant.local) s.file.add({ table: a.table, id: a.id, voyage: voyageDe(a.table, avant), creer: false, champs: utiles(a.champs) });
        };
      }
    });
    await prevenir();
  }
  return {
    agir,
    creer: (table, ligne, fichiers) => agir([{ table, creer: ligne }], fichiers),
    modifier: (table, id, champs) => agir([{ table, id, champs }]),
    // Rend la fonction qui annule la suppression.
    async supprimer(table, ligne) {
      await agir([{ table, id: ligne.id, champs: { supprime_a: new Date().toISOString() } }]);
      return () => agir([{ table, id: ligne.id, ligne, champs: { supprime_a: null } }]);
    },
  };
};
