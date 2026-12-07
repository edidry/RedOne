/**
 * ============================================================================
 * REDONE V5.0 — ENRUTADOR SPA POR HASH CON ACCESIBILIDAD ARIA
 * Archivo: js/core/router.js
 * ============================================================================
 * - Registro desacoplado de rutas mediante registerRoute(name, renderFn).
 * - Actualiza aria-current="page" y clases activas en todos los enlaces.
 * - Garantiza que TIENDA_ALIADA siempre aterrice en '#aliados' y oculta los
 *   menús del taller incluso si el Service Worker tenía caché previa.
 */

import { canAccessRoute, isAllyStore } from './permissions.js';

const routeRegistry = new Map();

/**
 * Registra una vista en el enrutador global
 * @param {string} routeName
 * @param {Function} renderHandler
 */
export function registerRoute(routeName, renderHandler) {
  const key = String(routeName || '').trim().toLowerCase();
  if (!key || typeof renderHandler !== 'function') return;
  routeRegistry.set(key, renderHandler);
}

/**
 * Obtiene el nombre de la ruta actual a partir de window.location.hash
 * @param {string} fallbackRoute
 * @returns {string}
 */
export function resolveCurrentRoute(fallbackRoute = 'dashboard') {
  const rawHash = String(window.location.hash || '')
    .replace(/^#\/?/, '')
    .split('?')[0]
    .trim()
    .toLowerCase();

  return rawHash || fallbackRoute;
}

/**
 * Sincroniza el estado activo y aria-current="page" en la navegación
 * @param {string} activeRoute
 */
export function syncNavigationAccessibility(activeRoute) {
  const normalized = String(activeRoute || '').trim().toLowerCase();
  document.querySelectorAll('[data-route]').forEach((link) => {
    const isMatch = link.getAttribute('data-route') === normalized;
    link.classList.toggle('is-active', isMatch);
    if (isMatch) {
      link.setAttribute('aria-current', 'page');
    } else {
      link.removeAttribute('aria-current');
    }
  });
}

/**
 * Asegura que el cascarón del taller quede oculto cuando entra una Tienda Aliada
 * @param {Object} session
 */
function enforceAllyShellIsolation(session) {
  const desktopSidebar = document.querySelector('.desktop-sidebar');
  const mobileSubnav = document.querySelector('.mobile-subnav');
  const mobileBottomNav = document.getElementById('mobile-bottom-nav');
  const mainColumn = document.querySelector('.main-column');
  const mobileBadgeEl = document.getElementById('mobile-user-badge');

  if (desktopSidebar) desktopSidebar.style.setProperty('display', 'none', 'important');
  if (mobileSubnav) mobileSubnav.style.setProperty('display', 'none', 'important');
  if (mobileBottomNav) mobileBottomNav.style.setProperty('display', 'none', 'important');
  if (mainColumn) {
    mainColumn.style.paddingLeft = '0';
    mainColumn.style.paddingBottom = '1.5rem';
  }
  if (mobileBadgeEl && session) {
    mobileBadgeEl.textContent = `Tienda Aliada · ${session.branchName || session.name || ''}`;
  }
}

/**
 * Renderiza la ruta solicitada dentro del contenedor principal
 * @param {string} routeName
 * @param {HTMLElement} container
 * @param {Object} session
 */
export async function navigateTo(routeName, container, session) {
  if (!container) return;

  const allyMode = isAllyStore(session?.role);
  const targetKey = allyMode
    ? 'aliados'
    : String(routeName || '').trim().toLowerCase();

  if (allyMode) {
    enforceAllyShellIsolation(session);
    if (window.location.hash !== '#aliados') {
      window.history.replaceState(null, '', '#aliados');
    }
  }

  syncNavigationAccessibility(targetKey);

  if (!allyMode && !canAccessRoute(session?.role, targetKey)) {
    container.innerHTML = `
      <div class="card card-accent text-center py-10 space-y-3">
        <i class="fa-solid fa-user-lock text-2xl text-amber-400" aria-hidden="true"></i>
        <h2 class="text-base font-extrabold text-white">Sección Exclusiva de Administración</h2>
        <p class="text-xs text-slate-400 max-w-md mx-auto">
          Tu perfil actual no tiene permisos para acceder a esta sección.
        </p>
        <div>
          <a href="#recepcion" class="btn btn-primary btn-sm">Volver a Recepción</a>
        </div>
      </div>
    `;
    return;
  }

  if (targetKey === 'aliados' && !routeRegistry.has('aliados')) {
    try {
      await import('../modules/aliados/aliadosView.js');
    } catch (err) {
      console.error('[RedOne Router] Error importando aliadosView.js:', err);
    }
  }

  const handler = allyMode
    ? routeRegistry.get('aliados')
    : (routeRegistry.get(targetKey) ||
       routeRegistry.get('dashboard') ||
       routeRegistry.get('recepcion'));

  if (!handler) {
    container.innerHTML = `
      <div class="card card-accent text-center py-10 space-y-2">
        <p class="text-sm font-bold text-white">Módulo "${targetKey}" en preparación</p>
        <p class="text-xs text-slate-400">
          Esta vista aún no ha sido cargada. Verifica que el archivo exista en su carpeta correspondiente.
        </p>
      </div>
    `;
    return;
  }

  await handler(container, session);
}

export default {
  registerRoute,
  resolveCurrentRoute,
  syncNavigationAccessibility,
  navigateTo
};
