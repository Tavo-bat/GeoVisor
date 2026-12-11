/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { BASEMAPS } from '../data/municipalities.ts';
import type { BasemapId } from '../types/weather.ts';

export interface LayerPanelCallbacks {
  onToggleClouds: (visible: boolean) => void;
  onToggleAburra: (visible: boolean) => void;
  onToggleOriente: (visible: boolean) => void;
  onOpacityChange: (opacity: number) => void;
  onBasemapChange: (basemapId: BasemapId) => void;
  onSimulationToggle: (enabled: boolean) => void;
}

export class LayerPanelController {
  private callbacks: LayerPanelCallbacks;
  private activeBasemap: BasemapId = 'esri-dark';
  private basemapMenuOpen = false;

  constructor(callbacks: LayerPanelCallbacks) {
    this.callbacks = callbacks;
  }

  public init(): void {
    const layerWrapper = document.getElementById('layer-control-wrapper');
    const btnToggleLayers = document.getElementById('btn-toggle-layers');
    const floatingLayerPanel = document.getElementById('floating-layer-panel');

    if (btnToggleLayers && floatingLayerPanel) {
      btnToggleLayers.onclick = e => {
        e.stopPropagation();
        this.setPanelOpen(floatingLayerPanel.classList.contains('collapsed'));
      };

      document.addEventListener('click', e => {
        if (layerWrapper && !layerWrapper.contains(e.target as Node)) {
          this.setPanelOpen(false);
        }
      });
    }

    // Toggle: Precipitaciones
    const toggleClouds = document.getElementById('layer-toggle-clouds') as HTMLInputElement | null;
    if (toggleClouds) {
      toggleClouds.onchange = e => {
        this.callbacks.onToggleClouds((e.target as HTMLInputElement).checked);
      };
    }

    // Toggle: Marcadores Valle de Aburrá
    const toggleAburra = document.getElementById('layer-toggle-aburra') as HTMLInputElement | null;
    if (toggleAburra) {
      toggleAburra.onchange = e => {
        this.callbacks.onToggleAburra((e.target as HTMLInputElement).checked);
      };
    }

    // Toggle: Marcadores Oriente
    const toggleOriente = document.getElementById('layer-toggle-oriente') as HTMLInputElement | null;
    if (toggleOriente) {
      toggleOriente.onchange = e => {
        this.callbacks.onToggleOriente((e.target as HTMLInputElement).checked);
      };
    }

    // Slider: Opacidad de Precipitaciones
    const opSlider = document.getElementById('radar-opacity-slider') as HTMLInputElement | null;
    const opVal = document.getElementById('opacity-val');
    if (opSlider && opVal) {
      opSlider.oninput = e => {
        const val = (e.target as HTMLInputElement).value;
        opVal.textContent = `${val}%`;
        this.callbacks.onOpacityChange(parseInt(val, 10) / 100);
      };
    }

    // Toggle reubicado: Modo Simulación (Demo) dentro del panel de Capas
    const toggleSim = document.getElementById('layer-toggle-sim') as HTMLInputElement | null;
    if (toggleSim) {
      toggleSim.onchange = e => {
        const enabled = (e.target as HTMLInputElement).checked;
        this.syncSimulationBadge(enabled);
        this.callbacks.onSimulationToggle(enabled);
      };
    }

    // Botón rápido dentro de la insignia visible de Modo Demo para volver a tiempo real
    const btnExitDemo = document.getElementById('btn-exit-demo');
    if (btnExitDemo) {
      btnExitDemo.onclick = () => {
        this.setSimulationChecked(false);
        this.callbacks.onSimulationToggle(false);
      };
    }

    // Selector personalizado oscuro de Mapa Base (5 mapas del README)
    this.initCustomBasemapSelector();
  }

  public setPanelOpen(open: boolean): void {
    const floatingLayerPanel = document.getElementById('floating-layer-panel');
    const btnToggleLayers = document.getElementById('btn-toggle-layers');
    if (!floatingLayerPanel || !btnToggleLayers) return;

    floatingLayerPanel.classList.toggle('collapsed', !open);
    btnToggleLayers.classList.toggle('active', open);
    btnToggleLayers.setAttribute('aria-expanded', String(open));

    if (!open) {
      this.setBasemapMenuOpen(false);
    }
  }

  public setSimulationChecked(enabled: boolean): void {
    const toggleSim = document.getElementById('layer-toggle-sim') as HTMLInputElement | null;
    if (toggleSim) {
      toggleSim.checked = enabled;
    }
    this.syncSimulationBadge(enabled);
  }

  private syncSimulationBadge(enabled: boolean): void {
    const demoBanner = document.getElementById('demo-mode-banner');
    if (demoBanner) {
      demoBanner.classList.toggle('visible', enabled);
      demoBanner.setAttribute('aria-hidden', String(!enabled));
    }
  }

  private initCustomBasemapSelector(): void {
    const trigger = document.getElementById('basemap-dropdown-trigger');
    const menu = document.getElementById('basemap-dropdown-menu');
    const container = document.getElementById('basemap-select-custom');
    if (!trigger || !menu || !container) return;

    this.renderBasemapOptions(menu);
    this.updateBasemapTriggerLabel();

    trigger.onclick = e => {
      e.stopPropagation();
      this.setBasemapMenuOpen(!this.basemapMenuOpen);
    };

    trigger.onkeydown = e => {
      if (e.key === 'Escape') {
        this.setBasemapMenuOpen(false);
      } else if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
        if (!this.basemapMenuOpen) {
          e.preventDefault();
          this.setBasemapMenuOpen(true);
        }
      }
    };

    document.addEventListener('click', e => {
      if (!container.contains(e.target as Node)) {
        this.setBasemapMenuOpen(false);
      }
    });
  }

  private setBasemapMenuOpen(open: boolean): void {
    const trigger = document.getElementById('basemap-dropdown-trigger');
    const menu = document.getElementById('basemap-dropdown-menu');
    this.basemapMenuOpen = open;
    if (menu) menu.classList.toggle('open', open);
    if (trigger) {
      trigger.classList.toggle('open', open);
      trigger.setAttribute('aria-expanded', String(open));
    }
  }

  private renderBasemapOptions(menu: HTMLElement): void {
    menu.innerHTML = '';

    BASEMAPS.forEach(bm => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `basemap-option${bm.id === this.activeBasemap ? ' selected' : ''}`;
      btn.setAttribute('role', 'option');
      btn.setAttribute('aria-selected', String(bm.id === this.activeBasemap));
      btn.dataset.basemapId = bm.id;

      btn.innerHTML = `
        <span class="basemap-swatch" style="background: ${bm.swatchGradient};"></span>
        <span class="basemap-option-text">
          <span class="basemap-option-name">${bm.name}</span>
          <span class="basemap-option-sub">${bm.subtitle}</span>
        </span>
        <svg class="basemap-check" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M5 13l4 4L19 7"/>
        </svg>
      `;

      btn.onclick = e => {
        e.stopPropagation();
        this.selectBasemap(bm.id);
      };

      menu.appendChild(btn);
    });
  }

  private selectBasemap(basemapId: BasemapId): void {
    this.activeBasemap = basemapId;
    this.updateBasemapTriggerLabel();

    const menu = document.getElementById('basemap-dropdown-menu');
    if (menu) {
      menu.querySelectorAll('.basemap-option').forEach(el => {
        const isSelected = (el as HTMLElement).dataset.basemapId === basemapId;
        el.classList.toggle('selected', isSelected);
        el.setAttribute('aria-selected', String(isSelected));
      });
    }

    this.setBasemapMenuOpen(false);
    this.callbacks.onBasemapChange(basemapId);
  }

  private updateBasemapTriggerLabel(): void {
    const def = BASEMAPS.find(b => b.id === this.activeBasemap) || BASEMAPS[0];
    const swatchEl = document.getElementById('basemap-active-swatch');
    const nameEl = document.getElementById('basemap-active-name');

    if (swatchEl) swatchEl.style.background = def.swatchGradient;
    if (nameEl) nameEl.textContent = def.name;
  }
}
