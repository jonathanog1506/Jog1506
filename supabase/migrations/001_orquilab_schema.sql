-- ============================================================================
-- ORQUÍLAB — Esquema Base PostgreSQL + PostGIS + Realtime + Storage
-- Proyecto de Biotecnología Vegetal y Conservación de Orquídeas del Táchira
-- Predio: Granja Agroturística ORQUÍLAB (INTI N° 20292145126RAT0015200)
-- ============================================================================

create extension if not exists "uuid-ossp";
create extension if not exists "postgis";

-- ----------------------------------------------------------------------------
-- 1. PREDIO Y POLIGONAL OFICIAL (INTI)
-- ----------------------------------------------------------------------------
create table if not exists public.parcels (
  id uuid primary key default uuid_generate_v4(),
  code text unique not null,
  name text not null,
  inti_title_number text,
  beneficiary text,
  official_area_m2 numeric(12,2),
  perimeter_m numeric(10,2),
  elevation_min_m numeric(6,1),
  elevation_max_m numeric(6,1),
  slope_mean_pct numeric(5,2),
  boundary geography(polygon, 4326) not null,
  metadata jsonb default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.parcel_vertices (
  id uuid primary key default uuid_generate_v4(),
  parcel_id uuid not null references public.parcels(id) on delete cascade,
  label text not null,
  vertex_order int not null,
  utm_easting numeric(10,2) not null,
  utm_northing numeric(10,2) not null,
  elevation_m numeric(6,1),
  geom geography(pointz, 4326) not null,
  unique (parcel_id, label)
);

-- ----------------------------------------------------------------------------
-- 2. ÁRBOLES FORÓFITOS (INVENTARIO SATELITAL + CAMPO)
-- ----------------------------------------------------------------------------
create table if not exists public.phorophytes (
  id uuid primary key default uuid_generate_v4(),
  parcel_id uuid not null references public.parcels(id) on delete cascade,
  tree_code text unique not null,
  source text not null default 'satellite_z20' check (source in ('satellite_z20', 'field_gps', 'lidar_scan')),
  is_emergent boolean not null default false,
  microhabitat_zone text not null default 'bosque_premontano'
    check (microhabitat_zone in ('riberena_quebrada', 'reserva_10pct', 'bosque_premontano', 'acceso_umbraculo')),
  species_name text,
  common_name text,
  is_protected_timber boolean not null default false,
  dbh_cm numeric(6,1),
  height_m numeric(5,1),
  elevation_m numeric(6,1),
  location geography(pointz, 4326) not null,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_phorophytes_location on public.phorophytes using gist(location);

-- ----------------------------------------------------------------------------
-- 3. CATÁLOGO DE ORQUÍDEAS NATIVAS DEL TÁCHIRA Y GEMELOS DIGITALES 3D
-- ----------------------------------------------------------------------------
create table if not exists public.orchid_species (
  id uuid primary key default uuid_generate_v4(),
  scientific_name text unique not null,
  common_name text,
  genus text not null,
  habit text not null default 'epifita' check (habit in ('epifita', 'terrestre', 'litofita')),
  altitude_min_m int,
  altitude_max_m int,
  flowering_months int[] default '{}',
  iucn_status text default 'LC',
  endemic_tachira boolean not null default false,
  model_3d_url text,
  thumbnail_url text,
  description text,
  created_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 4. EJEMPLARES IN SITU (MONITOREO FENOLÓGICO Y GEOLOCALIZACIÓN)
-- ----------------------------------------------------------------------------
create type public.phenology_stage as enum (
  'vegetativo',
  'boton',
  'en_flor',
  'en_fruto',
  'semilla_madura',
  'latente'
);

create table if not exists public.orchid_specimens (
  id uuid primary key default uuid_generate_v4(),
  specimen_code text unique not null,
  species_id uuid not null references public.orchid_species(id) on delete restrict,
  parcel_id uuid not null references public.parcels(id) on delete cascade,
  phorophyte_id uuid references public.phorophytes(id) on delete set null,
  origin text not null default 'in_situ_nativa' check (origin in ('in_situ_nativa', 'reintroducida_lab', 'rescate')),
  phenology public.phenology_stage not null default 'vegetativo',
  planted_or_found_at date not null default current_date,
  height_on_host_m numeric(4,2) default 1.5,
  quantity int not null default 1 check (quantity > 0),
  health_score int not null default 5 check (health_score between 1 and 5),
  location geography(pointz, 4326) not null,
  ar_anchor_id text,
  photo_url text,
  notes text,
  last_inspected_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_orchid_specimens_location on public.orchid_specimens using gist(location);
create index if not exists idx_orchid_specimens_phenology on public.orchid_specimens (phenology);

-- ----------------------------------------------------------------------------
-- 5. LABORATORIO DE BIOTECNOLOGÍA VEGETAL (PROPAGACIÓN IN VITRO)
-- ----------------------------------------------------------------------------
create type public.lab_stage as enum (
  'siembra_in_vitro',
  'germinacion',
  'repique',
  'enraizamiento',
  'aclimatacion',
  'trasplantado_in_situ'
);

create table if not exists public.lab_batches (
  id uuid primary key default uuid_generate_v4(),
  batch_code text unique not null,
  species_id uuid not null references public.orchid_species(id) on delete restrict,
  source_specimen_id uuid references public.orchid_specimens(id) on delete set null,
  stage public.lab_stage not null default 'siembra_in_vitro',
  culture_medium text not null default 'MS 1/2 + Carbón Activado',
  flask_count int not null default 1 check (flask_count >= 0),
  estimated_plantlets int not null default 20 check (estimated_plantlets >= 0),
  contamination_pct numeric(5,2) default 0,
  sowed_at date not null default current_date,
  next_subculture_at date,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 6. AVES DEL LUGAR (GEMELOS DIGITALES Y AVISTAMIENTOS)
-- ----------------------------------------------------------------------------
create table if not exists public.bird_species (
  id uuid primary key default uuid_generate_v4(),
  scientific_name text unique not null,
  common_name text not null,
  model_3d_url text,
  audio_call_url text,
  notes text
);

create table if not exists public.bird_sightings (
  id uuid primary key default uuid_generate_v4(),
  parcel_id uuid not null references public.parcels(id) on delete cascade,
  bird_species_id uuid not null references public.bird_species(id) on delete restrict,
  sighted_at timestamptz not null default now(),
  location geography(pointz, 4326) not null,
  notes text
);

-- ----------------------------------------------------------------------------
-- 7. ESTACIONES DE RUTA GUIADA AR/VR (MÓVIL & META QUEST 3)
-- ----------------------------------------------------------------------------
create table if not exists public.ar_tour_waypoints (
  id uuid primary key default uuid_generate_v4(),
  parcel_id uuid not null references public.parcels(id) on delete cascade,
  order_index int not null,
  title text not null,
  guide_script text,
  location geography(pointz, 4326) not null,
  radius_m numeric(5,1) not null default 12.0,
  created_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 8. TRIGGERS DE UPDATED_AT Y REALTIME (SINCRONIZACIÓN PC <-> MÓVIL)
-- ----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_parcels_updated on public.parcels;
create trigger trg_parcels_updated before update on public.parcels
  for each row execute function public.set_updated_at();

drop trigger if exists trg_phorophytes_updated on public.phorophytes;
create trigger trg_phorophytes_updated before update on public.phorophytes
  for each row execute function public.set_updated_at();

drop trigger if exists trg_specimens_updated on public.orchid_specimens;
create trigger trg_specimens_updated before update on public.orchid_specimens
  for each row execute function public.set_updated_at();

drop trigger if exists trg_lab_batches_updated on public.lab_batches;
create trigger trg_lab_batches_updated before update on public.lab_batches
  for each row execute function public.set_updated_at();

-- Habilitar Supabase Realtime para sincronización en vivo PC <-> Móvil
alter publication supabase_realtime add table public.orchid_specimens;
alter publication supabase_realtime add table public.lab_batches;
alter publication supabase_realtime add table public.phorophytes;
alter publication supabase_realtime add table public.bird_sightings;

-- ----------------------------------------------------------------------------
-- 9. FUNCIÓN POSTGIS: RUTA GUIADA AR/VR PRIORIZANDO ORQUÍDEAS EN FLOR
-- ----------------------------------------------------------------------------
create or replace function public.get_guided_tour_orchids(
  user_lat double precision,
  user_lon double precision
)
returns table (
  specimen_id uuid,
  specimen_code text,
  scientific_name text,
  common_name text,
  phenology public.phenology_stage,
  display_mode text,
  distance_m double precision,
  lat double precision,
  lon double precision,
  elevation_m double precision,
  model_3d_url text
) language sql stable as $$
  select
    s.id as specimen_id,
    s.specimen_code,
    sp.scientific_name,
    sp.common_name,
    s.phenology,
    case
      when s.phenology = 'en_flor' then 'in_situ_flor'
      else 'gemelo_digital_ar'
    end as display_mode,
    st_distance(s.location, st_setsrid(st_makepoint(user_lon, user_lat), 4326)::geography) as distance_m,
    st_y(s.location::geometry) as lat,
    st_x(s.location::geometry) as lon,
    st_z(s.location::geometry) as elevation_m,
    sp.model_3d_url
  from public.orchid_specimens s
  join public.orchid_species sp on sp.id = s.species_id
  order by
    case when s.phenology = 'en_flor' then 0 else 1 end,
    distance_m asc;
$$;

-- ----------------------------------------------------------------------------
-- 10. ROW LEVEL SECURITY (RLS) & STORAGE BUCKETS
-- ----------------------------------------------------------------------------
alter table public.parcels enable row level security;
alter table public.parcel_vertices enable row level security;
alter table public.phorophytes enable row level security;
alter table public.orchid_species enable row level security;
alter table public.orchid_specimens enable row level security;
alter table public.lab_batches enable row level security;
alter table public.bird_species enable row level security;
alter table public.bird_sightings enable row level security;
alter table public.ar_tour_waypoints enable row level security;

-- Lectura pública para visitantes AR/VR; escritura para usuarios autenticados (Jonathan y equipo)
do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'parcels','parcel_vertices','phorophytes','orchid_species',
    'orchid_specimens','lab_batches','bird_species','bird_sightings','ar_tour_waypoints'
  ] loop
    execute format('drop policy if exists "read_all_%s" on public.%I', tbl, tbl);
    execute format('create policy "read_all_%s" on public.%I for select using (true)', tbl, tbl);
    execute format('drop policy if exists "write_auth_%s" on public.%I', tbl, tbl);
    execute format('create policy "write_auth_%s" on public.%I for all to authenticated using (true) with check (true)', tbl, tbl);
  end loop;
end $$;

-- Storage buckets (fotos de campo, modelos 3D .glb de orquídeas/aves, cantos de aves)
insert into storage.buckets (id, name, public)
values
  ('orchid-photos', 'orchid-photos', true),
  ('digital-twins-3d', 'digital-twins-3d', true),
  ('bird-audio', 'bird-audio', true)
on conflict (id) do nothing;
