/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { MUNICIPALITIES } from '../data/municipalities.ts';
import type {
  HourlyForecastSlot,
  Municipality,
  TimelineStepMeta
} from '../types/weather.ts';
import { mmhToDbz } from '../utils/radar.ts';

interface OpenMeteoHourly {
  time?: string[];
  temperature_2m?: number[];
  apparent_temperature?: number[];
  relative_humidity_2m?: number[];
  precipitation?: number[];
  precipitation_probability?: number[];
  weather_code?: number[];
  wind_speed_10m?: number[];
  wind_direction_10m?: number[];
  cloud_cover?: number[];
  uv_index?: number[];
}

interface OpenMeteoLocationPayload {
  hourly?: OpenMeteoHourly;
}

interface CachedMunicipalityEntry {
  rain: number;
  prob: number;
  temp: number | string;
  apparentTemp: number | string;
  humidity: number | string;
  weatherCode: number;
  windSpeed: number | null;
  windDirection: number | null;
  cloudCover: number | null;
  uvIndex: number | null;
  reportTime: string;
  hourlyTimeline: HourlyForecastSlot[];
}

interface WeatherCachePayload {
  version: number;
  savedAt: number;
  timeDisplay: string;
  compactTime: string;
  timelineSteps: TimelineStepMeta[];
  municipalities: Record<string, CachedMunicipalityEntry>;
}

export interface WeatherFetchResult {
  rainingCount: number;
  timeDisplay: string;
  compactTime: string;
  timelineSteps: TimelineStepMeta[];
  savedAt: number;
  fromCache?: boolean;
}

export interface CachedWeatherCheck {
  result: WeatherFetchResult;
  isFresh: boolean;
  ageMs: number;
}

export class OpenMeteoError extends Error {
  public readonly status: number;
  public readonly reason: string;

  constructor(status: number, reason: string) {
    super(`Open-Meteo HTTP ${status}: ${reason}`);
    this.name = 'OpenMeteoError';
    this.status = status;
    this.reason = reason;
  }
}

const OPEN_METEO_ENDPOINT = 'https://api.open-meteo.com/v1/forecast';
const TIMELINE_STEPS_COUNT = 13; // Índice 0 = Ahora, 1..12 = +1h..+12h
const WEATHER_CACHE_KEY = 'geovisor_openmeteo_cache_v3';
export const WEATHER_CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutos

const VALID_HHMM_RE = /^\d{1,2}:\d{2}$/;

function extractValidHour(raw?: string): string | null {
  if (!raw) return null;
  const part = raw.includes('T') ? raw.split('T')[1] : raw;
  const cleaned = (part || '').replace(/\s*COT$/i, '').trim().slice(0, 5);
  return VALID_HHMM_RE.test(cleaned) ? cleaned : null;
}

function getBogotaNowHHMM(): string {
  try {
    const formatted = new Date().toLocaleTimeString('es-CO', {
      timeZone: 'America/Bogota',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    });
    return extractValidHour(formatted) || '00:00';
  } catch {
    const d = new Date();
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    return `${hh}:${mm}`;
  }
}

function readNum(arr: number[] | undefined, idx: number, fallback: number | null = null): number | null {
  if (!arr || idx < 0 || idx >= arr.length) return fallback;
  const val = arr[idx];
  return typeof val === 'number' && !Number.isNaN(val) ? val : fallback;
}

function saveWeatherCache(
  savedAt: number,
  timeDisplay: string,
  compactTime: string,
  timelineSteps: TimelineStepMeta[]
): void {
  try {
    const municipalities: Record<string, CachedMunicipalityEntry> = {};
    MUNICIPALITIES.forEach(city => {
      municipalities[city.id] = {
        rain: city.rain,
        prob: city.prob,
        temp: city.temp,
        apparentTemp: city.apparentTemp ?? city.temp,
        humidity: city.humidity ?? '—',
        weatherCode: city.weatherCode ?? 0,
        windSpeed: city.windSpeed ?? null,
        windDirection: city.windDirection ?? null,
        cloudCover: city.cloudCover ?? null,
        uvIndex: city.uvIndex ?? null,
        reportTime: city.reportTime || compactTime,
        hourlyTimeline: city.hourlyTimeline || []
      };
    });

    const payload: WeatherCachePayload = {
      version: 3,
      savedAt,
      timeDisplay,
      compactTime,
      timelineSteps,
      municipalities
    };

    localStorage.setItem(WEATHER_CACHE_KEY, JSON.stringify(payload));
  } catch (err) {
    console.warn('[Open-Meteo] No se pudo guardar el caché en localStorage:', err);
  }
}

/**
 * Lee e hidrata el último reporte válido guardado en localStorage sin consumir Open-Meteo.
 */
export function loadCachedWeather(hydrateIntoState = true): CachedWeatherCheck | null {
  try {
    const raw = localStorage.getItem(WEATHER_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as WeatherCachePayload;
    if (!parsed || parsed.version !== 3 || !parsed.municipalities || !parsed.savedAt) {
      return null;
    }

    const validCompact =
      extractValidHour(parsed.compactTime) ||
      extractValidHour(parsed.timeDisplay) ||
      extractValidHour(
        new Date(parsed.savedAt).toLocaleTimeString('es-CO', {
          timeZone: 'America/Bogota',
          hour: '2-digit',
          minute: '2-digit',
          hour12: false
        })
      );

    if (!validCompact) return null;

    const validDisplay = `${validCompact} COT`;
    const ageMs = Math.max(0, Date.now() - parsed.savedAt);
    const isFresh = ageMs < WEATHER_CACHE_TTL_MS;

    let rainingCount = 0;
    if (hydrateIntoState) {
      MUNICIPALITIES.forEach(city => {
        const entry = parsed.municipalities[city.id];
        if (!entry) return;
        city.rain = entry.rain;
        city.prob = entry.prob;
        city.temp = entry.temp;
        city.apparentTemp = entry.apparentTemp;
        city.humidity = entry.humidity;
        city.weatherCode = entry.weatherCode;
        city.windSpeed = entry.windSpeed;
        city.windDirection = entry.windDirection;
        city.cloudCover = entry.cloudCover;
        city.uvIndex = entry.uvIndex;
        city.dbz = mmhToDbz(entry.rain);
        city.reportTime = extractValidHour(entry.reportTime) || validCompact;
        city.hourlyTimeline = entry.hourlyTimeline;
        city.forecast = entry.hourlyTimeline.slice(1, 7);
        if (city.rain >= 0.15) rainingCount++;
      });
    } else {
      MUNICIPALITIES.forEach(city => {
        const entry = parsed.municipalities[city.id];
        if (entry && entry.rain >= 0.15) rainingCount++;
      });
    }

    return {
      isFresh,
      ageMs,
      result: {
        rainingCount,
        timeDisplay: validDisplay,
        compactTime: validCompact,
        timelineSteps: parsed.timelineSteps || [],
        savedAt: parsed.savedAt,
        fromCache: true
      }
    };
  } catch {
    return null;
  }
}

/**
 * Una sola petición ligera a Open-Meteo únicamente para los 18 municipios,
 * pidiendo estrictamente las 10 variables horarias para las próximas 13 horas
 * (índice 0 = "Ahora", 0..12 = línea de tiempo).
 */
export async function fetchOpenMeteoData(): Promise<WeatherFetchResult> {
  const cityLats = MUNICIPALITIES.map(m => m.lat).join(',');
  const cityLngs = MUNICIPALITIES.map(m => m.lng).join(',');

  const hourlyVars = [
    'temperature_2m',
    'apparent_temperature',
    'relative_humidity_2m',
    'precipitation',
    'precipitation_probability',
    'weather_code',
    'wind_speed_10m',
    'wind_direction_10m',
    'cloud_cover',
    'uv_index'
  ].join(',');

  const url =
    `${OPEN_METEO_ENDPOINT}?latitude=${cityLats}&longitude=${cityLngs}` +
    `&hourly=${hourlyVars}&forecast_hours=${TIMELINE_STEPS_COUNT}&timezone=America%2FBogota`;

  const resp = await fetch(url, { cache: 'no-store' });
  if (!resp.ok) {
    let reason = resp.statusText || 'Solicitud rechazada';
    try {
      const errBody = await resp.json();
      if (errBody && typeof errBody.reason === 'string') {
        reason = errBody.reason;
      }
    } catch {
      // Mantener statusText si la respuesta no es JSON
    }
    console.warn(`[Open-Meteo] HTTP ${resp.status}: ${reason}`);
    throw new OpenMeteoError(resp.status, reason);
  }

  const rawData = await resp.json();
  const cityResults: OpenMeteoLocationPayload[] = Array.isArray(rawData) ? rawData : [rawData];

  if (cityResults.length < MUNICIPALITIES.length) {
    console.warn('[Open-Meteo] Respuesta incompleta de municipios:', cityResults.length);
    throw new Error('Respuesta incompleta de municipios');
  }

  const fallbackNow = getBogotaNowHHMM();
  const sampleTime0 = cityResults.find(r => r?.hourly?.time?.[0])?.hourly?.time?.[0];
  const compactTime = extractValidHour(sampleTime0) || fallbackNow;
  const timeDisplay = `${compactTime} COT`;

  let rainingCount = 0;
  let timelineSteps: TimelineStepMeta[] = [];

  MUNICIPALITIES.forEach((city, idx) => {
    const hourly = cityResults[idx]?.hourly;
    if (!hourly || !Array.isArray(hourly.time) || hourly.time.length === 0) return;

    const stepsCount = Math.min(TIMELINE_STEPS_COUNT, hourly.time.length);
    const timeline: HourlyForecastSlot[] = [];

    for (let i = 0; i < stepsCount; i++) {
      const isoTime = hourly.time[i];
      const hourLabel = extractValidHour(isoTime) || (i === 0 ? compactTime : `+${i}h`);

      const rainVal = readNum(hourly.precipitation, i, 0) ?? 0;
      const probVal = Math.round(readNum(hourly.precipitation_probability, i, 0) ?? 0);
      const tempRaw = readNum(hourly.temperature_2m, i, null);
      const appRaw = readNum(hourly.apparent_temperature, i, tempRaw);
      const humRaw = readNum(hourly.relative_humidity_2m, i, null);
      const wCode = readNum(hourly.weather_code, i, 0) ?? 0;
      const windSpd = readNum(hourly.wind_speed_10m, i, null);
      const windDir = readNum(hourly.wind_direction_10m, i, null);
      const cloud = readNum(hourly.cloud_cover, i, null);
      const uvRaw = readNum(hourly.uv_index, i, null);

      timeline.push({
        hour: hourLabel,
        isoTime,
        rain: rainVal,
        prob: probVal,
        temp: tempRaw !== null ? Math.round(tempRaw * 10) / 10 : '—',
        apparentTemp: appRaw !== null ? Math.round(appRaw * 10) / 10 : '—',
        humidity: humRaw !== null ? Math.round(humRaw) : '—',
        weatherCode: wCode,
        windSpeed: windSpd !== null ? Math.round(windSpd) : null,
        windDirection: windDir !== null ? Math.round(windDir) : null,
        cloudCover: cloud !== null ? Math.round(cloud) : null,
        uvIndex: uvRaw !== null ? Math.round(uvRaw * 10) / 10 : null
      });
    }

    const nowSlot = timeline[0];
    if (!nowSlot) return;

    city.rain = nowSlot.rain;
    city.prob = nowSlot.prob;
    city.temp = nowSlot.temp;
    city.apparentTemp = nowSlot.apparentTemp;
    city.humidity = nowSlot.humidity;
    city.weatherCode = nowSlot.weatherCode;
    city.windSpeed = nowSlot.windSpeed;
    city.windDirection = nowSlot.windDirection;
    city.cloudCover = nowSlot.cloudCover;
    city.uvIndex = nowSlot.uvIndex;
    city.dbz = mmhToDbz(nowSlot.rain);
    city.reportTime = nowSlot.hour;
    city.hourlyTimeline = timeline;
    city.forecast = timeline.slice(1, 7);

    if (timelineSteps.length === 0 && timeline.length > 0) {
      timelineSteps = timeline.map((slot, stepIdx) => ({
        index: stepIdx,
        hourLabel: slot.hour,
        isLive: stepIdx === 0
      }));
    }

    if (nowSlot.rain >= 0.15) rainingCount++;
  });

  const savedAt = Date.now();
  saveWeatherCache(savedAt, timeDisplay, compactTime, timelineSteps);

  return {
    rainingCount,
    timeDisplay,
    compactTime,
    timelineSteps,
    savedAt,
    fromCache: false
  };
}

export function getCitySnapshotAtFrame(city: Municipality, frameIndex: number): HourlyForecastSlot {
  if (city.hourlyTimeline && city.hourlyTimeline[frameIndex]) {
    return city.hourlyTimeline[frameIndex];
  }
  return {
    hour: city.reportTime || '',
    rain: city.rain || 0,
    prob: city.prob || 0,
    temp: city.temp ?? '—',
    apparentTemp: city.apparentTemp ?? city.temp ?? '—',
    humidity: city.humidity ?? '—',
    weatherCode: city.weatherCode ?? 0,
    windSpeed: city.windSpeed ?? null,
    windDirection: city.windDirection ?? null,
    cloudCover: city.cloudCover ?? null,
    uvIndex: city.uvIndex ?? null
  };
}

export function getNextSixHoursAtFrame(city: Municipality, frameIndex: number): HourlyForecastSlot[] {
  if (city.hourlyTimeline && city.hourlyTimeline.length > 1) {
    const start = Math.min(frameIndex + 1, Math.max(1, city.hourlyTimeline.length - 6));
    return city.hourlyTimeline.slice(start, start + 6);
  }
  return (city.forecast || []).slice(0, 6);
}
