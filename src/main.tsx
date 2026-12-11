/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import './index.css';
import { MUNICIPALITIES } from './data/municipalities.ts';
import {
  applySimulatedStormData,
  fetchOpenMeteoData
} from './services/openMeteo.ts';
import { LayerPanelController } from './ui/layerPanel.ts';
import { initCollapsibleLegend } from './ui/legend.ts';
import { GeoMapManager } from './ui/mapManager.ts';
import { showToast, updateSyncIndicators } from './ui/notifications.ts';
import { initPwaSupport } from './ui/pwaInstall.ts';
import { SidebarController } from './ui/sidebar.ts';

const mapManager = new GeoMapManager();

let isSimulated = false;
let isFetching = false;
let lastRainingCount = 0;
let lastTimeDisplay = '--:--';

const sidebar = new SidebarController({
  onSelectCity: city => {
    mapManager.focusCity(city);
  },
  onToggleVisibility: () => {
    mapManager.invalidateSize(280);
  }
});

const layerPanel = new LayerPanelController({
  onToggleClouds: visible => mapManager.setCloudsVisible(visible),
  onToggleAburra: visible => mapManager.setAburraVisible(visible),
  onToggleOriente: visible => mapManager.setOrienteVisible(visible),
  onOpacityChange: opacity => mapManager.setCloudOpacity(opacity),
  onBasemapChange: basemapId => mapManager.setBasemap(basemapId),
  onSimulationToggle: enabled => {
    isSimulated = enabled;
    if (isSimulated) {
      applySimulation();
      showToast('Modo Simulación (Demo) activo: frente convectivo ficticio.');
    } else {
      syncWeatherData();
    }
  }
});

function applySimulation(): void {
  const result = applySimulatedStormData();
  lastRainingCount = result.rainingCount;
  lastTimeDisplay = result.timeDisplay;

  mapManager.updateCloudOverlay();
  mapManager.updateMarkerIcons();
  sidebar.updateSummary(result.rainingCount, result.timeDisplay, true);
  sidebar.renderList();

  updateSyncIndicators({
    status: 'simulated',
    timeDisplay: result.timeDisplay,
    rainingCount: result.rainingCount,
    totalCities: MUNICIPALITIES.length
  });
}

async function syncWeatherData(): Promise<void> {
  if (isSimulated) {
    applySimulation();
    return;
  }

  if (isFetching) return;
  isFetching = true;

  updateSyncIndicators({
    status: 'syncing',
    timeDisplay: lastTimeDisplay,
    rainingCount: lastRainingCount,
    totalCities: MUNICIPALITIES.length
  });

  try {
    const result = await fetchOpenMeteoData();
    lastRainingCount = result.rainingCount;
    lastTimeDisplay = result.timeDisplay;

    mapManager.updateCloudOverlay();
    mapManager.updateMarkerIcons();
    sidebar.updateSummary(result.rainingCount, result.timeDisplay, false);
    sidebar.renderList();

    updateSyncIndicators({
      status: 'live',
      timeDisplay: result.timeDisplay,
      rainingCount: result.rainingCount,
      totalCities: MUNICIPALITIES.length
    });
  } catch (err) {
    console.error('Error al actualizar meteorología:', err);
    updateSyncIndicators({
      status: navigator.onLine ? 'error' : 'offline',
      timeDisplay: lastTimeDisplay,
      rainingCount: lastRainingCount,
      totalCities: MUNICIPALITIES.length
    });
    showToast('Error al conectar con Open-Meteo. Reintenta en unos segundos.');
  } finally {
    isFetching = false;
  }
}

function wireNavigationAndControls(): void {
  // Presets de enfoque geográfico
  const btnZoomAll = document.getElementById('btn-zoom-all');
  const btnZoomAburra = document.getElementById('btn-zoom-aburra');
  const btnZoomOriente = document.getElementById('btn-zoom-oriente');

  if (btnZoomAll) btnZoomAll.onclick = () => mapManager.flyToAntioquia();
  if (btnZoomAburra) btnZoomAburra.onclick = () => mapManager.flyToAburra();
  if (btnZoomOriente) btnZoomOriente.onclick = () => mapManager.flyToOriente();

  // Botón GPS flotante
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

  // Botones de refresco (sin toast invasivo: el feedback vive en el header y los spinners)
  const triggerRefresh = () => {
    if (isSimulated) {
      showToast('Modo Demo activo. Desactívalo en Capas para sincronizar Open-Meteo.');
      applySimulation();
      return;
    }
    syncWeatherData();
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

  // Menú hamburguesa móvil
  const btnHamburger = document.getElementById('btn-hamburger');
  const mobileDrawer = document.getElementById('mobile-menu-drawer');
  const iconHam = document.getElementById('icon-hamburger');
  const iconHamClose = document.getElementById('icon-hamburger-close');

  const closeMobileDrawer = () => {
    if (!mobileDrawer) return;
    mobileDrawer.classList.remove('open');
    if (btnHamburger) btnHamburger.classList.remove('active');
    if (iconHam) iconHam.style.display = 'block';
    if (iconHamClose) iconHamClose.style.display = 'none';
  };

  if (btnHamburger && mobileDrawer) {
    btnHamburger.onclick = e => {
      e.stopPropagation();
      const isOpen = mobileDrawer.classList.toggle('open');
      btnHamburger.classList.toggle('active', isOpen);
      if (iconHam) iconHam.style.display = isOpen ? 'none' : 'block';
      if (iconHamClose) iconHamClose.style.display = isOpen ? 'block' : 'none';
    };

    document.addEventListener('click', e => {
      if (!mobileDrawer.contains(e.target as Node) && !btnHamburger.contains(e.target as Node)) {
        closeMobileDrawer();
      }
    });
  }

  // Acciones dentro del cajón móvil
  const mobZoomAll = document.getElementById('mob-zoom-all');
  const mobZoomAburra = document.getElementById('mob-zoom-aburra');
  const mobZoomOriente = document.getElementById('mob-zoom-oriente');
  const mobToggleSidebar = document.getElementById('mob-toggle-sidebar');
  const mobToggleLayers = document.getElementById('mob-toggle-layers');
  const mobBtnRefresh = document.getElementById('mob-btn-refresh');

  if (mobZoomAll) {
    mobZoomAll.onclick = () => {
      mapManager.flyToAntioquia();
      closeMobileDrawer();
    };
  }
  if (mobZoomAburra) {
    mobZoomAburra.onclick = () => {
      mapManager.flyToAburra();
      closeMobileDrawer();
    };
  }
  if (mobZoomOriente) {
    mobZoomOriente.onclick = () => {
      mapManager.flyToOriente();
      closeMobileDrawer();
    };
  }
  if (mobToggleSidebar) {
    mobToggleSidebar.onclick = () => {
      sidebar.setOpen(true);
      closeMobileDrawer();
    };
  }
  if (mobToggleLayers) {
    mobToggleLayers.onclick = () => {
      layerPanel.setPanelOpen(true);
      closeMobileDrawer();
    };
  }
  if (mobBtnRefresh) {
    mobBtnRefresh.onclick = () => {
      triggerRefresh();
      closeMobileDrawer();
    };
  }
}

function bootstrap(): void {
  mapManager.init();
  sidebar.init();
  layerPanel.init();
  initCollapsibleLegend();
  wireNavigationAndControls();

  initPwaSupport({
    onConnectivityChange: online => {
      if (!online) {
        updateSyncIndicators({
          status: 'offline',
          timeDisplay: lastTimeDisplay,
          rainingCount: lastRainingCount,
          totalCities: MUNICIPALITIES.length
        });
      } else if (!isSimulated) {
        syncWeatherData();
      }
    }
  });

  // Carga inicial de datos desde Open-Meteo
  syncWeatherData();

  // Auto-refresco cada 5 minutos
  setInterval(() => {
    if (!isSimulated && navigator.onLine) {
      syncWeatherData();
    }
  }, 5 * 60 * 1000);

  // Sincronización automática al regresar a la pestaña
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && !isSimulated && navigator.onLine) {
      syncWeatherData();
    }
  });
}

if (document.readyState === 'loading') {
  window.addEventListener('DOMContentLoaded', bootstrap);
} else {
  bootstrap();
}
