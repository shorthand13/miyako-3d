"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { Water } from "three/examples/jsm/objects/Water.js";
import WeatherWidget from "./WeatherWidget";
import { getLightingForHour, getMiyakoHour } from "@/lib/timeOfDay";
import {
  MIYAKO_COAST,
  IRABU_COAST,
  SHIMOJI_COAST,
  KURIMA_COAST,
  IKEMA_COAST,
  TARAMA_COAST,
  MINNA_COAST,
  OGAMI_COAST,
} from "@/data/coastlines";

interface Landmark {
  name: string;
  nameEn: string;
  lat: number;
  lng: number;
  description: string;
}

const LANDMARKS: Landmark[] = [
  { name: "砂山ビーチ", nameEn: "Sunayama Beach", lat: 24.8392753, lng: 125.2779979, description: "自然のアーチ岩が美しい人気ビーチ" },
  { name: "伊良部大橋", nameEn: "Irabu Bridge", lat: 24.7992586, lng: 125.2342931, description: "全長3,540m、無料で渡れる日本最長の橋" },
  { name: "来間大橋", nameEn: "Kurima Bridge", lat: 24.7255522, lng: 125.2635396, description: "来間島と宮古島を結ぶ全長1,690mの橋" },
  { name: "東平安名崎", nameEn: "Higashi-Hennazaki", lat: 24.7204841, lng: 125.4698174, description: "宮古島最東端の岬、灯台からの絶景" },
  { name: "パイナガマビーチ", nameEn: "Painagama Beach", lat: 24.8061752, lng: 125.2711976, description: "平良市街から徒歩圏内の市民ビーチ" },
  { name: "宮古島市役所", nameEn: "Miyako City Hall", lat: 24.7875528, lng: 125.2885417, description: "宮古島の行政の中心" },
  { name: "下地島空港", nameEn: "Shimojishima Airport", lat: 24.8254194, lng: 125.1444762, description: "17ENDの絶景で有名な空港" },
  { name: "与那覇前浜ビーチ", nameEn: "Yonaha Maehama Beach", lat: 24.7455329, lng: 125.2581422, description: "東洋一美しいと称される白砂ビーチ" },
  { name: "池間大橋", nameEn: "Ikema Bridge", lat: 24.93, lng: 125.244, description: "池間島と宮古島を結ぶ全長1,425mの橋" },
];

const CENTER_LNG = 125.10;
const CENTER_LAT = 24.79;
const SCALE = 400;

function geoToXZ(lng: number, lat: number): [number, number] {
  const x = (lng - CENTER_LNG) * SCALE;
  const z = -(lat - CENTER_LAT) * SCALE;
  return [x, z];
}

// Camera view presets, switchable from the UI
const [HIRARA_X, HIRARA_Z] = geoToXZ(125.281, 24.797); // main town, used for the street-level view
const CAMERA_VIEWS: { id: string; label: string; position: THREE.Vector3; target: THREE.Vector3 }[] = [
  { id: "overview", label: "俯瞰", position: new THREE.Vector3(0, 180, 60), target: new THREE.Vector3(0, 0, 0) },
  // Kept slightly off perfectly vertical (not (0, y, 0)) — OrbitControls' spherical
  // coordinates become numerically unstable right at the pole, causing a visible snap.
  { id: "topdown", label: "真上から", position: new THREE.Vector3(0, 320, 45), target: new THREE.Vector3(0, 0, 0) },
  { id: "street", label: "街並み", position: new THREE.Vector3(HIRARA_X + 14, 8, HIRARA_Z + 14), target: new THREE.Vector3(HIRARA_X, 2, HIRARA_Z) },
];

// Simple noise function for terrain
function noise2D(x: number, z: number, seed = 0): number {
  const n = Math.sin(x * 12.9898 + z * 78.233 + seed) * 43758.5453;
  return n - Math.floor(n);
}

function fbmNoise(x: number, z: number, octaves = 4): number {
  let value = 0;
  let amplitude = 1;
  let frequency = 1;
  let maxValue = 0;
  for (let i = 0; i < octaves; i++) {
    value += noise2D(x * frequency, z * frequency, i * 100) * amplitude;
    maxValue += amplitude;
    amplitude *= 0.5;
    frequency *= 2;
  }
  return value / maxValue;
}

// Miyako is very flat — only subtle elevation
const ELEVATION_POINTS = [
  { lat: 24.722, lng: 125.371, h: 0.6 },  // 東平安名崎 slight cliff
  { lat: 24.814, lng: 125.278, h: 0.4 },  // 砂山ビーチ area
  { lat: 24.80, lng: 125.31, h: 0.3 },    // Central (very slight)
  { lat: 24.825, lng: 125.19, h: 0.3 },   // Irabu
];

function getElevation(worldX: number, worldZ: number): number {
  let elevation = 0;
  for (const ep of ELEVATION_POINTS) {
    const [ex, ez] = geoToXZ(ep.lng, ep.lat);
    const dist = Math.sqrt((worldX - ex) ** 2 + (worldZ - ez) ** 2);
    const influence = Math.max(0, 1 - dist / 25);
    elevation += influence * influence * ep.h;
  }
  const noiseVal = fbmNoise(worldX * 0.12, worldZ * 0.12);
  elevation += noiseVal * 0.15;
  return elevation;
}

function createIslandMesh(
  coastline: [number, number][],
  height: number,
  simple = false
): THREE.Group {
  const group = new THREE.Group();

  // Decimate coastline on mobile (keep every Nth point)
  let coast = coastline;
  if (simple && coastline.length > 30) {
    const step = Math.ceil(coastline.length / 30);
    coast = coastline.filter((_, i) => i % step === 0);
  }

  // Create shape from coastline
  const shape = new THREE.Shape();
  coast.forEach(([lng, lat], i) => {
    const [x, z] = geoToXZ(lng, lat);
    if (i === 0) shape.moveTo(x, -z);
    else shape.lineTo(x, -z);
  });
  shape.closePath();

  if (simple) {
    // Mobile: flat extruded shape, single color, no beach/reef
    const geometry = new THREE.ExtrudeGeometry(shape, {
      depth: height,
      bevelEnabled: false,
    });
    geometry.rotateX(-Math.PI / 2);
    geometry.translate(0, height, 0);

    const material = new THREE.MeshStandardMaterial({
      color: 0x8baa5a,
      roughness: 0.85,
      metalness: 0,
    });
    const mesh = new THREE.Mesh(geometry, material);
    group.add(mesh);
    return group;
  }

  // Extruded island body
  const extrudeSettings = {
    depth: height,
    bevelEnabled: true,
    bevelThickness: 0.3,
    bevelSize: 0.4,
    bevelSegments: 3,
  };
  const geometry = new THREE.ExtrudeGeometry(shape, extrudeSettings);
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(0, height, 0);

  // Apply terrain elevation to vertices
  const positions = geometry.attributes.position;
  const centerLng = coastline.reduce((s, p) => s + p[0], 0) / coastline.length;
  const centerLat = coastline.reduce((s, p) => s + p[1], 0) / coastline.length;
  const [cx, cz] = geoToXZ(centerLng, centerLat);

  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i);
    const y = positions.getY(i);
    const z = positions.getZ(i);

    // Only elevate top vertices (above base)
    if (y >= height * 0.5) {
      const elev = getElevation(x, z);
      // Fade elevation near edges based on distance from center
      const distFromCenter = Math.sqrt((x - cx) ** 2 + (z - cz) ** 2);
      const maxDist = coastline.reduce((max, [lng, lat]) => {
        const [px, pz] = geoToXZ(lng, lat);
        return Math.max(max, Math.sqrt((px - cx) ** 2 + (pz - cz) ** 2));
      }, 0);
      const edgeFade = Math.max(0, 1 - (distFromCenter / maxDist) * 0.3);
      positions.setY(i, y + elev * edgeFade);
    }
  }
  positions.needsUpdate = true;
  geometry.computeVertexNormals();

  // Vertex colors — mostly tan/orange (sugar cane) with green patches
  const colors = new Float32Array(positions.count * 3);
  const sugarCaneTan = new THREE.Color(0xc8a060);
  const sugarCaneOrange = new THREE.Color(0xb8884a);
  const fieldGreen = new THREE.Color(0x6b8c4a);
  const darkGreen = new THREE.Color(0x3a6b3a);
  const cliffBrown = new THREE.Color(0x9b8565);
  const coastGreen = new THREE.Color(0x4a7a4a);

  for (let i = 0; i < positions.count; i++) {
    const y = positions.getY(i);
    const x = positions.getX(i);
    const z = positions.getZ(i);

    let vertColor: THREE.Color;
    if (y < height * 0.3) {
      // Cliff sides
      vertColor = cliffBrown.clone();
    } else {
      // Top surface — mostly farmland (tan/orange)
      const n1 = fbmNoise(x * 0.2, z * 0.2);
      const n2 = fbmNoise(x * 0.5 + 100, z * 0.5 + 100);

      // Distance from nearest coast point for green fringe
      let minDistToCoast = Infinity;
      for (const [cLng, cLat] of coastline) {
        const [cx, cz] = geoToXZ(cLng, cLat);
        const d = Math.sqrt((x - cx) ** 2 + (z - cz) ** 2);
        if (d < minDistToCoast) minDistToCoast = d;
      }

      if (minDistToCoast < 1.5) {
        // Narrow coastal green fringe (fixed width, works for all island sizes)
        const t = minDistToCoast / 1.5;
        vertColor = coastGreen.clone().lerp(fieldGreen, t);
      } else if (n2 > 0.65) {
        // Scattered dark green patches (trees/vegetation)
        vertColor = darkGreen.clone().lerp(fieldGreen, n1 * 0.5);
      } else {
        // Main farmland — tan/orange patchwork
        vertColor = sugarCaneTan.clone().lerp(sugarCaneOrange, n1);
        // Subtle grid-like variation for field boundaries
        const gridX = Math.sin(x * 1.5) * 0.5 + 0.5;
        const gridZ = Math.sin(z * 1.5) * 0.5 + 0.5;
        if (gridX > 0.9 || gridZ > 0.9) {
          vertColor.lerp(fieldGreen, 0.3);
        }
      }
    }

    colors[i * 3] = vertColor.r;
    colors[i * 3 + 1] = vertColor.g;
    colors[i * 3 + 2] = vertColor.b;
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));

  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.85,
    metalness: 0,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);

  // Beach/reef edge (slightly larger, lower, sandy color)
  const beachShape = new THREE.Shape();
  coastline.forEach(([lng, lat], i) => {
    const [x, z] = geoToXZ(lng, lat);
    // Offset outward slightly
    const cx = coastline.reduce((s, p) => s + p[0], 0) / coastline.length;
    const cz = coastline.reduce((s, p) => s + p[1], 0) / coastline.length;
    const [ocx, ocz] = geoToXZ(cx, cz);
    const dx = x - ocx;
    const dz = z - ocz;
    const len = Math.sqrt(dx * dx + dz * dz);
    const expand = 0.8;
    const bx = x + (dx / len) * expand;
    const bz = z + (dz / len) * expand;
    if (i === 0) beachShape.moveTo(bx, -bz);
    else beachShape.lineTo(bx, -bz);
  });
  beachShape.closePath();

  const beachGeo = new THREE.ExtrudeGeometry(beachShape, {
    depth: 0.15,
    bevelEnabled: false,
  });
  beachGeo.rotateX(-Math.PI / 2);
  beachGeo.translate(0, -0.05, 0);

  const beachMat = new THREE.MeshStandardMaterial({
    color: 0xf0e4c8,
    roughness: 1,
    metalness: 0,
  });
  const beachMesh = new THREE.Mesh(beachGeo, beachMat);
  beachMesh.receiveShadow = true;
  group.add(beachMesh);

  // Reef ring (even larger, turquoise, transparent)
  const reefShape = new THREE.Shape();
  coastline.forEach(([lng, lat], i) => {
    const [x, z] = geoToXZ(lng, lat);
    const cx = coastline.reduce((s, p) => s + p[0], 0) / coastline.length;
    const cz = coastline.reduce((s, p) => s + p[1], 0) / coastline.length;
    const [ocx, ocz] = geoToXZ(cx, cz);
    const dx = x - ocx;
    const dz = z - ocz;
    const len = Math.sqrt(dx * dx + dz * dz);
    const expand = 3.5;
    const rx = x + (dx / len) * expand;
    const rz = z + (dz / len) * expand;
    if (i === 0) reefShape.moveTo(rx, -rz);
    else reefShape.lineTo(rx, -rz);
  });
  reefShape.closePath();

  const reefGeo = new THREE.ExtrudeGeometry(reefShape, {
    depth: 0.05,
    bevelEnabled: false,
  });
  reefGeo.rotateX(-Math.PI / 2);
  reefGeo.translate(0, -0.3, 0);

  const reefMat = new THREE.MeshStandardMaterial({
    color: 0x30d4b8,
    transparent: true,
    opacity: 0.55,
    roughness: 0.2,
    metalness: 0.15,
    emissive: 0x20aa88,
    emissiveIntensity: 0.1,
  });
  const reefMesh = new THREE.Mesh(reefGeo, reefMat);
  group.add(reefMesh);

  return group;
}

export default function MiyakoViewer() {
  const containerRef = useRef<HTMLDivElement>(null);
  const [selectedLandmark, setSelectedLandmark] = useState<Landmark | null>(null);
  const [isFlying, setIsFlying] = useState(false);
  const [activeView, setActiveView] = useState("overview");
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const pinMeshesRef = useRef<THREE.Mesh[]>([]);
  const selectedLandmarkRef = useRef<Landmark | null>(null);
  const cloudinessUpdateRef = useRef<(code: number | null) => void>(() => {});

  useEffect(() => {
    if (!containerRef.current) return;

    // Defensive: in dev, React Strict Mode double-invokes this effect (mount → cleanup → mount).
    // If a previous canvas is somehow still attached, remove it so we never render two scenes at once.
    while (containerRef.current.firstChild) {
      containerRef.current.removeChild(containerRef.current.firstChild);
    }

    const scene = new THREE.Scene();

    // Time-of-day lighting preset (recomputed periodically to track real time)
    let lighting = getLightingForHour(getMiyakoHour());

    function paintSky(ctx: CanvasRenderingContext2D, preset: ReturnType<typeof getLightingForHour>) {
      const grad = ctx.createLinearGradient(0, 0, 0, 512);
      preset.sky.forEach((stop) => grad.addColorStop(stop.offset, stop.color));
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 1, 512);
    }

    const skyCanvas = document.createElement("canvas");
    skyCanvas.width = 1;
    skyCanvas.height = 512;
    const skyCtx = skyCanvas.getContext("2d")!;
    paintSky(skyCtx, lighting);
    const skyTexture = new THREE.CanvasTexture(skyCanvas);
    skyTexture.magFilter = THREE.LinearFilter;
    scene.background = skyTexture;

    scene.fog = new THREE.FogExp2(new THREE.Color(lighting.fogColor).getHex(), lighting.fogDensity);

    const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 1500);
    camera.position.set(0, 180, 60);
    camera.lookAt(0, 0, 0);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = lighting.toneMappingExposure;
    containerRef.current.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.05;
    controls.maxPolarAngle = Math.PI / 2.2;
    controls.minDistance = 10;
    controls.maxDistance = 500;
    controlsRef.current = controls;

    // Time-of-day lighting
    const ambientLight = new THREE.AmbientLight(new THREE.Color(lighting.ambientColor).getHex(), lighting.ambientIntensity);
    scene.add(ambientLight);

    // Sun / moon (low angle, warm during day, cool + dim at night)
    const sunLight = new THREE.DirectionalLight(new THREE.Color(lighting.sunColor).getHex(), lighting.sunIntensity);
    sunLight.position.set(...lighting.sunPosition);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.width = 2048;
    sunLight.shadow.mapSize.height = 2048;
    sunLight.shadow.camera.near = 0.5;
    sunLight.shadow.camera.far = 400;
    sunLight.shadow.camera.left = -200;
    sunLight.shadow.camera.right = 200;
    sunLight.shadow.camera.top = 200;
    sunLight.shadow.camera.bottom = -200;
    scene.add(sunLight);

    // Hemisphere light (sky / ground)
    const hemiLight = new THREE.HemisphereLight(
      new THREE.Color(lighting.hemiSkyColor).getHex(),
      new THREE.Color(lighting.hemiGroundColor).getHex(),
      lighting.hemiIntensity
    );
    scene.add(hemiLight);

    // Fill light from opposite side
    const fillLight = new THREE.DirectionalLight(new THREE.Color(lighting.fillColor).getHex(), lighting.fillIntensity);
    fillLight.position.set(40, 40, 50);
    scene.add(fillLight);

    // Sun glow (visible sun disc on horizon, fades out at night)
    const sunGlowGeo = new THREE.SphereGeometry(8, 32, 32);
    const sunGlowMat = new THREE.MeshBasicMaterial({
      color: 0xffcc66,
      transparent: true,
      opacity: lighting.sunGlowOpacity,
    });
    const sunGlow = new THREE.Mesh(sunGlowGeo, sunGlowMat);
    sunGlow.position.set(-180, 15, -120);
    scene.add(sunGlow);

    // Sun halo
    const haloGeo = new THREE.SphereGeometry(20, 32, 32);
    const haloMat = new THREE.MeshBasicMaterial({
      color: 0xff9944,
      transparent: true,
      opacity: lighting.haloOpacity,
    });
    const halo = new THREE.Mesh(haloGeo, haloMat);
    halo.position.copy(sunGlow.position);
    scene.add(halo);

    // Moon (fades in at night, opposite side of sky from the sun)
    const moonGeo = new THREE.SphereGeometry(6, 32, 32);
    const moonMat = new THREE.MeshBasicMaterial({
      color: 0xeaeef5,
      transparent: true,
      opacity: lighting.moonOpacity,
    });
    const moon = new THREE.Mesh(moonGeo, moonMat);
    moon.position.set(160, 90, 100);
    scene.add(moon);

    // Stars (fade in at night)
    const starCount = 800;
    const starPositions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const radius = 550 + Math.random() * 300;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(Math.random() * 0.85); // keep stars above horizon
      starPositions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
      starPositions[i * 3 + 1] = radius * Math.cos(phi);
      starPositions[i * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute("position", new THREE.BufferAttribute(starPositions, 3));
    const starMat = new THREE.PointsMaterial({
      color: 0xffffff,
      size: 1.4,
      transparent: true,
      opacity: lighting.starOpacity,
      depthWrite: false,
    });
    const stars = new THREE.Points(starGeo, starMat);
    scene.add(stars);

    // Clouds — a larger pool is pre-built, but only a fraction is shown at once;
    // the visible fraction reacts to the current weather (more clouds when cloudy).
    const cloudGroup = new THREE.Group();
    const CLOUD_POOL_SIZE = 60;
    const DEFAULT_CLOUD_FRACTION = 0.4; // ~used until weather data arrives
    for (let i = 0; i < CLOUD_POOL_SIZE; i++) {
      const cloudGeo = new THREE.SphereGeometry(
        3 + Math.random() * 6,
        8,
        6
      );
      cloudGeo.scale(1, 0.3, 0.6);
      const cloudMat = new THREE.MeshStandardMaterial({
        color: 0xffddbb,
        emissive: 0xff8844,
        emissiveIntensity: 0.1 + Math.random() * 0.15,
        transparent: true,
        opacity: 0.4 + Math.random() * 0.3,
        roughness: 1,
      });
      const cloud = new THREE.Mesh(cloudGeo, cloudMat);
      cloud.position.set(
        (Math.random() - 0.5) * 600,
        35 + Math.random() * 30,
        (Math.random() - 0.5) * 600
      );
      cloud.rotation.y = Math.random() * Math.PI;
      cloud.visible = i < CLOUD_POOL_SIZE * DEFAULT_CLOUD_FRACTION;
      cloudGroup.add(cloud);
    }
    scene.add(cloudGroup);

    // WMO weather code -> how much of the sky should be clouded (0 = clear, 1 = fully overcast)
    const cloudFractionForWeatherCode = (code: number | null) => {
      if (code === null) return DEFAULT_CLOUD_FRACTION;
      if (code === 0) return 0.15; // clear
      if (code === 1) return 0.3; // mainly clear
      if (code === 2) return 0.55; // partly cloudy
      if (code === 3) return 0.85; // overcast
      if (code === 45 || code === 48) return 0.9; // fog
      if (code >= 51 && code <= 67) return 0.85; // drizzle / rain
      if (code >= 71 && code <= 77) return 0.85; // snow
      if (code >= 80 && code <= 82) return 0.9; // showers
      if (code >= 95) return 1; // thunderstorm
      return DEFAULT_CLOUD_FRACTION;
    };
    const applyCloudiness = (code: number | null) => {
      const fraction = cloudFractionForWeatherCode(code);
      const visibleCount = Math.round(CLOUD_POOL_SIZE * fraction);
      cloudGroup.children.forEach((cloud, i) => {
        cloud.visible = i < visibleCount;
      });
    };
    cloudinessUpdateRef.current = applyCloudiness;

    // Ocean
    const oceanGeo = new THREE.PlaneGeometry(800, 800);
    let water: Water | null = null;

    const waterNormalsCanvas = document.createElement("canvas");
    const wnSize = 512;
    waterNormalsCanvas.width = wnSize;
    waterNormalsCanvas.height = wnSize;
    const wnCtx = waterNormalsCanvas.getContext("2d")!;
    const wnData = wnCtx.createImageData(wnSize, wnSize);
    for (let i = 0; i < wnSize; i++) {
      for (let j = 0; j < wnSize; j++) {
        const idx = (i * wnSize + j) * 4;
        const u = j / wnSize * Math.PI * 2;
        const v = i / wnSize * Math.PI * 2;
        const dx = Math.sin(u * 3) * 0.04 + Math.sin(u * 7 + v * 5) * 0.02 + Math.sin(u * 13 + v * 11) * 0.01;
        const dy = Math.sin(v * 3) * 0.04 + Math.sin(v * 7 + u * 5) * 0.02 + Math.cos(u * 11 + v * 13) * 0.01;
        wnData.data[idx] = (dx + 0.5) * 255;
        wnData.data[idx + 1] = (dy + 0.5) * 255;
        wnData.data[idx + 2] = 255;
        wnData.data[idx + 3] = 255;
      }
    }
    wnCtx.putImageData(wnData, 0, 0);
    const waterNormals = new THREE.CanvasTexture(waterNormalsCanvas);
    waterNormals.wrapS = waterNormals.wrapT = THREE.RepeatWrapping;

    water = new Water(oceanGeo, {
      textureWidth: 512,
      textureHeight: 512,
      waterNormals,
      sunDirection: new THREE.Vector3(-0.5, 0.3, -0.4).normalize(),
      sunColor: new THREE.Color(lighting.waterSunColor).getHex(),
      waterColor: 0x0a3050,
      distortionScale: 1.5,
      fog: false,
      alpha: 0.9,
    });
    water.rotation.x = -Math.PI / 2;
    water.position.y = -0.5;
    scene.add(water);

    // Islands with real coastlines
    const miyako = createIslandMesh(MIYAKO_COAST, 1.5);
    scene.add(miyako);

    // Irabu + Shimoji (rendered as one island group)
    const irabu = createIslandMesh(IRABU_COAST, 1.2);
    scene.add(irabu);
    const shimoji = createIslandMesh(SHIMOJI_COAST, 1.0);
    scene.add(shimoji);

    const kurima = createIslandMesh(KURIMA_COAST, 0.8);
    scene.add(kurima);

    const ikema = createIslandMesh(IKEMA_COAST, 0.8);
    scene.add(ikema);

    const tarama = createIslandMesh(TARAMA_COAST, 1.0);
    scene.add(tarama);

    const minna = createIslandMesh(MINNA_COAST, 0.6);
    scene.add(minna);

    const ogami = createIslandMesh(OGAMI_COAST, 0.8);
    scene.add(ogami);

    // City lights — clusters of small warm glowing points over populated areas,
    // invisible by day and fading in at night (driven by lighting.starOpacity).
    const glowCanvas = document.createElement("canvas");
    glowCanvas.width = 64;
    glowCanvas.height = 64;
    const glowCtx = glowCanvas.getContext("2d")!;
    const glowGrad = glowCtx.createRadialGradient(32, 32, 0, 32, 32, 32);
    glowGrad.addColorStop(0, "rgba(255,255,255,1)");
    glowGrad.addColorStop(0.4, "rgba(255,255,255,0.6)");
    glowGrad.addColorStop(1, "rgba(255,255,255,0)");
    glowCtx.fillStyle = glowGrad;
    glowCtx.fillRect(0, 0, 64, 64);
    const glowTexture = new THREE.CanvasTexture(glowCanvas);

    const CITY_LIGHT_CLUSTERS: { lat: number; lng: number; radiusX: number; radiusZ: number; count: number; colors: string[] }[] = [
      // Hirara — the main town, between the city hall and Painagama Beach
      { lat: 24.797, lng: 125.281, radiusX: 11, radiusZ: 9, count: 220, colors: ["#ffdd99", "#ffc373", "#ffe9c2"] },
      // Shimojishima Airport — runway/terminal lights, cooler white
      { lat: 24.8254194, lng: 125.1444762, radiusX: 3.5, radiusZ: 2, count: 30, colors: ["#dfeaff", "#ffffff"] },
      // Yonaha Maehama resort strip
      { lat: 24.7455329, lng: 125.2581422, radiusX: 4.5, radiusZ: 1.8, count: 45, colors: ["#ffdd99", "#ffe9c2"] },
    ];

    const cityLightPositions: number[] = [];
    const cityLightColors: number[] = [];
    const tmpColor = new THREE.Color();
    CITY_LIGHT_CLUSTERS.forEach((cluster) => {
      const [cx, cz] = geoToXZ(cluster.lng, cluster.lat);
      for (let i = 0; i < cluster.count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const r = Math.pow(Math.random(), 1.6);
        const x = cx + Math.cos(angle) * r * cluster.radiusX;
        const z = cz + Math.sin(angle) * r * cluster.radiusZ;
        cityLightPositions.push(x, 2.6, z);
        tmpColor.set(cluster.colors[Math.floor(Math.random() * cluster.colors.length)]);
        cityLightColors.push(tmpColor.r, tmpColor.g, tmpColor.b);
      }
    });

    const cityLightsGeo = new THREE.BufferGeometry();
    cityLightsGeo.setAttribute("position", new THREE.Float32BufferAttribute(cityLightPositions, 3));
    cityLightsGeo.setAttribute("color", new THREE.Float32BufferAttribute(cityLightColors, 3));
    const cityLightsMat = new THREE.PointsMaterial({
      size: 2.2,
      map: glowTexture,
      vertexColors: true,
      transparent: true,
      opacity: lighting.starOpacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    });
    const cityLights = new THREE.Points(cityLightsGeo, cityLightsMat);
    scene.add(cityLights);

    // Inter-island shallow reef lagoon
    const lagoonShape = new THREE.Shape();
    const lagoonPoints: [number, number][] = [
      // Tight lagoon between the islands only
      // West of Irabu (inner coast)
      [125.175, 24.810],
      [125.185, 24.800],
      [125.195, 24.790],
      // South passage between Irabu and Miyako
      [125.215, 24.780],
      [125.235, 24.775],
      [125.250, 24.772],
      // West coast of Miyako
      [125.260, 24.765],
      [125.262, 24.755],
      [125.258, 24.745],
      // Down to Kurima
      [125.255, 24.735],
      [125.245, 24.720],
      [125.240, 24.715],
      // South of Kurima
      [125.250, 24.708],
      [125.260, 24.718],
      // Back up Miyako west coast
      [125.268, 24.740],
      [125.272, 24.755],
      [125.275, 24.770],
      // Bridge area
      [125.270, 24.785],
      [125.262, 24.800],
      [125.258, 24.810],
      // North passage back to Irabu
      [125.245, 24.818],
      [125.230, 24.822],
      [125.215, 24.820],
      [125.200, 24.815],
      [125.185, 24.815],
    ];
    lagoonPoints.forEach(([lng, lat], i) => {
      const [x, z] = geoToXZ(lng, lat);
      if (i === 0) lagoonShape.moveTo(x, -z);
      else lagoonShape.lineTo(x, -z);
    });
    lagoonShape.closePath();

    const lagoonGeo = new THREE.ExtrudeGeometry(lagoonShape, {
      depth: 0.08,
      bevelEnabled: false,
    });
    lagoonGeo.rotateX(-Math.PI / 2);
    lagoonGeo.translate(0, -0.35, 0);

    const lagoonMat = new THREE.MeshStandardMaterial({
      color: 0x35c8b0,
      transparent: true,
      opacity: 0.45,
      roughness: 0.15,
      metalness: 0.1,
      emissive: 0x20aa88,
      emissiveIntensity: 0.08,
    });
    const lagoonMesh = new THREE.Mesh(lagoonGeo, lagoonMat);
    scene.add(lagoonMesh);
    // Vegetation, roads, buildings
    const isInsideIsland = (wx: number, wz: number, coast: [number, number][]): boolean => {
      // Ray casting point-in-polygon
      let inside = false;
      for (let i = 0, j = coast.length - 1; i < coast.length; j = i++) {
        const [xi, zi] = geoToXZ(coast[i][0], coast[i][1]);
        const [xj, zj] = geoToXZ(coast[j][0], coast[j][1]);
        if ((zi > wz) !== (zj > wz) && wx < ((xj - xi) * (wz - zi)) / (zj - zi) + xi) {
          inside = !inside;
        }
      }
      return inside;
    }

    // Instanced vegetation — palm trees, round trees, bushes
    const MAX_VEG = 300;
    const dummy = new THREE.Object3D();

    // Palm: tall cone (fronds) + cylinder trunk
    const palmTrunkGeo = new THREE.CylinderGeometry(0.06, 0.1, 1.5, 6);
    palmTrunkGeo.translate(0, 0.75, 0);
    const palmTrunkMat = new THREE.MeshStandardMaterial({ color: 0x9B7B3C, roughness: 0.9 });
    const palmTrunkInstances = new THREE.InstancedMesh(palmTrunkGeo, palmTrunkMat, MAX_VEG);
    palmTrunkInstances.count = 0;

    const palmFrondGeo = new THREE.SphereGeometry(0.5, 6, 4);
    palmFrondGeo.scale(1.2, 0.4, 1.2);
    palmFrondGeo.translate(0, 1.6, 0);
    const palmFrondMat = new THREE.MeshStandardMaterial({ color: 0x2d7d2d, roughness: 0.75 });
    const palmFrondInstances = new THREE.InstancedMesh(palmFrondGeo, palmFrondMat, MAX_VEG);
    palmFrondInstances.castShadow = true;
    palmFrondInstances.count = 0;

    // Round tree: sphere canopy + trunk
    const treeTrunkGeo = new THREE.CylinderGeometry(0.08, 0.12, 0.6, 6);
    treeTrunkGeo.translate(0, 0.3, 0);
    const treeTrunkMat = new THREE.MeshStandardMaterial({ color: 0x8B6914, roughness: 0.9 });
    const treeTrunkInstances = new THREE.InstancedMesh(treeTrunkGeo, treeTrunkMat, MAX_VEG);
    treeTrunkInstances.count = 0;

    const treeCanopyGeo = new THREE.SphereGeometry(0.5, 8, 6);
    treeCanopyGeo.translate(0, 0.8, 0);
    const treeCanopyMat = new THREE.MeshStandardMaterial({ color: 0x2d8c3f, roughness: 0.8 });
    const treeCanopyInstances = new THREE.InstancedMesh(treeCanopyGeo, treeCanopyMat, MAX_VEG);
    treeCanopyInstances.castShadow = true;
    treeCanopyInstances.count = 0;

    // Bush: flattened sphere
    const bushGeo = new THREE.SphereGeometry(0.35, 6, 5);
    bushGeo.scale(1, 0.6, 1);
    bushGeo.translate(0, 0.2, 0);
    const bushMat = new THREE.MeshStandardMaterial({ color: 0x3a6b3a, roughness: 0.9 });
    const bushInstances = new THREE.InstancedMesh(bushGeo, bushMat, MAX_VEG);
    bushInstances.count = 0;

    // Instance color buffers for variation
    const palmColors = new Float32Array(MAX_VEG * 3);
    const treeColors = new Float32Array(MAX_VEG * 3);
    const bushColors = new Float32Array(MAX_VEG * 3);

    let palmCount = 0, treeCount = 0, bushCount = 0;

    const addVeg = (
      wx: number, y: number, wz: number, scale: number,
      type: "palm" | "tree" | "bush"
    ) => {
      dummy.position.set(wx, y, wz);
      dummy.scale.setScalar(scale);
      dummy.rotation.y = Math.random() * Math.PI * 2;
      dummy.updateMatrix();

      if (type === "palm" && palmCount < MAX_VEG) {
        palmTrunkInstances.setMatrixAt(palmCount, dummy.matrix);
        palmFrondInstances.setMatrixAt(palmCount, dummy.matrix);
        const c = new THREE.Color(0x2d7d2d).offsetHSL(0, 0, (Math.random() - 0.5) * 0.1);
        palmColors[palmCount * 3] = c.r;
        palmColors[palmCount * 3 + 1] = c.g;
        palmColors[palmCount * 3 + 2] = c.b;
        palmCount++;
      } else if (type === "tree" && treeCount < MAX_VEG) {
        treeTrunkInstances.setMatrixAt(treeCount, dummy.matrix);
        treeCanopyInstances.setMatrixAt(treeCount, dummy.matrix);
        const c = new THREE.Color(0x2d8c3f).offsetHSL((Math.random() - 0.5) * 0.05, 0, (Math.random() - 0.5) * 0.15);
        treeColors[treeCount * 3] = c.r;
        treeColors[treeCount * 3 + 1] = c.g;
        treeColors[treeCount * 3 + 2] = c.b;
        treeCount++;
      } else if (type === "bush" && bushCount < MAX_VEG) {
        bushInstances.setMatrixAt(bushCount, dummy.matrix);
        const c = new THREE.Color(0x3a6b3a).offsetHSL(0, 0, (Math.random() - 0.5) * 0.12);
        bushColors[bushCount * 3] = c.r;
        bushColors[bushCount * 3 + 1] = c.g;
        bushColors[bushCount * 3 + 2] = c.b;
        bushCount++;
      }
    }

    const distToCoast = (wx: number, wz: number, coast: [number, number][]): number => {
      let minD = Infinity;
      for (let i = 0; i < coast.length; i += 3) { // sample every 3rd point for speed
        const [cx, cz] = geoToXZ(coast[i][0], coast[i][1]);
        const d = (wx - cx) ** 2 + (wz - cz) ** 2;
        if (d < minD) minD = d;
      }
      return Math.sqrt(minD);
    }

    // Place vegetation on Miyako
    const seed = 42;
    const miyakoVegCount = 150;
    for (let i = 0; i < miyakoVegCount; i++) {
      const rng1 = noise2D(i * 0.1, 0, seed);
      const rng2 = noise2D(0, i * 0.1, seed + 50);
      const lng = 125.24 + rng1 * 0.15;
      const lat = 24.72 + rng2 * 0.11;
      const [wx, wz] = geoToXZ(lng, lat);

      if (!isInsideIsland(wx, wz, MIYAKO_COAST)) continue;

      const elev = getElevation(wx, wz);
      const y = 1.5 + elev;
      const dCoast = distToCoast(wx, wz, MIYAKO_COAST);
      const scale = 2.0 + Math.random() * 1.5;

      if (dCoast < 2.5) {
        addVeg(wx, y, wz, scale, "palm");
      } else if (Math.random() < 0.25) {
        addVeg(wx, y, wz, scale * 0.8, "tree");
      } else if (Math.random() < 0.3) {
        addVeg(wx, y, wz, scale * 0.6, "bush");
      }
    }

    // Vegetation on Irabu
    const irabuVegCount = 40;
    for (let i = 0; i < irabuVegCount; i++) {
      const rng1 = noise2D(i * 0.1, 0, seed + 200);
      const rng2 = noise2D(0, i * 0.1, seed + 250);
      const lng = 125.17 + rng1 * 0.05;
      const lat = 24.77 + rng2 * 0.06;
      const [wx, wz] = geoToXZ(lng, lat);

      if (!isInsideIsland(wx, wz, IRABU_COAST)) continue;

      const elev = getElevation(wx, wz);
      const y = 1.2 + elev;
      const scale = 1.8 + Math.random() * 1.2;
      const r = Math.random();
      if (r < 0.35) addVeg(wx, y, wz, scale, "palm");
      else if (r < 0.65) addVeg(wx, y, wz, scale * 0.8, "tree");
      else addVeg(wx, y, wz, scale * 0.5, "bush");
    }

    // Finalize instances
    palmTrunkInstances.count = palmCount;
    palmTrunkInstances.instanceMatrix.needsUpdate = true;
    palmFrondInstances.count = palmCount;
    palmFrondInstances.instanceMatrix.needsUpdate = true;
    palmFrondInstances.instanceColor = new THREE.InstancedBufferAttribute(palmColors.slice(0, palmCount * 3), 3);

    treeTrunkInstances.count = treeCount;
    treeTrunkInstances.instanceMatrix.needsUpdate = true;
    treeCanopyInstances.count = treeCount;
    treeCanopyInstances.instanceMatrix.needsUpdate = true;
    treeCanopyInstances.instanceColor = new THREE.InstancedBufferAttribute(treeColors.slice(0, treeCount * 3), 3);

    bushInstances.count = bushCount;
    bushInstances.instanceMatrix.needsUpdate = true;
    bushInstances.instanceColor = new THREE.InstancedBufferAttribute(bushColors.slice(0, bushCount * 3), 3);

    scene.add(palmTrunkInstances);
    scene.add(palmFrondInstances);
    scene.add(treeTrunkInstances);
    scene.add(treeCanopyInstances);
    scene.add(bushInstances);

    // Bridges
    const bridgeMat = new THREE.MeshStandardMaterial({ color: 0xcccccc, metalness: 0.6, roughness: 0.2 });

    // Irabu Bridge (multi-point path from GeoJSON)
    const ibPoints = [
      [125.255737, 24.7948979], [125.2515677, 24.7948545],
      [125.2452612, 24.795365], [125.2401345, 24.7964026],
      [125.2354256, 24.7981287], [125.2254729, 24.8041341],
      [125.2216675, 24.8066319], [125.2190584, 24.8095514],
    ].map(([lng, lat]) => {
      const [x, z] = geoToXZ(lng, lat);
      return new THREE.Vector3(x, 2.2, z);
    });
    const ibCurve = new THREE.CatmullRomCurve3(ibPoints);
    const ibGeo = new THREE.TubeGeometry(ibCurve, 40, 0.25, 8, false);
    scene.add(new THREE.Mesh(ibGeo, bridgeMat));

    // Kurima Bridge (multi-point path from GeoJSON)
    const kbPoints = [
      [125.2706357, 24.7299671], [125.2644124, 24.7255625],
      [125.2576799, 24.721289],
    ].map(([lng, lat]) => {
      const [x, z] = geoToXZ(lng, lat);
      return new THREE.Vector3(x, 1.8, z);
    });
    const kbCurve = new THREE.CatmullRomCurve3(kbPoints);
    const kbGeo = new THREE.TubeGeometry(kbCurve, 20, 0.2, 8, false);
    scene.add(new THREE.Mesh(kbGeo, bridgeMat));

    // Ikema Bridge (multi-point path from GeoJSON)
    const ikPoints = [
      [125.2656474, 24.9158297], [125.2601622, 24.9202155],
      [125.2552815, 24.9242559],
    ].map(([lng, lat]) => {
      const [x, z] = geoToXZ(lng, lat);
      return new THREE.Vector3(x, 1.8, z);
    });
    const ikCurve = new THREE.CatmullRomCurve3(ikPoints);
    const ikGeo = new THREE.TubeGeometry(ikCurve, 20, 0.2, 8, false);
    scene.add(new THREE.Mesh(ikGeo, bridgeMat));

    // Roads (major routes as curves on island surface)
    const roadMat = new THREE.MeshStandardMaterial({
      color: 0x888888,
      roughness: 0.9,
      metalness: 0,
    });

    const createRoad = (points: [number, number][], width = 0.2) => {
      const curvePoints = points.map(([lng, lat]) => {
        const [x, z] = geoToXZ(lng, lat);
        const elev = getElevation(x, z);
        return new THREE.Vector3(x, 1.6 + elev, z);
      });
      const curve = new THREE.CatmullRomCurve3(curvePoints);
      const geo = new THREE.TubeGeometry(curve, points.length * 8, width, 4, false);
      const mesh = new THREE.Mesh(geo, roadMat);
      scene.add(mesh);
    }

    // Route 390 (main road through Hirara, north-south)
    createRoad([
      [125.285, 24.815],
      [125.290, 24.805],
      [125.295, 24.795],
      [125.300, 24.785],
      [125.303, 24.775],
      [125.305, 24.765],
      [125.300, 24.755],
      [125.290, 24.745],
    ]);

    // Coastal road (north coast)
    createRoad([
      [125.260, 24.810],
      [125.275, 24.815],
      [125.290, 24.813],
      [125.310, 24.808],
      [125.330, 24.800],
      [125.350, 24.795],
    ]);

    // Road to Higashi-Hennazaki
    createRoad([
      [125.305, 24.765],
      [125.320, 24.755],
      [125.335, 24.745],
      [125.350, 24.735],
      [125.360, 24.725],
      [125.370, 24.722],
    ]);

    // Road to Yonaha Maehama / Kurima bridge
    createRoad([
      [125.300, 24.775],
      [125.290, 24.770],
      [125.280, 24.760],
      [125.275, 24.750],
      [125.270, 24.748],
    ]);

    // Road across to Irabu bridge
    createRoad([
      [125.290, 24.795],
      [125.280, 24.790],
      [125.270, 24.787],
      [125.260, 24.785],
    ]);

    // Shimoji-Irabu road
    createRoad([
      [125.215, 24.800],
      [125.200, 24.810],
      [125.185, 24.815],
      [125.170, 24.818],
      [125.155, 24.820],
    ]);

    // City area — Hirara (平良市街)
    const cityGroup = new THREE.Group();
    const hiraraBuildings = [
      { lng: 125.295, lat: 24.793, w: 1.2, h: 1.0, d: 1.0 },
      { lng: 125.298, lat: 24.795, w: 0.8, h: 1.5, d: 0.8 },
      { lng: 125.300, lat: 24.792, w: 1.0, h: 0.8, d: 1.2 },
      { lng: 125.293, lat: 24.796, w: 0.6, h: 1.2, d: 0.6 },
      { lng: 125.301, lat: 24.796, w: 0.9, h: 0.7, d: 0.9 },
      { lng: 125.297, lat: 24.790, w: 1.1, h: 1.3, d: 0.7 },
      { lng: 125.303, lat: 24.794, w: 0.7, h: 0.9, d: 1.0 },
      { lng: 125.291, lat: 24.792, w: 0.8, h: 0.6, d: 0.8 },
      { lng: 125.296, lat: 24.798, w: 1.0, h: 1.1, d: 0.6 },
      { lng: 125.304, lat: 24.790, w: 0.7, h: 0.8, d: 0.7 },
      { lng: 125.299, lat: 24.788, w: 0.9, h: 1.0, d: 0.9 },
      { lng: 125.294, lat: 24.800, w: 0.6, h: 0.7, d: 0.5 },
      { lng: 125.302, lat: 24.798, w: 0.8, h: 1.4, d: 0.8 },
      { lng: 125.290, lat: 24.798, w: 1.0, h: 0.5, d: 1.0 },
      { lng: 125.306, lat: 24.793, w: 0.6, h: 0.6, d: 0.6 },
    ];

    const buildingColors = [0xd4c8b8, 0xc8beb0, 0xbbb3a5, 0xe0d8cc, 0xccc4b6];
    hiraraBuildings.forEach((b) => {
      const [bx, bz] = geoToXZ(b.lng, b.lat);
      const elev = getElevation(bx, bz);
      const geo = new THREE.BoxGeometry(b.w, b.h, b.d);
      const color = buildingColors[Math.floor(Math.random() * buildingColors.length)];
      const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.7, metalness: 0.1 });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(bx, 1.5 + elev + b.h / 2, bz);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      cityGroup.add(mesh);
    });
    scene.add(cityGroup);

    // Landmark pins
    const pinMeshes: THREE.Mesh[] = [];
    const raycaster = new THREE.Raycaster();
    const mouse = new THREE.Vector2();

    LANDMARKS.forEach((landmark) => {
      const [x, z] = geoToXZ(landmark.lng, landmark.lat);

      // Pole
      const poleGeo = new THREE.CylinderGeometry(0.08, 0.08, 4, 8);
      const poleMat = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.3 });
      const pole = new THREE.Mesh(poleGeo, poleMat);
      pole.position.set(x, 3.5, z);
      scene.add(pole);

      // Pin head
      const pinGeo = new THREE.SphereGeometry(0.6, 16, 16);
      const pinMat = new THREE.MeshStandardMaterial({
        color: 0xff4444,
        emissive: 0xff2222,
        emissiveIntensity: 0.3,
      });
      const pin = new THREE.Mesh(pinGeo, pinMat);
      pin.position.set(x, 6, z);
      pin.userData = { landmark };
      pin.castShadow = true;
      scene.add(pin);
      pinMeshes.push(pin);
    });
    pinMeshesRef.current = pinMeshes;

    // Click handler
    const onClick = (event: MouseEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(mouse, camera);
      const intersects = raycaster.intersectObjects(pinMeshes);
      if (intersects.length > 0) {
        const lm = intersects[0].object.userData.landmark;
        setSelectedLandmark(lm);
        selectedLandmarkRef.current = lm;
      } else {
        setSelectedLandmark(null);
        selectedLandmarkRef.current = null;
      }
    };
    renderer.domElement.addEventListener("click", onClick);

    // Hover
    const onMouseMove = (event: MouseEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(mouse, camera);
      const intersects = raycaster.intersectObjects(pinMeshes);
      renderer.domElement.style.cursor = intersects.length > 0 ? "pointer" : "grab";
      pinMeshes.forEach((pin) => {
        const mat = pin.material as THREE.MeshStandardMaterial;
        const hovered = intersects.length > 0 && intersects[0].object === pin;
        pin.scale.setScalar(hovered ? 1.4 : 1);
        mat.emissiveIntensity = hovered ? 0.8 : 0.3;
      });
    };
    renderer.domElement.addEventListener("mousemove", onMouseMove);

    // Animation
    const clock = new THREE.Clock();
    const animate = () => {
      requestAnimationFrame(animate);
      const t = clock.getElapsedTime();

      // Animate water shader
      if (water) water.material.uniforms["time"].value = t * 0.5;

      // Animate pins — heartbeat pulse on selected
      pinMeshes.forEach((pin, i) => {
        pin.position.y = 6 + Math.sin(t * 2 + i) * 0.2;
        const isSelected = selectedLandmarkRef.current?.name === pin.userData.landmark?.name;
        if (isSelected) {
          // Heartbeat: two quick pulses then pause
          const beat = t * 5 % (Math.PI * 2);
          const pulse = Math.pow(Math.abs(Math.sin(beat)), 8) + Math.pow(Math.abs(Math.sin(beat + 0.8)), 8);
          const s = 1.0 + pulse * 0.6;
          pin.scale.setScalar(s);
          (pin.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.3 + pulse * 0.5;
        } else {
          pin.scale.setScalar(1);
          (pin.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.3;
        }
      });

      // Drift clouds slowly
      cloudGroup.children.forEach((cloud, i) => {
        cloud.position.x += 0.005 + i * 0.001;
        if (cloud.position.x > 200) cloud.position.x = -200;
      });

      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    const onResize = () => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    };
    window.addEventListener("resize", onResize);

    // Re-apply lighting to match real time-of-day every minute
    const applyLighting = (preset: ReturnType<typeof getLightingForHour>) => {
      lighting = preset;
      paintSky(skyCtx, preset);
      skyTexture.needsUpdate = true;

      scene.fog = new THREE.FogExp2(new THREE.Color(preset.fogColor).getHex(), preset.fogDensity);

      ambientLight.color.set(preset.ambientColor);
      ambientLight.intensity = preset.ambientIntensity;

      sunLight.color.set(preset.sunColor);
      sunLight.intensity = preset.sunIntensity;
      sunLight.position.set(...preset.sunPosition);

      hemiLight.color.set(preset.hemiSkyColor);
      hemiLight.groundColor.set(preset.hemiGroundColor);
      hemiLight.intensity = preset.hemiIntensity;

      fillLight.color.set(preset.fillColor);
      fillLight.intensity = preset.fillIntensity;

      sunGlowMat.opacity = preset.sunGlowOpacity;
      haloMat.opacity = preset.haloOpacity;
      moonMat.opacity = preset.moonOpacity;
      starMat.opacity = preset.starOpacity;
      cityLightsMat.opacity = preset.starOpacity;

      renderer.toneMappingExposure = preset.toneMappingExposure;

      if (water) {
        (water.material.uniforms["sunColor"].value as THREE.Color).set(preset.waterSunColor);
      }
    };
    const timeOfDayInterval = setInterval(() => {
      applyLighting(getLightingForHour(getMiyakoHour()));
    }, 60 * 1000);

    return () => {
      window.removeEventListener("resize", onResize);
      renderer.domElement.removeEventListener("click", onClick);
      renderer.domElement.removeEventListener("mousemove", onMouseMove);
      clearInterval(timeOfDayInterval);
      containerRef.current?.removeChild(renderer.domElement);
      renderer.dispose();
    };
  }, []);

  function flyToPosition(cameraTarget: THREE.Vector3, lookAtTarget: THREE.Vector3, duration = 1500) {
    if (!cameraRef.current || !controlsRef.current || isFlying) return;
    setIsFlying(true);

    const startPos = cameraRef.current.position.clone();
    const startTarget = controlsRef.current.target.clone();
    const startTime = Date.now();

    const animateFly = () => {
      const elapsed = Date.now() - startTime;
      const t = Math.min(elapsed / duration, 1);
      const ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      cameraRef.current!.position.lerpVectors(startPos, cameraTarget, ease);
      controlsRef.current!.target.lerpVectors(startTarget, lookAtTarget, ease);
      controlsRef.current!.update();
      if (t < 1) requestAnimationFrame(animateFly);
      else setIsFlying(false);
    };
    animateFly();
  }

  function flyTo(landmark: Landmark) {
    const [tx, tz] = geoToXZ(landmark.lng, landmark.lat);
    flyToPosition(new THREE.Vector3(tx + 8, 15, tz + 8), new THREE.Vector3(tx, 0, tz));
  }

  function setCameraView(viewId: string) {
    const view = CAMERA_VIEWS.find((v) => v.id === viewId);
    if (!view) return;
    setActiveView(viewId);
    flyToPosition(view.position.clone(), view.target.clone(), 1800);
  }

  return (
    <div className="relative w-screen h-screen overflow-hidden">
      <div ref={containerRef} className="absolute inset-0" />

      <div className="absolute top-4 left-4 z-10 flex flex-col gap-2 items-start">
        <div>
          <h1 className="text-2xl font-bold text-white drop-shadow-lg">宮古島 3D Map</h1>
          <p className="text-sm text-white/70">Miyako Island, Okinawa</p>
        </div>
        <WeatherWidget onWeatherChange={(code) => cloudinessUpdateRef.current(code)} />
      </div>

      <div className="absolute top-4 right-4 z-10 bg-black/50 backdrop-blur-md rounded-xl p-3 max-h-[80vh] overflow-y-auto w-56">
        <p className="text-xs text-white/60 mb-2 font-medium">ランドマーク</p>
        {LANDMARKS.map((lm) => (
          <button
            key={lm.name}
            onClick={() => { setSelectedLandmark(lm); selectedLandmarkRef.current = lm; flyTo(lm); }}
            className={`w-full text-left px-3 py-2 rounded-lg text-sm transition-colors mb-1 ${
              selectedLandmark?.name === lm.name ? "bg-teal-600 text-white" : "text-white/80 hover:bg-white/10"
            }`}
          >
            {lm.name}
          </button>
        ))}
      </div>

      {selectedLandmark && (
        <div className="absolute bottom-6 left-1/2 -translate-x-1/2 z-10 bg-black/60 backdrop-blur-md rounded-xl px-6 py-4 max-w-md">
          <div className="flex items-center justify-between mb-1">
            <h2 className="text-lg font-bold text-white">{selectedLandmark.name}</h2>
            <button onClick={() => { setSelectedLandmark(null); selectedLandmarkRef.current = null; }} className="text-white/50 hover:text-white text-sm ml-4">x</button>
          </div>
          <p className="text-xs text-teal-400 mb-2">{selectedLandmark.nameEn}</p>
          <p className="text-sm text-white/80">{selectedLandmark.description}</p>
          <button
            onClick={() => flyTo(selectedLandmark)}
            className="mt-3 px-4 py-1.5 bg-teal-600 text-white rounded-lg text-sm hover:bg-teal-700 transition-colors"
          >
            ここに飛ぶ
          </button>
        </div>
      )}

      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-10 flex gap-1 bg-black/40 backdrop-blur-md rounded-full p-1">
        {CAMERA_VIEWS.map((view) => (
          <button
            key={view.id}
            onClick={() => setCameraView(view.id)}
            disabled={isFlying}
            className={`px-4 py-1.5 rounded-full text-xs font-medium transition-colors disabled:opacity-50 ${
              activeView === view.id ? "bg-teal-600 text-white" : "text-white/70 hover:bg-white/10"
            }`}
          >
            {view.label}
          </button>
        ))}
      </div>

      <div className="absolute bottom-4 right-4 z-10 text-white/40 text-xs">
        ドラッグ: 回転 / スクロール: ズーム / ピンをクリック: 詳細
      </div>
    </div>
  );
}
