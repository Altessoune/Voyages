// Stockage de l'appareil. Tout ce qu'affiche l'application vient d'ici, avec ou sans réseau.
// file : modifications à envoyer { n, table, id, voyage, creer, champs } ; fichiers : { id, octets, type }
export const CONTENU = ['etapes', 'activites', 'reservations', 'documents', 'depenses', 'bagages'];
export const TABLES = ['voyages', 'membres', 'profils', ...CONTENU];
const MAGASINS = [...TABLES, 'fichiers', 'reglages', 'file'];
export const ouvrir = (nom = 'voyages') => new Promise((ok, ko) => {
  const r = indexedDB.open(nom, 2);
  r.onupgradeneeded = () => {
    MAGASINS.filter(m => !r.result.objectStoreNames.contains(m)).forEach(m => r.result.createObjectStore(m, m === 'file' ? { keyPath: 'n', autoIncrement: true } : { keyPath: 'id' }));
    // Nouvelles rubriques : chaque voyage est relu en entier à la prochaine connexion.
    r.transaction.objectStore('reglages').delete(IDBKeyRange.bound('version:', 'version:\uffff'));
  };
  r.onerror = () => ko(r.error);
  r.onblocked = () => ko(new Error('Fermez l’application dans les autres onglets, puis rouvrez-la.'));
  r.onsuccess = () => {
    const base = r.result;
    base.onversionchange = () => base.close();
    const lire = (m, f) => new Promise((ok, ko) => { const q = f(base.transaction(m).objectStore(m)); q.onsuccess = () => ok(q.result); q.onerror = () => ko(q.error); });
    const tout = m => lire(m, s => s.getAll());
    const un = (m, id) => lire(m, s => s.get(id));
    // action reçoit les magasins et ne fait que des requêtes IndexedDB : tout passe, ou rien.
    const ecrire = action => new Promise((ok, ko) => {
      const t = base.transaction(MAGASINS, 'readwrite');
      t.oncomplete = () => ok();
      t.onabort = () => ko(t.error || new Error('L’enregistrement a échoué.'));
      action(Object.fromEntries(MAGASINS.map(m => [m, t.objectStore(m)])));
    });
    ok({
      tout, un, ecrire, cles: m => lire(m, s => s.getAllKeys()),
      reglage: async (id, defaut) => (await un('reglages', id))?.valeur ?? defaut,
      regler: (id, valeur) => ecrire(s => s.reglages.put({ id, valeur })),
      vider: () => ecrire(s => MAGASINS.forEach(m => s[m].clear())),
      fermer: () => base.close(),
    });
  };
});
