/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { showToast } from './notifications.ts';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export interface PwaOptions {
  onConnectivityChange?: (online: boolean) => void;
}

/**
 * Registra el Service Worker, gestiona el botón in-app de instalación PWA (Android/Desktop/iOS)
 * y monitoriza el estado de conectividad de red.
 */
export function initPwaSupport(options: PwaOptions = {}): void {
  // 1. Registrar Service Worker ligero para instalabilidad y caché básico del shell
  if ('serviceWorker' in navigator && window.location.protocol !== 'file:') {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js').catch(err => {
        console.warn('Service Worker notice:', err);
      });
    });
  }

  // 2. Conectividad Online / Offline
  const notifyConnectivity = () => {
    options.onConnectivityChange?.(navigator.onLine);
    if (!navigator.onLine) {
      showToast('Sin conexión a internet. Mostrando últimos datos disponibles.');
    }
  };

  window.addEventListener('online', () => {
    options.onConnectivityChange?.(true);
    showToast('Conexión restablecida.');
  });
  window.addEventListener('offline', notifyConnectivity);

  // 3. Flujo de instalación PWA in-app
  const isStandalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true;

  if (isStandalone) return;

  const userAgent = window.navigator.userAgent.toLowerCase();
  const isIOS = /iphone|ipad|ipod/.test(userAgent);

  const installDesktopBtn = document.getElementById('btn-install-pwa');
  const installMobileBtn = document.getElementById('mob-btn-install-pwa');
  const iosModal = document.getElementById('ios-install-modal');
  const iosModalClose = document.getElementById('btn-close-ios-modal');

  let deferredPrompt: BeforeInstallPromptEvent | null = null;

  const setInstallButtonsVisible = (visible: boolean) => {
    if (installDesktopBtn) installDesktopBtn.hidden = !visible;
    if (installMobileBtn) installMobileBtn.hidden = !visible;
  };

  const triggerInstall = async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') {
        setInstallButtonsVisible(false);
        deferredPrompt = null;
        showToast('GeoVisor Antioquia instalado en tu dispositivo.');
      }
      return;
    }

    if (isIOS && iosModal) {
      iosModal.classList.add('open');
      iosModal.setAttribute('aria-hidden', 'false');
    }
  };

  if (installDesktopBtn) installDesktopBtn.onclick = triggerInstall;
  if (installMobileBtn) installMobileBtn.onclick = triggerInstall;

  if (iosModal && iosModalClose) {
    const closeIosModal = () => {
      iosModal.classList.remove('open');
      iosModal.setAttribute('aria-hidden', 'true');
    };
    iosModalClose.onclick = closeIosModal;
    iosModal.onclick = e => {
      if (e.target === iosModal) closeIosModal();
    };
  }

  // En iOS Safari mostrar el botón para abrir la guía de instalación
  if (isIOS) {
    setInstallButtonsVisible(true);
  }

  // En Chromium / Android / Desktop capturar beforeinstallprompt
  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault();
    deferredPrompt = e as BeforeInstallPromptEvent;
    setInstallButtonsVisible(true);
  });

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    setInstallButtonsVisible(false);
  });
}
