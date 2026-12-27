"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  buildGuidedTourOrder,
  LAB_STAGE_LABELS,
  PHENOLOGY_META,
  type LabBatch,
  type OrchidSpecimen,
  type PhenologyStage,
} from "@orquilab/shared";
import {
  FlaskConical,
  Flower2,
  Glasses,
  MapPin,
  Plus,
  RefreshCw,
  Route,
  Sparkles,
  Trees,
  Wifi,
  WifiOff,
} from "lucide-react";
import DigitalTwin3D from "@/components/DigitalTwin3D";
import {
  fetchLabBatchesFromSupabase,
  fetchSpecimensFromSupabase,
  isSupabaseConfigured,
  loadLocalLabBatches,
  loadLocalSpecimens,
  nextPhenologyStage,
  saveLocalLabBatches,
  saveLocalSpecimens,
  supabase,
  updateSpecimenPhenologyInSupabase,
} from "@/lib/store";

type Tab = "twin" | "insitu" | "lab" | "tour";

export default function OrquilabDashboard() {
  const [tab, setTab] = useState<Tab>("twin");
  const [specimens, setSpecimens] = useState<OrchidSpecimen[]>([]);
  const [labBatches, setLabBatches] = useState<LabBatch[]>([]);
  const [selected, setSelected] = useState<OrchidSpecimen | null>(null);
  const [filterPhenology, setFilterPhenology] = useState<PhenologyStage | "all">("all");
  const [syncStatus, setSyncStatus] = useState<"supabase" | "local">("local");

  // Quick add specimen form
  const [newSpecies, setNewSpecies] = useState("Cattleya percivaliana");
  const [newCommon, setNewCommon] = useState("Flor de Navidad");
  const [newPhorophyte, setNewPhorophyte] = useState("FOR-019");
  const [newPhenology, setNewPhenology] = useState<PhenologyStage>("en_flor");

  // Quick add lab batch form
  const [labSpecies, setLabSpecies] = useState("Cattleya mossiae");
  const [labMedium, setLabMedium] = useState("MS 1/2 + Carbón Activado");
  const [labFlasks, setLabFlasks] = useState(10);

  useEffect(() => {
    const initialSp = loadLocalSpecimens();
    const initialLab = loadLocalLabBatches();
    setSpecimens(initialSp);
    setLabBatches(initialLab);
    setSelected(initialSp[0] ?? null);

    if (isSupabaseConfigured() && supabase) {
      setSyncStatus("supabase");
      const refreshAll = async () => {
        const [remoteSp, remoteLab] = await Promise.all([
          fetchSpecimensFromSupabase(),
          fetchLabBatchesFromSupabase(),
        ]);
        if (remoteSp && remoteSp.length > 0) {
          setSpecimens(remoteSp);
          setSelected((prev) => remoteSp.find((x) => x.id === prev?.id) ?? remoteSp[0]);
        }
        if (remoteLab && remoteLab.length > 0) {
          setLabBatches(remoteLab);
        }
      };
      refreshAll();

      const channel = supabase
        .channel("orquilab-realtime")
        .on("postgres_changes", { event: "*", schema: "public", table: "orchid_specimens" }, () => {
          refreshAll();
        })
        .on("postgres_changes", { event: "*", schema: "public", table: "lab_batches" }, () => {
          refreshAll();
        })
        .subscribe();
      return () => {
        supabase?.removeChannel(channel);
      };
    }
  }, []);

  const stats = useMemo(() => {
    const inFlower = specimens.filter((s) => s.phenology === "en_flor").length;
    const matureSeeds = specimens.filter((s) => s.phenology === "semilla_madura").length;
    const totalPlantsInSitu = specimens.reduce((acc, s) => acc + s.quantity, 0);
    const totalPlantletsLab = labBatches.reduce((acc, b) => acc + b.estimated_plantlets, 0);
    return { inFlower, matureSeeds, totalPlantsInSitu, totalPlantletsLab };
  }, [specimens, labBatches]);

  const guidedTour = useMemo(() => buildGuidedTourOrder(specimens), [specimens]);

  const filteredSpecimens = useMemo(
    () =>
      filterPhenology === "all"
        ? specimens
        : specimens.filter((s) => s.phenology === filterPhenology),
    [specimens, filterPhenology]
  );

  const cyclePhenology = (id: string) => {
    const target = specimens.find((s) => s.id === id);
    if (!target) return;
    const nextStage = nextPhenologyStage(target.phenology);
    const updated = specimens.map((s) =>
      s.id === id ? { ...s, phenology: nextStage } : s
    );
    setSpecimens(updated);
    saveLocalSpecimens(updated);
    if (selected?.id === id) {
      setSelected(updated.find((x) => x.id === id) ?? null);
    }
    if (isSupabaseConfigured()) {
      updateSpecimenPhenologyInSupabase(id, nextStage);
    }
  };

  const addSpecimen = (e: React.FormEvent) => {
    e.preventDefault();
    const num = specimens.length + 1;
    // Place inside the parcel bounds with slight jitter
    const lat = 7.7763 + ((num * 17) % 14) * 0.00011;
    const lon = -72.19765 + ((num * 11) % 7) * 0.00004;
    const item: OrchidSpecimen = {
      id: `sp-${Date.now()}`,
      specimen_code: `ORQ-${String(num).padStart(3, "0")}`,
      scientific_name: newSpecies,
      common_name: newCommon,
      phenology: newPhenology,
      origin: "reintroducida_lab",
      phorophyte_code: newPhorophyte,
      planted_or_found_at: new Date().toISOString().slice(0, 10),
      quantity: 1,
      health_score: 5,
      lat,
      lon,
      elevation_m: Math.round(1105 - (lat - 7.7761) * 16000),
      height_on_host_m: 1.8,
      notes: "Registrado desde ORQUÍLAB App.",
    };
    const next = [item, ...specimens];
    setSpecimens(next);
    saveLocalSpecimens(next);
    setSelected(item);
  };

  const addLabBatch = (e: React.FormEvent) => {
    e.preventDefault();
    const num = labBatches.length + 1;
    const batch: LabBatch = {
      id: `lab-${Date.now()}`,
      batch_code: `LAB-2026-${String(num).padStart(3, "0")}`,
      scientific_name: labSpecies,
      stage: "siembra_in_vitro",
      culture_medium: labMedium,
      flask_count: labFlasks,
      estimated_plantlets: labFlasks * 25,
      contamination_pct: 0,
      sowed_at: new Date().toISOString().slice(0, 10),
      next_subculture_at: new Date(Date.now() + 60 * 86400 * 1000).toISOString().slice(0, 10),
      notes: "Nuevo lote in vitro sincronizado.",
    };
    const next = [batch, ...labBatches];
    setLabBatches(next);
    saveLocalLabBatches(next);
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#06110c] text-emerald-50">
      {/* Header */}
      <header className="sticky top-0 z-30 flex flex-wrap items-center justify-between gap-3 border-b border-emerald-900/70 bg-[#07160f]/95 px-5 py-3 backdrop-blur">
        <div className="flex items-center gap-3">
          <div className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-emerald-400 to-emerald-700 font-black text-emerald-950 shadow-lg shadow-emerald-500/20">
            OQ
          </div>
          <div>
            <h1 className="text-base font-bold tracking-wide">ORQUÍLAB</h1>
            <p className="text-[11px] font-medium tracking-wider text-emerald-400">
              BIOTECNOLOGÍA VEGETAL · GRANJA AGROTURÍSTICA (1 ha + 28 m²)
            </p>
          </div>
        </div>

        <nav className="flex flex-wrap gap-1 rounded-xl border border-emerald-900/80 bg-[#050d09] p-1">
          {[
            { id: "twin", label: "Gemelo 3D / WebXR", icon: Glasses },
            { id: "insitu", label: "In Situ (Reserva)", icon: Flower2 },
            { id: "lab", label: "Laboratorio", icon: FlaskConical },
            { id: "tour", label: "Ruta AR/VR", icon: Route },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id as Tab)}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  active
                    ? "bg-emerald-500 text-emerald-950 shadow"
                    : "text-slate-400 hover:bg-emerald-950/60 hover:text-emerald-100"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2 text-xs">
          {syncStatus === "supabase" ? (
            <span className="flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-3 py-1 font-medium text-emerald-300">
              <Wifi className="h-3.5 w-3.5" /> Supabase Realtime
            </span>
          ) : (
            <span
              className="flex items-center gap-1.5 rounded-full border border-amber-500/40 bg-amber-500/15 px-3 py-1 font-medium text-amber-200"
              title="Agrega NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_ANON_KEY para activar sincronización en nube"
            >
              <WifiOff className="h-3.5 w-3.5" /> Modo Local (Listo para Supabase)
            </span>
          )}
        </div>
      </header>

      {/* KPI Strip */}
      <section className="grid grid-cols-2 gap-3 px-5 pt-4 md:grid-cols-5">
        <div className="rounded-xl border border-emerald-900/70 bg-[#0b1d15] p-3">
          <div className="text-[11px] text-slate-400">Orquídeas In Situ</div>
          <div className="mt-1 text-xl font-bold text-white">{stats.totalPlantsInSitu} plantas</div>
          <div className="text-[11px] text-emerald-400">{specimens.length} puntos GPS activos</div>
        </div>
        <div className="rounded-xl border border-fuchsia-900/60 bg-[#150e1c] p-3">
          <div className="text-[11px] text-fuchsia-300/80">En Flor Ahora</div>
          <div className="mt-1 text-xl font-bold text-fuchsia-300">{stats.inFlower} estaciones</div>
          <div className="text-[11px] text-fuchsia-400/80">Prioridad en Ruta AR/VR</div>
        </div>
        <div className="rounded-xl border border-amber-900/60 bg-[#18140a] p-3">
          <div className="text-[11px] text-amber-300/80">Semilla Madura</div>
          <div className="mt-1 text-xl font-bold text-amber-300">{stats.matureSeeds} cápsulas</div>
          <div className="text-[11px] text-amber-400/80">Listas para laboratorio</div>
        </div>
        <div className="rounded-xl border border-emerald-900/70 bg-[#0b1d15] p-3">
          <div className="text-[11px] text-slate-400">Laboratorio In Vitro</div>
          <div className="mt-1 text-xl font-bold text-emerald-300">{stats.totalPlantletsLab} plántulas</div>
          <div className="text-[11px] text-slate-400">{labBatches.length} lotes activos</div>
        </div>
        <div className="col-span-2 rounded-xl border border-emerald-900/70 bg-[#0b1d15] p-3 md:col-span-1">
          <div className="text-[11px] text-slate-400">Reserva & Forófitos</div>
          <div className="mt-1 text-xl font-bold text-white">69 copas</div>
          <div className="text-[11px] text-emerald-400">1,072–1,112 m · bh-PM</div>
        </div>
      </section>

      {/* Main Content */}
      <main className="flex-1 p-5">
        {tab === "twin" && (
          <div className="grid h-[68vh] min-h-[520px] grid-cols-1 gap-4 lg:grid-cols-3">
            <div className="lg:col-span-2">
              <DigitalTwin3D
                specimens={specimens}
                selectedSpecimenId={selected?.id ?? null}
                onSelectSpecimen={setSelected}
              />
            </div>

            <div className="flex flex-col gap-3 overflow-y-auto rounded-2xl border border-emerald-900/70 bg-[#0b1d15] p-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-emerald-300">Inspector de Ejemplar & Gemelo Digital</h2>
                <Trees className="h-4 w-4 text-emerald-400" />
              </div>

              {selected ? (
                <div className="space-y-3 rounded-xl border border-emerald-800/60 bg-[#07130d] p-3.5 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="font-mono text-[11px] text-emerald-400">{selected.specimen_code}</span>
                      <h3 className="text-base font-bold italic text-white">{selected.scientific_name}</h3>
                      <p className="text-slate-400">{selected.common_name}</p>
                    </div>
                    <span
                      className="rounded-full px-2.5 py-1 text-[11px] font-bold"
                      style={{
                        backgroundColor: `${PHENOLOGY_META[selected.phenology].color}25`,
                        color: PHENOLOGY_META[selected.phenology].color,
                      }}
                    >
                      {PHENOLOGY_META[selected.phenology].label}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-[11px]">
                    <div className="rounded-lg bg-emerald-950/50 p-2">
                      <span className="text-slate-400">Forófito:</span>{" "}
                      <b className="text-white">{selected.phorophyte_code ?? "Terrestre"}</b>
                    </div>
                    <div className="rounded-lg bg-emerald-950/50 p-2">
                      <span className="text-slate-400">Elevación:</span>{" "}
                      <b className="text-white">{selected.elevation_m} m</b>
                    </div>
                    <div className="rounded-lg bg-emerald-950/50 p-2">
                      <span className="text-slate-400">Cantidad:</span>{" "}
                      <b className="text-white">{selected.quantity} individuos</b>
                    </div>
                    <div className="rounded-lg bg-emerald-950/50 p-2">
                      <span className="text-slate-400">Modo Visitante:</span>{" "}
                      <b className="text-fuchsia-300">
                        {selected.phenology === "en_flor" ? "Flor real in situ" : "Gemelo 3D AR"}
                      </b>
                    </div>
                  </div>

                  <p className="text-slate-300">{selected.notes}</p>

                  <button
                    onClick={() => cyclePhenology(selected.id)}
                    className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-500/20 px-3 py-2 font-semibold text-emerald-300 transition hover:bg-emerald-500/30"
                  >
                    <RefreshCw className="h-3.5 w-3.5" /> Cambiar estado fenológico (demo sync)
                  </button>
                </div>
              ) : (
                <p className="text-xs text-slate-400">Selecciona una orquídea en el mapa 3D.</p>
              )}

              <div className="space-y-1.5">
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Ejemplares en la Reserva ({specimens.length})
                </h3>
                {specimens.map((s) => (
                  <button
                    key={s.id}
                    onClick={() => setSelected(s)}
                    className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left text-xs transition ${
                      selected?.id === s.id
                        ? "border-emerald-400 bg-emerald-500/15"
                        : "border-emerald-900/50 bg-[#07130d] hover:border-emerald-700"
                    }`}
                  >
                    <div>
                      <div className="font-semibold italic text-white">{s.scientific_name}</div>
                      <div className="text-[10px] text-slate-400">
                        {s.specimen_code} · {s.phorophyte_code} · {s.elevation_m} m
                      </div>
                    </div>
                    <span
                      className="rounded-full px-2 py-0.5 text-[10px] font-bold"
                      style={{
                        backgroundColor: `${PHENOLOGY_META[s.phenology].color}22`,
                        color: PHENOLOGY_META[s.phenology].color,
                      }}
                    >
                      {PHENOLOGY_META[s.phenology].label}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {tab === "insitu" && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
            <form
              onSubmit={addSpecimen}
              className="space-y-3 rounded-2xl border border-emerald-900/70 bg-[#0b1d15] p-4"
            >
              <h2 className="flex items-center gap-2 text-sm font-bold text-emerald-300">
                <Plus className="h-4 w-4" /> Registrar Orquídea In Situ
              </h2>
              <div className="space-y-2 text-xs">
                <label className="block">
                  <span className="text-slate-400">Especie científica</span>
                  <input
                    value={newSpecies}
                    onChange={(e) => setNewSpecies(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-emerald-900 bg-[#06110c] px-3 py-2 text-white"
                    required
                  />
                </label>
                <label className="block">
                  <span className="text-slate-400">Nombre común</span>
                  <input
                    value={newCommon}
                    onChange={(e) => setNewCommon(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-emerald-900 bg-[#06110c] px-3 py-2 text-white"
                    required
                  />
                </label>
                <label className="block">
                  <span className="text-slate-400">Árbol forófito (FOR-001 a FOR-069)</span>
                  <input
                    value={newPhorophyte}
                    onChange={(e) => setNewPhorophyte(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-emerald-900 bg-[#06110c] px-3 py-2 text-white"
                  />
                </label>
                <label className="block">
                  <span className="text-slate-400">Estado fenológico</span>
                  <select
                    value={newPhenology}
                    onChange={(e) => setNewPhenology(e.target.value as PhenologyStage)}
                    className="mt-1 w-full rounded-lg border border-emerald-900 bg-[#06110c] px-3 py-2 text-white"
                  >
                    {Object.entries(PHENOLOGY_META).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <button
                type="submit"
                className="w-full rounded-xl bg-emerald-500 py-2 text-xs font-bold text-emerald-950 transition hover:bg-emerald-400"
              >
                Guardar y Sincronizar con Gemelo 3D
              </button>
            </form>

            <div className="space-y-3 rounded-2xl border border-emerald-900/70 bg-[#0b1d15] p-4 lg:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-emerald-300">Inventario Georreferenciado In Situ</h2>
                <div className="flex flex-wrap gap-1">
                  {(["all", "en_flor", "en_fruto", "semilla_madura", "vegetativo"] as const).map((f) => (
                    <button
                      key={f}
                      onClick={() => setFilterPhenology(f)}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
                        filterPhenology === f
                          ? "bg-emerald-500 text-emerald-950"
                          : "bg-[#06110c] text-slate-400 hover:text-white"
                      }`}
                    >
                      {f === "all" ? "Todas" : PHENOLOGY_META[f].label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-emerald-900/70 text-[11px] uppercase text-slate-400">
                    <tr>
                      <th className="py-2">Código</th>
                      <th className="py-2">Especie</th>
                      <th className="py-2">Forófito / Alt.</th>
                      <th className="py-2">Fenología</th>
                      <th className="py-2">Acción</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-emerald-950">
                    {filteredSpecimens.map((s) => (
                      <tr key={s.id}>
                        <td className="py-2.5 font-mono text-emerald-400">{s.specimen_code}</td>
                        <td className="py-2.5">
                          <div className="font-semibold italic text-white">{s.scientific_name}</div>
                          <div className="text-[11px] text-slate-400">{s.common_name}</div>
                        </td>
                        <td className="py-2.5 text-slate-300">
                          {s.phorophyte_code} · {s.elevation_m} m
                        </td>
                        <td className="py-2.5">
                          <span
                            className="rounded-full px-2.5 py-0.5 text-[11px] font-bold"
                            style={{
                              backgroundColor: `${PHENOLOGY_META[s.phenology].color}22`,
                              color: PHENOLOGY_META[s.phenology].color,
                            }}
                          >
                            {PHENOLOGY_META[s.phenology].label}
                          </span>
                        </td>
                        <td className="py-2.5">
                          <button
                            onClick={() => cyclePhenology(s.id)}
                            className="rounded-lg border border-emerald-800 px-2 py-1 text-[11px] text-emerald-300 hover:bg-emerald-900/50"
                          >
                            Avanzar estado
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {tab === "lab" && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
            <form
              onSubmit={addLabBatch}
              className="space-y-3 rounded-2xl border border-emerald-900/70 bg-[#0b1d15] p-4"
            >
              <h2 className="flex items-center gap-2 text-sm font-bold text-emerald-300">
                <FlaskConical className="h-4 w-4" /> Nueva Siembra In Vitro
              </h2>
              <div className="space-y-2 text-xs">
                <label className="block">
                  <span className="text-slate-400">Especie</span>
                  <input
                    value={labSpecies}
                    onChange={(e) => setLabSpecies(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-emerald-900 bg-[#06110c] px-3 py-2 text-white"
                    required
                  />
                </label>
                <label className="block">
                  <span className="text-slate-400">Medio de cultivo</span>
                  <input
                    value={labMedium}
                    onChange={(e) => setLabMedium(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-emerald-900 bg-[#06110c] px-3 py-2 text-white"
                    required
                  />
                </label>
                <label className="block">
                  <span className="text-slate-400">Cantidad de frascos</span>
                  <input
                    type="number"
                    min={1}
                    value={labFlasks}
                    onChange={(e) => setLabFlasks(parseInt(e.target.value || "1", 10))}
                    className="mt-1 w-full rounded-lg border border-emerald-900 bg-[#06110c] px-3 py-2 text-white"
                  />
                </label>
              </div>
              <button
                type="submit"
                className="w-full rounded-xl bg-emerald-500 py-2 text-xs font-bold text-emerald-950 transition hover:bg-emerald-400"
              >
                Registrar Lote de Laboratorio
              </button>
            </form>

            <div className="space-y-3 rounded-2xl border border-emerald-900/70 bg-[#0b1d15] p-4 lg:col-span-2">
              <h2 className="text-sm font-bold text-emerald-300">Lotes Activos de Biotecnología Vegetal</h2>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {labBatches.map((b) => (
                  <div
                    key={b.id}
                    className="rounded-xl border border-emerald-900/70 bg-[#07130d] p-3.5 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-emerald-400">{b.batch_code}</span>
                      <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                        {LAB_STAGE_LABELS[b.stage]}
                      </span>
                    </div>
                    <h3 className="mt-1 text-sm font-bold italic text-white">{b.scientific_name}</h3>
                    <p className="mt-0.5 text-[11px] text-slate-400">{b.culture_medium}</p>
                    <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                      <div className="rounded-lg bg-emerald-950/60 p-1.5">
                        <div className="font-bold text-white">{b.flask_count}</div>
                        <div className="text-[10px] text-slate-400">Frascos</div>
                      </div>
                      <div className="rounded-lg bg-emerald-950/60 p-1.5">
                        <div className="font-bold text-emerald-300">{b.estimated_plantlets}</div>
                        <div className="text-[10px] text-slate-400">Plántulas</div>
                      </div>
                      <div className="rounded-lg bg-emerald-950/60 p-1.5">
                        <div className="font-bold text-amber-300">{b.contamination_pct}%</div>
                        <div className="text-[10px] text-slate-400">Contam.</div>
                      </div>
                    </div>
                    <div className="mt-2.5 text-[11px] text-slate-400">
                      Próximo repique: <b className="text-slate-200">{b.next_subculture_at}</b>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {tab === "tour" && (
          <div className="mx-auto max-w-4xl space-y-4">
            <div className="rounded-2xl border border-fuchsia-800/60 bg-gradient-to-r from-[#130c1a] to-[#0b1d15] p-5">
              <div className="flex items-center gap-2 text-fuchsia-300">
                <Sparkles className="h-5 w-5" />
                <h2 className="text-base font-bold">
                  Ruta Guiada Inteligente AR/VR (Móvil & Meta Quest 3)
                </h2>
              </div>
              <p className="mt-1.5 text-xs text-slate-300">
                El personaje guía ordena automáticamente el recorrido desde la entrada (Carretera La Zeta) priorizando las{" "}
                <b className="text-fuchsia-300">orquídeas actualmente en flor in situ</b> y activando el{" "}
                <b className="text-emerald-300">Gemelo Digital 3D en floración</b> para las que hoy están en fruto, semilla o estado vegetativo.
              </p>
            </div>

            <div className="space-y-2.5">
              {guidedTour.map((stop, idx) => (
                <div
                  key={stop.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-900/70 bg-[#0b1d15] p-4"
                >
                  <div className="flex items-center gap-3">
                    <div className="grid h-9 w-9 place-items-center rounded-full bg-emerald-500/20 font-bold text-emerald-300">
                      {idx + 1}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold italic text-white">{stop.scientific_name}</span>
                        <span className="text-xs text-slate-400">({stop.common_name})</span>
                      </div>
                      <div className="mt-0.5 flex items-center gap-2 text-[11px] text-slate-400">
                        <MapPin className="h-3 w-3 text-emerald-400" />
                        {stop.phorophyte_code} · {stop.elevation_m} m.s.n.m. · a {stop.distance_m} m de la entrada
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-bold ${
                        stop.display_mode === "in_situ_flor"
                          ? "bg-fuchsia-500/20 text-fuchsia-300"
                          : "bg-emerald-500/20 text-emerald-300"
                      }`}
                    >
                      {stop.display_mode === "in_situ_flor"
                        ? "Ver Flor Real In Situ"
                        : "Activar Gemelo Digital 3D (AR)"}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
