import * as THREE from "three";

export function getMiyakoHour(date: Date = new Date()): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Tokyo",
    hour: "numeric",
    minute: "numeric",
    hour12: false,
  }).formatToParts(date);
  const hour = Number(parts.find((p) => p.type === "hour")?.value ?? 0) % 24;
  const minute = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
  return hour + minute / 60;
}

export interface SkyStop {
  offset: number;
  color: string;
}

export interface LightingPreset {
  hour: number;
  sky: SkyStop[];
  fogColor: string;
  fogDensity: number;
  ambientColor: string;
  ambientIntensity: number;
  sunColor: string;
  sunIntensity: number;
  sunPosition: [number, number, number];
  hemiSkyColor: string;
  hemiGroundColor: string;
  hemiIntensity: number;
  fillColor: string;
  fillIntensity: number;
  sunGlowOpacity: number;
  haloOpacity: number;
  moonOpacity: number;
  starOpacity: number;
  toneMappingExposure: number;
  waterSunColor: string;
}

// Keyframes across a 24h cycle (JST / Miyako local time).
const KEYFRAMES: LightingPreset[] = [
  {
    hour: 0,
    sky: [
      { offset: 0, color: "#02040c" },
      { offset: 0.3, color: "#050a1c" },
      { offset: 0.5, color: "#0a1430" },
      { offset: 0.65, color: "#0d1a3a" },
      { offset: 0.8, color: "#10203f" },
      { offset: 0.9, color: "#141f38" },
      { offset: 1, color: "#0a0e20" },
    ],
    fogColor: "#050a1c",
    fogDensity: 0.0016,
    ambientColor: "#8fa5d8",
    ambientIntensity: 0.18,
    sunColor: "#aebfe6",
    sunIntensity: 0.25,
    sunPosition: [-40, 60, -30],
    hemiSkyColor: "#1c2a4a",
    hemiGroundColor: "#05060f",
    hemiIntensity: 0.35,
    fillColor: "#33447a",
    fillIntensity: 0.2,
    sunGlowOpacity: 0,
    haloOpacity: 0,
    moonOpacity: 0.9,
    starOpacity: 1,
    toneMappingExposure: 0.75,
    waterSunColor: "#8fa5d8",
  },
  {
    hour: 4,
    sky: [
      { offset: 0, color: "#02040c" },
      { offset: 0.3, color: "#050a1c" },
      { offset: 0.5, color: "#0a1430" },
      { offset: 0.65, color: "#0d1a3a" },
      { offset: 0.8, color: "#10203f" },
      { offset: 0.9, color: "#141f38" },
      { offset: 1, color: "#0a0e20" },
    ],
    fogColor: "#050a1c",
    fogDensity: 0.0016,
    ambientColor: "#8fa5d8",
    ambientIntensity: 0.18,
    sunColor: "#aebfe6",
    sunIntensity: 0.25,
    sunPosition: [-40, 60, -30],
    hemiSkyColor: "#1c2a4a",
    hemiGroundColor: "#05060f",
    hemiIntensity: 0.35,
    fillColor: "#33447a",
    fillIntensity: 0.2,
    sunGlowOpacity: 0,
    haloOpacity: 0,
    moonOpacity: 0.9,
    starOpacity: 1,
    toneMappingExposure: 0.75,
    waterSunColor: "#8fa5d8",
  },
  {
    hour: 5.5,
    sky: [
      { offset: 0, color: "#0b1230" },
      { offset: 0.3, color: "#152352" },
      { offset: 0.5, color: "#2c3d72" },
      { offset: 0.65, color: "#6a5a8a" },
      { offset: 0.8, color: "#b06a6a" },
      { offset: 0.9, color: "#c97a55" },
      { offset: 1, color: "#5a3350" },
    ],
    fogColor: "#7a5a6a",
    fogDensity: 0.0014,
    ambientColor: "#ffd9c0",
    ambientIntensity: 0.35,
    sunColor: "#ff9d6a",
    sunIntensity: 1.0,
    sunPosition: [60, 10, -40],
    hemiSkyColor: "#7a6a9a",
    hemiGroundColor: "#2a2438",
    hemiIntensity: 0.5,
    fillColor: "#5a6aa0",
    fillIntensity: 0.35,
    sunGlowOpacity: 0.6,
    haloOpacity: 0.12,
    moonOpacity: 0.15,
    starOpacity: 0.15,
    toneMappingExposure: 0.95,
    waterSunColor: "#ff9d6a",
  },
  {
    hour: 7,
    sky: [
      { offset: 0, color: "#1a3a6e" },
      { offset: 0.3, color: "#2f5a92" },
      { offset: 0.5, color: "#6f9ec2" },
      { offset: 0.65, color: "#bcd4dc" },
      { offset: 0.8, color: "#ffd9a0" },
      { offset: 0.9, color: "#ffb870" },
      { offset: 1, color: "#e08850" },
    ],
    fogColor: "#cfe0e8",
    fogDensity: 0.0011,
    ambientColor: "#fff2df",
    ambientIntensity: 0.6,
    sunColor: "#ffd9a0",
    sunIntensity: 1.9,
    sunPosition: [90, 25, -30],
    hemiSkyColor: "#bcd4ec",
    hemiGroundColor: "#5a6a4a",
    hemiIntensity: 0.7,
    fillColor: "#8899cc",
    fillIntensity: 0.45,
    sunGlowOpacity: 0.75,
    haloOpacity: 0.15,
    moonOpacity: 0,
    starOpacity: 0,
    toneMappingExposure: 1.15,
    waterSunColor: "#ffd9a0",
  },
  {
    hour: 12,
    sky: [
      { offset: 0, color: "#1466c9" },
      { offset: 0.3, color: "#2a86e0" },
      { offset: 0.5, color: "#5aa8ec" },
      { offset: 0.65, color: "#8fc7f2" },
      { offset: 0.8, color: "#bfe0f6" },
      { offset: 0.9, color: "#dcf0fa" },
      { offset: 1, color: "#eef9ff" },
    ],
    fogColor: "#bfe0f6",
    fogDensity: 0.0008,
    ambientColor: "#ffffff",
    ambientIntensity: 0.85,
    sunColor: "#fff6e0",
    sunIntensity: 2.6,
    sunPosition: [20, 130, -20],
    hemiSkyColor: "#bfe0f6",
    hemiGroundColor: "#6a8a5a",
    hemiIntensity: 0.9,
    fillColor: "#aaccee",
    fillIntensity: 0.5,
    sunGlowOpacity: 0.5,
    haloOpacity: 0.08,
    moonOpacity: 0,
    starOpacity: 0,
    toneMappingExposure: 1.3,
    waterSunColor: "#fff6e0",
  },
  {
    hour: 16,
    sky: [
      { offset: 0, color: "#1466c9" },
      { offset: 0.3, color: "#2a86e0" },
      { offset: 0.5, color: "#5aa8ec" },
      { offset: 0.65, color: "#8fc7f2" },
      { offset: 0.8, color: "#bfe0f6" },
      { offset: 0.9, color: "#dcf0fa" },
      { offset: 1, color: "#eef9ff" },
    ],
    fogColor: "#bfe0f6",
    fogDensity: 0.0008,
    ambientColor: "#ffffff",
    ambientIntensity: 0.85,
    sunColor: "#fff6e0",
    sunIntensity: 2.6,
    sunPosition: [-20, 100, -20],
    hemiSkyColor: "#bfe0f6",
    hemiGroundColor: "#6a8a5a",
    hemiIntensity: 0.9,
    fillColor: "#aaccee",
    fillIntensity: 0.5,
    sunGlowOpacity: 0.5,
    haloOpacity: 0.08,
    moonOpacity: 0,
    starOpacity: 0,
    toneMappingExposure: 1.3,
    waterSunColor: "#fff6e0",
  },
  {
    hour: 18.5,
    sky: [
      { offset: 0, color: "#0b1a3e" },
      { offset: 0.3, color: "#1a3a6e" },
      { offset: 0.5, color: "#4a6fa0" },
      { offset: 0.65, color: "#e8a860" },
      { offset: 0.8, color: "#e07040" },
      { offset: 0.9, color: "#c04050" },
      { offset: 1, color: "#882255" },
    ],
    fogColor: "#d08050",
    fogDensity: 0.0012,
    ambientColor: "#ffeedd",
    ambientIntensity: 0.7,
    sunColor: "#ffbb66",
    sunIntensity: 2.5,
    sunPosition: [-60, 35, -40],
    hemiSkyColor: "#ffeedd",
    hemiGroundColor: "#446688",
    hemiIntensity: 0.8,
    fillColor: "#8899cc",
    fillIntensity: 0.6,
    sunGlowOpacity: 0.8,
    haloOpacity: 0.15,
    moonOpacity: 0,
    starOpacity: 0,
    toneMappingExposure: 1.3,
    waterSunColor: "#ffbb66",
  },
  {
    hour: 19.5,
    sky: [
      { offset: 0, color: "#050a1e" },
      { offset: 0.3, color: "#0d1a3a" },
      { offset: 0.5, color: "#2a2f5a" },
      { offset: 0.65, color: "#5a3d5a" },
      { offset: 0.8, color: "#7a3a4a" },
      { offset: 0.9, color: "#5a2a40" },
      { offset: 1, color: "#2a1530" },
    ],
    fogColor: "#3a2438",
    fogDensity: 0.0015,
    ambientColor: "#c9a8c0",
    ambientIntensity: 0.35,
    sunColor: "#cc7a66",
    sunIntensity: 0.7,
    sunPosition: [-90, 8, -40],
    hemiSkyColor: "#4a3a5a",
    hemiGroundColor: "#0f0f1a",
    hemiIntensity: 0.5,
    fillColor: "#4a5a9a",
    fillIntensity: 0.4,
    sunGlowOpacity: 0.25,
    haloOpacity: 0.05,
    moonOpacity: 0.4,
    starOpacity: 0.5,
    toneMappingExposure: 1.0,
    waterSunColor: "#cc7a66",
  },
  {
    hour: 21,
    sky: [
      { offset: 0, color: "#02040c" },
      { offset: 0.3, color: "#050a1c" },
      { offset: 0.5, color: "#0a1430" },
      { offset: 0.65, color: "#0d1a3a" },
      { offset: 0.8, color: "#10203f" },
      { offset: 0.9, color: "#141f38" },
      { offset: 1, color: "#0a0e20" },
    ],
    fogColor: "#050a1c",
    fogDensity: 0.0016,
    ambientColor: "#8fa5d8",
    ambientIntensity: 0.18,
    sunColor: "#aebfe6",
    sunIntensity: 0.25,
    sunPosition: [-40, 60, -30],
    hemiSkyColor: "#1c2a4a",
    hemiGroundColor: "#05060f",
    hemiIntensity: 0.35,
    fillColor: "#33447a",
    fillIntensity: 0.2,
    sunGlowOpacity: 0,
    haloOpacity: 0,
    moonOpacity: 0.9,
    starOpacity: 1,
    toneMappingExposure: 0.75,
    waterSunColor: "#8fa5d8",
  },
  {
    hour: 24,
    sky: [
      { offset: 0, color: "#02040c" },
      { offset: 0.3, color: "#050a1c" },
      { offset: 0.5, color: "#0a1430" },
      { offset: 0.65, color: "#0d1a3a" },
      { offset: 0.8, color: "#10203f" },
      { offset: 0.9, color: "#141f38" },
      { offset: 1, color: "#0a0e20" },
    ],
    fogColor: "#050a1c",
    fogDensity: 0.0016,
    ambientColor: "#8fa5d8",
    ambientIntensity: 0.18,
    sunColor: "#aebfe6",
    sunIntensity: 0.25,
    sunPosition: [-40, 60, -30],
    hemiSkyColor: "#1c2a4a",
    hemiGroundColor: "#05060f",
    hemiIntensity: 0.35,
    fillColor: "#33447a",
    fillIntensity: 0.2,
    sunGlowOpacity: 0,
    haloOpacity: 0,
    moonOpacity: 0.9,
    starOpacity: 1,
    toneMappingExposure: 0.75,
    waterSunColor: "#8fa5d8",
  },
];

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t;
}

function lerpColor(a: string, b: string, t: number) {
  return new THREE.Color(a).lerp(new THREE.Color(b), t).getStyle();
}

export function getLightingForHour(hour: number): LightingPreset {
  const h = ((hour % 24) + 24) % 24;
  let prev = KEYFRAMES[0];
  let next = KEYFRAMES[KEYFRAMES.length - 1];
  for (let i = 0; i < KEYFRAMES.length - 1; i++) {
    if (h >= KEYFRAMES[i].hour && h <= KEYFRAMES[i + 1].hour) {
      prev = KEYFRAMES[i];
      next = KEYFRAMES[i + 1];
      break;
    }
  }
  const span = next.hour - prev.hour || 1;
  const t = (h - prev.hour) / span;

  return {
    hour: h,
    sky: prev.sky.map((stop, i) => ({
      offset: stop.offset,
      color: lerpColor(stop.color, next.sky[i].color, t),
    })),
    fogColor: lerpColor(prev.fogColor, next.fogColor, t),
    fogDensity: lerp(prev.fogDensity, next.fogDensity, t),
    ambientColor: lerpColor(prev.ambientColor, next.ambientColor, t),
    ambientIntensity: lerp(prev.ambientIntensity, next.ambientIntensity, t),
    sunColor: lerpColor(prev.sunColor, next.sunColor, t),
    sunIntensity: lerp(prev.sunIntensity, next.sunIntensity, t),
    sunPosition: [
      lerp(prev.sunPosition[0], next.sunPosition[0], t),
      lerp(prev.sunPosition[1], next.sunPosition[1], t),
      lerp(prev.sunPosition[2], next.sunPosition[2], t),
    ],
    hemiSkyColor: lerpColor(prev.hemiSkyColor, next.hemiSkyColor, t),
    hemiGroundColor: lerpColor(prev.hemiGroundColor, next.hemiGroundColor, t),
    hemiIntensity: lerp(prev.hemiIntensity, next.hemiIntensity, t),
    fillColor: lerpColor(prev.fillColor, next.fillColor, t),
    fillIntensity: lerp(prev.fillIntensity, next.fillIntensity, t),
    sunGlowOpacity: lerp(prev.sunGlowOpacity, next.sunGlowOpacity, t),
    haloOpacity: lerp(prev.haloOpacity, next.haloOpacity, t),
    moonOpacity: lerp(prev.moonOpacity, next.moonOpacity, t),
    starOpacity: lerp(prev.starOpacity, next.starOpacity, t),
    toneMappingExposure: lerp(prev.toneMappingExposure, next.toneMappingExposure, t),
    waterSunColor: lerpColor(prev.waterSunColor, next.waterSunColor, t),
  };
}
