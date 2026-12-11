/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Controla la leyenda inferior de reflectividad SIATA (dBZ) con estado expandido / compacto.
 * Inicia minimizada en pantallas móviles (< 768px) para no cubrir municipios del sur como El Retiro.
 */
export function initCollapsibleLegend(): void {
  const legendBox = document.getElementById('radar-legend');
  const toggleBtn = document.getElementById('btn-toggle-legend');
  const legendHeader = document.getElementById('legend-header-trigger');
  if (!legendBox || !toggleBtn) return;

  let isCollapsed = window.innerWidth < 768;

  const applyState = () => {
    legendBox.classList.toggle('legend-collapsed', isCollapsed);
    toggleBtn.setAttribute('aria-expanded', String(!isCollapsed));
    toggleBtn.setAttribute(
      'title',
      isCollapsed ? 'Expandir escala de reflectividad dBZ' : 'Minimizar escala de reflectividad dBZ'
    );
    toggleBtn.setAttribute(
      'aria-label',
      isCollapsed ? 'Expandir leyenda de reflectividad' : 'Minimizar leyenda de reflectividad'
    );
  };

  applyState();

  const toggle = (e: Event) => {
    e.stopPropagation();
    isCollapsed = !isCollapsed;
    applyState();
  };

  toggleBtn.addEventListener('click', toggle);
  if (legendHeader) {
    legendHeader.addEventListener('click', e => {
      // Si el clic ya vino del botón mismo, evitar doble disparo
      if (toggleBtn.contains(e.target as Node)) return;
      if (isCollapsed) {
        isCollapsed = false;
        applyState();
      }
    });
  }
}
