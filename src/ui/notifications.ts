/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { SyncMetadata } from '../types/weather.ts';

let toastTimer: ReturnType<typeof setTimeout> | null = null;

/**
 * Muestra una notificación discreta sin solapar los controles superiores.
 */
export function showToast(text: string, durationMs = 3600): void {
  const toast = document.getElementById('gis-toast');
  const msg = document.getElementById('toast-message');
  if (!toast || !msg) return;

  if (toastTimer) {
    clearTimeout(toastTimer);
  }

  msg.textContent = text;
  toast.classList.add('show');
  toastTimer = setTimeout(() => {
    toast.classList.remove('show');
    toastTimer = null;
  }, durationMs);
}

const VALID_HHMM_RE = /^\d{1,2}:\d{2}$/;

function extractValidTime(value?: string): string | null {
  if (!value) return null;
  const cleaned = value.replace(/\s*COT$/i, '').trim();
  return VALID_HHMM_RE.test(cleaned) ? cleaned : null;
}

/**
 * Actualiza el indicador compacto en el header (con versión reducida para < 640px),
 * el estado del panel lateral y los spinners de actualización.
 */
export function updateSyncIndicators(meta: SyncMetadata): void {
  const headerStatus = document.getElementById('header-sync-status');
  const headerStatusText = document.getElementById('header-sync-text');
  const headerStatusCompact = document.getElementById('header-sync-text-compact');
  const refreshIcon = document.getElementById('icon-refresh-btn');
  const refreshLabel = document.getElementById('label-refresh-btn');
  const planetReloadBtn = document.getElementById('btn-reload-page');
  const sidebarRefreshBtn = document.getElementById('btn-banner-refresh');
  const sidebarClock = document.getElementById('last-updated-clock');

  const isSyncing = meta.status === 'syncing';

  if (refreshIcon) refreshIcon.classList.toggle('spin-icon', isSyncing);
  if (planetReloadBtn) planetReloadBtn.classList.toggle('is-syncing', isSyncing);
  if (sidebarRefreshBtn) sidebarRefreshBtn.classList.toggle('is-syncing', isSyncing);

  if (refreshLabel) {
    refreshLabel.textContent = isSyncing ? 'Sincronizando' : 'Refrescar';
  }

  if (headerStatus) {
    headerStatus.dataset.state = meta.status;
    if (meta.tooltip) {
      headerStatus.title = meta.tooltip;
    }
  }

  const validTime = extractValidTime(meta.compactTime) || extractValidTime(meta.timeDisplay);

  if (headerStatusText) {
    if (meta.status === 'syncing') {
      headerStatusText.textContent = 'Sincronizando...';
    } else if (meta.status === 'forecast') {
      headerStatusText.textContent = validTime ? `Pronóstico · ${validTime}` : 'Pronóstico';
    } else if (meta.status === 'cached') {
      headerStatusText.textContent = validTime ? `Último reporte · ${validTime} COT` : 'Último reporte';
    } else if (meta.status === 'unavailable') {
      headerStatusText.textContent = 'Datos no disponibles';
    } else {
      headerStatusText.textContent = validTime ? `En vivo · ${validTime} COT` : 'En vivo';
    }
  }

  if (headerStatusCompact) {
    if (meta.status === 'syncing') {
      headerStatusCompact.textContent = '...';
    } else if (meta.status === 'unavailable') {
      headerStatusCompact.textContent = '—';
    } else {
      headerStatusCompact.textContent = validTime || '—';
    }
  }

  if (sidebarClock) {
    sidebarClock.dataset.state = meta.status;
    if (meta.status === 'syncing') {
      sidebarClock.innerHTML = `<span class="sync-inline-spinner" aria-hidden="true"></span><span>Sincronizando...</span>`;
    } else if (meta.status === 'forecast') {
      const label = validTime ? `Pronóstico · ${validTime}` : 'Pronóstico';
      sidebarClock.innerHTML = `<span class="status-dot status-dot-forecast" aria-hidden="true"></span><span>${label}</span>`;
    } else if (meta.status === 'cached') {
      const label = validTime ? `Último reporte · ${validTime} COT` : 'Último reporte';
      sidebarClock.innerHTML = `<span class="status-dot status-dot-cached" aria-hidden="true"></span><span>${label}</span>`;
    } else if (meta.status === 'unavailable') {
      sidebarClock.innerHTML = `<span class="status-dot status-dot-muted" aria-hidden="true"></span><span>Datos no disponibles</span>`;
    } else {
      const label = validTime ? `En vivo · ${validTime} COT` : 'En vivo';
      sidebarClock.innerHTML = `<span class="live-pulse-dot" aria-hidden="true"></span><span>${label}</span>`;
    }
  }
}

export function updateHeaderFreshnessTooltip(text: string): void {
  const headerStatus = document.getElementById('header-sync-status');
  if (headerStatus) {
    headerStatus.title = text;
  }
}
