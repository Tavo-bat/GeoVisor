/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import './index.css';
import { MUNICIPALITIES } from './data/municipalities.ts';
import {
  fetchOpenMeteoData,
  getCitySnapshotAtFrame,
  loadCachedWeather,
  WEATHER_CACHE_TTL_MS,
  type WeatherFetchResult
} from './services/openMeteo.ts';
import type { TimelineStepMeta } from './types/weather.ts';
import { LayerPanelController } from './ui/layerPanel.ts';
import { initCollapsibleLegend } from './ui/legend.ts';
import { GeoMapManager } from './ui/mapManager.ts';
import {
  showToast,
  updateHeaderFreshnessTooltip,
  updateSyncIndicators
} from './ui/notifications.ts';
import { initPwaSupport } from './ui/pwaInstall.ts';
import { SidebarController } from './ui/sidebar.ts';
import { RadarTimelineController } from './ui/timeline.ts';

const AUTO_REFRESH_INTERVAL_MS = WEATHER_CACHE_TTL_MS; // 15 minutos
const MANUAL_REFRESH_COOLDOWN_MS = 60 * 1000;          // 60 segundos entre clics manuales
const FRESHNESS_TICK_MS = 30 * 1000;

const mapManager = new GeoMapManager();

let isFetching = false;
let hasLiveDataset = false;
let isShowingCachedFallback = false;
let activeFrameIndex = 0;
let lastRainingCount = 0;
let lastTimeDisplay = '';
let lastCompactTime = '';
let lastFetchedAt: number | null = null;
let lastAttemptAt: number | null = null;

function closeMobileMenuDrawer(): void {
  const mobileDrawer = document.getElementById('mobile-menu-drawer');
  const btnHamburger = document.getElementById('btn-hamburger');
  const iconHam = document.getElementById('icon-hamburger');
  const iconHamClose = document.getElementById('icon-hamburger-close');
  if (!mobileDrawer) return;
  mobileDrawer.classList.remove('open');
  if (btnHamburger) btnHamburger.classList.remove('active');
  if (iconHam) iconHam.style.display = 'block';
  if (iconHamClose) iconHamClose.style.display = 'none';
}

const sidebar = new SidebarController({
  onSelectCity: city => {
    mapManager.focusCity(city);
  },
  onToggleVisibility: isOpen => {
    if (isOpen) {
      mapManager.closePopup();
      layerPanel.setPanelOpen(false);
      closeMobileMenuDrawer();
    }
    mapManager.invalidateSize(280);
  }
});

const timeline = new RadarTimelineController({
  onFrameChange: (frameIndex, stepMeta) => {
    applyTimelineFrame(frameIndex, stepMeta);
  }
});

const layerPanel = new LayerPanelController({
  onToggleClouds: visible => mapManager.setCloudsVisible(visible),
  onToggleAburra: visible => mapManager.setAburraVisible(visible),
  onToggleOriente: visible => mapManager.setOrienteVisible(visible),
  onOpacityChange: opacity => mapManager.setCloudOpacity(opacity),
  onBasemapChange: basemapId => mapManager.setBasemap(basemapId),
  onOpenChange: isOpen => {
    if (isOpen) {
      mapManager.closePopup();
      closeMobileMenuDrawer();
    }
  }
});

function countRainingAtFrame(frameIndex: number): number {
  let count = 0;
  MUNICIPALITIES.forEach(city => {
    const snap = getCitySnapshotAtFrame(city, frameIndex);
    if (snap.rain >= 0.15) count++;
  });
  return count;
}

function formatFreshnessText(): string {
  if (!hasLiveDataset) {
    return isFetching ? 'Sincronizando...' : 'Datos no disponibles';
  }
  if (isShowingCachedFallback) {
    return lastTimeDisplay ? `Último reporte · ${lastTimeDisplay}` : 'Último reporte guardado';
  }
  if (!lastFetchedAt) return 'Sincronizando...';
  const elapsedMin = Math.floor((Date.now() - lastFetchedAt) / 60000);
  if (elapsedMin < 1) return 'Actualizado ahora';
  if (elapsedMin === 1) return 'Actualizado hace 1 min';
  return `Actualizado hace ${elapsedMin} min`;
}

function refreshFreshnessUI(): void {
  const text = formatFreshnessText();
  sidebar.updateFreshnessText(text);
  const tooltip = !hasLiveDataset
    ? 'Datos no disponibles'
    : isShowingCachedFallback
      ? `Último reporte · ${lastTimeDisplay}`
      : activeFrameIndex > 0
        ? `Pronóstico horario Open-Meteo · ${text}`
        : `Open-Meteo en vivo · ${text}`;
  updateHeaderFreshnessTooltip(tooltip);
}

function applyTimelineFrame(frameIndex: number, stepMeta: TimelineStepMeta): void {
  activeFrameIndex = frameIndex;

  const rainingAtFrame = countRainingAtFrame(frameIndex);
  const isForecast = frameIndex > 0;
  const frameTimeDisplay = isForecast ? `${stepMeta.hourLabel} COT` : lastTimeDisplay;
  const frameCompactTime = isForecast ? stepMeta.hourLabel : lastCompactTime;
  const baseStatus = isForecast ? 'forecast' : isShowingCachedFallback ? 'cached' : 'live';

  mapManager.renderWeatherFrame(frameIndex);
  sidebar.setFrameContext(frameIndex);
  sidebar.updateSummary(rainingAtFrame, frameTimeDisplay, baseStatus);
  sidebar.renderList();

  updateSyncIndicators({
    status: baseStatus,
    timeDisplay: frameTimeDisplay,
    compactTime: frameCompactTime,
    tooltip: isForecast
      ? `Pronóstico horario Open-Meteo (+${frameIndex}h) · ${formatFreshnessText()}`
      : isShowingCachedFallback
        ? `Último reporte · ${lastTimeDisplay}`
        : `Open-Meteo en vivo · ${formatFreshnessText()}`,
    rainingCount: rainingAtFrame,
    totalCities: MUNICIPALITIES.length
  });
}

function applyLiveResult(result: WeatherFetchResult, asCachedFallback = false): void {
  hasLiveDataset = true;
  isShowingCachedFallback = asCachedFallback;
  lastFetchedAt = result.savedAt;
  lastRainingCount = result.rainingCount;
  lastTimeDisplay = result.timeDisplay;
  lastCompactTime = result.compactTime;

  if (result.timelineSteps.length > 0) {
    timeline.setSteps(result.timelineSteps);
  }

  const activeStep = timeline.getActiveStep();
  const frameIdx = timeline.getActiveIndex();
  activeFrameIndex = frameIdx;

  if (frameIdx > 0) {
    applyTimelineFrame(frameIdx, activeStep);
  } else {
    const mode = asCachedFallback ? 'cached' : 'live';
    mapManager.renderWeatherFrame(0);
    sidebar.setFrameContext(0);
    sidebar.updateSummary(result.rainingCount, result.timeDisplay, mode);
    sidebar.renderList();

    updateSyncIndicators({
      status: mode,
      timeDisplay: result.timeDisplay,
      compactTime: result.compactTime,
      tooltip: asCachedFallback
        ? `Último reporte · ${result.timeDisplay}`
        : `Open-Meteo en vivo · ${formatFreshnessText()}`,
      rainingCount: result.rainingCount,
      totalCities: MUNICIPALITIES.length
    });
  }

  refreshFreshnessUI();
}

async function syncWeatherData(isManual = false): Promise<void> {
  if (isFetching) return;
  isFetching = true;
  lastAttemptAt = Date.now();

  updateSyncIndicators({
    status: 'syncing',
    timeDisplay: lastTimeDisplay,
    compactTime: '...',
    tooltip: 'Actualizando pronóstico...',
    rainingCount: lastRainingCount,
    totalCities: MUNICIPALITIES.length
  });

  try {
    const result = await fetchOpenMeteoData();
    applyLiveResult(result, false);
  } catch (err) {
    console.warn('[GeoVisor] No se pudo actualizar desde Open-Meteo:', err);

    // Si aún no hay datos en memoria, rescatar el último reporte guardado en localStorage
    if (!hasLiveDataset) {
      const fallbackCache = loadCachedWeather(true);
      if (fallbackCache) {
        applyLiveResult(fallbackCache.result, true);
        if (isManual) {
          showToast(`Mostrando el último reporte guardado (${fallbackCache.result.compactTime} COT).`);
        }
        return;
      }
    }

    if (hasLiveDataset) {
      isShowingCachedFallback = true;
      const frameIdx = timeline.getActiveIndex();
      if (frameIdx > 0) {
        applyTimelineFrame(frameIdx, timeline.getActiveStep());
      } else {
        sidebar.updateSummary(lastRainingCount, lastTimeDisplay, 'cached');
        updateSyncIndicators({
          status: 'cached',
          timeDisplay: lastTimeDisplay,
          compactTime: lastCompactTime,
          tooltip: `Último reporte · ${lastTimeDisplay}`,
          rainingCount: lastRainingCount,
          totalCities: MUNICIPALITIES.length
        });
      }
      refreshFreshnessUI();

      if (isManual) {
        showToast(
          lastCompactTime
            ? `Mostrando el último reporte guardado (${lastCompactTime} COT).`
            : 'Mostrando el último reporte guardado.'
        );
      }
    } else {
      isShowingCachedFallback = false;
      sidebar.updateSummary(0, '', 'unavailable');
      sidebar.renderList();
      updateSyncIndicators({
        status: 'unavailable',
        timeDisplay: '',
        compactTime: '',
        tooltip: 'Datos no disponibles',
        rainingCount: 0,
        totalCities: MUNICIPALITIES.length
      });
      refreshFreshnessUI();

      if (isManual) {
        showToast('Datos no disponibles por el momento. Intenta de nuevo en un minuto.');
      }
    }
  } finally {
    isFetching = false;
  }
}

function wireNavigationAndControls(): void {
  const btnZoomAll = document.getElementById('btn-zoom-all');
  const btnZoomAburra = document.getElementById('btn-zoom-aburra');
  const btnZoomOriente = document.getElementById('btn-zoom-oriente');

  if (btnZoomAll) btnZoomAll.onclick = () => mapManager.flyToAntioquia();
  if (btnZoomAburra) btnZoomAburra.onclick = () => mapManager.flyToAburra();
  if (btnZoomOriente) btnZoomOriente.onclick = () => mapManager.flyToOriente();

  const gpsBtn = document.getElementById('btn-gps');
  const gpsLabel = document.getElementById('label-gps');
  if (gpsBtn && gpsLabel) {
    gpsBtn.onclick = () => {
      mapManager.locateUser(locating => {
        gpsLabel.textContent = locating ? 'Buscando...' : 'Mi GPS';
        gpsBtn.style.opacity = locating ? '0.72' : '1';
      });
    };
  }

  const triggerRefresh = () => {
    if (isFetching) return;

    const now = Date.now();
    const referenceTs = !isShowingCachedFallback && lastFetchedAt ? lastFetchedAt : lastAttemptAt;
    if (referenceTs) {
      const elapsed = now - referenceTs;
      if (elapsed < MANUAL_REFRESH_COOLDOWN_MS) {
        const waitSec = Math.max(1, Math.ceil((MANUAL_REFRESH_COOLDOWN_MS - elapsed) / 1000));
        showToast(
          hasLiveDataset
            ? `Los datos ya están recientes. Disponible en ${waitSec} s.`
            : `Intenta nuevamente en ${waitSec} s.`
        );
        return;
      }
    }

    timeline.resetToLive(false);
    activeFrameIndex = 0;
    syncWeatherData(true);
  };

  const btnRefreshData = document.getElementById('btn-refresh-data');
  const bannerRefresh = document.getElementById('btn-banner-refresh');
  const btnReloadHeader = document.getElementById('btn-reload-page');

  if (btnRefreshData) btnRefreshData.onclick = triggerRefresh;
  if (bannerRefresh) bannerRefresh.onclick = triggerRefresh;
  if (btnReloadHeader) {
    btnReloadHeader.onclick = e => {
      e.preventDefault();
      triggerRefresh();
    };
  }

  const btnHamburger = document.getElementById('btn-hamburger');
  const mobileDrawer = document.getElementById('mobile-menu-drawer');
  const iconHam = document.getElementById('icon-hamburger');
  const iconHamClose = document.getElementById('icon-hamburger-close');

  if (btnHamburger && mobileDrawer) {
    btnHamburger.onclick = e => {
      e.stopPropagation();
      const isOpen = mobileDrawer.classList.toggle('open');
      btnHamburger.classList.toggle('active', isOpen);
      if (iconHam) iconHam.style.display = isOpen ? 'none' : 'block';
      if (iconHamClose) iconHamClose.style.display = isOpen ? 'block' : 'none';
      if (isOpen) {
        mapManager.closePopup();
        layerPanel.setPanelOpen(false);
      }
    };

    document.addEventListener('click', e => {
      if (!mobileDrawer.contains(e.target as Node) && !btnHamburger.contains(e.target as Node)) {
        closeMobileMenuDrawer();
      }
    });
  }

  const mobZoomAll = document.getElementById('mob-zoom-all');
  const mobZoomAburra = document.getElementById('mob-zoom-aburra');
  const mobZoomOriente = document.getElementById('mob-zoom-oriente');
  const mobToggleSidebar = document.getElementById('mob-toggle-sidebar');
  const mobBtnRefresh = document.getElementById('mob-btn-refresh');

  if (mobZoomAll) {
    mobZoomAll.onclick = () => {
      mapManager.flyToAntioquia();
      closeMobileMenuDrawer();
    };
  }
  if (mobZoomAburra) {
    mobZoomAburra.onclick = () => {
      mapManager.flyToAburra();
      closeMobileMenuDrawer();
    };
  }
  if (mobZoomOriente) {
    mobZoomOriente.onclick = () => {
      mapManager.flyToOriente();
      closeMobileMenuDrawer();
    };
  }
  if (mobToggleSidebar) {
    mobToggleSidebar.onclick = () => {
      sidebar.setOpen(true);
      closeMobileMenuDrawer();
    };
  }
  if (mobBtnRefresh) {
    mobBtnRefresh.onclick = () => {
      triggerRefresh();
      closeMobileMenuDrawer();
    };
  }
}

function bootstrap(): void {
  mapManager.init();
  sidebar.init();
  layerPanel.init();
  timeline.init();
  initCollapsibleLegend();
  wireNavigationAndControls();

  initPwaSupport({
    onConnectivityChange: online => {
      if (!online) {
        if (hasLiveDataset) {
          isShowingCachedFallback = true;
          sidebar.updateSummary(lastRainingCount, lastTimeDisplay, 'cached');
          updateSyncIndicators({
            status: 'cached',
            timeDisplay: lastTimeDisplay,
            compactTime: lastCompactTime,
            tooltip: `Último reporte · ${lastTimeDisplay}`,
            rainingCount: lastRainingCount,
            totalCities: MUNICIPALITIES.length
          });
        } else {
          sidebar.updateSummary(0, '', 'unavailable');
          updateSyncIndicators({
            status: 'unavailable',
            timeDisplay: '',
            compactTime: '',
            tooltip: 'Datos no disponibles',
            rainingCount: 0,
            totalCities: MUNICIPALITIES.length
          });
        }
        refreshFreshnessUI();
      } else if (
        !timeline.isPlaying() &&
        (!lastFetchedAt || Date.now() - lastFetchedAt >= WEATHER_CACHE_TTL_MS)
      ) {
        syncWeatherData(false);
      }
    }
  });

  // Carga inicial con caché inteligente (TTL 15 min)
  const cached = loadCachedWeather(true);
  if (cached && cached.isFresh) {
    applyLiveResult(cached.result, false);
  } else {
    if (cached) {
      // Pintar el último reporte guardado de inmediato mientras se refresca silenciosamente
      applyLiveResult(cached.result, true);
    }
    syncWeatherData(false);
  }

  // Auto-refresco silencioso cada 15 minutos (pausado si pestaña oculta o reproduciendo timeline)
  setInterval(() => {
    if (document.hidden || timeline.isPlaying() || !navigator.onLine) {
      return;
    }
    if (lastFetchedAt && Date.now() - lastFetchedAt < WEATHER_CACHE_TTL_MS) {
      return;
    }
    syncWeatherData(false);
  }, AUTO_REFRESH_INTERVAL_MS);

  // Indicador sutil de frescura ("Actualizado hace X min")
  setInterval(() => {
    if (!document.hidden) {
      refreshFreshnessUI();
    }
  }, FRESHNESS_TICK_MS);

  // Al volver a la pestaña, actualizar solo si el caché venció (>= 15 min)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    refreshFreshnessUI();
    if (timeline.isPlaying() || !navigator.onLine) return;
    if (!lastFetchedAt || Date.now() - lastFetchedAt >= WEATHER_CACHE_TTL_MS) {
      syncWeatherData(false);
    }
  });
}

if (document.readyState === 'loading') {
  window.addEventListener('DOMContentLoaded', bootstrap);
} else {
  bootstrap();
}
