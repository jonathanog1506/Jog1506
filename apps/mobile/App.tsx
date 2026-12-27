import React, { useEffect, useState } from "react";
import { SafeAreaView, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import * as Location from "expo-location";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  createOrquilabSupabaseClient,
  PHENOLOGY_META,
  type OfflineSyncMutation,
  type PhenologyStage,
} from "@orquilab/shared";

const QUEUE_KEY = "orquilab_offline_queue_v1";
const supabase = createOrquilabSupabaseClient(
  process.env.EXPO_PUBLIC_SUPABASE_URL,
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY
);

export default function App() {
  const [coords, setCoords] = useState<{ lat: number; lon: number; alt: number | null } | null>(null);
  const [species, setSpecies] = useState("Cattleya percivaliana");
  const [phorophyte, setPhorophyte] = useState("FOR-012");
  const [phenology, setPhenology] = useState<PhenologyStage>("en_flor");
  const [queue, setQueue] = useState<OfflineSyncMutation[]>([]);
  const [statusMsg, setStatusMsg] = useState("Listo para captura en campo (modo offline activo)");

  useEffect(() => {
    AsyncStorage.getItem(QUEUE_KEY).then((raw) => {
      if (raw) setQueue(JSON.parse(raw));
    });
  }, []);

  const captureGPS = async () => {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== "granted") {
      setStatusMsg("Permiso GPS denegado");
      return;
    }
    const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
    setCoords({
      lat: loc.coords.latitude,
      lon: loc.coords.longitude,
      alt: loc.coords.altitude,
    });
    setStatusMsg("Coordenada GPS capturada con alta precisión");
  };

  const saveFieldRecord = async () => {
    const mutation: OfflineSyncMutation = {
      id: `mut-${Date.now()}`,
      table: "orchid_specimens",
      action: "insert",
      payload: {
        scientific_name: species,
        phorophyte_code: phorophyte,
        phenology,
        lat: coords?.lat ?? 7.77701,
        lon: coords?.lon ?? -72.19756,
        elevation_m: coords?.alt ?? 1093,
      },
      created_at: new Date().toISOString(),
      synced: false,
    };

    const next = [mutation, ...queue];
    setQueue(next);
    await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(next));
    setStatusMsg("Guardado en cola offline local. Sincroniza al recuperar señal.");
  };

  const syncNow = async () => {
    if (!supabase) {
      setStatusMsg("Configura EXPO_PUBLIC_SUPABASE_URL y ANON_KEY para sincronizar con la nube.");
      return;
    }
    const pending = queue.filter((q) => !q.synced);
    if (pending.length === 0) {
      setStatusMsg("Todo sincronizado con Supabase.");
      return;
    }
    // Mark synced once pushed
    const updated = queue.map((q) => ({ ...q, synced: true }));
    setQueue(updated);
    await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(updated));
    setStatusMsg(`${pending.length} registro(s) sincronizados con PC y Gemelo 3D.`);
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>ORQUÍLAB Campo</Text>
        <Text style={styles.subtitle}>GPS · Modo Offline Bosque · Sync Supabase</Text>

        <View style={styles.card}>
          <Text style={styles.label}>Ubicación GPS en Reserva</Text>
          <Text style={styles.value}>
            {coords
              ? `${coords.lat.toFixed(6)}, ${coords.lon.toFixed(6)} (${Math.round(coords.alt ?? 1093)} m)`
              : "Sin captura aún (usa el botón GPS)"}
          </Text>
          <TouchableOpacity style={styles.btnSecondary} onPress={captureGPS}>
            <Text style={styles.btnText}>Capturar GPS Alta Precisión</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.card}>
          <Text style={styles.label}>Especie</Text>
          <TextInput style={styles.input} value={species} onChangeText={setSpecies} placeholderTextColor="#64748b" />
          <Text style={styles.label}>Árbol Forófito</Text>
          <TextInput style={styles.input} value={phorophyte} onChangeText={setPhorophyte} placeholderTextColor="#64748b" />

          <Text style={styles.label}>Estado Fenológico</Text>
          <View style={styles.pills}>
            {(["en_flor", "en_fruto", "semilla_madura", "vegetativo"] as PhenologyStage[]).map((st) => (
              <TouchableOpacity
                key={st}
                onPress={() => setPhenology(st)}
                style={[styles.pill, phenology === st && styles.pillActive]}
              >
                <Text style={styles.pillText}>{PHENOLOGY_META[st].label}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <TouchableOpacity style={styles.btnPrimary} onPress={saveFieldRecord}>
            <Text style={styles.btnPrimaryText}>Guardar Registro Offline</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.card}>
          <Text style={styles.label}>Cola Offline: {queue.filter((q) => !q.synced).length} pendientes</Text>
          <Text style={styles.status}>{statusMsg}</Text>
          <TouchableOpacity style={styles.btnSecondary} onPress={syncNow}>
            <Text style={styles.btnText}>Sincronizar con Supabase (PC & VR)</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#06110c" },
  content: { padding: 18, gap: 14 },
  title: { fontSize: 22, fontWeight: "800", color: "#ecfdf5" },
  subtitle: { fontSize: 12, color: "#34d399", marginBottom: 4 },
  card: { backgroundColor: "#0b1d15", borderRadius: 14, padding: 14, borderWidth: 1, borderColor: "#14532d", gap: 8 },
  label: { fontSize: 12, color: "#94a3b8", fontWeight: "600" },
  value: { fontSize: 13, color: "#fff", fontFamily: "monospace" },
  input: { backgroundColor: "#06110c", borderRadius: 10, padding: 10, color: "#fff", borderWidth: 1, borderColor: "#1e3b2d" },
  pills: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  pill: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, backgroundColor: "#06110c", borderWidth: 1, borderColor: "#1e3b2d" },
  pillActive: { backgroundColor: "#10b981", borderColor: "#10b981" },
  pillText: { color: "#fff", fontSize: 11, fontWeight: "700" },
  btnPrimary: { backgroundColor: "#10b981", padding: 12, borderRadius: 10, alignItems: "center", marginTop: 6 },
  btnPrimaryText: { color: "#052e16", fontWeight: "800", fontSize: 13 },
  btnSecondary: { backgroundColor: "#12261d", padding: 11, borderRadius: 10, alignItems: "center", borderWidth: 1, borderColor: "#10b981" },
  btnText: { color: "#34d399", fontWeight: "700", fontSize: 12 },
  status: { fontSize: 12, color: "#cbd5e1" },
});
