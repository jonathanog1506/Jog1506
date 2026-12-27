import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export type PhenologyStage =
  | "vegetativo"
  | "boton"
  | "en_flor"
  | "en_fruto"
  | "semilla_madura"
  | "latente";

export type LabStage =
  | "siembra_in_vitro"
  | "germinacion"
  | "repique"
  | "enraizamiento"
  | "aclimatacion"
  | "trasplantado_in_situ";

export type MicrohabitatZone =
  | "riberena_quebrada"
  | "reserva_10pct"
  | "bosque_premontano"
  | "acceso_umbraculo";

export interface OrchidSpecimen {
  id: string;
  specimen_code: string;
  scientific_name: string;
  common_name: string;
  phenology: PhenologyStage;
  origin: "in_situ_nativa" | "reintroducida_lab" | "rescate";
  phorophyte_code?: string;
  planted_or_found_at: string;
  quantity: number;
  health_score: number;
  lat: number;
  lon: number;
  elevation_m: number;
  height_on_host_m: number;
  notes?: string;
}

export interface LabBatch {
  id: string;
  batch_code: string;
  scientific_name: string;
  stage: LabStage;
  culture_medium: string;
  flask_count: number;
  estimated_plantlets: number;
  contamination_pct: number;
  sowed_at: string;
  next_subculture_at: string;
  notes?: string;
}

export interface OfflineSyncMutation {
  id: string;
  table: "orchid_specimens" | "lab_batches" | "phorophytes";
  action: "insert" | "update";
  payload: Record<string, unknown>;
  created_at: string;
  synced: boolean;
}

export const PHENOLOGY_META: Record<
  PhenologyStage,
  { label: string; color: string; arMode: "in_situ" | "gemelo_3d" }
> = {
  en_flor: { label: "En flor", color: "#e879f9", arMode: "in_situ" },
  boton: { label: "En botón", color: "#f472b6", arMode: "gemelo_3d" },
  en_fruto: { label: "En fruto", color: "#fbbf24", arMode: "gemelo_3d" },
  semilla_madura: { label: "Semilla madura", color: "#f97316", arMode: "gemelo_3d" },
  vegetativo: { label: "Vegetativo", color: "#34d399", arMode: "gemelo_3d" },
  latente: { label: "Latente", color: "#94a3b8", arMode: "gemelo_3d" },
};

export const LAB_STAGE_LABELS: Record<LabStage, string> = {
  siembra_in_vitro: "Siembra in vitro",
  germinacion: "Germinación",
  repique: "Repique",
  enraizamiento: "Enraizamiento",
  aclimatacion: "Aclimatación",
  trasplantado_in_situ: "Trasplantado in situ",
};

export function createOrquilabSupabaseClient(
  url?: string,
  anonKey?: string
): SupabaseClient | null {
  if (!url || !anonKey) return null;
  return createClient(url, anonKey, {
    auth: { persistSession: true, autoRefreshToken: true },
    realtime: { params: { eventsPerSecond: 10 } },
  });
}

export function haversineMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371000;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function buildGuidedTourOrder(
  specimens: OrchidSpecimen[],
  startLat = 7.77615,
  startLon = -72.19765
): (OrchidSpecimen & { distance_m: number; display_mode: "in_situ_flor" | "gemelo_digital_ar" })[] {
  return specimens
    .map((s) => ({
      ...s,
      distance_m: Math.round(haversineMeters(startLat, startLon, s.lat, s.lon)),
      display_mode: (s.phenology === "en_flor" ? "in_situ_flor" : "gemelo_digital_ar") as
        | "in_situ_flor"
        | "gemelo_digital_ar",
    }))
    .sort((a, b) => {
      if (a.phenology === "en_flor" && b.phenology !== "en_flor") return -1;
      if (a.phenology !== "en_flor" && b.phenology === "en_flor") return 1;
      return a.distance_m - b.distance_m;
    });
}
