-- =====================================================================
-- SENTINELTEK — Schéma PostgreSQL / Supabase (Temps Réel PC <-> Android)
-- Collez ce script dans Supabase -> SQL Editor -> New Query -> Run
-- =====================================================================

-- 1. Sites surveillés
create table if not exists public.sites (
  id text primary key,
  name text not null,
  address text default '',
  lat double precision not null default 48.2973,
  lng double precision not null default 4.0744,
  created_at timestamptz default now()
);

-- 2. Pointeaux NFC
create table if not exists public.checkpoints (
  id text primary key,
  site_id text not null references public.sites(id) on delete cascade,
  name text not null,
  nfc_uid text not null,
  lat double precision not null,
  lng double precision not null,
  tolerance_m integer not null default 60,
  created_at timestamptz default now()
);

-- 3. Parcours / Rondes programmées
create table if not exists public.tours (
  id text primary key,
  site_id text not null references public.sites(id) on delete cascade,
  name text not null,
  ordered boolean not null default true,
  expected_minutes integer not null default 30,
  checkpoint_ids jsonb not null default '[]'::jsonb,
  created_at timestamptz default now()
);

-- 4. Comptes utilisateurs & Agents géolocalisés
create table if not exists public.agents (
  id text primary key,
  name text not null,
  role text not null default 'Agent', -- Admin | Superviseur | Client | Agent
  pin text not null default '1234',
  site_id text references public.sites(id) on delete set null,
  on_duty boolean not null default false,
  sos_active boolean not null default false,
  lat double precision,
  lng double precision,
  battery integer default 100,
  last_seen timestamptz default now(),
  created_at timestamptz default now()
);

-- 5. Main courante, scans NFC, incidents et alertes SOS
create table if not exists public.events (
  id text primary key,
  type text not null, -- SCAN | INCIDENT | SOS | SHIFT | TOUR_START | TOUR_END
  severity text not null default 'info', -- info | warning | critical
  site_id text references public.sites(id) on delete set null,
  agent_id text references public.agents(id) on delete set null,
  agent_name text not null,
  title text not null,
  details text default '',
  nfc_uid text,
  lat double precision,
  lng double precision,
  distance_m integer,
  photo_data text, -- Image compressée base64 pour test rapide
  acknowledged boolean not null default false,
  created_at timestamptz default now()
);

-- Activer RLS avec politiques ouvertes pour phase de test rapide
-- (En production, remplacez par des politiques basées sur auth.uid() et les rôles)
alter table public.sites enable row level security;
alter table public.checkpoints enable row level security;
alter table public.tours enable row level security;
alter table public.agents enable row level security;
alter table public.events enable row level security;

drop policy if exists "allow_all_sites" on public.sites;
create policy "allow_all_sites" on public.sites for all using (true) with check (true);

drop policy if exists "allow_all_checkpoints" on public.checkpoints;
create policy "allow_all_checkpoints" on public.checkpoints for all using (true) with check (true);

drop policy if exists "allow_all_tours" on public.tours;
create policy "allow_all_tours" on public.tours for all using (true) with check (true);

drop policy if exists "allow_all_agents" on public.agents;
create policy "allow_all_agents" on public.agents for all using (true) with check (true);

drop policy if exists "allow_all_events" on public.events;
create policy "allow_all_events" on public.events for all using (true) with check (true);

-- Activer la synchronisation temps réel (WebSockets)
alter publication supabase_realtime add table public.sites;
alter publication supabase_realtime add table public.checkpoints;
alter publication supabase_realtime add table public.tours;
alter publication supabase_realtime add table public.agents;
alter publication supabase_realtime add table public.events;

-- Données initiales de démonstration
insert into public.sites (id, name, address, lat, lng) values
  ('site-1', 'Parc Logistique Aube Nord', 'Zone Industrielle, 10000 Troyes', 48.2973, 4.0744)
on conflict (id) do nothing;

insert into public.checkpoints (id, site_id, name, nfc_uid, lat, lng, tolerance_m) values
  ('cp-1', 'site-1', 'Portail Principal Entrée', '04:A1:2B:3C:01', 48.2978, 4.0735, 80),
  ('cp-2', 'site-1', 'Quai Chargement Sud', '04:A1:2B:3C:02', 48.2966, 4.0752, 80),
  ('cp-3', 'site-1', 'Local Serveurs & TGBT', '04:A1:2B:3C:03', 48.2971, 4.0748, 80),
  ('cp-4', 'site-1', 'Issue de Secours Est', '04:A1:2B:3C:04', 48.2981, 4.0760, 80)
on conflict (id) do nothing;

insert into public.tours (id, site_id, name, ordered, expected_minutes, checkpoint_ids) values
  ('tour-1', 'site-1', 'Ronde Périmétrique Complète', true, 25, '["cp-1","cp-2","cp-3","cp-4"]'::jsonb),
  ('tour-2', 'site-1', 'Ronde Fermeture Technique', false, 15, '["cp-3","cp-4"]'::jsonb)
on conflict (id) do nothing;

insert into public.agents (id, name, role, pin, site_id, on_duty, lat, lng) values
  ('ag-1', 'Karim Benali', 'Agent', '1234', 'site-1', false, 48.2975, 4.0740),
  ('ag-2', 'Sophie Laurent', 'Superviseur', '0000', 'site-1', false, 48.2973, 4.0744),
  ('ag-3', 'Marc Dupont', 'Admin', '9999', 'site-1', false, 48.2973, 4.0744)
on conflict (id) do nothing;
