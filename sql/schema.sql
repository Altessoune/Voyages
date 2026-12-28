-- 1/3. Tables et automatismes. À coller dans Supabase > SQL Editor, puis « Run ». Une seule fois.
create schema if not exists interne;
revoke all on schema interne from public;

create table public.profils (
  id uuid primary key references auth.users (id) on delete cascade,
  prenom text not null check (char_length(prenom) between 1 and 40)
);

create table public.voyages (
  id uuid primary key,
  proprietaire uuid not null default auth.uid() references public.profils (id),
  titre text not null check (char_length(titre) between 1 and 120),
  debut date not null,
  fin date not null,
  note text not null default '' check (char_length(note) <= 10000),
  version bigint not null default 1,          -- augmente à chaque changement du voyage ou de son contenu
  supprime_a timestamptz,
  cree_a timestamptz not null default now()
);

create table public.membres (
  id uuid primary key default gen_random_uuid(),
  voyage uuid not null references public.voyages (id) on delete cascade,
  profil uuid not null references public.profils (id) on delete cascade,
  role text not null check (role in ('proprietaire', 'editeur', 'lecteur')),
  unique (voyage, profil)
);
create index on public.membres (profil);

create table public.etapes (
  id uuid primary key,
  voyage uuid not null references public.voyages (id) on delete cascade,
  nom text not null check (char_length(nom) between 1 and 200),
  arrivee date not null,
  depart date not null,
  lieu text not null default '' check (char_length(lieu) <= 500),
  lat double precision check (lat between -90 and 90),
  lon double precision check (lon between -180 and 180),
  note text not null default '' check (char_length(note) <= 10000),
  supprime_a timestamptz
);
create index on public.etapes (voyage);

create table public.activites (
  id uuid primary key,
  voyage uuid not null references public.voyages (id) on delete cascade,
  titre text not null check (char_length(titre) between 1 and 200),
  jour date,                                   -- vide : liste « À voir »
  heure text not null default '' check (heure ~ '^([01][0-9]:[0-5][0-9]|2[0-3]:[0-5][0-9])?$'),
  ordre double precision not null default 0,
  lieu text not null default '' check (char_length(lieu) <= 500),
  lat double precision check (lat between -90 and 90),
  lon double precision check (lon between -180 and 180),
  note text not null default '' check (char_length(note) <= 10000),
  supprime_a timestamptz
);
create index on public.activites (voyage);

create table public.reservations (
  id uuid primary key,
  voyage uuid not null references public.voyages (id) on delete cascade,
  type text not null check (type in ('vol', 'train', 'hotel', 'voiture', 'activite', 'autre')),
  titre text not null check (char_length(titre) between 1 and 200),
  debut date not null,
  heure_debut text not null default '' check (heure_debut ~ '^([01][0-9]:[0-5][0-9]|2[0-3]:[0-5][0-9])?$'),
  fin date,
  heure_fin text not null default '' check (heure_fin ~ '^([01][0-9]:[0-5][0-9]|2[0-3]:[0-5][0-9])?$'),
  reference text not null default '' check (char_length(reference) <= 200),
  lieu text not null default '' check (char_length(lieu) <= 500),
  lat double precision check (lat between -90 and 90),
  lon double precision check (lon between -180 and 180),
  note text not null default '' check (char_length(note) <= 10000),
  supprime_a timestamptz,
  unique (id, voyage)
);
create index on public.reservations (voyage);

create table public.documents (
  id uuid primary key,
  voyage uuid not null references public.voyages (id) on delete cascade,
  reservation uuid,
  nom text not null check (char_length(nom) between 1 and 200),
  type text not null check (type in ('application/pdf', 'image/jpeg', 'image/png')),
  taille integer not null check (taille between 1 and 10485760),
  purge boolean not null default false,        -- vrai quand le fichier a été effacé du stockage
  supprime_a timestamptz,
  foreign key (reservation, voyage) references public.reservations (id, voyage)
);
create index on public.documents (voyage);

-- Tables jamais accessibles directement par l'application.
create table interne.invitations (
  voyage uuid not null references public.voyages (id) on delete cascade,
  role text not null check (role in ('editeur', 'lecteur')),
  empreinte bytea not null unique,
  expire timestamptz not null,
  primary key (voyage, role)
);
create table interne.reglages (cle text primary key, valeur text not null);

-- Code à 12 signes (60 bits), sans I, O, 0 ni 1. Les octets 6 et 8 d'un uuid ne sont pas aléatoires : on les évite.
create function interne.nouveau_code() returns text language sql volatile set search_path = '' as $$
  select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', get_byte(o.v, i) % 32 + 1, 1), '' order by i)
  from (select decode(replace(gen_random_uuid()::text, '-', ''), 'hex') as v) o,
       unnest(array[0, 1, 2, 3, 4, 5, 9, 10, 11, 12, 13, 14]) i
$$;
create function interne.empreinte(p_code text) returns bytea language sql immutable set search_path = '' as $$
  select sha256(convert_to(regexp_replace(upper(p_code), '[^A-Z0-9]', '', 'g'), 'UTF8'))
$$;
insert into interne.reglages values ('code_groupe', interne.nouveau_code());

-- Inscription : réservée à ceux qui connaissent le code de groupe.
create function interne.avant_inscription() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if regexp_replace(upper(coalesce(new.raw_user_meta_data ->> 'code_groupe', '')), '[^A-Z0-9]', '', 'g')
     is distinct from (select valeur from interne.reglages where cle = 'code_groupe') then
    raise exception 'code de groupe incorrect' using errcode = '42501';
  end if;
  new.raw_user_meta_data := new.raw_user_meta_data - 'code_groupe';
  return new;
end $$;
create trigger voyages_avant_inscription before insert on auth.users for each row execute function interne.avant_inscription();

create function interne.apres_inscription() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profils (id, prenom)
  values (new.id, coalesce(nullif(left(trim(new.raw_user_meta_data ->> 'prenom'), 40), ''), 'Voyageur'));
  return new;
end $$;
create trigger voyages_apres_inscription after insert on auth.users for each row execute function interne.apres_inscription();

-- Le créateur d'un voyage en devient membre.
create function interne.voyage_cree() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.membres (voyage, profil, role) values (new.id, new.proprietaire, 'proprietaire');
  return new;
end $$;
create trigger voyage_cree after insert on public.voyages for each row execute function interne.voyage_cree();

create function interne.voyage_modifie() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.supprime_a is distinct from old.supprime_a then
    if old.proprietaire <> auth.uid() then
      raise exception 'seul le créateur peut supprimer le voyage' using errcode = '42501';
    end if;
    -- Les documents suivent, pour que leurs fichiers soient effacés du stockage ensuite.
    if new.supprime_a is not null then
      update public.documents set supprime_a = new.supprime_a where voyage = new.id and supprime_a is null;
    else
      update public.documents set supprime_a = null where voyage = new.id and supprime_a = old.supprime_a and not purge;
    end if;
  end if;
  return null;
end $$;
create trigger voyage_modifie after update of supprime_a on public.voyages for each row execute function interne.voyage_modifie();

create function interne.compter() returns trigger language plpgsql set search_path = '' as $$
begin new.version := old.version + 1; return new; end $$;
create trigger compter before update on public.voyages for each row execute function interne.compter();

-- Tout changement du contenu fait avancer la version du voyage : c'est le signal reçu par les autres appareils.
create function interne.toucher() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.voyages set version = version where id = coalesce(new.voyage, old.voyage);
  return null;
end $$;
create trigger toucher after insert or update or delete on public.membres for each row execute function interne.toucher();
create trigger toucher after insert or update or delete on public.etapes for each row execute function interne.toucher();
create trigger toucher after insert or update or delete on public.activites for each row execute function interne.toucher();
create trigger toucher after insert or update or delete on public.reservations for each row execute function interne.toucher();
create trigger toucher after insert or update or delete on public.documents for each row execute function interne.toucher();
