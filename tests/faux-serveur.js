// Imite serveur.js en mémoire, avec les mêmes droits. Un « monde » est partagé par plusieurs appareils.
const faute = (genre, message) => Object.assign(new Error(message), { genre });
const copie = x => structuredClone(x);
export const creerMonde = () => ({ comptes: [], voyages: [], membres: [], etapes: [], activites: [], reservations: [], documents: [], fichiers: {}, invitations: [], ecoutes: [] });
export function fauxServeur(monde, moi = null) {
  const s = { coupe: false, moi, journal: [] };
  const reseau = async () => { await 0; if (s.coupe) throw faute('reseau', 'pas de connexion'); if (!s.moi) throw faute('session', 'reconnectez-vous'); };
  const role = v => monde.membres.find(m => m.voyage === v && m.profil === s.moi.id)?.role;
  const ecrit = v => ['proprietaire', 'editeur'].includes(role(v));
  const toucher = v => { const x = monde.voyages.find(y => y.id === v); if (x) x.version++; monde.ecoutes.forEach(f => setTimeout(f)); };
  const refus = () => faute('refus', 'vous n’avez pas le droit de modifier ce voyage');
  return Object.assign(s, {
    pret: () => !!s.moi,
    async connecter(email, mdp) { const c = monde.comptes.find(c => c.email === email && c.mdp === mdp); if (!c) throw new Error('E-mail ou mot de passe incorrect.'); return s.moi = { id: c.id, email, prenom: c.prenom }; },
    async inscrire(email, mdp, prenom, code) {
      if (code !== 'GROUPE') throw new Error('Compte refusé : vérifiez le code de groupe.');
      monde.comptes.push({ id: crypto.randomUUID(), email, mdp, prenom }); return s.connecter(email, mdp);
    },
    async deconnecter() { s.moi = null; },
    async voyages() { await reseau(); return copie(monde.voyages.filter(v => role(v.id) && !v.supprime_a)); },
    async contenu(id) {
      await reseau();
      const l = t => copie(monde[t].filter(x => x.voyage === id && !x.supprime_a)), membres = l('membres');
      return { etapes: l('etapes'), activites: l('activites'), reservations: l('reservations'), documents: l('documents'), membres, profils: monde.comptes.filter(c => membres.some(m => m.profil === c.id)).map(c => ({ id: c.id, prenom: c.prenom })) };
    },
    async creer(table, l) {
      await reseau(); s.journal.push(['creer', table, copie(l)]);
      if (table !== 'voyages' && !ecrit(l.voyage)) throw refus();
      const deja = monde[table].find(x => x.id === l.id);
      if (deja) Object.assign(deja, l);
      else if (table === 'voyages') { monde.voyages.push({ version: 1, supprime_a: null, ...copie(l), proprietaire: s.moi.id }); monde.membres.push({ id: crypto.randomUUID(), voyage: l.id, profil: s.moi.id, role: 'proprietaire' }); }
      else monde[table].push({ supprime_a: null, ...copie(l) });
      toucher(table === 'voyages' ? l.id : l.voyage);
      if (s.apresCreer) { const f = s.apresCreer; s.apresCreer = null; f(); }
    },
    async modifier(table, id, champs) {
      await reseau(); s.journal.push(['modifier', table, id, copie(champs)]);
      const x = monde[table].find(l => l.id === id), v = table === 'voyages' ? id : x?.voyage;
      if (!x || !ecrit(v)) return false;
      if (table === 'voyages' && 'supprime_a' in champs && role(v) !== 'proprietaire') throw refus();
      Object.assign(x, copie(champs)); toucher(v); return true;
    },
    async envoyerFichier(v, id, f) { await reseau(); if (!ecrit(v)) throw refus(); monde.fichiers[`${v}/${id}`] = [...new Uint8Array(f.octets)]; },
    async lireFichier(v, id) { await reseau(); if (!role(v) || !monde.fichiers[`${v}/${id}`]) throw refus(); return new Uint8Array(monde.fichiers[`${v}/${id}`]).buffer; },
    async purger() {},
    ecouter(f) { monde.ecoutes.push(f); },
    async inviter(v, r) { await reseau(); if (role(v) !== 'proprietaire') throw refus(); const code = 'CODE' + String(22222222 + monde.invitations.length); monde.invitations.push({ code, voyage: v, role: r }); toucher(v); return code; },
    async rejoindre(code) {
      await reseau();
      const i = monde.invitations.find(i => i.code === code.toUpperCase().replace(/[^A-Z0-9]/g, ''));
      if (!i) throw new Error('Code inconnu ou expiré. Demandez un nouveau code au créateur du voyage.');
      if (!role(i.voyage)) monde.membres.push({ id: crypto.randomUUID(), voyage: i.voyage, profil: s.moi.id, role: i.role });
      toucher(i.voyage); return i.voyage;
    },
    async changerRole(m, r) { await reseau(); const x = monde.membres.find(x => x.id === m); if (role(x.voyage) !== 'proprietaire') throw refus(); x.role = r; toucher(x.voyage); },
    async retirer(m) { await reseau(); const x = monde.membres.find(x => x.id === m); if (role(x.voyage) !== 'proprietaire' && x.profil !== s.moi.id) throw refus(); monde.membres.splice(monde.membres.indexOf(x), 1); toucher(x.voyage); },
  });
}
