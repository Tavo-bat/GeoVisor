/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type RegionId = 'aburra' | 'oriente';

export type RegionFilter = 'all' | 'aburra' | 'oriente' | 'raining';

export type SortMode = 'rain' | 'alpha' | 'temp';

export type BasemapId =
  | 'esri-dark'
  | 'esri-light'
  | 'osm'
  | 'esri-sat'
  | 'opentopo';

export type LabelPlacement = 'bottom' | 'top' | 'left' | 'right';

export interface HourlyForecastSlot {
  hour: string;
  isoTime?: string;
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
}

export interface Municipality {
  id: string;
  name: string;
  region: RegionId;
  lat: number;
  lng: number;
  alt: number;
  rain: number;
  prob: number;
  temp: number | string;
  apparentTemp?: number | string;
  humidity?: number | string;
  weatherCode?: number;
  windSpeed?: number | null;
  windDirection?: number | null;
  cloudCover?: number | null;
  uvIndex?: number | null;
  dbz?: number;
  reportTime?: string;
  /** 13 pasos horarios: índice 0 = Ahora (actual), índices 1..12 = +1h a +12h */
  hourlyTimeline?: HourlyForecastSlot[];
  /** Próximas horas (derivadas de hourlyTimeline para el popup) */
  forecast?: HourlyForecastSlot[];
  /** Prioridad visual para evitar solapamientos: 1 = máxima, 2 = media, 3 = zona densa */
  labelPriority: 1 | 2 | 3;
  /** Dirección preferida de la etiqueta respecto al marcador */
  preferredLabelPos: LabelPlacement;
  marker?: any;
}

export interface RadarColorStop {
  dbz: number;
  r: number;
  g: number;
  b: number;
  a: number;
}

export interface DbzCategory {
  label: string;
  shortLabel: string;
  color: string;
  tier: 'dry' | 'low' | 'light' | 'moderate' | 'heavy' | 'hail';
}

export interface BasemapDefinition {
  id: BasemapId;
  name: string;
  subtitle: string;
  url: string;
  attribution: string;
  maxZoom: number;
  maxNativeZoom?: number;
  subdomains?: string;
  isLight: boolean;
  swatchGradient: string;
}

export interface SyncMetadata {
  status: 'syncing' | 'live' | 'forecast' | 'cached' | 'unavailable';
  timeDisplay: string;
  compactTime?: string;
  tooltip?: string;
  rainingCount: number;
  totalCities: number;
}

export interface TimelineStepMeta {
  index: number;
  hourLabel: string;
  isLive: boolean;
}
