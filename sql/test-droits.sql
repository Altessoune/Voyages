-- Dernier fichier, à exécuter après version-2.sql. Vérifie les droits avec des personnes fictives, puis annule tout. Peut être relancé à tout moment.
-- Une erreur rouge « ECHEC : … » veut dire qu'il ne faut PAS utiliser l'application avant correction.
begin;
create function pg_temp.moi(p uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p, 'role', 'authenticated')::text, true),
         set_config('request.jwt.claim.sub', p::text, true)
$$;
create function pg_temp.exiger(p boolean, p_nom text) returns void language plpgsql as $$
begin if p is not true then raise exception 'ECHEC : %', p_nom; end if; end $$;
create function pg_temp.interdit(p_sql text, p_nom text) returns void language plpgsql as $$
begin
  begin execute p_sql; exception when others then return; end;
  raise exception 'ECHEC : %', p_nom;
end $$;
create function pg_temp.lignes(p_sql text) returns bigint language plpgsql as $$
declare n bigint; begin execute p_sql; get diagnostics n = row_count; return n; end $$;

do $test$
declare
  a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); c uuid := gen_random_uuid(); d uuid := gen_random_uuid();
  v uuid := gen_random_uuid(); v2 uuid := gen_random_uuid(); act uuid := gen_random_uuid(); r2 uuid := gen_random_uuid(); doc uuid := gen_random_uuid();
  dep uuid := gen_random_uuid(); bag uuid := gen_random_uuid(); cap uuid := gen_random_uuid();
  groupe text; code_e text; code_l text; vieux text; ver bigint; qui uuid;
begin
  select valeur into groupe from interne.reglages where cle = 'code_groupe';
  perform pg_temp.interdit(format('insert into auth.users (id, email, raw_user_meta_data) values (%L, %L, %L)', d, d || '@exemple.invalid', '{"prenom":"X","code_groupe":"FAUX"}'), 'inscription avec un mauvais code de groupe');
  perform pg_temp.interdit(format('insert into auth.users (id, email) values (%L, %L)', d, d || '@exemple.invalid'), 'inscription sans code de groupe');
  foreach qui in array array[a, b, c, d] loop
    insert into auth.users (id, email, raw_user_meta_data) values (qui, qui || '@exemple.invalid', json_build_object('prenom', 'Test', 'code_groupe', lower(groupe)));
  end loop;
  perform pg_temp.exiger((select count(*) = 4 from public.profils where id in (a, b, c, d)), 'profils créés à l''inscription');
  perform pg_temp.exiger((select not raw_user_meta_data ? 'code_groupe' from auth.users where id = a), 'code de groupe non conservé');

  -- a : créateur ; b : éditeur ; c : lecteur ; d : étranger au voyage
  set local role authenticated;
  perform pg_temp.moi(a);
  insert into public.voyages (id, titre, debut, fin) values (v, 'Test', '2030-01-01', '2030-01-05');
  perform pg_temp.exiger((select count(*) = 1 from public.voyages where id = v), 'le créateur voit son voyage');
  insert into public.activites (id, voyage, titre, jour) values (act, v, 'Musée', '2030-01-02');
  insert into public.documents (id, voyage, nom, type, taille) values (doc, v, 'billet.pdf', 'application/pdf', 100);
  insert into public.documents (id, voyage, nom, type, taille, a_trier) values (cap, v, 'Capture 1', 'image/png', 100, true);
  insert into storage.objects (bucket_id, name) values ('documents', v || '/' || doc);
  perform pg_temp.interdit(format('insert into public.voyages (id, titre, debut, fin, proprietaire) values (%L, ''X'', ''2030-01-01'', ''2030-01-02'', %L)', gen_random_uuid(), b), 'créer un voyage au nom d''un autre');
  insert into public.depenses (id, voyage, titre, montant, devise, taux, jour, categorie, payeur, parts) values (dep, v, 'Dîner', 42.5, 'EUR', 1, '2030-01-02', 'repas', '*', '{*,+Zoé}');
  insert into public.bagages (id, voyage, titre, categorie) values (bag, v, 'Adaptateur', 'appareils');
  code_e := public.creer_invitation(v, 'editeur');
  code_l := public.creer_invitation(v, 'lecteur');
  perform pg_temp.interdit(format('select public.creer_invitation(%L, ''proprietaire'')', v), 'inviter un second créateur');
  perform pg_temp.interdit('select * from interne.invitations', 'lire la table des invitations');
  perform pg_temp.interdit('select * from interne.reglages', 'lire le code de groupe');

  perform pg_temp.moi(d);
  perform pg_temp.exiger((select count(*) = 0 from public.voyages where id = v), 'un étranger ne voit pas le voyage');
  perform pg_temp.exiger((select count(*) = 0 from public.activites where voyage = v), 'un étranger ne voit pas les activités');
  perform pg_temp.exiger((select count(*) = 0 from public.documents where voyage = v), 'un étranger ne voit pas les documents');
  perform pg_temp.exiger((select count(*) = 0 from public.membres where voyage = v), 'un étranger ne voit pas les membres');
  perform pg_temp.exiger((select count(*) = 0 from public.depenses where voyage = v), 'un étranger ne voit pas les dépenses');
  perform pg_temp.exiger((select count(*) = 0 from public.bagages where voyage = v), 'un étranger ne voit pas les bagages');
  perform pg_temp.exiger((select count(*) = 0 from public.profils where id in (a, b, c)), 'un étranger ne voit pas les profils');
  perform pg_temp.exiger((select count(*) = 0 from storage.objects where name like v || '/%'), 'un étranger ne voit pas les fichiers');
  perform pg_temp.interdit(format('insert into public.activites (id, voyage, titre) values (%L, %L, ''X'')', gen_random_uuid(), v), 'un étranger ajoute une activité');
  perform pg_temp.interdit(format('insert into public.membres (voyage, profil, role) values (%L, %L, ''editeur'')', v, d), 'un étranger s''ajoute lui-même');
  perform pg_temp.interdit(format('insert into storage.objects (bucket_id, name) values (''documents'', %L)', v || '/' || gen_random_uuid()), 'un étranger dépose un fichier');
  perform pg_temp.interdit('select public.rejoindre(''AAAABBBBCCCC'')', 'code inventé');
  perform pg_temp.interdit(format('select public.creer_invitation(%L, ''editeur'')', v), 'un étranger invite');

  perform pg_temp.moi(b);
  perform pg_temp.exiger(public.rejoindre(lower(left(code_e, 4)) || '-' || substr(code_e, 5)) = v, 'rejoindre avec un code');
  perform pg_temp.exiger(pg_temp.lignes(format('update public.activites set heure = ''10:30'' where id = %L', act)) = 1, 'l''éditeur modifie');
  perform pg_temp.exiger((select count(*) = 1 from storage.objects where name = v || '/' || doc), 'l''éditeur voit le fichier');
  perform pg_temp.interdit(format('update public.voyages set supprime_a = now() where id = %L', v), 'l''éditeur supprime le voyage');
  perform pg_temp.interdit(format('update public.voyages set proprietaire = %L where id = %L', b, v), 'l''éditeur prend le voyage');
  perform pg_temp.exiger(pg_temp.lignes(format('update public.membres set role = ''lecteur'' where voyage = %L', v)) = 0, 'l''éditeur ne change pas les rôles');
  perform pg_temp.interdit(format('select public.creer_invitation(%L, ''editeur'')', v), 'l''éditeur invite');
  perform pg_temp.exiger(pg_temp.lignes(format('update public.depenses set montant = 40 where id = %L', dep)) = 1, 'l''éditeur corrige une dépense');
  perform pg_temp.exiger(pg_temp.lignes(format('update public.bagages set fait = true where id = %L', bag)) = 1, 'l''éditeur coche un bagage');
  perform pg_temp.exiger(pg_temp.lignes(format('update public.documents set lecture = ''[{"titre":"Musée"}]'' where id = %L', cap)) = 1, 'l''éditeur enregistre la lecture d''une capture');
  perform pg_temp.interdit(format('update public.documents set lecture = ''{}'' where id = %L', cap), 'une lecture qui n''est pas une liste');
  insert into public.voyages (id, titre, debut, fin) values (v2, 'Voyage de b', '2030-01-01', '2030-01-05');
  insert into public.reservations (id, voyage, type, titre, debut) values (r2, v2, 'hotel', 'Hôtel', '2030-01-01');
  perform pg_temp.interdit(format('update public.documents set reservation = %L where id = %L', r2, doc), 'rattacher un document à un autre voyage');
  perform pg_temp.interdit(format('update public.activites set voyage = %L where id = %L', v2, act), 'déplacer une activité vers un autre voyage');

  perform pg_temp.moi(c);
  perform public.rejoindre(code_l);
  perform pg_temp.exiger((select count(*) = 1 from public.activites where voyage = v and heure = '10:30'), 'le lecteur voit les changements');
  perform pg_temp.exiger((select count(*) = 0 from public.voyages where id = v2), 'le lecteur ne voit pas les autres voyages');
  perform pg_temp.exiger(pg_temp.lignes(format('update public.activites set titre = ''X'' where id = %L', act)) = 0, 'le lecteur ne modifie pas');
  perform pg_temp.exiger(pg_temp.lignes(format('update public.voyages set titre = ''X'' where id = %L', v)) = 0, 'le lecteur ne renomme pas');
  perform pg_temp.interdit(format('insert into public.activites (id, voyage, titre) values (%L, %L, ''X'')', gen_random_uuid(), v), 'le lecteur ajoute');
  perform pg_temp.interdit(format('insert into storage.objects (bucket_id, name) values (''documents'', %L)', v || '/' || gen_random_uuid()), 'le lecteur dépose un fichier');
  perform pg_temp.exiger(pg_temp.lignes(format('update public.membres set role = ''editeur'' where profil = %L', c)) = 0, 'le lecteur ne se promeut pas');
  perform pg_temp.exiger(pg_temp.lignes(format('update public.documents set lecture = null where id = %L', cap)) = 0, 'le lecteur ne trie pas les captures');
  perform pg_temp.exiger((select montant = 40 from public.depenses where id = dep), 'le lecteur voit les dépenses');
  perform pg_temp.exiger(pg_temp.lignes(format('update public.depenses set montant = 1 where id = %L', dep)) = 0, 'le lecteur ne modifie pas une dépense');
  perform pg_temp.exiger(pg_temp.lignes(format('update public.bagages set fait = false where id = %L', bag)) = 0, 'le lecteur ne coche pas');

  perform pg_temp.moi(a);
  select version into ver from public.voyages where id = v;
  perform pg_temp.exiger(pg_temp.lignes(format('update public.membres set role = ''editeur'' where voyage = %L and profil = %L', v, c)) = 1, 'le créateur change un rôle');
  perform pg_temp.exiger((select version > ver from public.voyages where id = v), 'la version avance');
  perform pg_temp.exiger(pg_temp.lignes(format('delete from public.membres where voyage = %L and profil = %L', v, a)) = 0, 'le créateur reste membre');
  perform pg_temp.exiger(pg_temp.lignes(format('delete from public.membres where voyage = %L and profil = %L', v, b)) = 1, 'le créateur retire un membre');
  vieux := public.creer_invitation(v, 'editeur');

  perform pg_temp.moi(b);
  perform pg_temp.exiger((select count(*) = 0 from public.voyages where id = v), 'un membre retiré ne voit plus le voyage');
  perform pg_temp.exiger((select count(*) = 0 from storage.objects where name = v || '/' || doc), 'un membre retiré ne voit plus les fichiers');
  perform pg_temp.exiger(pg_temp.lignes(format('update public.activites set titre = ''X'' where id = %L', act)) = 0, 'un membre retiré ne modifie plus');
  perform pg_temp.interdit(format('select public.rejoindre(%L)', code_e), 'un code remplacé ne marche plus');

  reset role;
  update interne.invitations set expire = now() - interval '1 minute' where voyage = v;
  set local role authenticated;
  perform pg_temp.interdit(format('select public.rejoindre(%L)', vieux), 'code expiré');

  perform pg_temp.moi(a);
  update public.voyages set supprime_a = now() where id = v;
  perform pg_temp.exiger((select supprime_a is not null from public.documents where id = doc), 'les documents suivent la suppression');
  update public.voyages set supprime_a = null where id = v;
  perform pg_temp.exiger((select supprime_a is null from public.documents where id = doc), 'annuler la suppression');

  set local role anon;
  perform pg_temp.interdit('select * from public.voyages', 'lire sans compte');
  perform pg_temp.interdit('select public.rejoindre(''AAAABBBBCCCC'')', 'rejoindre sans compte');
  perform pg_temp.interdit('select * from public.depenses', 'lire les dépenses sans compte');
  perform pg_temp.exiger(public.eveil() = 1, 'signe de vie');
  reset role;
end $test$;
rollback;
select 'Tous les droits sont vérifiés.' as resultat;
