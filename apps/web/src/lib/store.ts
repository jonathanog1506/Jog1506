"use client";

import {
  createOrquilabSupabaseClient,
  type LabBatch,
  type OrchidSpecimen,
  type PhenologyStage,
} from "@orquilab/shared";

export const INITIAL_SPECIMENS: OrchidSpecimen[] = [
  {
    id: "sp-001",
    specimen_code: "ORQ-001",
    scientific_name: "Cattleya percivaliana",
    common_name: "Flor de Navidad",
    phenology: "en_flor",
    origin: "in_situ_nativa",
    phorophyte_code: "FOR-012",
    planted_or_found_at: "2025-04-12",
    quantity: 3,
    health_score: 5,
    lat: 7.77645,
    lon: -72.19752,
    elevation_m: 1098,
    height_on_host_m: 2.8,
    notes: "Floración activa sobre forófito emergente; alta visibilidad en sendero.",
  },
  {
    id: "sp-002",
    specimen_code: "ORQ-002",
    scientific_name: "Cattleya mossiae",
    common_name: "Flor de Mayo",
    phenology: "vegetativo",
    origin: "reintroducida_lab",
    phorophyte_code: "FOR-027",
    planted_or_found_at: "2025-08-20",
    quantity: 5,
    health_score: 5,
    lat: 7.77692,
    lon: -72.19748,
    elevation_m: 1090,
    height_on_host_m: 2.1,
    notes: "Lote propagado in vitro en ORQUÍLAB; mostrar gemelo digital 3D en floración.",
  },
  {
    id: "sp-003",
    specimen_code: "ORQ-003",
    scientific_name: "Masdevallia tovarensis",
    common_name: "Banderita Blanca",
    phenology: "en_flor",
    origin: "in_situ_nativa",
    phorophyte_code: "FOR-058",
    planted_or_found_at: "2025-02-05",
    quantity: 4,
    health_score: 5,
    lat: 7.77772,
    lon: -72.19761,
    elevation_m: 1075,
    height_on_host_m: 1.2,
    notes: "Corredor ribereño Quebrada Bermesa (>90% humedad relativa).",
  },
  {
    id: "sp-004",
    specimen_code: "ORQ-004",
    scientific_name: "Oncidium falcipetalum",
    common_name: "Lluvia de Oro Andina",
    phenology: "semilla_madura",
    origin: "in_situ_nativa",
    phorophyte_code: "FOR-034",
    planted_or_found_at: "2024-11-18",
    quantity: 2,
    health_score: 4,
    lat: 7.77726,
    lon: -72.19756,
    elevation_m: 1084,
    height_on_host_m: 3.4,
    notes: "Cápsula madura lista para colecta aséptica y siembra in vitro.",
  },
  {
    id: "sp-005",
    specimen_code: "ORQ-005",
    scientific_name: "Epidendrum secundum",
    common_name: "Estrella de Montaña",
    phenology: "en_flor",
    origin: "reintroducida_lab",
    phorophyte_code: "FOR-004",
    planted_or_found_at: "2025-09-01",
    quantity: 8,
    health_score: 5,
    lat: 7.77618,
    lon: -72.19761,
    elevation_m: 1106,
    height_on_host_m: 0.5,
    notes: "Estación 1 de bienvenida junto al umbráculo; floración continua.",
  },
  {
    id: "sp-006",
    specimen_code: "ORQ-006",
    scientific_name: "Dracula lotax",
    common_name: "Orquídea Mono Andina",
    phenology: "en_fruto",
    origin: "rescate",
    phorophyte_code: "FOR-063",
    planted_or_found_at: "2025-06-14",
    quantity: 2,
    health_score: 4,
    lat: 7.77784,
    lon: -72.19752,
    elevation_m: 1074,
    height_on_host_m: 1.4,
    notes: "Rescatada de rama caída; cápsula en desarrollo en sombra profunda.",
  },
];

export const INITIAL_LAB_BATCHES: LabBatch[] = [
  {
    id: "lab-001",
    batch_code: "LAB-2026-001",
    scientific_name: "Cattleya mossiae",
    stage: "enraizamiento",
    culture_medium: "MS 1/2 + Carbón Activado + Banano",
    flask_count: 18,
    estimated_plantlets: 360,
    contamination_pct: 2.5,
    sowed_at: "2026-02-10",
    next_subculture_at: "2026-04-15",
    notes: "Excelente vigor radicular; próximo pase a aclimatación en umbráculo.",
  },
  {
    id: "lab-002",
    batch_code: "LAB-2026-002",
    scientific_name: "Cattleya percivaliana",
    stage: "germinacion",
    culture_medium: "Knudson C modificado",
    flask_count: 12,
    estimated_plantlets: 480,
    contamination_pct: 0,
    sowed_at: "2026-05-03",
    next_subculture_at: "2026-07-20",
    notes: "Protocormos verdes uniformes procedentes de cápsula nativa del Táchira.",
  },
  {
    id: "lab-003",
    batch_code: "LAB-2026-003",
    scientific_name: "Masdevallia tovarensis",
    stage: "aclimatacion",
    culture_medium: "Sustrato musgo Sphagnum + corteza fina",
    flask_count: 6,
    estimated_plantlets: 95,
    contamination_pct: 1.0,
    sowed_at: "2025-10-18",
    next_subculture_at: "2026-06-01",
    notes: "Listas para reintroducción en corredor ribereño Quebrada Bermesa.",
  },
];

export const supabase = createOrquilabSupabaseClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
);

export function isSupabaseConfigured(): boolean {
  return Boolean(supabase);
}

const LS_SPECIMENS = "orquilab_specimens_v1";
const LS_LAB = "orquilab_lab_v1";

export function loadLocalSpecimens(): OrchidSpecimen[] {
  if (typeof window === "undefined") return INITIAL_SPECIMENS;
  try {
    const raw = window.localStorage.getItem(LS_SPECIMENS);
    return raw ? JSON.parse(raw) : INITIAL_SPECIMENS;
  } catch {
    return INITIAL_SPECIMENS;
  }
}

export function saveLocalSpecimens(items: OrchidSpecimen[]) {
  if (typeof window !== "undefined") {
    window.localStorage.setItem(LS_SPECIMENS, JSON.stringify(items));
  }
}

export function loadLocalLabBatches(): LabBatch[] {
  if (typeof window === "undefined") return INITIAL_LAB_BATCHES;
  try {
    const raw = window.localStorage.getItem(LS_LAB);
    return raw ? JSON.parse(raw) : INITIAL_LAB_BATCHES;
  } catch {
    return INITIAL_LAB_BATCHES;
  }
}

export function saveLocalLabBatches(items: LabBatch[]) {
  if (typeof window !== "undefined") {
    window.localStorage.setItem(LS_LAB, JSON.stringify(items));
  }
}

export function nextPhenologyStage(current: PhenologyStage): PhenologyStage {
  const order: PhenologyStage[] = [
    "vegetativo",
    "boton",
    "en_flor",
    "en_fruto",
    "semilla_madura",
    "latente",
  ];
  return order[(order.indexOf(current) + 1) % order.length];
}

export async function fetchSpecimensFromSupabase(): Promise<OrchidSpecimen[] | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from("orchid_specimens_view")
    .select("*")
    .order("specimen_code", { ascending: true });
  if (error || !data) return null;
  return data as OrchidSpecimen[];
}

export async function fetchLabBatchesFromSupabase(): Promise<LabBatch[] | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from("lab_batches_view")
    .select("*")
    .order("batch_code", { ascending: false });
  if (error || !data) return null;
  return data as LabBatch[];
}

export async function updateSpecimenPhenologyInSupabase(
  id: string,
  phenology: PhenologyStage
): Promise<boolean> {
  if (!supabase) return false;
  const { error } = await supabase
    .from("orchid_specimens")
    .update({ phenology })
    .eq("id", id);
  return !error;
}

