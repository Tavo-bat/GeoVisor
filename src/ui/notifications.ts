/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { SyncMetadata } from '../types/weather.ts';

let toastTimer: ReturnType<typeof setTimeout> | null = null;

/**
 * Muestra una notificación discreta sin solapar los controles superiores.
 * Se reserva para avisos puntuales (GPS, errores de red o cambios de modo), nunca para el refresco rutinario.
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

/**
 * Actualiza el estado de sincronización integrado en el header y los spinners de los botones
 * de actualización, evitando banners flotantes que tapen botones en móvil.
 */
export function updateSyncIndicators(meta: SyncMetadata): void {
  const headerStatus = document.getElementById('header-sync-status');
  const headerStatusText = document.getElementById('header-sync-text');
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
  }

  if (headerStatusText) {
    if (meta.status === 'syncing') {
      headerStatusText.textContent = 'Sincronizando...';
    } else if (meta.status === 'simulated') {
      headerStatusText.textContent = 'Demo SIATA';
    } else if (meta.status === 'offline') {
      headerStatusText.textContent = 'Sin conexión';
    } else if (meta.status === 'error') {
      headerStatusText.textContent = 'Error de red';
    } else {
      headerStatusText.textContent = `En vivo · ${meta.timeDisplay}`;
    }
  }

  if (sidebarClock) {
    sidebarClock.dataset.state = meta.status;
    if (meta.status === 'syncing') {
      sidebarClock.innerHTML = `<span class="sync-inline-spinner" aria-hidden="true"></span><span>Sincronizando...</span>`;
    } else if (meta.status === 'simulated') {
      sidebarClock.innerHTML = `<span class="status-dot status-dot-demo" aria-hidden="true"></span><span>Demo SIATA</span>`;
    } else if (meta.status === 'offline') {
      sidebarClock.innerHTML = `<span class="status-dot status-dot-warn" aria-hidden="true"></span><span>Sin conexión</span>`;
    } else if (meta.status === 'error') {
      sidebarClock.innerHTML = `<span class="status-dot status-dot-error" aria-hidden="true"></span><span>Sin conexión</span>`;
    } else {
      sidebarClock.innerHTML = `<span class="live-pulse-dot" aria-hidden="true"></span><span>En vivo · ${meta.timeDisplay}</span>`;
    }
  }
}
