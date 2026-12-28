-- Version 2 : dépenses, bagages et captures d'écran. À exécuter une seule fois, après schema.sql et droits.sql.
-- Ne touche à aucun voyage existant. En cas d'erreur, rien n'est appliqué.
begin;

alter table public.voyages
  add column devise text not null default 'EUR' check (devise ~ '^[A-Z]{3}$'),
  add column budget numeric(14, 3) check (budget > 0),
  add column autres text[] not null default '{}' check (cardinality(autres) <= 20 and char_length(autres::text) <= 1200); -- voyageurs sans compte

-- Captures d'écran : des documents à trier. lecture : ce que l'IA y a trouvé, vide tant qu'elle ne les a pas lues.
alter table public.documents
  add column a_trier boolean not null default false,
  add column lecture jsonb check (jsonb_typeof(lecture) = 'array' and char_length(lecture::text) <= 100000);

-- Personnes : '*' pour le créateur du voyage, l'identifiant du profil pour les autres membres, '+Prénom' sans compte.
create table public.depenses (
  id uuid primary key,
  voyage uuid not null references public.voyages (id) on delete cascade,
  titre text not null check (char_length(titre) between 1 and 200),
  montant numeric(14, 3) not null check (montant > 0),
  devise text not null check (devise ~ '^[A-Z]{3}$'),
  taux double precision not null check (taux > 0 and taux < 1e9), -- valeur d'une unité dans la devise du voyage
  jour date not null,
  categorie text not null check (categorie in ('transport', 'hebergement', 'repas', 'activites', 'achats', 'autre', 'remboursement')),
  payeur text not null check (char_length(payeur) between 1 and 60),
  parts text[] not null check (cardinality(parts) between 1 and 60 and char_length(parts::text) <= 4000),
  note text not null default '' check (char_length(note) <= 10000),
  supprime_a timestamptz
);
create index on public.depenses (voyage);

create table public.bagages (
  id uuid primary key,
  voyage uuid not null references public.voyages (id) on delete cascade,
  titre text not null check (char_length(titre) between 1 and 200),
  categorie text not null check (categorie in ('papiers', 'vetements', 'toilette', 'sante', 'appareils', 'autre')),
  personne text not null default '' check (char_length(personne) <= 60), -- vide : pour tout le groupe
  fait boolean not null default false,
  ordre double precision not null default 0,
  supprime_a timestamptz
);
create index on public.bagages (voyage);

create trigger toucher after insert or update or delete on public.depenses for each row execute function interne.toucher();
create trigger toucher after insert or update or delete on public.bagages for each row execute function interne.toucher();

-- Droits
alter table public.depenses enable row level security;
alter table public.bagages enable row level security;
revoke all on public.depenses, public.bagages from anon, authenticated;
grant select on public.depenses, public.bagages to authenticated;
grant insert (a_trier, lecture), update (a_trier, lecture) on public.documents to authenticated;
grant insert (devise, budget, autres), update (devise, budget, autres) on public.voyages to authenticated;
grant insert (id, voyage, titre, montant, devise, taux, jour, categorie, payeur, parts, note, supprime_a),
      update (titre, montant, devise, taux, jour, categorie, payeur, parts, note, supprime_a) on public.depenses to authenticated;
grant insert (id, voyage, titre, categorie, personne, fait, ordre, supprime_a), update (titre, categorie, personne, fait, ordre, supprime_a) on public.bagages to authenticated;

create policy lire on public.depenses for select to authenticated using (interne.role_dans(voyage) is not null);
create policy creer on public.depenses for insert to authenticated with check (interne.peut_ecrire(voyage));
create policy modifier on public.depenses for update to authenticated using (interne.peut_ecrire(voyage)) with check (interne.peut_ecrire(voyage));
create policy lire on public.bagages for select to authenticated using (interne.role_dans(voyage) is not null);
create policy creer on public.bagages for insert to authenticated with check (interne.peut_ecrire(voyage));
create policy modifier on public.bagages for update to authenticated using (interne.peut_ecrire(voyage)) with check (interne.peut_ecrire(voyage));

commit;
notify pgrst, 'reload schema';
select 'Version 2 installée, avec les captures.' as resultat;
