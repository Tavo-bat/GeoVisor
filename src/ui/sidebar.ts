/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { MUNICIPALITIES } from '../data/municipalities.ts';
import type { Municipality, RegionFilter } from '../types/weather.ts';
import { getDbzCategory, mmhToDbz } from '../utils/radar.ts';

export interface SidebarCallbacks {
  onSelectCity: (city: Municipality) => void;
  onToggleVisibility: () => void;
}

export class SidebarController {
  private callbacks: SidebarCallbacks;
  private currentFilter: RegionFilter = 'all';
  private searchQuery = '';

  constructor(callbacks: SidebarCallbacks) {
    this.callbacks = callbacks;
  }

  public init(): void {
    const sidebar = document.getElementById('gis-sidebar');
    const toggleSidebarBtn = document.getElementById('btn-toggle-sidebar');
    const btnCloseSidebar = document.getElementById('btn-close-sidebar');

    if (sidebar) sidebar.classList.add('collapsed');
    if (toggleSidebarBtn) toggleSidebarBtn.classList.remove('active');

    if (toggleSidebarBtn && sidebar) {
      toggleSidebarBtn.onclick = () => {
        this.setOpen(sidebar.classList.contains('collapsed'));
      };
    }

    if (btnCloseSidebar) {
      btnCloseSidebar.onclick = () => {
        this.setOpen(false);
      };
    }

    // Buscador en tiempo real
    const searchInput = document.getElementById('city-search-input') as HTMLInputElement | null;
    if (searchInput) {
      searchInput.oninput = e => {
        this.searchQuery = (e.target as HTMLInputElement).value || '';
        this.renderList();
      };
    }

    // Pestañas de filtro
    document.querySelectorAll('.filter-tab').forEach(tab => {
      (tab as HTMLElement).onclick = () => {
        document.querySelectorAll('.filter-tab').forEach(t => t.classList.remove('active'));
        tab.classList.add('active');
        this.currentFilter = (tab.getAttribute('data-filter') as RegionFilter) || 'all';
        this.renderList();
      };
    });
  }

  public setOpen(open: boolean): void {
    const sidebar = document.getElementById('gis-sidebar');
    const toggleSidebarBtn = document.getElementById('btn-toggle-sidebar');
    if (!sidebar) return;

    sidebar.classList.toggle('collapsed', !open);
    if (toggleSidebarBtn) {
      toggleSidebarBtn.classList.toggle('active', open);
    }
    this.callbacks.onToggleVisibility();
  }

  public closeIfMobile(): void {
    if (window.innerWidth <= 900) {
      const sidebar = document.getElementById('gis-sidebar');
      if (sidebar && !sidebar.classList.contains('collapsed')) {
        this.setOpen(false);
      }
    }
  }

  public updateSummary(rainingCount: number, timeDisplay: string, isSimulated: boolean): void {
    const bannerCount = document.getElementById('summary-rain-count');
    const bannerTime = document.getElementById('summary-update-time');
    const bannerIcon = document.getElementById('summary-rain-icon');

    if (bannerCount) {
      if (isSimulated) {
        bannerCount.textContent = `Tormenta demo en ${rainingCount} de ${MUNICIPALITIES.length} municipios`;
      } else {
        bannerCount.textContent =
          rainingCount > 0
            ? `Lluvia activa en ${rainingCount} de ${MUNICIPALITIES.length} municipios`
            : `Sin lluvias activas en los ${MUNICIPALITIES.length} municipios`;
      }
    }

    if (bannerTime) {
      bannerTime.textContent = isSimulated
        ? 'Frente convectivo SIATA (Demostración)'
        : `Open-Meteo · Boletín ${timeDisplay}`;
    }

    if (bannerIcon) {
      bannerIcon.textContent = isSimulated ? '⚡' : rainingCount > 0 ? '🌧️' : '☀️';
    }

    const rainingTab = document.querySelector('.filter-tab[data-filter="raining"]');
    if (rainingTab) {
      rainingTab.textContent = rainingCount > 0 ? `Lloviendo (${rainingCount})` : 'Lloviendo';
    }
  }

  public renderList(): void {
    const container = document.getElementById('cities-list-container');
    if (!container) return;

    container.innerHTML = '';

    let list = [...MUNICIPALITIES];
    if (this.currentFilter === 'aburra') {
      list = list.filter(c => c.region === 'aburra');
    } else if (this.currentFilter === 'oriente') {
      list = list.filter(c => c.region === 'oriente');
    } else if (this.currentFilter === 'raining') {
      list = list.filter(c => c.rain >= 0.15);
    }

    if (this.searchQuery.trim() !== '') {
      const q = this.searchQuery
        .trim()
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
      list = list.filter(c =>
        c.name
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .includes(q)
      );
    }

    list.sort((a, b) => b.rain - a.rain || a.name.localeCompare(b.name));

    if (list.length === 0) {
      container.innerHTML = `
        <div class="cities-empty-state">
          Sin municipios que coincidan con la búsqueda o filtro
        </div>
      `;
      return;
    }

    list.forEach(city => {
      const isRaining = city.rain >= 0.15;
      const dbz = mmhToDbz(city.rain);
      const cat = getDbzCategory(dbz);

      let badgeStyle = `background: rgba(148, 163, 184, 0.14); color: var(--text-dim); border: 1px solid var(--border-subtle);`;
      if (dbz >= 52) {
        badgeStyle = `background: rgba(244, 114, 182, 0.22); color: #f472b6; border: 1px solid rgba(244, 114, 182, 0.55);`;
      } else if (dbz >= 48) {
        badgeStyle = `background: rgba(147, 51, 234, 0.22); color: #c084fc; border: 1px solid rgba(147, 51, 234, 0.55);`;
      } else if (dbz >= 38) {
        badgeStyle = `background: rgba(220, 38, 38, 0.22); color: #f87171; border: 1px solid rgba(220, 38, 38, 0.45);`;
      } else if (dbz >= 26) {
        badgeStyle = `background: rgba(234, 179, 8, 0.2); color: #facc15; border: 1px solid rgba(234, 179, 8, 0.45);`;
      } else if (dbz >= 16) {
        badgeStyle = `background: rgba(16, 185, 129, 0.2); color: #34d399; border: 1px solid rgba(16, 185, 129, 0.55);`;
      } else if (isRaining) {
        badgeStyle = `background: rgba(2, 132, 199, 0.2); color: #38bdf8; border: 1px solid rgba(2, 132, 199, 0.45);`;
      }

      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'city-card-item';
      card.id = `city-item-${city.id}`;
      card.innerHTML = `
        <div class="city-main-info">
          <div class="city-title-row">
            <span class="city-title">${city.name}</span>
            <span class="city-region-tag">${city.region === 'aburra' ? 'Valle' : 'Oriente'}</span>
          </div>
          <div class="city-weather-row">
            <span>${city.temp}°C</span>
            <span>· Prob. ${city.prob}%</span>
            ${city.rain > 0.05 ? `<span style="color:${cat.color}; font-weight:600;">· ${dbz} dBZ</span>` : ''}
          </div>
        </div>
        <div class="rain-badge-pill" style="${badgeStyle}">
          ${city.rain.toFixed(1)} mm/h
        </div>
      `;

      card.onclick = () => {
        document.querySelectorAll('.city-card-item').forEach(c => c.classList.remove('active-focus'));
        card.classList.add('active-focus');
        this.closeIfMobile();
        this.callbacks.onSelectCity(city);
      };

      container.appendChild(card);
    });
  }
}
