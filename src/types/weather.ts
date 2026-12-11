/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type RegionId = 'aburra' | 'oriente';

export type RegionFilter = 'all' | 'aburra' | 'oriente' | 'raining';

export type BasemapId =
  | 'esri-dark'
  | 'carto-positron'
  | 'osm'
  | 'esri-sat'
  | 'opentopo';

export type LabelPlacement = 'bottom' | 'top' | 'left' | 'right';

export interface HourlyForecastSlot {
  hour: string;
  isoTime?: string;
  rain: number;
  prob: number;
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
  humidity?: number | string;
  dbz?: number;
  reportTime?: string;
  forecast?: HourlyForecastSlot[];
  /** Prioridad visual para evitar solapamientos: 1 = máxima, 2 = media, 3 = zona densa */
  labelPriority: 1 | 2 | 3;
  /** Dirección preferida de la etiqueta respecto al marcador */
  preferredLabelPos: LabelPlacement;
  marker?: any;
}

export interface GridPoint {
  lat: number;
  lng: number;
  rain: number;
  prob: number;
  weatherCode: number;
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
  status: 'syncing' | 'live' | 'simulated' | 'error' | 'offline';
  timeDisplay: string;
  rainingCount: number;
  totalCities: number;
}
