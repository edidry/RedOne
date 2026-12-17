/**
 * ============================================================================
 * REDONE V5.0 — ORQUESTADOR PRINCIPAL BLINDADO
 * Archivo: js/core/app.js
 * ============================================================================
 */

import { storageAdapter, STORES } from '../services/storageAdapter.js';
import { openQrScannerModal } from '../services/qrService.js';
import { cloudSyncService } from '../services/cloudSyncService.js';
import { getActiveSession, logoutSession, renderLoginGate } from './auth.js';
import {
  isAdmin,
  isAllyStore,
  canToggleCounterMode,
  isCounterModeActive,
  toggleCounterMode
} from './permissions.js';
import { navigateTo, resolveCurrentRoute } from './router.js';

let currentActiveSession = null;
let hashListenerBound = false;
let shellControlsBound = false;

function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  if (!container) return;

  const stylesByType = {
    success: { border: '#10B981', bg: '#14231D', color: '#A7F3D0', icon: 'fa-solid fa-circle-check text-emerald-400' },
    warning: { border: '#F59E0B', bg: '#251E12', color: '#FDE68A', icon: 'fa-solid fa-triangle-exclamation text-amber-400' },
    error: { border: '#EF4444', bg: '#261417', color: '#FECACA', icon: 'fa-solid fa-circle-xmark text-red-400' },
    info: { border: '#38BDF8', bg: '#141D26', color: '#BAE6FD', icon: 'fa-solid fa-circle-info text-sky-400' }
  };

  const theme = stylesByType[type] || stylesByType.info;

  const toastEl = document.createElement('div');
  toastEl.style.cssText = `pointer-events:auto;display:flex;align-items:center;gap:10px;border-radius:12px;border:1px solid ${theme.border};background:${theme.bg};color:${theme.color};padding:10px 14px;font-size:12px;font-weight:700;box-shadow:0 12px 30px rgba(0,0,0,0.45);transition:opacity 0.2s ease,transform 0.2s ease;`;

  const iconEl = document.createElement('i');
  iconEl.className = theme.icon;
  iconEl.setAttribute('aria-hidden', 'true');

  const textEl = document.createElement('span');
  textEl.textContent = String(message || '');

  toastEl.appendChild(iconEl);
  toastEl.appendChild(textEl);
  container.appendChild(toastEl);

  setTimeout(() => {
    toastEl.style.opacity = '0';
    toastEl.style.transform = 'translateY(-6px)';
    setTimeout(() => toastEl.remove(), 220);
  }, 3200);
}

async function triggerQrScannerLookup() {
  if (currentActiveSession && isAllyStore(currentActiveSession.role)) {
    showToast('El lector de órdenes de taller no está disponible en Tienda Aliada.', 'warning');
    return;
  }

  openQrScannerModal({
    onDecoded: async (parsed, raw) => {
      const targetFolio = String(parsed?.folio || raw || '').trim();
      if (!targetFolio) {
        showToast('El código QR no contiene un folio válido.', 'warning');
        return;
      }

      try {
        const orders = await storageAdapter.getAll(STORES.ORDERS);
        const normalizedTarget = targetFolio.toUpperCase();
        const foundOrder = Array.isArray(orders)
          ? orders.find(
              (o) =>
                String(o.folio || '').trim().toUpperCase() === normalizedTarget ||
                String(o.id || '').trim().toUpperCase() === normalizedTarget
            )
          : null;

        try {
          sessionStorage.setItem('redone_qr_lookup_folio', targetFolio);
        } catch (_) {}

        const viewContainer = document.getElementById('app-view-container');
        if (viewContainer && currentActiveSession) {
          if (window.location.hash !== '#control') {
            window.location.hash = '#control';
          }
          await navigateTo('control', viewContainer, currentActiveSession);
        }

        if (foundOrder) {
          showToast(
            `Orden encontrada: ${foundOrder.folio} · ${foundOrder.equipoCompleto || foundOrder.clienteNombre || ''}`,
            'success'
          );
        } else {
          showToast(
            `Folio ${targetFolio} enviado a Control de Órdenes.`,
            'info'
          );
        }
      } catch (err) {
        showToast(`Error al buscar el QR: ${err.message}`, 'error');
      }
    }
  });
}

function ensureMobileQrScanButton() {
  const actionsWrap = document.querySelector('.mobile-header-actions');
  if (!actionsWrap || document.getElementById('btn-open-qr-scanner-mobile')) return;

  const qrBtn = document.createElement('button');
  qrBtn.type = 'button';
  qrBtn.id = 'btn-open-qr-scanner-mobile';
  qrBtn.title = 'Escanear Código QR';
  qrBtn.setAttribute('aria-label', 'Escanear Código QR');
  qrBtn.className = 'btn btn-secondary btn-sm btn-icon-only';
  qrBtn.innerHTML = '<i class="fa-solid fa-qrcode" aria-hidden="true"></i>';
  qrBtn.addEventListener('click', triggerQrScannerLookup);

  actionsWrap.insertBefore(qrBtn, actionsWrap.firstChild);
}

async function loadSystemModulesSafely() {
  const modulePaths = [
    '../services/orderService.js',
    '../services/qrService.js',
    '../services/ticketService.js',
    '../modules/aliados/aliadosView.js',
    '../modules/dashboard/dashboardView.js',
    '../modules/recepcion/recepcionView.js',
    '../modules/control/controlView.js',
    '../modules/cotizador/cotizadorView.js',
    '../modules/pos/posView.js',
    '../modules/inventario/inventarioView.js',
    '../modules/caja/cajaView.js',
    '../modules/reportes/reportesView.js',
    '../modules/empleados/empleadosView.js',
    '../modules/configuracion/configuracionView.js'
  ];

  const results = await Promise.allSettled(modulePaths.map((path) => import(path)));

  results.forEach((res, idx) => {
    if (res.status === 'rejected') {
      console.info(`[RedOne] Módulo pendiente o aún no creado (${modulePaths[idx]}).`);
    }
  });
}

function applyWorkshopThemeAndLabels(sessionOverride = undefined) {
  if (sessionOverride !== undefined) {
    currentActiveSession = sessionOverride;
  }

  const cfg = storageAdapter.getConfig();
  const resolvedTheme = storageAdapter.resolveThemeForSession(currentActiveSession);
  const accent = resolvedTheme?.accentColor || cfg.theme?.accentColor || '#EF4444';
  const surfaceTheme =
    resolvedTheme?.surfaceTheme ||
    cfg.theme?.surfaceTheme ||
    cfg.theme?.surface ||
    '';

  document.documentElement.style.setProperty('--theme-accent', accent);
  document.documentElement.style.setProperty('--theme-accent-soft', `${accent}26`);

  if (surfaceTheme) {
    if (typeof window.applyRedOneSurface === 'function') {
      window.applyRedOneSurface(surfaceTheme);
    } else {
      document.documentElement.setAttribute('data-surface', surfaceTheme);
      document.body?.setAttribute('data-surface', surfaceTheme);
    }
  }

  const workshopName = cfg.workshop?.nombre || 'RedOne';
  const desktopBrand = document.getElementById('brand-workshop-name');
  const mobileBrand = document.getElementById('mobile-workshop-name');
  const cotizadorNavLabel = document.getElementById('nav-label-cotizador');

  if (desktopBrand) desktopBrand.textContent = workshopName;
  if (mobileBrand) mobileBrand.textContent = workshopName;
  if (cotizadorNavLabel && cfg.labels?.cotizador) {
    cotizadorNavLabel.textContent = cfg.labels.cotizador;
  }
}

function syncCounterModeButtonsUI(sessionOverride = undefined) {
  const activeSession = sessionOverride !== undefined ? sessionOverride : currentActiveSession;
  const canToggle = activeSession ? canToggleCounterMode(activeSession.role) : true;
  const active = isCounterModeActive();

  const desktopBtn = document.getElementById('btn-toggle-counter-mode');
  const desktopIcon = document.getElementById('counter-mode-icon');
  const desktopLabel = document.getElementById('counter-mode-label');
  const desktopPill = document.getElementById('counter-mode-pill');

  if (desktopBtn) {
    desktopBtn.classList.toggle('hidden', !canToggle);
    desktopBtn.classList.toggle('is-counter-active', active);
    desktopBtn.setAttribute('aria-pressed', active ? 'true' : 'false');
  }
  if (desktopIcon) {
    desktopIcon.className = active
      ? 'fa-solid fa-eye-slash text-amber-400'
      : 'fa-solid fa-eye text-emerald-400';
  }
  if (desktopLabel) {
    if (active) {
      desktopLabel.textContent = 'Modo Mostrador Activo';
    } else if (isAdmin(activeSession?.role)) {
      desktopLabel.textContent = 'Vista Admin Completa';
    } else {
      desktopLabel.textContent = 'Costos Visibles';
    }
  }
  if (desktopPill) {
    desktopPill.textContent = active ? 'ON' : 'OFF';
  }

  const mobileBtn = document.getElementById('btn-toggle-counter-mobile');
  const mobileIcon = document.getElementById('counter-mode-icon-mobile');
  if (mobileBtn) {
    mobileBtn.classList.toggle('hidden', !canToggle);
    mobileBtn.setAttribute('aria-pressed', active ? 'true' : 'false');
  }
  if (mobileIcon) {
    mobileIcon.className = active
      ? 'fa-solid fa-eye-slash text-amber-400'
      : 'fa-solid fa-eye text-emerald-400';
  }
}

function configureShellForAllyMode(allyMode, session) {
  const desktopSidebar = document.querySelector('.desktop-sidebar');
  const mobileHeader = document.querySelector('.mobile-header');
  const mobileSubnav = document.querySelector('.mobile-subnav');
  const mobileBottomNav = document.getElementById('mobile-bottom-nav');
  const mainColumn = document.querySelector('.main-column');
  const mobileQrBtn = document.getElementById('btn-open-qr-scanner-mobile');
  const desktopCounterBtn = document.getElementById('btn-toggle-counter-mode');
  const mobileCounterBtn = document.getElementById('btn-toggle-counter-mobile');

  if (allyMode) {
    if (desktopSidebar) desktopSidebar.style.setProperty('display', 'none', 'important');
    if (mobileSubnav) mobileSubnav.style.setProperty('display', 'none', 'important');
    if (mobileBottomNav) mobileBottomNav.style.setProperty('display', 'none', 'important');
    if (mobileQrBtn) mobileQrBtn.style.setProperty('display', 'none', 'important');
    if (desktopCounterBtn) desktopCounterBtn.style.setProperty('display', 'none', 'important');
    if (mobileCounterBtn) mobileCounterBtn.style.setProperty('display', 'none', 'important');
    if (mainColumn) {
      mainColumn.style.paddingLeft = '0';
      mainColumn.style.paddingBottom = '1.5rem';
    }
    if (mobileHeader) {
      mobileHeader.style.setProperty('display', 'flex', 'important');
    }
    const mobileBadgeEl = document.getElementById('mobile-user-badge');
    if (mobileBadgeEl) {
      mobileBadgeEl.textContent = `Tienda Aliada · ${session.branchName || session.name || ''}`;
    }
  } else {
    if (desktopSidebar) desktopSidebar.style.display = '';
    if (mobileSubnav) mobileSubnav.style.display = '';
    if (mobileBottomNav) mobileBottomNav.style.display = '';
    if (mobileQrBtn) mobileQrBtn.style.display = '';
    if (desktopCounterBtn) desktopCounterBtn.style.display = '';
    if (mobileCounterBtn) mobileCounterBtn.style.display = '';
    if (mainColumn) {
      mainColumn.style.paddingLeft = '';
      mainColumn.style.paddingBottom = '';
    }
    if (mobileHeader) {
      mobileHeader.style.display = '';
    }
  }
}

function finishBootScreen() {
  window.__REDONE_BOOT_COMPLETE__ = true;
  const bootScreen = document.getElementById('boot-loading-screen');
  if (bootScreen) {
    bootScreen.classList.add('hidden');
  }
}

async function mountAuthenticatedShell(session) {
  currentActiveSession = session;

  const authGate = document.getElementById('auth-gate-container');
  const appShell = document.getElementById('app-shell');
  const viewContainer = document.getElementById('app-view-container');

  if (authGate) authGate.classList.add('hidden');
  if (appShell) appShell.classList.remove('hidden');

  ensureMobileQrScanButton();
  applyWorkshopThemeAndLabels(session);

  const allyMode = isAllyStore(session.role);
  configureShellForAllyMode(allyMode, session);
  syncCounterModeButtonsUI(session);

  const userNameEl = document.getElementById('sidebar-user-name');
  const userRoleEl = document.getElementById('sidebar-user-role');
  const mobileBadgeEl = document.getElementById('mobile-user-badge');

  if (userNameEl) userNameEl.textContent = session.name || session.username || 'Usuario';
  if (userRoleEl) userRoleEl.textContent = allyMode ? 'TIENDA ALIADA' : (session.role || 'STAFF');
  if (mobileBadgeEl && !allyMode) {
    mobileBadgeEl.textContent = `${session.name || 'Staff'} · ${session.role || ''}`;
  }

  const adminAllowed = isAdmin(session.role);
  document.querySelectorAll('[data-admin-only="true"]').forEach((el) => {
    el.classList.toggle('hidden', !adminAllowed);
  });

  const defaultRoute = allyMode ? 'aliados' : 'dashboard';

  const renderCurrentHashRoute = async () => {
    if (!currentActiveSession) return;
    const activeAlly = isAllyStore(currentActiveSession.role);
    const activeDefault = activeAlly ? 'aliados' : 'dashboard';
    let routeName = resolveCurrentRoute(activeDefault);

    if (activeAlly && routeName !== 'aliados') {
      routeName = 'aliados';
      window.location.hash = '#aliados';
      return;
    }
    if (!viewContainer) return;

    applyWorkshopThemeAndLabels(currentActiveSession);
    syncCounterModeButtonsUI(currentActiveSession);

    try {
      await navigateTo(routeName, viewContainer, currentActiveSession);
    } catch (err) {
      console.error('[RedOne] Error renderizando vista:', err);
      viewContainer.innerHTML = `
        <div class="card card-accent text-center py-10 space-y-3">
          <i class="fa-solid fa-triangle-exclamation text-2xl text-amber-400" aria-hidden="true"></i>
          <h2 class="text-base font-extrabold text-white">No se pudo mostrar esta vista</h2>
          <p class="text-xs text-slate-400">Verifica que el módulo correspondiente esté guardado o elige otra opción del menú.</p>
        </div>
      `;
    }
  };

  if (!shellControlsBound) {
    shellControlsBound = true;

    const handleCounterToggle = async () => {
      if (!currentActiveSession || !canToggleCounterMode(currentActiveSession.role)) return;
      const isNowCounter = toggleCounterMode();
      syncCounterModeButtonsUI(currentActiveSession);
      showToast(
        isNowCounter
          ? 'Modo Mostrador activado: información financiera oculta frente al cliente.'
          : 'Información financiera visible: costos y cálculos habilitados.',
        isNowCounter ? 'warning' : 'info'
      );
      await renderCurrentHashRoute();
    };

    document.getElementById('btn-toggle-counter-mode')?.addEventListener('click', handleCounterToggle);
    document.getElementById('btn-toggle-counter-mobile')?.addEventListener('click', handleCounterToggle);

    const handleLogout = () => {
      currentActiveSession = null;
      logoutSession();
      try {
        sessionStorage.removeItem('redone_qr_lookup_folio');
      } catch (_) {}
      if (window.location.hash) {
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
      }
      window.location.reload();
    };

    document.getElementById('btn-logout-desktop')?.addEventListener('click', handleLogout);
    document.getElementById('btn-logout-mobile')?.addEventListener('click', handleLogout);
  }

  if (!hashListenerBound) {
    hashListenerBound = true;
    window.addEventListener('hashchange', renderCurrentHashRoute);
  }

  if (!window.location.hash || (allyMode && window.location.hash !== '#aliados')) {
    window.location.hash = `#${defaultRoute}`;
  } else {
    await renderCurrentHashRoute();
  }
}

async function bootstrapRedOne() {
  window.RedOne = {
    toast: showToast,
    refreshTheme: () => applyWorkshopThemeAndLabels(currentActiveSession),
    openQrScanner: triggerQrScannerLookup
  };

  await storageAdapter.init();

  try {
    await cloudSyncService.pullFromCloud({ force: true });
  } catch (err) {
    console.info('[RedOne] Sync inicial en nube omitida o sin conexión:', err?.message || err);
  }

  await loadSystemModulesSafely();
  applyWorkshopThemeAndLabels(null);

  const existingSession = getActiveSession();
  if (existingSession) {
    await mountAuthenticatedShell(existingSession);
    finishBootScreen();
    return;
  }

  const authGate = document.getElementById('auth-gate-container');
  const appShell = document.getElementById('app-shell');

  if (appShell) appShell.classList.add('hidden');
  if (authGate) {
    authGate.classList.remove('hidden');
    await renderLoginGate(authGate, async (newSession) => {
      await mountAuthenticatedShell(newSession);
    });
  }

  finishBootScreen();
}

document.addEventListener('DOMContentLoaded', bootstrapRedOne);
