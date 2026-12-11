/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { CLOUD_BOUNDS, MUNICIPALITIES } from '../data/municipalities.ts';
import type { DbzCategory, RadarColorStop } from '../types/weather.ts';

export type { DbzCategory, RadarColorStop };

// Escala continua oficial de Reflectividad Radar SIATA (Antioquia)
export const RADAR_COLOR_STOPS: RadarColorStop[] = [
  { dbz: 0,    r: 100, g: 116, b: 139, a: 0 },
  { dbz: 8,    r: 2,   g: 132, b: 199, a: 0 },
  { dbz: 10,   r: 2,   g: 132, b: 199, a: 0.68 },
  { dbz: 13,   r: 6,   g: 160, b: 215, a: 0.78 },
  { dbz: 15,   r: 6,   g: 182, b: 212, a: 0.84 },
  { dbz: 16.5, r: 16,  g: 185, b: 129, a: 0.88 },
  { dbz: 20,   r: 34,  g: 197, b: 94,  a: 0.90 },
  { dbz: 25,   r: 132, g: 204, b: 22,  a: 0.90 },
  { dbz: 30,   r: 234, g: 179, b: 8,   a: 0.92 },
  { dbz: 36,   r: 249, g: 115, b: 22,  a: 0.93 },
  { dbz: 42,   r: 234, g: 88,  b: 12,  a: 0.94 },
  { dbz: 48,   r: 220, g: 38,  b: 38,  a: 0.95 },
  { dbz: 54,   r: 185, g: 28,  b: 28,  a: 0.96 },
  { dbz: 60,   r: 147, g: 51,  b: 234, a: 0.97 },
  { dbz: 68,   r: 217, g: 70,  b: 239, a: 0.98 },
  { dbz: 80,   r: 244, g: 114, b: 182, a: 1.0 }
];

// Relación Z-R continua (flotante) para renderizado suave sin escalones
function mmhToDbzFloat(mmh: number): number {
  if (!mmh || mmh <= 0.04) return 0;
  const z = 200 * Math.pow(mmh, 1.6);
  let dbz = 10 * Math.log10(z);
  if (mmh >= 15) {
    dbz += Math.min(15, (mmh - 15) * 0.6);
  }
  return Math.max(0, Math.min(80, dbz));
}

// Relación Z-R entera para etiquetas, popups y categorías
export function mmhToDbz(mmh: number): number {
  if (!mmh || mmh < 0.15) return 0;
  return Math.min(80, Math.round(mmhToDbzFloat(mmh)));
}

export function getInterpolatedRadarRgba(dbz: number): { r: number; g: number; b: number; a: number } {
  if (dbz <= RADAR_COLOR_STOPS[0].dbz) {
    const s = RADAR_COLOR_STOPS[0];
    return { r: s.r, g: s.g, b: s.b, a: s.a };
  }
  const last = RADAR_COLOR_STOPS[RADAR_COLOR_STOPS.length - 1];
  if (dbz >= last.dbz) {
    return { r: last.r, g: last.g, b: last.b, a: last.a };
  }
  for (let i = 0; i < RADAR_COLOR_STOPS.length - 1; i++) {
    const s0 = RADAR_COLOR_STOPS[i];
    const s1 = RADAR_COLOR_STOPS[i + 1];
    if (dbz >= s0.dbz && dbz <= s1.dbz) {
      const t = (dbz - s0.dbz) / (s1.dbz - s0.dbz);
      return {
        r: Math.round(s0.r + t * (s1.r - s0.r)),
        g: Math.round(s0.g + t * (s1.g - s0.g)),
        b: Math.round(s0.b + t * (s1.b - s0.b)),
        a: s0.a + t * (s1.a - s0.a)
      };
    }
  }
  return { r: last.r, g: last.g, b: last.b, a: last.a };
}

export function getInterpolatedRadarRgb(dbz: number): { r: number; g: number; b: number } {
  const { r, g, b } = getInterpolatedRadarRgba(dbz);
  return { r, g, b };
}

export function getDbzHexColor(dbz: number): string {
  const rgb = getInterpolatedRadarRgb(dbz);
  const toHex = (c: number) => c.toString(16).padStart(2, '0');
  return `#${toHex(rgb.r)}${toHex(rgb.g)}${toHex(rgb.b)}`;
}

export function getDbzRgba(dbz: number, alpha = 0.9): string {
  const rgb = getInterpolatedRadarRgb(dbz);
  return `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${alpha})`;
}

export function getDbzCategory(dbz: number): DbzCategory {
  const color = getDbzHexColor(dbz);
  if (dbz >= 52) return { label: 'Granizo probable', shortLabel: 'Granizo', color, tier: 'hail' };
  if (dbz >= 38) return { label: 'Intensidades altas', shortLabel: 'Altas', color, tier: 'heavy' };
  if (dbz >= 26) return { label: 'Intensidades moderadas', shortLabel: 'Moderadas', color, tier: 'moderate' };
  if (dbz >= 16) return { label: 'Intensidades ligeras', shortLabel: 'Ligeras', color, tier: 'light' };
  if (dbz >= 10) return { label: 'Intensidades bajas', shortLabel: 'Bajas', color, tier: 'low' };
  return { label: 'Seco / Sin ecos', shortLabel: 'Seco', color: '#94a3b8', tier: 'dry' };
}

/**
 * Ruido 2D suave y 100% determinístico (multi-octava) para romper simetrías circulares
 * y producir bordes orgánicos de frentes meteorológicos sin parpadeo al hacer zoom o pan.
 */
function deterministicFbm(x: number, y: number, seed: number): number {
  const s1 = seed * 0.41;
  const s2 = seed * 0.27;

  // Octava 1: ondas amplias de mesoescala (bandas de lluvia)
  const o1 =
    Math.sin(x * 16.5 + y * 9.2 + s1) * Math.cos(y * 15.8 - x * 8.4 - s2);
  // Octava 2: estructura de celdas convectivas medias
  const o2 =
    Math.sin(x * 34.2 - y * 24.6 + s2 * 1.4 + 1.3) *
    Math.cos(y * 31.7 + x * 21.3 - s1 * 1.2 + 0.7);
  // Octava 3: bordes y filamentos finos
  const o3 =
    Math.sin(x * 68.0 + y * 53.4 - s1 * 1.8 + 2.4) *
    Math.cos(y * 62.5 - x * 47.1 + s2 * 1.6 + 1.9);

  return o1 * 0.56 + o2 * 0.30 + o3 * 0.14;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Genera una textura de radar meteorológico continuo y orgánico interpolando
 * exclusivamente a partir de los 18 municipios (IDW con decaimiento gaussiano amplio,
 * deformación orgánica determinística y suavizado en canvas).
 */
export function generateCloudRadarTexture(frameIndex = 0): string {
  const outSize = 640;
  const outCanvas = document.createElement('canvas');
  outCanvas.width = outSize;
  outCanvas.height = outSize;
  const outCtx = outCanvas.getContext('2d');
  if (!outCtx) return '';

  const stationCount = MUNICIPALITIES.length;
  const sLat = new Float64Array(stationCount);
  const sLng = new Float64Array(stationCount);
  const sRain = new Float64Array(stationCount);
  const sInv2Sigma2 = new Float64Array(stationCount);

  let maxRain = 0;
  for (let i = 0; i < stationCount; i++) {
    const m = MUNICIPALITIES[i];
    const rain = m.hourlyTimeline?.[frameIndex]
      ? m.hourlyTimeline[frameIndex].rain
      : m.rain;
    const safeRain = typeof rain === 'number' && !Number.isNaN(rain) ? Math.max(0, rain) : 0;
    sLat[i] = m.lat;
    sLng[i] = m.lng;
    sRain[i] = safeRain;
    // Radio de soporte gaussiano amplio que se expande suavemente en frentes intensos
    const sigma = 0.088 + 0.036 * Math.min(1, safeRain / 16);
    sInv2Sigma2[i] = 1 / (2 * sigma * sigma);
    if (safeRain > maxRain) maxRain = safeRain;
  }

  if (maxRain < 0.15) {
    return outCanvas.toDataURL('image/png');
  }

  // Resolución interna del campo interpolado (210x210 para conservar nitidez en bounds ampliados)
  const gridSize = 210;
  const fieldCanvas = document.createElement('canvas');
  fieldCanvas.width = gridSize;
  fieldCanvas.height = gridSize;
  const fieldCtx = fieldCanvas.getContext('2d');
  if (!fieldCtx) return '';

  const imgData = fieldCtx.createImageData(gridSize, gridSize);
  const pixels = imgData.data;

  const minLat = CLOUD_BOUNDS[0][0];
  const maxLat = CLOUD_BOUNDS[1][0];
  const minLng = CLOUD_BOUNDS[0][1];
  const maxLng = CLOUD_BOUNDS[1][1];
  const latSpan = maxLat - minLat;
  const lngSpan = maxLng - minLng;

  // Semilla determinística estable por hora (evita parpadeo al hacer zoom/pan)
  const timeSeed = frameIndex * 0.75 + 1.1;

  // Parámetros del interpolador híbrido (Shepard-IDW + envolvente gaussiana)
  const idwEps = 0.00055;
  const idwSigma2 = 2 * 0.135 * 0.135;

  for (let py = 0; py < gridSize; py++) {
    const ny = py / (gridSize - 1);
    const lat = maxLat - ny * latSpan;
    // Caída amplia hacia los bordes del recuadro para garantizar transparencia total sin líneas rectas
    const edgeY = smoothstep(0.02, 0.18, ny) * smoothstep(0.02, 0.18, 1 - ny);

    for (let px = 0; px < gridSize; px++) {
      const nx = px / (gridSize - 1);
      const lng = minLng + nx * lngSpan;
      const edgeX = smoothstep(0.02, 0.18, nx) * smoothstep(0.02, 0.18, 1 - nx);
      const borderFade = edgeX * edgeY;

      if (borderFade <= 0.001) continue;

      // Deformación de dominio suave (anisotropía leve SO->NE típica de vientos locales)
      const warpA = deterministicFbm(lat, lng, timeSeed);
      const warpB = deterministicFbm(lat + 1.73, lng - 2.19, timeSeed + 3.1);
      const wLat = lat + warpA * 0.022 + warpB * 0.008;
      const wLng = lng + warpB * 0.024 - warpA * 0.008;

      let weightedRainSum = 0;
      let weightTotal = 0;
      let activeEnvelopeSum = 0;

      for (let i = 0; i < stationCount; i++) {
        const dLat = wLat - sLat[i];
        const dLng = wLng - sLng[i];
        // Leve estiramiento diagonal para formar bandas continuas y no círculos puros
        const rotU = dLat * 0.86 + dLng * 0.51;
        const rotV = (-dLat * 0.51 + dLng * 0.86) * 1.16;
        const d2 = rotU * rotU + rotV * rotV;

        // Peso IDW suavizado con ventana gaussiana amplia: preserva picos exactos en cada municipio
        // y conecta suavemente municipios vecinos en un frente continuo
        const w = Math.exp(-d2 / idwSigma2) / (d2 + idwEps);
        weightTotal += w;
        const r = sRain[i];
        if (r > 0) {
          weightedRainSum += w * r;
          if (r >= 0.15) {
            activeEnvelopeSum += Math.exp(-d2 * sInv2Sigma2[i]);
          }
        }
      }

      if (activeEnvelopeSum <= 0.03 || weightTotal <= 0) continue;

      // Envolvente continua de soporte (fusiona suavemente masas adyacentes y decae hacia zonas secas)
      const supportMask = smoothstep(0.05, 0.82, 1 - Math.exp(-activeEnvelopeSum * 1.45));
      if (supportMask <= 0.01) continue;

      // Modulación orgánica fina para textura real de ecos de radar
      const texNoise = deterministicFbm(lat * 1.45, lng * 1.45, timeSeed + 5.7);
      const organicGain = 0.86 + texNoise * 0.24;

      const interpolatedRain = (weightedRainSum / weightTotal) * supportMask * borderFade * organicGain;
      if (interpolatedRain < 0.09) continue;

      const dbz = mmhToDbzFloat(interpolatedRain);
      if (dbz < 8.5) continue;

      const rgba = getInterpolatedRadarRgba(dbz);
      const feather = smoothstep(8.5, 12.2, dbz);
      const finalAlpha = Math.round(rgba.a * feather * 242);

      if (finalAlpha <= 2) continue;

      const idx = (py * gridSize + px) * 4;
      pixels[idx] = rgba.r;
      pixels[idx + 1] = rgba.g;
      pixels[idx + 2] = rgba.b;
      pixels[idx + 3] = finalAlpha;
    }
  }

  fieldCtx.putImageData(imgData, 0, 0);

  // Reescalado de alta calidad + difuminado sutil para transiciones de color fluidas tipo SIATA
  outCtx.clearRect(0, 0, outSize, outSize);
  outCtx.imageSmoothingEnabled = true;
  outCtx.imageSmoothingQuality = 'high';
  outCtx.filter = 'blur(4px)';
  outCtx.drawImage(fieldCanvas, 0, 0, outSize, outSize);
  outCtx.filter = 'none';

  return outCanvas.toDataURL('image/png');
}

export function getHourIndex(hourlyTimes: string[] | null, currentIsoTime?: string): number {
  if (!hourlyTimes || !Array.isArray(hourlyTimes) || hourlyTimes.length === 0) return 0;
  if (!currentIsoTime) return 0;
  const targetHourIso = currentIsoTime.slice(0, 13) + ':00';
  const exactIdx = hourlyTimes.indexOf(targetHourIso);
  if (exactIdx !== -1) return exactIdx;

  const targetTimeMs = new Date(currentIsoTime).getTime();
  let bestIdx = 0;
  let minDiff = Infinity;
  for (let i = 0; i < hourlyTimes.length; i++) {
    const diff = Math.abs(new Date(hourlyTimes[i]).getTime() - targetTimeMs);
    if (diff < minDiff) {
      minDiff = diff;
      bestIdx = i;
    }
  }
  return bestIdx;
}
