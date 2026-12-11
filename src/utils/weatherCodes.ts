/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface WmoWeatherInfo {
  label: string;
  color: string;
  iconSvg: string;
}

export interface UvRiskInfo {
  label: string;
  color: string;
}

const CARDINAL_DIRECTIONS = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'] as const;

/**
 * Convierte grados meteorológicos (0°–360°) a punto cardinal en español.
 */
export function degreesToCardinal(deg: number | null | undefined): string {
  if (deg === null || deg === undefined || Number.isNaN(deg)) return '--';
  const normalized = ((deg % 360) + 360) % 360;
  const idx = Math.round(normalized / 45) % 8;
  return CARDINAL_DIRECTIONS[idx];
}

/**
 * Clasifica el índice UV según escala OMS con colores sutiles acordes al tema oscuro.
 */
export function getUvRiskInfo(uv: number | null | undefined): UvRiskInfo {
  if (uv === null || uv === undefined || Number.isNaN(uv)) {
    return { label: '--', color: '#94a3b8' };
  }
  if (uv >= 11) return { label: 'Extremo', color: '#e879f9' };
  if (uv >= 8) return { label: 'Muy alto', color: '#f87171' };
  if (uv >= 6) return { label: 'Alto', color: '#fb923c' };
  if (uv >= 3) return { label: 'Moderado', color: '#facc15' };
  return { label: 'Bajo', color: '#34d399' };
}

/**
 * Determina si una cadena de hora (ej. "20:00" o "2026-12-11T20:00") corresponde a horario nocturno en Colombia.
 */
export function isNightHour(hourOrIso?: string): boolean {
  if (!hourOrIso) {
    const h = new Date().getHours();
    return h < 6 || h >= 18;
  }
  const timePart = hourOrIso.includes('T') ? hourOrIso.split('T')[1] : hourOrIso;
  const h = parseInt(timePart.slice(0, 2), 10);
  if (Number.isNaN(h)) return false;
  return h < 6 || h >= 18;
}

function buildSvg(paths: string, color: string, size = 15): string {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
}

const SVG_SUN = `<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/>`;
const SVG_MOON = `<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>`;
const SVG_PARTLY_CLOUDY = `<path d="M12 2v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="M20 12h2"/><path d="m19.07 4.93-1.41 1.41"/><path d="M15.947 12.65a4 4 0 0 0-5.925-4.128"/><path d="M13 22H7a5 5 0 1 1 4.9-6H13a3 3 0 0 1 0 6Z"/>`;
const SVG_CLOUD_MOON = `<path d="M10.188 8.5A6 6 0 0 1 16 4a1 1 0 0 0 6 6 6 6 0 0 1-3 5.197"/><path d="M13 16a3 3 0 1 1 0 6H7a5 5 0 1 1 4.9-6Z"/>`;
const SVG_CLOUD = `<path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/>`;
const SVG_FOG = `<path d="M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242"/><path d="M16 17H7"/><path d="M17 21H9"/>`;
const SVG_DRIZZLE = `<path d="M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242"/><path d="M8 19v1"/><path d="M8 14v1"/><path d="M16 19v1"/><path d="M16 14v1"/><path d="M12 21v1"/><path d="M12 16v1"/>`;
const SVG_RAIN = `<path d="M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242"/><path d="M16 14v6"/><path d="M8 14v6"/><path d="M12 16v6"/>`;
const SVG_STORM = `<path d="M6 16.326A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 .5 8.973"/><path d="m13 12-3 5h4l-3 5"/>`;

/**
 * Mapea códigos meteorológicos WMO estándar de Open-Meteo a descripción en español e ícono SVG estilo Lucide.
 */
export function getWmoWeatherInfo(
  code: number | null | undefined,
  night = false,
  size = 15
): WmoWeatherInfo {
  const c = typeof code === 'number' ? code : 0;

  if (c === 0) {
    return night
      ? { label: 'Despejado', color: '#93c5fd', iconSvg: buildSvg(SVG_MOON, '#93c5fd', size) }
      : { label: 'Despejado', color: '#facc15', iconSvg: buildSvg(SVG_SUN, '#facc15', size) };
  }
  if (c === 1) {
    return night
      ? { label: 'Mayormente despejado', color: '#93c5fd', iconSvg: buildSvg(SVG_CLOUD_MOON, '#93c5fd', size) }
      : { label: 'Mayormente despejado', color: '#fde047', iconSvg: buildSvg(SVG_PARTLY_CLOUDY, '#fde047', size) };
  }
  if (c === 2) {
    return night
      ? { label: 'Parcialmente nublado', color: '#cbd5e1', iconSvg: buildSvg(SVG_CLOUD_MOON, '#cbd5e1', size) }
      : { label: 'Parcialmente nublado', color: '#cbd5e1', iconSvg: buildSvg(SVG_PARTLY_CLOUDY, '#cbd5e1', size) };
  }
  if (c === 3) {
    return { label: 'Nublado', color: '#94a3b8', iconSvg: buildSvg(SVG_CLOUD, '#94a3b8', size) };
  }
  if (c === 45 || c === 48) {
    return { label: 'Niebla / Neblina', color: '#94a3b8', iconSvg: buildSvg(SVG_FOG, '#94a3b8', size) };
  }
  if (c === 51 || c === 53 || c === 55 || c === 56 || c === 57) {
    const label =
      c === 51 ? 'Llovizna ligera' : c === 53 ? 'Llovizna moderada' : 'Llovizna intensa';
    return { label, color: '#38bdf8', iconSvg: buildSvg(SVG_DRIZZLE, '#38bdf8', size) };
  }
  if (c === 61 || c === 80) {
    return { label: 'Lluvia ligera', color: '#38bdf8', iconSvg: buildSvg(SVG_DRIZZLE, '#38bdf8', size) };
  }
  if (c === 63 || c === 81 || c === 66) {
    return { label: 'Lluvia moderada', color: '#34d399', iconSvg: buildSvg(SVG_RAIN, '#34d399', size) };
  }
  if (c === 65 || c === 82 || c === 67) {
    return { label: 'Lluvia intensa', color: '#f97316', iconSvg: buildSvg(SVG_RAIN, '#f97316', size) };
  }
  if (c === 95) {
    return { label: 'Tormenta eléctrica', color: '#f59e0b', iconSvg: buildSvg(SVG_STORM, '#f59e0b', size) };
  }
  if (c === 96 || c === 99) {
    return { label: 'Tormenta con granizo', color: '#f472b6', iconSvg: buildSvg(SVG_STORM, '#f472b6', size) };
  }

  return { label: 'Nubosidad variable', color: '#94a3b8', iconSvg: buildSvg(SVG_CLOUD, '#94a3b8', size) };
}
