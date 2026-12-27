"use client";

import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { PHENOLOGY_META, type OrchidSpecimen } from "@orquilab/shared";

interface SiteTwinData {
  sat_b64: string;
  topo: {
    stats: {
      elev_min_m: number;
      elev_max_m: number;
      vertices: { name: string; utm_e: number; utm_n: number; lat: number; lon: number; elev_m: number }[];
    };
    grid: {
      utm_e_min: number;
      utm_e_max: number;
      utm_n_min: number;
      utm_n_max: number;
      nx: number;
      ny: number;
      z: number[][];
    };
  };
  crowns: { id: number; lat: number; lon: number; utm_e: number; utm_n: number; elev_m: number; emergent: boolean }[];
}

interface Props {
  specimens: OrchidSpecimen[];
  selectedSpecimenId: string | null;
  onSelectSpecimen: (s: OrchidSpecimen) => void;
}

export default function DigitalTwin3D({ specimens, selectedSpecimenId, onSelectSpecimen }: Props) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [twinData, setTwinData] = useState<SiteTwinData | null>(null);
  const [showTrees, setShowTrees] = useState(true);
  const [showTrail, setShowTrail] = useState(true);
  const [exag, setExag] = useState(1.4);
  const [xrSupported, setXrSupported] = useState<"vr" | "ar" | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);

  useEffect(() => {
    fetch("/data/site-twin.json")
      .then((r) => r.json())
      .then((d) => setTwinData(d))
      .catch(console.error);

    if (typeof navigator !== "undefined" && "xr" in navigator && navigator.xr) {
      navigator.xr
        .isSessionSupported("immersive-ar")
        .then((ar) => {
          if (ar) setXrSupported("ar");
          else
            navigator.xr?.isSessionSupported("immersive-vr").then((vr) => {
              if (vr) setXrSupported("vr");
            });
        })
        .catch(() => {});
    }
  }, []);

  useEffect(() => {
    if (!mountRef.current || !twinData) return;
    const container = mountRef.current;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.xr.enabled = true;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    rendererRef.current = renderer;

    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x06100c);
    scene.fog = new THREE.FogExp2(0x06100c, 0.0014);

    const camera = new THREE.PerspectiveCamera(45, container.clientWidth / container.clientHeight, 0.5, 2000);
    camera.position.set(-175, 155, 175);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.maxPolarAngle = Math.PI / 2.04;
    controls.target.set(0, 22, 0);

    scene.add(new THREE.AmbientLight(0xd8f3e5, 0.8));
    const sun = new THREE.DirectionalLight(0xfff5dc, 1.35);
    sun.position.set(140, 220, 90);
    scene.add(sun);

    const { grid, stats } = twinData.topo;
    const nx = grid.nx;
    const ny = grid.ny;
    const widthM = grid.utm_e_max - grid.utm_e_min;
    const depthM = grid.utm_n_max - grid.utm_n_min;
    const cx = (grid.utm_e_min + grid.utm_e_max) / 2;
    const cy = (grid.utm_n_min + grid.utm_n_max) / 2;
    const baseElev = stats.elev_min_m;

    // Approximate linear lat/lon -> UTM mapping inside the 300m parcel bbox (sub-decimeter accuracy locally)
    const refV = stats.vertices[0];
    const mPerDegLat = 110590;
    const mPerDegLon = 111320 * Math.cos((refV.lat * Math.PI) / 180);
    const latLonToUtm = (lat: number, lon: number) => ({
      e: refV.utm_e + (lon - refV.lon) * mPerDegLon,
      n: refV.utm_n + (lat - refV.lat) * mPerDegLat,
    });

    const sampleZ = (e: number, n: number) => {
      const fx = ((e - grid.utm_e_min) / widthM) * (nx - 1);
      const fy = ((n - grid.utm_n_min) / depthM) * (ny - 1);
      const ix = Math.max(0, Math.min(nx - 2, Math.floor(fx)));
      const iy = Math.max(0, Math.min(ny - 2, Math.floor(fy)));
      const dx = fx - ix;
      const dy = fy - iy;
      const z = grid.z;
      return (
        (1 - dx) * (1 - dy) * z[iy][ix] +
        dx * (1 - dy) * z[iy][ix + 1] +
        (1 - dx) * dy * z[iy + 1][ix] +
        dx * dy * z[iy + 1][ix + 1]
      );
    };

    const toWorld = (e: number, n: number, elev: number) =>
      new THREE.Vector3(e - cx, (elev - baseElev) * exag, -(n - cy));

    // Terrain mesh with satellite drape
    const geom = new THREE.PlaneGeometry(widthM, depthM, nx - 1, ny - 1);
    geom.rotateX(-Math.PI / 2);
    const pos = geom.attributes.position;
    for (let iy = 0; iy < ny; iy++) {
      const row = ny - 1 - iy;
      for (let ix = 0; ix < nx; ix++) {
        pos.setY(iy * nx + ix, (grid.z[row][ix] - baseElev) * exag);
      }
    }
    pos.needsUpdate = true;
    geom.computeVertexNormals();

    const tex = new THREE.TextureLoader().load("data:image/jpeg;base64," + twinData.sat_b64);
    tex.colorSpace = THREE.SRGBColorSpace;
    const terrain = new THREE.Mesh(geom, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.92 }));
    scene.add(terrain);

    // INTI Polygon
    const polyPts: THREE.Vector3[] = [];
    for (let i = 0; i < stats.vertices.length; i++) {
      const a = stats.vertices[i];
      const b = stats.vertices[(i + 1) % stats.vertices.length];
      for (let s = 0; s < 16; s++) {
        const t = s / 16;
        const e = a.utm_e + (b.utm_e - a.utm_e) * t;
        const n = a.utm_n + (b.utm_n - a.utm_n) * t;
        polyPts.push(toWorld(e, n, sampleZ(e, n) + 1.3));
      }
    }
    polyPts.push(polyPts[0].clone());
    scene.add(
      new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(polyPts),
        new THREE.LineBasicMaterial({ color: 0x34d399 })
      )
    );

    // 69 Detected Trees
    if (showTrees) {
      const trunkGeo = new THREE.CylinderGeometry(0.32, 0.5, 1, 6);
      const crownGeo = new THREE.IcosahedronGeometry(1, 1);
      const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.9 });
      const emergMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.78, transparent: true, opacity: 0.75 });
      const midMat = new THREE.MeshStandardMaterial({ color: 0x10b981, roughness: 0.82, transparent: true, opacity: 0.68 });
      twinData.crowns.forEach((c) => {
        const p = toWorld(c.utm_e, c.utm_n, sampleZ(c.utm_e, c.utm_n));
        const h = c.emergent ? 11 : 7;
        const r = c.emergent ? 4.2 : 2.7;
        const trunk = new THREE.Mesh(trunkGeo, trunkMat);
        trunk.scale.set(1, h * 0.65, 1);
        trunk.position.set(p.x, p.y + h * 0.32, p.z);
        const crown = new THREE.Mesh(crownGeo, c.emergent ? emergMat : midMat);
        crown.scale.set(r, r * 0.72, r);
        crown.position.set(p.x, p.y + h * 0.75, p.z);
        scene.add(trunk, crown);
      });
    }

    // Orchid Specimen Markers (clickable!)
    const clickableOrchids: THREE.Mesh[] = [];
    const orchidGeo = new THREE.OctahedronGeometry(3.2, 0);
    const trailPts: THREE.Vector3[] = [];

    specimens.forEach((sp) => {
      const { e, n } = latLonToUtm(sp.lat, sp.lon);
      const p = toWorld(e, n, sampleZ(e, n));
      const meta = PHENOLOGY_META[sp.phenology];
      const col = new THREE.Color(meta.color);
      const isSelected = sp.id === selectedSpecimenId;
      const orb = new THREE.Mesh(
        orchidGeo,
        new THREE.MeshStandardMaterial({
          color: col,
          emissive: col,
          emissiveIntensity: isSelected ? 1.4 : sp.phenology === "en_flor" ? 0.9 : 0.45,
          roughness: 0.15,
        })
      );
      orb.position.set(p.x, p.y + 11, p.z);
      if (isSelected) orb.scale.setScalar(1.45);
      orb.userData = { specimen: sp };
      scene.add(orb);
      clickableOrchids.push(orb);

      // Beam to host tree
      const beam = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(p.x, p.y + 0.5, p.z),
          new THREE.Vector3(p.x, p.y + 10.5, p.z),
        ]),
        new THREE.LineBasicMaterial({ color: col, transparent: true, opacity: 0.65 })
      );
      scene.add(beam);
      if (sp.phenology === "en_flor") {
        trailPts.push(new THREE.Vector3(p.x, p.y + 3, p.z));
      }
    });

    if (showTrail && trailPts.length >= 2) {
      const curve = new THREE.CatmullRomCurve3(trailPts);
      scene.add(
        new THREE.Mesh(
          new THREE.TubeGeometry(curve, 48, 0.7, 8, false),
          new THREE.MeshStandardMaterial({ color: 0xe879f9, emissive: 0xa21caf, emissiveIntensity: 0.65 })
        )
      );
    }

    // Click picking
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const onClick = (ev: MouseEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(clickableOrchids, false);
      if (hits.length > 0 && hits[0].object.userData.specimen) {
        onSelectSpecimen(hits[0].object.userData.specimen);
      }
    };
    renderer.domElement.addEventListener("click", onClick);

    const onResize = () => {
      if (!container) return;
      renderer.setSize(container.clientWidth, container.clientHeight);
      camera.aspect = container.clientWidth / container.clientHeight;
      camera.updateProjectionMatrix();
    };
    window.addEventListener("resize", onResize);

    let angle = 0;
    renderer.setAnimationLoop(() => {
      angle += 0.02;
      clickableOrchids.forEach((m) => {
        m.rotation.y = angle;
      });
      controls.update();
      renderer.render(scene, camera);
    });

    return () => {
      renderer.setAnimationLoop(null);
      window.removeEventListener("resize", onResize);
      renderer.domElement.removeEventListener("click", onClick);
      renderer.dispose();
    };
  }, [twinData, specimens, selectedSpecimenId, showTrees, showTrail, exag, onSelectSpecimen]);

  const enterWebXR = async () => {
    if (!navigator.xr || !rendererRef.current || !xrSupported) return;
    const mode = xrSupported === "ar" ? "immersive-ar" : "immersive-vr";
    try {
      const session = await navigator.xr.requestSession(mode, {
        optionalFeatures: ["local-floor", "bounded-floor", "hand-tracking"],
      });
      rendererRef.current.xr.setSession(session);
    } catch (err) {
      console.error("WebXR error:", err);
    }
  };

  return (
    <div className="relative h-full w-full overflow-hidden rounded-2xl border border-emerald-900/70 bg-[#06100c]">
      <div ref={mountRef} className="h-full w-full" />

      <div className="absolute left-3 top-3 flex flex-wrap items-center gap-2 rounded-xl border border-emerald-800/70 bg-[#07150f]/90 px-3 py-2 text-xs backdrop-blur">
        <label className="flex cursor-pointer items-center gap-1.5">
          <input type="checkbox" checked={showTrees} onChange={(e) => setShowTrees(e.target.checked)} className="accent-emerald-500" />
          <span>69 Forófitos</span>
        </label>
        <label className="flex cursor-pointer items-center gap-1.5">
          <input type="checkbox" checked={showTrail} onChange={(e) => setShowTrail(e.target.checked)} className="accent-fuchsia-500" />
          <span>Ruta en Flor</span>
        </label>
        <div className="flex items-center gap-1.5 border-l border-emerald-900 pl-2">
          <span className="text-slate-400">Relieve {exag.toFixed(1)}x</span>
          <input
            type="range"
            min={1.0}
            max={2.4}
            step={0.1}
            value={exag}
            onChange={(e) => setExag(parseFloat(e.target.value))}
            className="w-20 accent-emerald-400"
          />
        </div>
      </div>

      <div className="absolute right-3 top-3 flex items-center gap-2">
        <button
          onClick={enterWebXR}
          disabled={!xrSupported}
          className="rounded-xl border border-fuchsia-500/50 bg-fuchsia-500/20 px-3 py-1.5 text-xs font-semibold text-fuchsia-200 backdrop-blur transition hover:bg-fuchsia-500/30 disabled:cursor-not-allowed disabled:opacity-55"
          title="Compatible con Meta Quest 3 (WebXR) y navegadores móviles AR"
        >
          {xrSupported ? `Entrar en WebXR (${xrSupported.toUpperCase()})` : "WebXR listo (Meta Quest 3 / AR)"}
        </button>
      </div>

      <div className="pointer-events-none absolute bottom-3 left-3 rounded-xl border border-emerald-900/70 bg-[#07150f]/85 px-3 py-2 text-[11px] text-slate-300 backdrop-blur">
        Haz clic en cualquier <span className="font-semibold text-fuchsia-300">cristal de orquídea 3D</span> para inspeccionar su fenología y gemelo digital.
      </div>
    </div>
  );
}
