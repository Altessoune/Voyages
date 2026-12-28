// Exécute les vrais fichiers SQL dans un PostgreSQL embarqué (PGlite), avec un minimum d'imitation de Supabase.
import { PGlite } from './vendor/index.js';
const sql = async f => (await fetch('../sql/' + f, { cache: 'no-store' })).text();
export async function testerSql(ok) {
  const pg = new PGlite();
  await pg.exec(`
    create role anon nologin; create role authenticated nologin;
    create schema auth; create schema storage;
    grant usage on schema auth, storage, public to anon, authenticated;
    create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb);
    create function auth.uid() returns uuid language sql stable as $$ select (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')::uuid $$;
    create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
    alter table storage.objects enable row level security;
    grant all on storage.objects to anon, authenticated;
    alter default privileges in schema public grant all on tables to anon, authenticated;
    alter default privileges in schema public grant all on functions to anon, authenticated;
    create publication supabase_realtime;`);
  await pg.exec(await sql('schema.sql'));
  const r = await pg.exec(await sql('droits.sql'));
  const code = r.at(-1).rows[0].code_de_groupe;
  ok('SQL : code de groupe à 12 signes', /^[A-HJ-NP-Z2-9]{12}$/.test(code), code);
  await pg.exec("insert into auth.users values (gen_random_uuid(), 'x', json_build_object('prenom', 'Avant', 'code_groupe', '" + code + "')); insert into public.voyages (id, proprietaire, titre, debut, fin) select gen_random_uuid(), id, 'Voyage déjà là', '2030-01-01', '2030-01-02' from public.profils");
  await pg.exec(await sql('version-2.sql'));
  ok('SQL : le voyage existant est conservé', (await pg.query('select devise from public.voyages')).rows[0]?.devise === 'EUR');
  try { const t = await pg.exec(await sql('test-droits.sql')); ok('SQL : ' + t.at(-1).rows[0].resultat, true); }
  catch (e) { ok('SQL : droits', false, e.message + ' ' + (e.where || '')); }
  // Le test doit savoir échouer : on ouvre une brèche et on vérifie qu'elle est vue.
  await pg.exec('rollback').catch(() => {});
  await pg.exec('create policy breche on public.activites for select to authenticated using (true)');
  let vu = ''; try { await pg.exec(await sql('test-droits.sql')); } catch (e) { vu = e.message; }
  ok('SQL : une brèche est détectée', vu.includes('un étranger ne voit pas les activités'), vu);
  await pg.close();
}
