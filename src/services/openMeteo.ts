/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  GRID_POINTS,
  MUNICIPALITIES,
  SIMULATED_CITIES
} from '../data/municipalities.ts';
import type { HourlyForecastSlot } from '../types/weather.ts';
import { getHourIndex, mmhToDbz } from '../utils/radar.ts';

interface OpenMeteoCurrent {
  time?: string;
  precipitation?: number;
  rain?: number;
  showers?: number;
  weather_code?: number;
  temperature_2m?: number;
  relative_humidity_2m?: number;
}

interface OpenMeteoHourly {
  time?: string[];
  precipitation?: number[];
  precipitation_probability?: number[];
}

interface OpenMeteoLocationPayload {
  current?: OpenMeteoCurrent;
  hourly?: OpenMeteoHourly;
}

export interface WeatherFetchResult {
  rainingCount: number;
  timeDisplay: string;
  isSimulated: boolean;
}

const OPEN_METEO_ENDPOINT = 'https://api.open-meteo.com/v1/forecast';

/**
 * Consulta gratuita a Open-Meteo para los 36 puntos de malla + 18 municipios en 1 sola petición.
 */
export async function fetchOpenMeteoData(): Promise<WeatherFetchResult> {
  const allLats: number[] = [];
  const allLngs: number[] = [];

  GRID_POINTS.forEach(pt => {
    allLats.push(pt.lat);
    allLngs.push(pt.lng);
  });

  MUNICIPALITIES.forEach(m => {
    allLats.push(m.lat);
    allLngs.push(m.lng);
  });

  const url = `${OPEN_METEO_ENDPOINT}?latitude=${allLats.join(',')}&longitude=${allLngs.join(',')}&current=precipitation,rain,showers,weather_code,temperature_2m,relative_humidity_2m&hourly=precipitation_probability,precipitation&timezone=America%2FBogota&_ts=${Date.now()}`;

  const resp = await fetch(url, { cache: 'no-store' });
  if (!resp.ok) {
    throw new Error(`HTTP ${resp.status}: ${resp.statusText}`);
  }

  const dataList = await resp.json();
  const results: OpenMeteoLocationPayload[] = Array.isArray(dataList) ? dataList : [dataList];

  if (results.length < GRID_POINTS.length + MUNICIPALITIES.length) {
    throw new Error('Respuesta incompleta de coordenadas desde Open-Meteo');
  }

  const sampleRecord = results.find(r => r?.current?.time) || results[0];
  let reportHourStr = '';
  if (sampleRecord?.current?.time) {
    reportHourStr = sampleRecord.current.time.split('T')[1] || '';
  }

  // 1. Malla de 36 puntos para interpolación de nubes
  GRID_POINTS.forEach((pt, idx) => {
    const itemData = results[idx];
    if (!itemData?.current) return;

    const curr = itemData.current;
    const rain =
      (typeof curr.precipitation === 'number' ? curr.precipitation : curr.rain || curr.showers || 0) || 0;

    const hourIdx = getHourIndex(itemData.hourly?.time ?? null, curr.time);
    const prob =
      itemData.hourly?.precipitation_probability &&
      typeof itemData.hourly.precipitation_probability[hourIdx] === 'number'
        ? itemData.hourly.precipitation_probability[hourIdx]
        : 0;

    pt.rain = rain;
    pt.prob = prob;
    pt.weatherCode = curr.weather_code || 0;
  });

  // 2. Los 18 municipios del Valle de Aburrá y Oriente
  let rainingCount = 0;
  const gridOffset = GRID_POINTS.length;

  MUNICIPALITIES.forEach((city, idx) => {
    const cityData = results[gridOffset + idx];
    if (!cityData?.current) return;

    const curr = cityData.current;
    const rain =
      (typeof curr.precipitation === 'number' ? curr.precipitation : curr.rain || curr.showers || 0) || 0;

    const hourIdx = getHourIndex(cityData.hourly?.time ?? null, curr.time);
    const prob =
      cityData.hourly?.precipitation_probability &&
      typeof cityData.hourly.precipitation_probability[hourIdx] === 'number'
        ? cityData.hourly.precipitation_probability[hourIdx]
        : 0;

    const temp = typeof curr.temperature_2m === 'number' ? curr.temperature_2m : '--';
    const humidity = typeof curr.relative_humidity_2m === 'number' ? curr.relative_humidity_2m : '--';
    const dbz = mmhToDbz(rain);

    city.rain = rain;
    city.prob = prob;
    city.temp = temp;
    city.humidity = humidity;
    city.dbz = dbz;
    city.reportTime = curr.time ? curr.time.split('T')[1] : reportHourStr;

    const forecast: HourlyForecastSlot[] = [];
    if (cityData.hourly && Array.isArray(cityData.hourly.time)) {
      for (let offset = 1; offset <= 3; offset++) {
        const fIdx = hourIdx + offset;
        if (fIdx < cityData.hourly.time.length) {
          const isoTime = cityData.hourly.time[fIdx];
          const fRain =
            cityData.hourly.precipitation && typeof cityData.hourly.precipitation[fIdx] === 'number'
              ? cityData.hourly.precipitation[fIdx]
              : 0;
          const fProb =
            cityData.hourly.precipitation_probability &&
            typeof cityData.hourly.precipitation_probability[fIdx] === 'number'
              ? cityData.hourly.precipitation_probability[fIdx]
              : 0;
          forecast.push({
            hour: isoTime.split('T')[1] || `+${offset}h`,
            isoTime,
            rain: fRain,
            prob: fProb
          });
        }
      }
    }
    city.forecast = forecast;

    if (rain >= 0.15) rainingCount++;
  });

  const now = new Date();
  const clientFormatted = now.toLocaleTimeString('es-CO', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  });
  const timeDisplay = reportHourStr ? `${reportHourStr} COT` : `${clientFormatted} COT`;

  return {
    rainingCount,
    timeDisplay,
    isSimulated: false
  };
}

/**
 * Aplica un frente convectivo simulado realista (Modo Demo SIATA) sin consumir red.
 */
export function applySimulatedStormData(): WeatherFetchResult {
  let rainingCount = 0;

  MUNICIPALITIES.forEach(city => {
    const sim = SIMULATED_CITIES[city.id] || { rain: 0, temp: 20, prob: 20, humidity: 80 };
    city.rain = sim.rain;
    city.temp = sim.temp;
    city.prob = sim.prob;
    city.humidity = sim.humidity;
    city.dbz = mmhToDbz(sim.rain);
    city.reportTime = 'Simulado';
    city.forecast = [
      { hour: '+1h', rain: Math.round(sim.rain * 0.75 * 10) / 10, prob: Math.max(15, sim.prob - 10) },
      { hour: '+2h', rain: Math.round(sim.rain * 0.4 * 10) / 10, prob: Math.max(10, sim.prob - 25) },
      { hour: '+3h', rain: Math.round(sim.rain * 0.15 * 10) / 10, prob: Math.max(5, sim.prob - 40) }
    ];

    if (city.rain >= 0.15) rainingCount++;
  });

  GRID_POINTS.forEach(pt => {
    const dAburra = Math.hypot(pt.lat - 6.20, pt.lng - -75.58);
    const dOriente = Math.hypot(pt.lat - 6.16, pt.lng - -75.35);

    let rain = 0;
    if (dAburra < 0.22) {
      rain = Math.max(0, 24 * (1 - dAburra / 0.22));
    }
    if (dOriente < 0.18) {
      rain = Math.max(rain, 18 * (1 - dOriente / 0.18));
    }

    pt.rain = Math.round(rain * 10) / 10;
    pt.prob = pt.rain > 0 ? 80 : 15;
  });

  return {
    rainingCount,
    timeDisplay: 'Modo Demo',
    isSimulated: true
  };
}
