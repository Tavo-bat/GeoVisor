/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { MUNICIPALITIES } from '../data/municipalities.ts';
import { getCitySnapshotAtFrame } from '../services/openMeteo.ts';
import type {
  Municipality,
  RegionFilter,
  SortMode
} from '../types/weather.ts';
import { getDbzCategory, mmhToDbz } from '../utils/radar.ts';
import { getWmoWeatherInfo, isNightHour } from '../utils/weatherCodes.ts';

export interface SidebarCallbacks {
  onSelectCity: (city: Municipality) => void;
  onToggleVisibility: (isOpen: boolean) => void;
}

const FAVORITES_STORAGE_KEY = 'geovisor_favorite_cities';

function loadFavoriteIds(): Set<string> {
  try {
    const raw = localStorage.getItem(FAVORITES_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return new Set(parsed.filter(v => typeof v === 'string'));
    }
  } catch {
    // Ignorar errores de almacenamiento privado
  }
  return new Set();
}

function saveFavoriteIds(ids: Set<string>): void {
  try {
    localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify([...ids]));
  } catch {
    // Ignorar errores de cuota
  }
}

export class SidebarController {
  private callbacks: SidebarCallbacks;
  private currentFilter: RegionFilter = 'all';
  private sortMode: SortMode = 'alpha';
  private userSelectedSort = false;
  private searchQuery = '';
  private favorites: Set<string>;
  private activeFrameIndex = 0;

  constructor(callbacks: SidebarCallbacks) {
    this.callbacks = callbacks;
    this.favorites = loadFavoriteIds();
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

    const searchInput = document.getElementById('city-search-input') as HTMLInputElement | null;
    if (searchInput) {
      searchInput.oninput = e => {
        this.searchQuery = (e.target as HTMLInputElement).value || '';
        this.renderList();
      };
    }

    // Pestañas de región / lluvia
    document.querySelectorAll('.filter-tab').forEach(tab => {
      (tab as HTMLElement).onclick = () => {
        document.querySelectorAll('.filter-tab').forEach(t => t.classList.remove('active'));
        tab.classList.add('active');
        this.currentFilter = (tab.getAttribute('data-filter') as RegionFilter) || 'all';
        this.renderList();
      };
    });

    // Control compacto de ordenamiento (3 opciones)
    document.querySelectorAll('.sort-btn').forEach(btn => {
      (btn as HTMLElement).onclick = () => {
        const mode = (btn.getAttribute('data-sort') as SortMode) || 'alpha';
        this.userSelectedSort = true;
        this.setSortMode(mode);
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
    this.callbacks.onToggleVisibility(open);
  }

  public closeIfMobile(): void {
    if (window.innerWidth <= 900) {
      const sidebar = document.getElementById('gis-sidebar');
      if (sidebar && !sidebar.classList.contains('collapsed')) {
        this.setOpen(false);
      }
    }
  }

  public setFrameContext(frameIndex: number): void {
    this.activeFrameIndex = frameIndex;
  }

  public updateSummary(
    rainingCount: number,
    timeDisplay: string,
    mode: 'live' | 'forecast' | 'cached' | 'unavailable'
  ): void {
    // Ordenamiento por defecto inteligente si el usuario no eligió uno manualmente
    if (!this.userSelectedSort && mode !== 'unavailable') {
      this.setSortMode(rainingCount > 0 ? 'rain' : 'alpha');
    }

    const bannerCount = document.getElementById('summary-rain-count');
    const bannerTime = document.getElementById('summary-update-time');
    const bannerIcon = document.getElementById('summary-rain-icon');

    if (bannerCount) {
      if (mode === 'unavailable') {
        bannerCount.textContent = 'Datos no disponibles';
      } else if (mode === 'forecast') {
        bannerCount.textContent =
          rainingCount > 0
            ? `Pronóstico de lluvia en ${rainingCount} de ${MUNICIPALITIES.length} municipios`
            : `Sin lluvia pronosticada en los ${MUNICIPALITIES.length} municipios`;
      } else {
        bannerCount.textContent =
          rainingCount > 0
            ? `Lluvia activa en ${rainingCount} de ${MUNICIPALITIES.length} municipios`
            : `Sin lluvias activas en los ${MUNICIPALITIES.length} municipios`;
      }
    }

    if (bannerTime) {
      if (mode === 'unavailable') {
        bannerTime.textContent = 'Toca Refrescar para intentar de nuevo';
      } else if (mode === 'forecast') {
        bannerTime.textContent = `Pronóstico horario · ${timeDisplay}`;
      } else if (mode === 'cached') {
        bannerTime.textContent = timeDisplay ? `Último reporte · ${timeDisplay}` : 'Último reporte guardado';
      } else {
        bannerTime.textContent = `Open-Meteo · Boletín ${timeDisplay}`;
      }
    }

    if (bannerIcon) {
      bannerIcon.textContent =
        mode === 'unavailable' ? '☁️' : rainingCount > 0 ? '🌧️' : '☀️';
    }

    const rainingTab = document.querySelector('.filter-tab[data-filter="raining"]');
    if (rainingTab) {
      rainingTab.textContent = rainingCount > 0 ? `Lloviendo (${rainingCount})` : 'Lloviendo';
    }
  }

  public updateFreshnessText(text: string): void {
    const freshnessEl = document.getElementById('summary-freshness');
    if (freshnessEl) {
      freshnessEl.textContent = text;
    }
  }

  public renderList(): void {
    const container = document.getElementById('cities-list-container');
    if (!container) return;

    container.innerHTML = '';

    const getSnap = (city: Municipality) =>
      getCitySnapshotAtFrame(city, this.activeFrameIndex);

    let list = [...MUNICIPALITIES];
    if (this.currentFilter === 'aburra') {
      list = list.filter(c => c.region === 'aburra');
    } else if (this.currentFilter === 'oriente') {
      list = list.filter(c => c.region === 'oriente');
    } else if (this.currentFilter === 'raining') {
      list = list.filter(c => getSnap(c).rain >= 0.15);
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

    // Ordenamiento: Favoritos siempre primero, respetando el criterio activo dentro de cada grupo
    list.sort((a, b) => {
      const aFav = this.favorites.has(a.id) ? 0 : 1;
      const bFav = this.favorites.has(b.id) ? 0 : 1;
      if (aFav !== bFav) return aFav - bFav;

      const snapA = getSnap(a);
      const snapB = getSnap(b);

      if (this.sortMode === 'rain') {
        if (snapB.rain !== snapA.rain) return snapB.rain - snapA.rain;
        if (snapB.prob !== snapA.prob) return snapB.prob - snapA.prob;
        return a.name.localeCompare(b.name, 'es');
      }

      if (this.sortMode === 'temp') {
        const tempA = typeof snapA.temp === 'number' ? snapA.temp : -999;
        const tempB = typeof snapB.temp === 'number' ? snapB.temp : -999;
        if (tempB !== tempA) return tempB - tempA;
        return a.name.localeCompare(b.name, 'es');
      }

      return a.name.localeCompare(b.name, 'es');
    });

    if (list.length === 0) {
      container.innerHTML = `
        <div class="cities-empty-state">
          Sin municipios que coincidan con la búsqueda o filtro
        </div>
      `;
      return;
    }

    list.forEach(city => {
      const snap = getSnap(city);
      const isFav = this.favorites.has(city.id);
      const isRaining = snap.rain >= 0.15;
      const dbz = mmhToDbz(snap.rain);
      const cat = getDbzCategory(dbz);
      const night = isNightHour(snap.isoTime || snap.hour);
      const wmo = getWmoWeatherInfo(snap.weatherCode, night, 14);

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

      const card = document.createElement('div');
      card.className = `city-card-item${isFav ? ' is-favorite' : ''}`;
      card.id = `city-item-${city.id}`;
      card.setAttribute('role', 'button');
      card.tabIndex = 0;

      const hasLoadedData = Boolean(city.reportTime) || typeof snap.temp === 'number';
      const tempText = typeof snap.temp === 'number' ? `${snap.temp}°C` : '—';
      const probText = hasLoadedData ? `${snap.prob}%` : '—';
      const rainBadgeText = hasLoadedData ? `${snap.rain.toFixed(1)} mm/h` : '—';

      card.innerHTML = `
        <button
          type="button"
          class="city-fav-btn${isFav ? ' active' : ''}"
          title="${isFav ? 'Quitar de favoritos' : 'Fijar en favoritos'}"
          aria-label="${isFav ? `Quitar ${city.name} de favoritos` : `Agregar ${city.name} a favoritos`}"
          aria-pressed="${isFav}"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="${isFav ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
          </svg>
        </button>
        <div class="city-main-info">
          <div class="city-title-row">
            <span class="city-wmo-icon" title="${wmo.label}">${wmo.iconSvg}</span>
            <span class="city-title">${city.name}</span>
            <span class="city-region-tag">${city.region === 'aburra' ? 'Valle' : 'Oriente'}</span>
          </div>
          <div class="city-weather-row">
            <span>${tempText}</span>
            <span>· Prob. ${probText}</span>
            ${hasLoadedData && snap.rain > 0.05 ? `<span style="color:${cat.color}; font-weight:600;">· ${dbz} dBZ</span>` : ''}
          </div>
        </div>
        <div class="rain-badge-pill" style="${badgeStyle}">
          ${rainBadgeText}
        </div>
      `;

      const favBtn = card.querySelector('.city-fav-btn') as HTMLButtonElement | null;
      if (favBtn) {
        favBtn.onclick = e => {
          e.stopPropagation();
          this.toggleFavorite(city.id);
        };
      }

      const selectCity = () => {
        document.querySelectorAll('.city-card-item').forEach(c => c.classList.remove('active-focus'));
        card.classList.add('active-focus');
        this.closeIfMobile();
        this.callbacks.onSelectCity(city);
      };

      card.onclick = selectCity;
      card.onkeydown = e => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          selectCity();
        }
      };

      container.appendChild(card);
    });
  }

  private setSortMode(mode: SortMode): void {
    this.sortMode = mode;
    document.querySelectorAll('.sort-btn').forEach(btn => {
      const isMatch = btn.getAttribute('data-sort') === mode;
      btn.classList.toggle('active', isMatch);
      btn.setAttribute('aria-pressed', String(isMatch));
    });
  }

  private toggleFavorite(cityId: string): void {
    if (this.favorites.has(cityId)) {
      this.favorites.delete(cityId);
    } else {
      this.favorites.add(cityId);
    }
    saveFavoriteIds(this.favorites);
    this.renderList();
  }
}
