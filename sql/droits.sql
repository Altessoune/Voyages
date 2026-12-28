-- 2/3. Qui a le droit de faire quoi. À exécuter après schema.sql. Une seule fois.
create function interne.role_dans(p_voyage uuid) returns text language sql stable security definer set search_path = '' as $$
  select role from public.membres where voyage = p_voyage and profil = auth.uid()
$$;
create function interne.peut_ecrire(p_voyage uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(interne.role_dans(p_voyage) in ('proprietaire', 'editeur'), false)
$$;
create function interne.voyage_en_commun(p_profil uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.membres a join public.membres b on a.voyage = b.voyage where a.profil = auth.uid() and b.profil = p_profil)
$$;
-- Fichiers rangés sous « voyage/document ». Un nom mal formé ne donne accès à rien.
create function interne.voyage_du_fichier(p_nom text) returns uuid language sql immutable set search_path = '' as $$
  select case when p_nom ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then left(p_nom, 36)::uuid end
$$;
revoke all on all functions in schema interne from public, anon;
grant usage on schema interne to authenticated;
grant execute on function interne.role_dans, interne.peut_ecrire, interne.voyage_en_commun, interne.voyage_du_fichier to authenticated;

alter table public.profils enable row level security;
alter table public.voyages enable row level security;
alter table public.membres enable row level security;
alter table public.etapes enable row level security;
alter table public.activites enable row level security;
alter table public.reservations enable row level security;
alter table public.documents enable row level security;
alter table interne.invitations enable row level security;
alter table interne.reglages enable row level security;

-- On retire les droits larges donnés par défaut, puis on n'ouvre que les colonnes utiles.
revoke all on public.profils, public.voyages, public.membres, public.etapes, public.activites, public.reservations, public.documents from anon, authenticated;
grant select on public.profils, public.voyages, public.membres, public.etapes, public.activites, public.reservations, public.documents to authenticated;
grant update (prenom) on public.profils to authenticated;
grant insert (id, titre, debut, fin, note, supprime_a), update (titre, debut, fin, note, supprime_a) on public.voyages to authenticated;
grant update (role), delete on public.membres to authenticated;
grant insert (id, voyage, nom, arrivee, depart, lieu, lat, lon, note, supprime_a), update (nom, arrivee, depart, lieu, lat, lon, note, supprime_a) on public.etapes to authenticated;
grant insert (id, voyage, titre, jour, heure, ordre, lieu, lat, lon, note, supprime_a), update (titre, jour, heure, ordre, lieu, lat, lon, note, supprime_a) on public.activites to authenticated;
grant insert (id, voyage, type, titre, debut, heure_debut, fin, heure_fin, reference, lieu, lat, lon, note, supprime_a),
      update (type, titre, debut, heure_debut, fin, heure_fin, reference, lieu, lat, lon, note, supprime_a) on public.reservations to authenticated;
grant insert (id, voyage, reservation, nom, type, taille, supprime_a), update (reservation, nom, purge, supprime_a) on public.documents to authenticated;

create policy lire on public.profils for select to authenticated using (id = auth.uid() or interne.voyage_en_commun(id));
create policy modifier on public.profils for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

create policy lire on public.voyages for select to authenticated using (interne.role_dans(id) is not null);
create policy creer on public.voyages for insert to authenticated with check (proprietaire = auth.uid());
create policy modifier on public.voyages for update to authenticated using (interne.peut_ecrire(id)) with check (interne.peut_ecrire(id));

create policy lire on public.membres for select to authenticated using (interne.role_dans(voyage) is not null);
create policy changer_role on public.membres for update to authenticated
  using (interne.role_dans(voyage) = 'proprietaire' and role <> 'proprietaire') with check (interne.role_dans(voyage) = 'proprietaire' and role <> 'proprietaire');
create policy retirer on public.membres for delete to authenticated
  using (role <> 'proprietaire' and (profil = auth.uid() or interne.role_dans(voyage) = 'proprietaire'));

create policy lire on public.etapes for select to authenticated using (interne.role_dans(voyage) is not null);
create policy creer on public.etapes for insert to authenticated with check (interne.peut_ecrire(voyage));
create policy modifier on public.etapes for update to authenticated using (interne.peut_ecrire(voyage)) with check (interne.peut_ecrire(voyage));
create policy lire on public.activites for select to authenticated using (interne.role_dans(voyage) is not null);
create policy creer on public.activites for insert to authenticated with check (interne.peut_ecrire(voyage));
create policy modifier on public.activites for update to authenticated using (interne.peut_ecrire(voyage)) with check (interne.peut_ecrire(voyage));
create policy lire on public.reservations for select to authenticated using (interne.role_dans(voyage) is not null);
create policy creer on public.reservations for insert to authenticated with check (interne.peut_ecrire(voyage));
create policy modifier on public.reservations for update to authenticated using (interne.peut_ecrire(voyage)) with check (interne.peut_ecrire(voyage));
create policy lire on public.documents for select to authenticated using (interne.role_dans(voyage) is not null);
create policy creer on public.documents for insert to authenticated with check (interne.peut_ecrire(voyage));
create policy modifier on public.documents for update to authenticated using (interne.peut_ecrire(voyage)) with check (interne.peut_ecrire(voyage));

-- Invitations : seul le créateur du voyage en fabrique ; seule l'empreinte du code est gardée.
create function public.creer_invitation(p_voyage uuid, p_role text) returns text language plpgsql security definer set search_path = '' as $$
declare v_code text := interne.nouveau_code();
begin
  if interne.role_dans(p_voyage) is distinct from 'proprietaire' then
    raise exception 'seul le créateur du voyage peut inviter' using errcode = '42501';
  end if;
  insert into interne.invitations (voyage, role, empreinte, expire)
  values (p_voyage, p_role, interne.empreinte(v_code), now() + interval '7 days')
  on conflict (voyage, role) do update set empreinte = excluded.empreinte, expire = excluded.expire;
  return v_code;
end $$;
create function public.rejoindre(p_code text) returns uuid language plpgsql security definer set search_path = '' as $$
declare v interne.invitations;
begin
  if auth.uid() is null then raise exception 'connexion nécessaire' using errcode = '42501'; end if;
  select i.* into v from interne.invitations i join public.voyages y on y.id = i.voyage
  where i.empreinte = interne.empreinte(p_code) and i.expire > now() and y.supprime_a is null;
  if v.voyage is null then raise exception 'code inconnu ou expiré' using errcode = 'P0002'; end if;
  insert into public.membres (voyage, profil, role) values (v.voyage, auth.uid(), v.role) on conflict (voyage, profil) do nothing;
  return v.voyage;
end $$;
-- Simple signe de vie, appelé chaque jour pour que l'offre gratuite ne mette pas le projet en veille.
create function public.eveil() returns integer language sql stable set search_path = '' as $$ select 1 $$;
revoke all on function public.creer_invitation, public.rejoindre, public.eveil from public, anon, authenticated;
grant execute on function public.creer_invitation, public.rejoindre to authenticated;
grant execute on function public.eveil to anon, authenticated;

-- Fichiers : espace privé, 10 Mo au plus par fichier.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('documents', 'documents', false, 10485760, array['application/pdf', 'image/jpeg', 'image/png']);
create policy voyages_lire on storage.objects for select to authenticated
  using (bucket_id = 'documents' and interne.role_dans(interne.voyage_du_fichier(name)) is not null);
create policy voyages_deposer on storage.objects for insert to authenticated
  with check (bucket_id = 'documents' and interne.peut_ecrire(interne.voyage_du_fichier(name)));
create policy voyages_effacer on storage.objects for delete to authenticated
  using (bucket_id = 'documents' and interne.peut_ecrire(interne.voyage_du_fichier(name)));

-- Signal en direct vers les autres appareils (respecte les règles de lecture ci-dessus).
alter publication supabase_realtime add table public.voyages;

-- Le code à donner à vos proches pour qu'ils puissent créer leur compte :
select valeur as code_de_groupe from interne.reglages where cle = 'code_groupe';
