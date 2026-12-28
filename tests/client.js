// Le vrai client Supabase face à des réponses simulées : vérifie les requêtes envoyées et la lecture des erreurs.
export async function testerClient(ok) {
  const eg = (nom, vu, attendu) => ok('Client : ' + nom, JSON.stringify(vu) === JSON.stringify(attendu), vu);
  const uid = '11111111-1111-4111-8111-111111111111', V = '22222222-2222-4222-8222-222222222222', D = '33333333-3333-4333-8333-333333333333';
  const user = { id: uid, email: 'a@exemple.test', user_metadata: { prenom: 'Test' }, app_metadata: {}, aud: 'authenticated' };
  const b = o => btoa(JSON.stringify(o)).replace(/=+$/, ''), jeton = `${b({ alg: 'HS256', typ: 'JWT' })}.${b({ sub: uid, exp: 4e9, role: 'authenticated' })}.c2ln`;
  const journal = [], vrai = window.fetch; let mode = 'ok';
  const rep = (s, o) => new Response(o === undefined ? null : JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json' } });
  window.fetch = async (u, o = {}) => {
    u = String(u.url || u); if (!u.includes('projet-test')) return vrai(u, o);
    const p = decodeURIComponent(u.replace(/^https:..[^/]*/, '')), h = new Headers(o.headers), m = o.method || 'GET';
    journal.push({ m, p, corps: typeof o.body === 'string' ? JSON.parse(o.body) : null, jeton: h.get('Authorization') === 'Bearer ' + jeton });
    if (mode === 'coupe') throw new TypeError('Failed to fetch');
    if (p.startsWith('/auth/v1/signup')) return mode === 'refus' ? rep(500, { code: 500, error_code: 'unexpected_failure', msg: 'Database error saving new user' }) : rep(200, { access_token: jeton, refresh_token: 'r', expires_in: 3600, token_type: 'bearer', user });
    if (p.startsWith('/auth/v1/token')) return rep(400, { code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' });
    if (p.startsWith('/auth')) return rep(204);
    if (mode === 'interdit') return rep(403, { code: '42501', message: 'rls' });
    if (mode === 'panne') return rep(503, { message: 'x' });
    if (mode === 'expire') return rep(401, { code: 'PGRST303', message: 'JWT expired' });
    if (p.includes('/rpc/rejoindre')) return rep(400, { code: 'P0002', message: 'x' });
    if (p.includes('/rpc/')) return rep(200, 'ABCDEFGHJKLM');
    if (p.startsWith('/storage')) return m === 'POST' ? rep(400, { statusCode: '409', error: 'Duplicate', message: 'exists' }) : new Response('abc');
    if (m === 'POST') return mode === 'double' ? rep(409, { code: '23505', message: 'duplicate' }) : rep(201);
    return rep(200, mode === 'vide' ? [] : [{ id: 'x', version: 1, profil: uid }]);
  };
  const genre = async f => { try { await f(); return 'aucune'; } catch (e) { return e.genre || e.message; } };
  try {
    const src = (await (await vrai('../app/serveur.js', { cache: 'no-store' })).text()).replace("import { ADRESSE, CLE } from './config.js';", "const ADRESSE = 'https://projet-test.supabase.co', CLE = 'sb_publishable_test';")
      .replace("'./db.js'", `'${new URL('../app/db.js', location.href)}'`).replace("'vendor/supabase/supabase.js'", "'../app/vendor/supabase/supabase.js'");
    const s = await (await import(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })))).creerServeur();
    eg('pas de session au départ', s.pret(), false);
    mode = 'refus'; eg('mauvais code de groupe', await genre(() => s.inscrire('a', 'b', 'c', 'd')), 'Compte refusé : vérifiez le code de groupe.');
    eg('mauvais mot de passe', await genre(() => s.connecter('a', 'b')), 'E-mail ou mot de passe incorrect.');
    mode = 'ok'; journal.length = 0; const moi = await s.inscrire('a@exemple.test', 'mdp', 'Test', 'CODE');
    eg('inscription', [moi, journal[0].corps.data, s.pret()], [{ id: uid, email: 'a@exemple.test', prenom: 'Test' }, { prenom: 'Test', code_groupe: 'CODE' }, true]);
    journal.length = 0; await s.creer('activites', { id: D, voyage: V, titre: 'Musée' });
    eg('création', journal[0], { m: 'POST', p: '/rest/v1/activites', corps: { id: D, voyage: V, titre: 'Musée' }, jeton: true });
    journal.length = 0; mode = 'double'; await s.creer('documents', { id: D, voyage: V, nom: 'x', type: 'application/pdf', taille: 3, reservation: null });
    eg('création déjà reçue : seules les valeurs repartent', [journal[1].m, journal[1].corps], ['PATCH', { nom: 'x', reservation: null }]);
    mode = 'vide'; eg('modification sans effet', await s.modifier('activites', D, { titre: 'x' }), false);
    mode = 'ok'; journal.length = 0; await s.contenu(V);
    ok('Client : contenu du voyage', journal.length === 6 && journal.slice(0, 4).every(j => j.p.includes('voyage=eq.' + V) && j.p.includes('supprime_a=is.null')) && !journal[4].p.includes('supprime_a'), journal.map(j => j.p));
    journal.length = 0; await s.envoyerFichier(V, D, { octets: new Uint8Array(3).buffer, type: 'application/pdf' }); ok('Client : fichier déjà reçu accepté', journal[0].p.startsWith(`/storage/v1/object/documents/${V}/${D}`), journal);
    eg('lecture d’un fichier', (await s.lireFichier(V, D)).byteLength, 3);
    eg('invitation', await s.inviter(V, 'editeur'), 'ABCDEFGHJKLM'); eg('code expiré', (await genre(() => s.rejoindre('x'))).slice(0, 23), 'Code inconnu ou expiré.');
    const l = {}; for (const m of ['coupe', 'interdit', 'expire', 'panne']) { mode = m; l[m] = await genre(() => s.modifier('activites', D, {})); }
    eg('erreurs', l, { coupe: 'reseau', interdit: 'refus', expire: 'session', panne: 'serveur' });
  } finally { window.fetch = vrai; localStorage.removeItem('sb-projet-test-auth-token'); }
}
