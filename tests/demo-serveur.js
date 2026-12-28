// Remplace serveur.js sous /demo/ : le « monde » du faux serveur est gardé par servir.py, commun à tous les onglets.
import { creerMonde, fauxServeur } from '/tests/faux-serveur.js';
export async function creerServeur() {
  const cle = 'demo-moi', etat = { n: 0, monde: creerMonde() };
  const local = fauxServeur(etat.monde, JSON.parse(localStorage.getItem(cle) || 'null'));
  const lire = async () => { let r; try { r = await (await fetch('/monde')).json(); } catch { throw Object.assign(new Error('pas de connexion'), { genre: 'reseau' }); } if (!r.v) r.v = JSON.parse(JSON.stringify(creerMonde())); etat.n = r.n; for (const k in etat.monde) if (k !== 'ecoutes') etat.monde[k] = r.v[k]; };
  let ecoute, vu;
  setInterval(async () => { if (!ecoute || !navigator.onLine) return; try { const r = await (await fetch('/monde')).json(); if (r.n !== vu) { vu = r.n; ecoute(); } } catch {} }, 700);
  const s = {};
  for (const [k, f] of Object.entries(local)) if (typeof f === 'function') s[k] = k === 'pret' ? f : k === 'ecouter' ? g => { ecoute = g; } : async (...a) => {
    if (!navigator.onLine) throw Object.assign(new Error('pas de connexion'), { genre: 'reseau' });
    for (;;) {
      await lire();
      const avant = JSON.stringify(etat.monde), r = await f(...a), apres = JSON.stringify(etat.monde);
      if (['connecter', 'inscrire', 'deconnecter'].includes(k)) localStorage.setItem(cle, JSON.stringify(local.moi));
      if (avant === apres) return r;
      if ((await (await fetch('/monde', { method: 'POST', body: JSON.stringify({ n: etat.n, v: { ...etat.monde, ecoutes: [] } }) })).json()).ok) return r;
    }
  };
  return s;
}
