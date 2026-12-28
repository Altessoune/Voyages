// Échange avec le service en ligne : on envoie la file, puis on relit les voyages dont la version a changé.
import { CONTENU } from './db.js';

// Modifications consécutives d'un même élément, réunies en un seul envoi.
export function prochainEnvoi(file) {
  const [t] = file;
  if (!t) return null;
  const suite = [];
  for (const f of file) { if (f.table !== t.table || f.id !== t.id) break; suite.push(f); }
  return { table: t.table, id: t.id, voyage: t.voyage, creer: suite.some(f => f.creer), champs: Object.assign({}, ...suite.map(f => f.champs)), numeros: suite.map(f => f.n) };
}

export function creerSynchro({ base, serveur, changer = () => {}, dire = () => {}, verrou = f => f() }) {
  let encours = null, relancer = false;
  const etat = { phase: 'repos', quand: null }; // repos, envoi, horsligne, session, erreur
  const passer = phase => { if (etat.phase !== phase) { etat.phase = phase; changer('etat'); } };

  const oublierEnvoi = numeros => base.ecrire(s => numeros.forEach(n => s.file.delete(n)));
  async function envoyer() {
    for (;;) {
      const e = prochainEnvoi(await base.tout('file'));
      if (!e) return;
      try {
        if (e.creer) {
          if (e.table === 'documents') {
            const f = await base.un('fichiers', e.id);
            if (!f) throw Object.assign(new Error('fichier absent de l’appareil'), { genre: 'refus' });
            await serveur.envoyerFichier(e.voyage, e.id, f);
          }
          await serveur.creer(e.table, { id: e.id, ...(e.table !== 'voyages' && { voyage: e.voyage }), ...e.champs });
        } else if (!await serveur.modifier(e.table, e.id, e.champs)) throw Object.assign(new Error('modification non autorisée'), { genre: 'refus' });
      } catch (x) {
        if (x.genre !== 'refus') throw x;
        // Refus définitif : insister bloquerait tout le reste. On le dit, et on reprend l'état du serveur.
        console.warn('Refusé', e, x);
        dire(`Une modification n’a pas pu être partagée : ${x.message}.`);
        await base.ecrire(s => { s.reglages.delete('version:' + e.voyage); });
      }
      await oublierEnvoi(e.numeros);
    }
  }

  // Remplace la copie locale d'un voyage, puis réapplique ce qui n'est pas encore envoyé.
  const ranger = (voyage, contenu) => base.ecrire(s => {
    s.file.getAll().onsuccess = ev => {
      const file = ev.target.result.filter(f => f.voyage === voyage.id);
      const attente = (table, id) => file.filter(f => f.table === table && f.id === id);
      const poser = (table, l) => s[table].put(Object.assign({}, l, ...attente(table, l.id).map(f => f.champs)));
      poser('voyages', voyage);
      for (const table of [...CONTENU, 'membres']) {
        const recus = new Set(contenu[table].map(l => l.id));
        s[table].getAll().onsuccess = e => {
          for (const l of e.target.result) if (l.voyage === voyage.id && !l.local && !recus.has(l.id) && !attente(table, l.id).length) {
            s[table].delete(l.id);
            if (table === 'documents') s.fichiers.delete(l.id);
          }
          contenu[table].forEach(l => poser(table, l));
        };
      }
      contenu.profils.forEach(p => s.profils.put(p));
      s.reglages.put({ id: 'version:' + voyage.id, valeur: voyage.version });
    };
  });
  // Voyage disparu du serveur (supprimé, ou accès retiré). Les documents propres à l'appareil ne sont jamais jetés.
  async function oublier(v) {
    const garder = (await base.tout('documents')).some(d => d.voyage === v.id && d.local && !d.supprime_a);
    await base.ecrire(s => {
      s.file.getAll().onsuccess = e => e.target.result.filter(f => f.voyage === v.id).forEach(f => s.file.delete(f.n));
      s.reglages.delete('version:' + v.id);
      if (garder) { s.voyages.put({ ...v, supprime_a: null, detache: true }); return; }
      s.voyages.delete(v.id);
      for (const t of [...CONTENU, 'membres']) s[t].getAll().onsuccess = e => e.target.result.filter(l => l.voyage === v.id).forEach(l => { s[t].delete(l.id); if (t === 'documents') s.fichiers.delete(l.id); });
    });
    if (!v.supprime_a) dire(`« ${v.titre} » n’est plus partagé avec vous.`);
  }
  async function recevoir() {
    const recus = await serveur.voyages(), ids = new Set(recus.map(v => v.id));
    const file = await base.tout('file');
    for (const v of await base.tout('voyages')) if (!ids.has(v.id) && !v.detache && !file.some(f => f.table === 'voyages' && f.id === v.id)) await oublier(v);
    let change = false;
    for (const v of recus) {
      if (await base.reglage('version:' + v.id) === v.version) continue;
      await ranger(v, await serveur.contenu(v.id));
      change = true;
    }
    return change;
  }
  // Fichiers des voyages « prêts hors-ligne », tenus à jour sans rien demander.
  async function completer() {
    const prets = new Set((await base.tout('reglages')).filter(r => r.id.startsWith('horsligne:') && r.valeur).map(r => r.id.slice(10)));
    if (!prets.size) return;
    const la = new Set(await base.cles('fichiers'));
    for (const d of await base.tout('documents')) if (prets.has(d.voyage) && !d.a_trier && !d.local && !d.supprime_a && !la.has(d.id)) await telecharger(d);
  }
  async function telecharger(d) {
    const f = { id: d.id, type: d.type, octets: await serveur.lireFichier(d.voyage, d.id) };
    await base.ecrire(s => s.fichiers.put(f));
    return f;
  }

  async function passe() {
    if (!serveur.pret()) return passer('session');
    passer('envoi');
    try {
      await envoyer();
      if (await recevoir()) changer('donnees');
      await completer();
      etat.quand = new Date();
      passer('repos');
    } catch (e) {
      if (!e.genre) console.error(e);
      passer({ reseau: 'horsligne', session: 'session' }[e.genre] || 'erreur');
    }
  }
  function synchroniser() {
    if (encours) { relancer = true; return encours; }
    return encours = (async () => { do { relancer = false; await verrou(passe); } while (relancer); })().finally(() => { encours = null; });
  }
  return { synchroniser, telecharger, etat };
}
