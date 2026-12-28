// Seul fichier qui parle à Supabase. tests/faux-serveur.js offre les mêmes fonctions.
import { ADRESSE, CLE } from './config.js';
import { CONTENU } from './db.js';

const faute = (genre, message) => Object.assign(new Error(message), { genre });
const FICHIERS = 'documents';
// reseau : on réessaiera ; session : se reconnecter ; refus : inutile d'insister ; serveur : panne passagère
export function classer(e, statut) {
  const s = Number(statut ?? e.status ?? e.statusCode) || 0, code = String(e.code || '');
  if (s === 401 || /^PGRST30/.test(code)) return faute('session', 'reconnectez-vous');
  if (!s && !/^\d{5}$/.test(code)) return faute('reseau', 'pas de connexion');
  if (s === 429 || s === 408 || s >= 500) return faute('serveur', 'service momentanément indisponible');
  return faute('refus', code === '42501' || s === 403 ? 'vous n’avez pas le droit de modifier ce voyage' : 'le service a refusé cette valeur');
}
const lire = async requete => { const { data, error, status } = await requete; if (error) throw classer(error, status); return data; };
const charger = src => new Promise((ok, ko) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => ko(faute('reseau', 'pas de connexion')); document.head.append(s); });

export async function creerServeur() {
  if (!ADRESSE || !CLE) return null;
  await charger('vendor/supabase/supabase.js');
  const client = globalThis.supabase.createClient(ADRESSE, CLE, { auth: { detectSessionInUrl: false } });
  let session = null;
  client.auth.onAuthStateChange((_, s) => { session = s; });
  session = (await client.auth.getSession()).data.session;
  const qui = u => ({ id: u.id, email: u.email, prenom: u.user_metadata?.prenom || '' });
  // Lit au-delà des 1 000 lignes rendues par défaut.
  async function tout(table, voyage, colonnes = '*') {
    const l = [];
    for (let i = 0; ; i += 1000) {
      let r = client.from(table).select(colonnes).eq('voyage', voyage).order('id').range(i, i + 999);
      if (table !== 'membres') r = r.is('supprime_a', null);
      const p = await lire(r); l.push(...p);
      if (p.length < 1000) return l;
    }
  }
  return {
    pret: () => !!session,
    async connecter(email, motDePasse) {
      const { data, error } = await client.auth.signInWithPassword({ email, password: motDePasse });
      if (error) throw error.status === 400 ? new Error('E-mail ou mot de passe incorrect.') : new Error('Connexion impossible pour le moment. Vérifiez le réseau, puis réessayez.');
      return qui(data.user);
    },
    async inscrire(email, motDePasse, prenom, codeGroupe) {
      const { data, error } = await client.auth.signUp({ email, password: motDePasse, options: { data: { prenom, code_groupe: codeGroupe } } });
      if (error) {
        if (/already|exists/i.test(error.message)) throw new Error('Un compte existe déjà avec cet e-mail. Connectez-vous.');
        if (error.code === 'weak_password') throw new Error('Mot de passe trop simple : choisissez-en un plus long.');
        if (error.status >= 500) throw new Error('Compte refusé : vérifiez le code de groupe.');
        throw new Error('Le compte n’a pas pu être créé. Vérifiez l’e-mail et le réseau.');
      }
      if (!data.session) throw new Error('Compte créé, mais Supabase attend une confirmation par e-mail. Désactivez « Confirm email » (voir le guide), puis connectez-vous.');
      return qui(data.user);
    },
    async deconnecter() { await client.auth.signOut({ scope: 'local' }); session = null; },
    voyages: () => lire(client.from('voyages').select('*').is('supprime_a', null)),
    async contenu(id) {
      const [etapes, activites, reservations, documents, membres] = await Promise.all([...CONTENU, 'membres'].map(t => tout(t, id)));
      const profils = membres.length ? await lire(client.from('profils').select('*').in('id', membres.map(m => m.profil))) : [];
      return { etapes, activites, reservations, documents, membres, profils };
    },
    async creer(table, ligne) {
      const { error, status } = await client.from(table).insert(ligne);
      if (!error) return;
      if (error.code !== '23505') throw classer(error, status);
      // Déjà arrivée lors d'un envoi interrompu : on applique seulement les valeurs.
      const { id, voyage, type, taille, ...champs } = ligne;
      if (!await this.modifier(table, id, table === 'reservations' ? { ...champs, type } : champs)) throw faute('refus', 'vous n’avez pas le droit de modifier ce voyage');
    },
    modifier: async (table, id, champs) => (await lire(client.from(table).update(champs).eq('id', id).select('id'))).length > 0,
    async envoyerFichier(voyage, id, f) {
      const { error } = await client.storage.from(FICHIERS).upload(`${voyage}/${id}`, new Blob([f.octets], { type: f.type }), { contentType: f.type });
      if (error && Number(error.statusCode ?? error.status) !== 409) throw classer(error);
    },
    async lireFichier(voyage, id) {
      const { data, error } = await client.storage.from(FICHIERS).download(`${voyage}/${id}`);
      if (error) throw classer(error, error.status ?? error.originalError?.status);
      return data.arrayBuffer();
    },
    // Efface du stockage les fichiers supprimés depuis plus de 7 jours.
    async purger() {
      const avant = new Date(Date.now() - 7 * 86400000).toISOString();
      for (const d of await lire(client.from('documents').select('id,voyage').eq('purge', false).lt('supprime_a', avant).limit(100))) {
        const { data, error } = await client.storage.from(FICHIERS).remove([`${d.voyage}/${d.id}`]);
        if (!error && data) await client.from('documents').update({ purge: true }).eq('id', d.id);
      }
    },
    ecouter(f) { client.channel('voyages').on('postgres_changes', { event: '*', schema: 'public', table: 'voyages' }, f).subscribe(); },
    inviter: (voyage, role) => lire(client.rpc('creer_invitation', { p_voyage: voyage, p_role: role })),
    async rejoindre(code) {
      const { data, error, status } = await client.rpc('rejoindre', { p_code: code });
      if (error) throw error.code === 'P0002' ? new Error('Code inconnu ou expiré. Demandez un nouveau code au créateur du voyage.') : classer(error, status);
      return data;
    },
    async changerRole(membre, role) { if (!(await lire(client.from('membres').update({ role }).eq('id', membre).select('id'))).length) throw new Error('Ce rôle n’a pas pu être changé.'); },
    async retirer(membre) { await lire(client.from('membres').delete().eq('id', membre)); },
  };
}
