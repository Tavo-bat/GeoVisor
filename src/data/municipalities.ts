/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type {
  BasemapDefinition,
  Municipality
} from '../types/weather.ts';

export type { HourlyForecastSlot, Municipality } from '../types/weather.ts';

// Coordenadas oficiales de la antena del Radar Meteorológico del SIATA (Cerro Santa Elena)
export const SIATA_RADAR_COORDS: [number, number] = [6.2080, -75.4980];

// Límites geográficos ampliados para el canvas del radar (>= 0.36° de margen alrededor de los 18 municipios)
// Garantiza que el decaimiento gaussiano llegue a transparencia total sin recortes rectangulares
export const CLOUD_BOUNDS: [[number, number], [number, number]] = [
  [5.65, -76.02],
  [6.80, -74.88]
];

// 5 Mapas Base gratuitos sin API keys
export const BASEMAPS: BasemapDefinition[] = [
  {
    id: 'esri-dark',
    name: 'Esri Dark Gray',
    subtitle: 'Oscuro limpio sin etiquetas',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Tiles &copy; Esri &mdash; Esri, DeLorme, NAVTEQ',
    maxNativeZoom: 16,
    maxZoom: 18,
    isLight: false,
    swatchGradient: 'linear-gradient(135deg, #0f172a 0%, #1e293b 55%, #334155 100%)'
  },
  {
    id: 'esri-light',
    name: 'Esri Light Gray',
    subtitle: 'Claro minimalista sin etiquetas',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Tiles &copy; Esri',
    maxNativeZoom: 16,
    maxZoom: 16,
    isLight: true,
    swatchGradient: 'linear-gradient(135deg, #e2e8f0 0%, #f8fafc 55%, #cbd5e1 100%)'
  },
  {
    id: 'osm',
    name: 'OpenStreetMap',
    subtitle: 'Cartografía vial estándar',
    url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; OpenStreetMap contributors',
    maxZoom: 19,
    isLight: true,
    swatchGradient: 'linear-gradient(135deg, #dbeafe 0%, #dcfce7 50%, #fef3c7 100%)'
  },
  {
    id: 'esri-sat',
    name: 'Satélite Esri World',
    subtitle: 'Imagen satelital sin etiquetas',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Tiles &copy; Esri',
    maxZoom: 18,
    isLight: false,
    swatchGradient: 'linear-gradient(135deg, #14532d 0%, #1e3a5f 55%, #3f6212 100%)'
  },
  {
    id: 'opentopo',
    name: 'OpenTopoMap',
    subtitle: 'Relieve y curvas de nivel',
    url: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',
    attribution: 'Map data: &copy; OpenStreetMap, SRTM | Style: &copy; OpenTopoMap',
    maxZoom: 17,
    isLight: true,
    swatchGradient: 'linear-gradient(135deg, #bbf7d0 0%, #d9f99d 50%, #fed7aa 100%)'
  }
];

// Definición Completa de Municipios (18 Municipios Reales)
export const MUNICIPALITIES: Municipality[] = [
  // Valle de Aburrá (10 municipios)
  { id: 'medellin', name: 'Medellín', region: 'aburra', lat: 6.2442, lng: -75.5812, alt: 1495, rain: 0, prob: 0, temp: '—', humidity: '—', labelPriority: 1, preferredLabelPos: 'top' },
  { id: 'bello', name: 'Bello', region: 'aburra', lat: 6.3373, lng: -75.5579, alt: 1450, rain: 0, prob: 0, temp: '—', humidity: '—', labelPriority: 1, preferredLabelPos: 'left' },
  { id: 'itagui', name: 'Itagüí', region: 'aburra', lat: 6.1846, lng: -75.5991, alt: 1550, rain: 0, prob: 0, temp: '—', humidity: '—', labelPriority: 3, preferredLabelPos: 'left' },
  { id: 'envigado', name: 'Envigado', region: 'aburra', lat: 6.1759, lng: -75.5917, alt: 1575, rain: 0, prob: 0, temp: '—', humidity: '—', labelPriority: 2, preferredLabelPos: 'right' },
  { id: 'sabaneta', name: 'Sabaneta', region: 'aburra', lat: 6.1515, lng: -75.6163, alt: 1550, rain: 0, prob: 0, temp: '—', humidity: '—', labelPriority: 3, preferredLabelPos: 'bottom' },
  { id: 'caldas', name: 'Caldas', region: 'aburra', lat: 6.0911, lng: -75.6357, alt: 1750, rain: 0, prob: 0, temp: '—', humidity: '—', labelPriority: 1, preferredLabelPos: 'bottom' },
  { id: 'laestrella', name: 'La Estrella', region: 'aburra', lat: 6.1578, lng: -75.6433, alt: 1775, rain: 0, prob: 0, temp: '—', humidity: '—', labelPriority: 3, preferredLabelPos: 'left' },
  { id: 'copacabana', name: 'Copacabana', region: 'aburra', lat: 6.3467, lng: -75.5089, alt: 1450, rain: 0, prob: 0, temp: '—', humidity: '—', labelPriority: 3, preferredLabelPos: 'bottom' },
  { id: 'girardota', name: 'Girardota', region: 'aburra', lat: 6.3756, lng: -75.4457, alt: 1425, rain: 0, prob: 0, temp: '—', humidity: '—', labelPriority: 2, preferredLabelPos: 'top' },
  { id: 'barbosa', name: 'Barbosa', region: 'aburra', lat: 6.4383, lng: -75.3314, alt: 1300, rain: 0, prob: 0, temp: '—', humidity: '—', labelPriority: 1, preferredLabelPos: 'top' },

  // Oriente Antioqueño (8 municipios)
  { id: 'rionegro', name: 'Rionegro', region: 'oriente', lat: 6.1552, lng: -75.3739, alt: 2125, rain: 0, prob: 0, temp: '—', humidity: '—', labelPriority: 1, preferredLabelPos: 'left' },
  { id: 'laceja', name: 'La Ceja', region: 'oriente', lat: 6.0311, lng: -75.4310, alt: 2200, rain: 0, prob: 0, temp: '—', humidity: '—', labelPriority: 1, preferredLabelPos: 'bottom' },
  { id: 'marinilla', name: 'Marinilla', region: 'oriente', lat: 6.1738, lng: -75.3377, alt: 2120, rain: 0, prob: 0, temp: '—', humidity: '—', labelPriority: 3, preferredLabelPos: 'top' },
  { id: 'guarne', name: 'Guarne', region: 'oriente', lat: 6.2803, lng: -75.4428, alt: 2150, rain: 0, prob: 0, temp: '—', humidity: '—', labelPriority: 1, preferredLabelPos: 'top' },
  { id: 'elcarmen', name: 'El Carmen de Viboral', region: 'oriente', lat: 6.0833, lng: -75.3333, alt: 2150, rain: 0, prob: 0, temp: '—', humidity: '—', labelPriority: 2, preferredLabelPos: 'bottom' },
  { id: 'elretiro', name: 'El Retiro', region: 'oriente', lat: 6.0583, lng: -75.5033, alt: 2175, rain: 0, prob: 0, temp: '—', humidity: '—', labelPriority: 2, preferredLabelPos: 'bottom' },
  { id: 'elsantuario', name: 'El Santuario', region: 'oriente', lat: 6.1389, lng: -75.2639, alt: 2150, rain: 0, prob: 0, temp: '—', humidity: '—', labelPriority: 2, preferredLabelPos: 'right' },
  { id: 'sanvicente', name: 'San Vicente Ferrer', region: 'oriente', lat: 6.2833, lng: -75.3333, alt: 2150, rain: 0, prob: 0, temp: '—', humidity: '—', labelPriority: 2, preferredLabelPos: 'top' }
];
