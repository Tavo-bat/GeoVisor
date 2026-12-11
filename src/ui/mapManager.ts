/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  BASEMAPS,
  CLOUD_BOUNDS,
  MUNICIPALITIES,
  SIATA_RADAR_COORDS
} from '../data/municipalities.ts';
import type {
  BasemapId,
  LabelPlacement,
  Municipality
} from '../types/weather.ts';
import {
  generateCloudRadarTexture,
  getDbzCategory,
  mmhToDbz
} from '../utils/radar.ts';
import { showToast } from './notifications.ts';

declare const L: any;

interface RectBox {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

const ALL_PLACEMENTS: LabelPlacement[] = ['bottom', 'top', 'right', 'left'];

function boxesIntersect(a: RectBox, b: RectBox): boolean {
  return !(a.x2 < b.x1 || a.x1 > b.x2 || a.y2 < b.y1 || a.y1 > b.y2);
}

export class GeoMapManager {
  private map: any = null;
  private baseLayers: Record<string, any> = {};
  private activeBaseLayer: any = null;
  private activeBasemapId: BasemapId = 'esri-dark';

  private cloudOverlay: any = null;
  private radarRingsGroup: any = null;
  private markersAburraGroup: any = null;
  private markersOrienteGroup: any = null;
  private userLocationMarker: any = null;

  private cloudOpacity = 0.8;
  private showClouds = true;
  private showAburra = true;
  private showOriente = true;
  private focusedCityId: string | null = null;
  private collisionFrameId: number | null = null;

  public init(): void {
    const isMobile = window.innerWidth < 768;

    this.map = L.map('map', {
      center: isMobile ? [6.20, -75.48] : [6.18, -75.45],
      zoom: isMobile ? 10 : 11,
      zoomControl: false,
      attributionControl: false
    });

    // Control de zoom para escritorio (en móvil se oculta vía CSS por gesto táctil)
    L.control.zoom({ position: 'topleft' }).addTo(this.map);

    L.control
      .attribution({
        position: 'bottomright',
        prefix: 'Leaflet · Open-Meteo'
      })
      .addTo(this.map);

    // Registrar los 5 mapas base sincronizados con el README
    BASEMAPS.forEach(bm => {
      const options: Record<string, unknown> = {
        maxZoom: bm.maxZoom,
        attribution: bm.attribution
      };
      if (bm.maxNativeZoom) options.maxNativeZoom = bm.maxNativeZoom;
      if (bm.subdomains) options.subdomains = bm.subdomains;
      this.baseLayers[bm.id] = L.tileLayer(bm.url, options);
    });

    this.setBasemap('esri-dark');

    this.markersAburraGroup = L.layerGroup().addTo(this.map);
    this.markersOrienteGroup = L.layerGroup().addTo(this.map);

    this.createRadarRings();
    this.createMunicipalityMarkers();

    this.map.on('zoomend moveend resize', () => this.scheduleLabelCollisionCheck());
    this.scheduleLabelCollisionCheck();
  }

  public setBasemap(basemapId: BasemapId): void {
    if (!this.map) return;
    const nextLayer = this.baseLayers[basemapId] || this.baseLayers['esri-dark'];
    if (this.activeBaseLayer) {
      this.map.removeLayer(this.activeBaseLayer);
    }
    this.activeBaseLayer = nextLayer;
    this.activeBaseLayer.addTo(this.map);
    this.activeBasemapId = basemapId;

    const def = BASEMAPS.find(b => b.id === basemapId);
    const mapEl = document.getElementById('map');
    if (mapEl) {
      mapEl.classList.toggle('map-light-basemap', Boolean(def?.isLight));
    }
  }

  public getActiveBasemapId(): BasemapId {
    return this.activeBasemapId;
  }

  public invalidateSize(delayMs = 280): void {
    if (!this.map) return;
    setTimeout(() => {
      this.map.invalidateSize();
      this.scheduleLabelCollisionCheck();
    }, delayMs);
  }

  public flyToAntioquia(): void {
    const isMobile = window.innerWidth < 768;
    this.map?.flyTo([6.18, -75.45], isMobile ? 10 : 11, { duration: 1.1 });
  }

  public flyToAburra(): void {
    this.map?.flyTo([6.23, -75.58], 12, { duration: 1.1 });
  }

  public flyToOriente(): void {
    this.map?.flyTo([6.14, -75.39], 12, { duration: 1.1 });
  }

  public focusCity(city: Municipality): void {
    this.focusedCityId = city.id;
    this.map?.flyTo([city.lat, city.lng], 13, { duration: 1.1 });

    if (city.marker) {
      city.marker.setPopupContent(this.buildCityPopupHtml(city));
      setTimeout(() => {
        city.marker.openPopup();
        this.scheduleLabelCollisionCheck();
      }, 550);
    }
  }

  public setCloudsVisible(visible: boolean): void {
    this.showClouds = visible;
    if (!this.cloudOverlay || !this.map) return;
    if (visible) {
      if (!this.map.hasLayer(this.cloudOverlay)) {
        this.cloudOverlay.addTo(this.map);
      }
      this.cloudOverlay.setOpacity(this.cloudOpacity);
    } else {
      this.map.removeLayer(this.cloudOverlay);
    }
  }

  public setCloudOpacity(opacity: number): void {
    this.cloudOpacity = opacity;
    if (this.cloudOverlay) {
      this.cloudOverlay.setOpacity(opacity);
    }
  }

  public setAburraVisible(visible: boolean): void {
    this.showAburra = visible;
    if (!this.map || !this.markersAburraGroup) return;
    if (visible) {
      this.markersAburraGroup.addTo(this.map);
    } else {
      this.map.removeLayer(this.markersAburraGroup);
    }
    this.scheduleLabelCollisionCheck();
  }

  public setOrienteVisible(visible: boolean): void {
    this.showOriente = visible;
    if (!this.map || !this.markersOrienteGroup) return;
    if (visible) {
      this.markersOrienteGroup.addTo(this.map);
    } else {
      this.map.removeLayer(this.markersOrienteGroup);
    }
    this.scheduleLabelCollisionCheck();
  }

  public updateCloudOverlay(): void {
    if (!this.map) return;
    const dataUrl = generateCloudRadarTexture();

    if (!this.cloudOverlay) {
      this.cloudOverlay = L.imageOverlay(dataUrl, CLOUD_BOUNDS, {
        opacity: this.cloudOpacity,
        interactive: false,
        zIndex: 350
      });

      if (this.showClouds) {
        this.cloudOverlay.addTo(this.map);
      }
    } else {
      this.cloudOverlay.setUrl(dataUrl);
      this.cloudOverlay.setOpacity(this.cloudOpacity);
    }
  }

  public updateMarkerIcons(): void {
    MUNICIPALITIES.forEach(city => {
      if (!city.marker) return;
      const isAburra = city.region === 'aburra';
      const isRaining = city.rain >= 0.15;
      const dbz = mmhToDbz(city.rain || 0);
      const cat = getDbzCategory(dbz);

      const baseColor = isRaining ? cat.color : isAburra ? '#0284c7' : '#0d9488';
      const glow = isRaining
        ? `0 0 14px ${cat.color}, 0 0 4px #ffffff`
        : `0 0 8px ${baseColor}`;

      const iconHtml = `
        <div class="city-marker-anchor" data-city-id="${city.id}">
          <div class="city-marker-dot" style="background: ${baseColor}; box-shadow: ${glow};"></div>
          <div class="marker-label-tag label-pos-${city.preferredLabelPos}" id="city-label-${city.id}">${city.name}</div>
        </div>
      `;

      city.marker.setIcon(
        L.divIcon({
          className: 'custom-city-marker',
          html: iconHtml,
          iconSize: [14, 14],
          iconAnchor: [7, 7]
        })
      );

      if (city.marker.getPopup() && city.marker.isPopupOpen()) {
        city.marker.setPopupContent(this.buildCityPopupHtml(city));
      }
    });

    this.scheduleLabelCollisionCheck();
  }

  /**
   * Localiza al usuario vía GPS y coloca el punto azul SIN abrir su popup automáticamente,
   * evitando que el globo tape municipios vecinos. Solo se abre cuando el usuario toca el punto azul.
   */
  public locateUser(onStatusChange?: (locating: boolean) => void): void {
    if (!navigator.geolocation) {
      showToast('Tu navegador o dispositivo no soporta geolocalización.');
      return;
    }

    onStatusChange?.(true);

    navigator.geolocation.getCurrentPosition(
      pos => {
        onStatusChange?.(false);

        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        const accuracy = Math.round(pos.coords.accuracy || 0);

        this.map?.flyTo([lat, lng], 14, { duration: 1.3 });

        if (this.userLocationMarker && this.map) {
          this.map.removeLayer(this.userLocationMarker);
        }

        const gpsIcon = L.divIcon({
          className: 'user-gps-marker-wrap',
          html: `
            <div class="user-gps-halo"></div>
            <div class="user-gps-dot"></div>
          `,
          iconSize: [24, 24],
          iconAnchor: [12, 12]
        });

        const popupHtml = `
          <div class="gis-popup gis-popup-compact">
            <div class="gis-popup-header">
              <div class="gis-popup-title">Tu ubicación actual</div>
              <div class="gis-popup-coords">Señal GPS del dispositivo</div>
            </div>
            <div class="gis-popup-grid">
              <div class="gis-popup-row">
                <span class="gis-popup-label">Coordenadas</span>
                <strong class="gis-popup-value">${lat.toFixed(4)}, ${lng.toFixed(4)}</strong>
              </div>
              <div class="gis-popup-row">
                <span class="gis-popup-label">Precisión aprox.</span>
                <strong class="gis-popup-value">±${accuracy} m</strong>
              </div>
            </div>
          </div>
        `;

        // Importante: NO llamar a .openPopup() automáticamente. Solo se muestra al hacer clic en el punto azul.
        this.userLocationMarker = L.marker([lat, lng], {
          icon: gpsIcon,
          zIndexOffset: 900
        })
          .bindPopup(popupHtml, { maxWidth: 250 })
          .addTo(this.map);

        showToast('Ubicación centrada. Toca el punto azul para ver detalles.');
      },
      err => {
        onStatusChange?.(false);
        let msg = 'No se pudo obtener la ubicación.';
        if (err.code === 1) {
          msg = 'Permiso denegado. Actívalo en el candado de tu navegador.';
        } else if (err.code === 2) {
          msg = 'Posición no disponible en este dispositivo.';
        } else if (err.code === 3) {
          msg = 'Tiempo de espera agotado al consultar GPS. Reintenta.';
        }
        showToast(msg);
      },
      {
        enableHighAccuracy: false,
        timeout: 15000,
        maximumAge: 0
      }
    );
  }

  private createRadarRings(): void {
    this.radarRingsGroup = L.layerGroup();
    const rangesKm = [10, 25, 45, 65];

    rangesKm.forEach(km => {
      L.circle(SIATA_RADAR_COORDS, {
        radius: km * 1000,
        color: '#64748b',
        weight: 1,
        dashArray: '5, 8',
        fill: false,
        opacity: 0.35,
        interactive: false
      }).addTo(this.radarRingsGroup);
    });

    L.circleMarker(SIATA_RADAR_COORDS, {
      radius: 4,
      fillColor: '#38bdf8',
      color: '#0f172a',
      weight: 1.5,
      fillOpacity: 0.9
    })
      .bindTooltip('Antena Radar SIATA (Santa Elena · 10/25/45/65 km)', {
        direction: 'top',
        offset: [0, -4]
      })
      .addTo(this.radarRingsGroup);

    this.radarRingsGroup.addTo(this.map);
  }

  private createMunicipalityMarkers(): void {
    this.markersAburraGroup.clearLayers();
    this.markersOrienteGroup.clearLayers();

    MUNICIPALITIES.forEach(city => {
      const isAburra = city.region === 'aburra';
      const color = isAburra ? '#0284c7' : '#0d9488';

      const iconHtml = `
        <div class="city-marker-anchor" data-city-id="${city.id}">
          <div class="city-marker-dot" style="background: ${color}; box-shadow: 0 0 8px ${color};"></div>
          <div class="marker-label-tag label-pos-${city.preferredLabelPos}" id="city-label-${city.id}">${city.name}</div>
        </div>
      `;

      const customIcon = L.divIcon({
        className: 'custom-city-marker',
        html: iconHtml,
        iconSize: [14, 14],
        iconAnchor: [7, 7]
      });

      const marker = L.marker([city.lat, city.lng], { icon: customIcon });
      marker.bindPopup(() => this.buildCityPopupHtml(city), { maxWidth: 280 });
      marker.on('click', () => {
        this.focusedCityId = city.id;
        this.scheduleLabelCollisionCheck();
      });

      if (isAburra) {
        marker.addTo(this.markersAburraGroup);
      } else {
        marker.addTo(this.markersOrienteGroup);
      }

      city.marker = marker;
    });
  }

  /**
   * Motor geométrico de resolución de colisiones de etiquetas:
   * - Respeta prioridad por jerarquía urbana, lluvia activa y municipio enfocado.
   * - Evalúa posiciones candidatas (preferida, abajo, arriba, derecha, izquierda) en píxeles de pantalla.
   * - Oculta limpiamente solo las etiquetas que colisionarían en zooms alejados (ej. Itagüí/Envigado/Sabaneta/La Estrella),
   *   mostrándolas automáticamente al acercar el mapa sin que ninguna se monte sobre otra.
   */
  public scheduleLabelCollisionCheck(): void {
    if (this.collisionFrameId !== null) {
      cancelAnimationFrame(this.collisionFrameId);
    }
    this.collisionFrameId = requestAnimationFrame(() => {
      this.collisionFrameId = null;
      this.resolveLabelCollisions();
    });
  }

  private resolveLabelCollisions(): void {
    if (!this.map) return;

    const zoom: number = this.map.getZoom();
    const isMobile = window.innerWidth < 768;
    const mapSize = this.map.getSize();
    const padMargin = isMobile ? 5 : 6;

    const visibleCities = MUNICIPALITIES.filter(city => {
      if (city.region === 'aburra' && !this.showAburra) return false;
      if (city.region === 'oriente' && !this.showOriente) return false;
      return Boolean(city.marker);
    });

    // Proyectar todos los puntos visibles y reservar su hitbox circular para no tapar puntos vecinos
    const projected = new Map<string, { x: number; y: number }>();
    const dotBoxes = new Map<string, RectBox>();

    visibleCities.forEach(city => {
      const pt = this.map.latLngToContainerPoint([city.lat, city.lng]);
      projected.set(city.id, { x: pt.x, y: pt.y });
      dotBoxes.set(city.id, {
        x1: pt.x - 8,
        y1: pt.y - 8,
        x2: pt.x + 8,
        y2: pt.y + 8
      });
    });

    // Ordenar por prioridad: enfocado > lloviendo > prioridad base (1, 2, 3)
    const sortedCities = [...visibleCities].sort((a, b) => {
      const aFocus = a.id === this.focusedCityId ? 0 : 1;
      const bFocus = b.id === this.focusedCityId ? 0 : 1;
      if (aFocus !== bFocus) return aFocus - bFocus;

      const aRain = a.rain >= 0.15 ? 0 : 1;
      const bRain = b.rain >= 0.15 ? 0 : 1;
      if (aRain !== bRain) return aRain - bRain;

      if (a.labelPriority !== b.labelPriority) return a.labelPriority - b.labelPriority;
      return b.rain - a.rain;
    });

    const placedLabelBoxes: RectBox[] = [];

    sortedCities.forEach(city => {
      const labelEl = document.getElementById(`city-label-${city.id}`);
      if (!labelEl) return;

      const pt = projected.get(city.id);
      if (!pt) return;

      // Fuera del viewport visible -> ocultar
      if (pt.x < -40 || pt.y < -40 || pt.x > mapSize.x + 40 || pt.y > mapSize.y + 40) {
        labelEl.classList.add('label-hidden');
        return;
      }

      // Visibilidad progresiva por nivel de zoom para zonas muy densas
      const isFocused = city.id === this.focusedCityId;
      const isRaining = city.rain >= 0.15;
      if (!isFocused && !isRaining) {
        if (zoom <= 9 && city.labelPriority > 1) {
          labelEl.classList.add('label-hidden');
          return;
        }
        if (isMobile && zoom <= 10 && city.labelPriority === 3) {
          labelEl.classList.add('label-hidden');
          return;
        }
      }

      // Estimar tamaño real del pill de texto en pantalla
      const measuredW = labelEl.offsetWidth || Math.max(46, city.name.length * (isMobile ? 6.1 : 6.6) + 12);
      const measuredH = labelEl.offsetHeight || (isMobile ? 16 : 18);

      // Orden de candidatos: posición preferida primero, luego el resto
      const candidates: LabelPlacement[] = [
        city.preferredLabelPos,
        ...ALL_PLACEMENTS.filter(p => p !== city.preferredLabelPos)
      ];

      let chosenPlacement: LabelPlacement | null = null;
      let chosenBox: RectBox | null = null;

      for (const placement of candidates) {
        const box = this.computeLabelRect(pt.x, pt.y, measuredW, measuredH, placement, padMargin);

        // 1. Verificar que no colisione con etiquetas ya ubicadas
        let collides = placedLabelBoxes.some(existing => boxesIntersect(box, existing));

        // 2. Verificar que no tape el punto marcador de otro municipio cercano
        if (!collides) {
          for (const [otherId, dotBox] of dotBoxes.entries()) {
            if (otherId === city.id) continue;
            if (boxesIntersect(box, dotBox)) {
              collides = true;
              break;
            }
          }
        }

        if (!collides) {
          chosenPlacement = placement;
          chosenBox = box;
          break;
        }
      }

      if (chosenPlacement && chosenBox) {
        labelEl.classList.remove(
          'label-hidden',
          'label-pos-bottom',
          'label-pos-top',
          'label-pos-left',
          'label-pos-right'
        );
        labelEl.classList.add(`label-pos-${chosenPlacement}`);
        placedLabelBoxes.push(chosenBox);
      } else {
        labelEl.classList.add('label-hidden');
      }
    });
  }

  private computeLabelRect(
    cx: number,
    cy: number,
    w: number,
    h: number,
    placement: LabelPlacement,
    margin: number
  ): RectBox {
    const gap = 11;
    let x1 = 0;
    let y1 = 0;

    if (placement === 'bottom') {
      x1 = cx - w / 2;
      y1 = cy + gap;
    } else if (placement === 'top') {
      x1 = cx - w / 2;
      y1 = cy - gap - h;
    } else if (placement === 'right') {
      x1 = cx + gap;
      y1 = cy - h / 2;
    } else {
      x1 = cx - gap - w;
      y1 = cy - h / 2;
    }

    return {
      x1: x1 - margin,
      y1: y1 - margin,
      x2: x1 + w + margin,
      y2: y1 + h + margin
    };
  }

  private buildCityPopupHtml(city: Municipality): string {
    const isAburra = city.region === 'aburra';
    const rainVal = typeof city.rain === 'number' ? city.rain.toFixed(1) : '0.0';
    const dbz = mmhToDbz(city.rain || 0);
    const cat = getDbzCategory(dbz);
    const probVal =
      city.prob !== undefined && city.prob !== null && !Number.isNaN(city.prob) ? `${city.prob}%` : '--';
    const tempVal =
      city.temp !== undefined && city.temp !== null && city.temp !== '--' ? `${city.temp} °C` : '--';
    const humVal =
      city.humidity !== undefined && city.humidity !== null && city.humidity !== '--'
        ? `${city.humidity}%`
        : '--';
    const isDemo = city.reportTime === 'Simulado';
    const reportStr = isDemo ? 'Modo Demo' : city.reportTime ? `${city.reportTime} COT` : 'En vivo';

    const forecastHtml =
      city.forecast && city.forecast.length > 0
        ? `
          <div class="popup-forecast">
            <div class="popup-forecast-title">Próximas 3 horas</div>
            <div class="popup-forecast-grid">
              ${city.forecast
                .map(slot => {
                  const slotDbz = mmhToDbz(slot.rain);
                  const slotColor = slot.rain >= 0.15 ? getDbzCategory(slotDbz).color : '#94a3b8';
                  return `
                    <div class="popup-forecast-slot">
                      <span class="popup-forecast-hour">${slot.hour}</span>
                      <span class="popup-forecast-rain" style="color:${slotColor};">${slot.rain.toFixed(1)} mm</span>
                      <span class="popup-forecast-prob">${slot.prob}%</span>
                    </div>
                  `;
                })
                .join('')}
            </div>
          </div>
        `
        : '';

    return `
      <div class="gis-popup">
        <div class="gis-popup-header">
          <div class="gis-popup-title">${city.name}</div>
          <div class="gis-popup-coords">${isAburra ? 'Valle de Aburrá' : 'Oriente Antioqueño'} · ${city.alt} msnm</div>
        </div>
        <div class="gis-popup-grid">
          <div class="gis-popup-row">
            <span class="gis-popup-label">Precipitación</span>
            <strong class="gis-popup-value">${rainVal} mm/h</strong>
          </div>
          <div class="gis-popup-row">
            <span class="gis-popup-label">Reflectividad</span>
            <strong class="gis-popup-value" style="color:${cat.color};">${dbz} dBZ · ${cat.shortLabel}</strong>
          </div>
          <div class="gis-popup-row">
            <span class="gis-popup-label">Probabilidad</span>
            <strong class="gis-popup-value">${probVal}</strong>
          </div>
          <div class="gis-popup-row">
            <span class="gis-popup-label">Temp. / Humedad</span>
            <strong class="gis-popup-value">${tempVal} · ${humVal}</strong>
          </div>
        </div>
        ${forecastHtml}
        <div class="gis-popup-footer">
          <span class="gis-popup-label">Sincronización</span>
          <span class="gis-popup-sync ${isDemo ? 'is-demo' : ''}">
            <span class="${isDemo ? 'status-dot status-dot-demo' : 'live-pulse-dot'}" style="width:6px;height:6px;margin-right:4px;"></span>${reportStr}
          </span>
        </div>
      </div>
    `;
  }
}
