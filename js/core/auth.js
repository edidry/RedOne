/**
 * ============================================================================
 * REDONE V5.0 — MÓDULO DE AUTENTICACIÓN 100% POR PIN (STAFF Y TIENDAS ALIADAS)
 * Archivo: js/core/auth.js
 * ============================================================================
 * - Acceso exclusivamente mediante PIN numérico/clave (sin patrón 3x3).
 * - Dos modos directos en pantalla de inicio con presentación visual limpia:
 *   1) Personal RedOne (ADMIN, TECNICO, MOSTRADOR) conectado a STORES.EMPLOYEES.
 *   2) Tienda Aliada conectada a cfg.branches de storageAdapter.js.
 * - Selección automática de logo según base visual:
 *   · Base clara (Blanco Puro / Crema) -> assets/logo-light.png
 *   · Base oscura (Negro Carbono / Gris Pizarra) -> assets/logo-dark.png
 *   con respaldo automático y tamaño adaptable.
 * - Compatible con todas las Bases Visuales y Colores de Tema (--theme-accent).
 * - Marca limpia: RedOne (sin R1).
 */

import { storageAdapter, STORES } from '../services/storageAdapter.js';
import { ROLES } from './permissions.js';

const SESSION_STORAGE_KEY = 'redone_session_v5';
const AUTH_STYLE_ID = 'redone-auth-keypad-styles-v3';

const FALLBACK_DEFAULT_EMPLOYEES = [
  {
    id: 'emp_admin_principal',
    nombre: 'Administrador RedOne',
    username: 'admin',
    role: ROLES.ADMIN,
    pin: '1234',
    activo: true
  },
  {
    id: 'emp_tecnico_default',
    nombre: 'Técnico RedOne',
    username: 'tecnico',
    role: ROLES.TECNICO,
    pin: '2222',
    activo: true
  },
  {
    id: 'emp_mostrador_default',
    nombre: 'Mostrador RedOne',
    username: 'mostrador',
    role: ROLES.MOSTRADOR,
    pin: '0000',
    activo: true
  }
];

function parseRgbLuminance(rgbStr) {
  if (!rgbStr) return null;
  const match = String(rgbStr).match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/i);
  if (!match) return null;
  const r = Number(match[1]);
  const g = Number(match[2]);
  const b = Number(match[3]);
  if ([r, g, b].some((n) => !Number.isFinite(n))) return null;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * Determina si la base visual actual es clara u oscura.
 */
export function isLightBaseActive() {
  if (typeof document === 'undefined') return false;

  const root = document.documentElement;
  const body = document.body;

  const markers = [
    root?.getAttribute('data-base'),
    root?.getAttribute('data-surface'),
    root?.getAttribute('data-theme'),
    root?.getAttribute('data-mode'),
    body?.getAttribute('data-base'),
    body?.getAttribute('data-surface'),
    body?.getAttribute('data-theme'),
    body?.getAttribute('data-mode'),
    root?.className,
    body?.className
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  if (
    markers.includes('blanco') ||
    markers.includes('crema') ||
    markers.includes('light') ||
    markers.includes('warm') ||
    markers.includes('claro')
  ) {
    return true;
  }

  if (
    markers.includes('negro') ||
    markers.includes('carbono') ||
    markers.includes('pizarra') ||
    markers.includes('gris') ||
    markers.includes('dark') ||
    markers.includes('slate') ||
    markers.includes('oscuro')
  ) {
    return false;
  }

  if (typeof window !== 'undefined' && body) {
    const computedBg = window.getComputedStyle(body).backgroundColor;
    const lum = parseRgbLuminance(computedBg);
    if (lum !== null) return lum >= 145;
  }

  return false;
}

/**
 * Devuelve la ruta del logo ideal según si la base es clara u oscura.
 */
export function resolveThemeLogoSrc(lightMode = isLightBaseActive()) {
  return lightMode ? 'assets/logo-light.png' : 'assets/logo-dark.png';
}

/**
 * Genera el HTML de un logo adaptable a tema claro/oscuro y de tamaño controlado.
 */
export function renderThemedLogoHtml({
  alt = 'RedOne',
  id = 'redone-themed-logo',
  scale = 1.25,
  className = ''
} = {}) {
  const light = isLightBaseActive();
  const primarySrc = resolveThemeLogoSrc(light);
  const fallbackSrc = light ? 'assets/logo-dark.png' : 'assets/logo-light.png';
  const clampedScale = Math.max(0.9, Math.min(2.4, Number(scale) || 1.25));
  const maxHeightRem = (2.15 * clampedScale).toFixed(2);
  const maxWidthRem = (9.0 * clampedScale).toFixed(2);
  const fallbackBoxRem = (1.75 * clampedScale).toFixed(2);

  return `
    <span
      data-redone-dynamic-logo="1"
      data-logo-alt="${escapeHtml(alt)}"
      data-logo-scale="${clampedScale}"
      class="inline-flex items-center justify-center ${escapeHtml(className)}"
    >
      <img
        id="${escapeHtml(id)}"
        src="${primarySrc}"
        data-fallback-src="${fallbackSrc}"
        alt="${escapeHtml(alt)}"
        class="auth-logo-img object-contain"
        style="max-height:${maxHeightRem}rem;max-width:${maxWidthRem}rem;width:auto;height:auto;"
        onerror="if (this.dataset.fallbackSrc && this.src.indexOf(this.dataset.fallbackSrc) === -1) { this.src = this.dataset.fallbackSrc; this.dataset.fallbackSrc = ''; } else { this.style.display = 'none'; const fb = this.nextElementSibling; if (fb) fb.style.display = 'inline-flex'; }"
      />
      <span
        class="items-center justify-center theme-text"
        style="display:none;width:${fallbackBoxRem}rem;height:${fallbackBoxRem}rem;border-radius:0.85rem;background:var(--theme-accent-soft);border:1px solid var(--theme-accent);font-size:1.25rem;"
      >
        <i class="fa-solid fa-microchip" aria-hidden="true"></i>
      </span>
    </span>
  `;
}

/**
 * Sincroniza todos los logos dinámicos en el DOM al cambiar el tema/base.
 */
export function syncThemedLogosInDom(rootContainer = typeof document !== 'undefined' ? document : null) {
  if (!rootContainer) return;
  const light = isLightBaseActive();
  const primarySrc = resolveThemeLogoSrc(light);
  const fallbackSrc = light ? 'assets/logo-dark.png' : 'assets/logo-light.png';

  rootContainer.querySelectorAll('[data-redone-dynamic-logo="1"] img').forEach((img) => {
    const fb = img.nextElementSibling;
    if (fb && fb.tagName === 'SPAN') {
      fb.style.display = 'none';
    }
    img.style.display = '';
    img.dataset.fallbackSrc = fallbackSrc;
    if (!img.getAttribute('src')?.endsWith(primarySrc)) {
      img.setAttribute('src', primarySrc);
    }
  });
}

function ensureAuthKeypadStyles() {
  if (typeof document === 'undefined') return;
  if (document.getElementById(AUTH_STYLE_ID)) return;

  const styleEl = document.createElement('style');
  styleEl.id = AUTH_STYLE_ID;
  styleEl.textContent = `
    .auth-logo-wrap {
      display: flex;
      align-items: center;
      justify-content: center;
      min-height: 2.35rem;
    }
    .auth-logo-img {
      max-height: 2.75rem;
      max-width: 12rem;
      width: auto;
      height: auto;
      object-fit: contain;
    }
    .auth-account-list {
      max-height: 9.25rem;
      overflow-y: auto;
      padding-right: 0.1rem;
    }
    .auth-account-card {
      width: 100%;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem;
      padding: 0.45rem 0.65rem;
      border-radius: 0.75rem;
      border: 1px solid var(--border-subtle);
      background: var(--bg-input);
      color: var(--text-primary);
      cursor: pointer;
      text-align: left;
      transition: all 0.15s ease;
    }
    .auth-account-card:hover {
      border-color: var(--theme-accent);
      background: var(--theme-accent-soft);
    }
    .auth-account-card.is-selected {
      border-color: var(--theme-accent);
      background: var(--theme-accent-soft);
      box-shadow: 0 0 0 1px var(--theme-accent);
    }
    .auth-pinpad-grid {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 0.38rem;
    }
    .auth-pin-key {
      height: 2.45rem;
      min-height: 2.45rem;
      border-radius: 0.72rem;
      border: 1px solid var(--border-subtle);
      background: var(--bg-input);
      color: var(--text-primary);
      font-weight: 900;
      font-size: 1rem;
      display: flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      user-select: none;
      transition: transform 0.08s ease, background 0.15s ease, border-color 0.15s ease;
    }
    .auth-pin-key:hover {
      border-color: var(--theme-accent);
      background: var(--theme-accent-soft);
    }
    .auth-pin-key:active {
      transform: scale(0.96);
    }
    .auth-pin-key.is-action {
      font-size: 0.85rem;
      font-weight: 800;
      color: var(--text-secondary);
    }
    @media (max-width: 430px), (max-height: 820px) {
      .auth-logo-wrap {
        min-height: 2rem;
      }
      .auth-logo-img {
        max-height: 2.3rem;
        max-width: 10.5rem;
      }
      .auth-account-list {
        max-height: 7.4rem;
      }
      .auth-account-card {
        padding: 0.38rem 0.58rem;
      }
      .auth-pin-key {
        height: 2.25rem;
        min-height: 2.25rem;
        font-size: 0.95rem;
      }
    }
  `;
  document.head.appendChild(styleEl);
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function getActiveSession() {
  try {
    const raw = sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !parsed.role) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveActiveSession(accountRecord) {
  const normalizedRole = String(accountRecord?.role || ROLES.MOSTRADOR).toUpperCase();
  const isAlly = normalizedRole === ROLES.TIENDA_ALIADA;

  const sessionPayload = {
    userId: accountRecord.id || (isAlly ? 'ally_session' : 'emp_session'),
    name: accountRecord.nombre || accountRecord.name || accountRecord.username || 'Usuario',
    username: accountRecord.username || (isAlly ? 'tienda_aliada' : 'usuario'),
    role: normalizedRole,
    branchId: isAlly ? (accountRecord.branchId || accountRecord.id || '') : '',
    branchName: isAlly ? (accountRecord.branchName || accountRecord.nombre || '') : '',
    loginAt: new Date().toISOString()
  };

  sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(sessionPayload));
  return sessionPayload;
}

export function logoutSession() {
  try {
    sessionStorage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    // Ignorar errores de almacenamiento
  }
}

async function getAvailableEmployees() {
  try {
    const storedEmployees = await storageAdapter.getAll(STORES.EMPLOYEES);
    if (Array.isArray(storedEmployees) && storedEmployees.length > 0) {
      const activeList = storedEmployees.filter((u) => u.activo !== false);
      if (activeList.length > 0) return activeList;
    }
  } catch (err) {
    console.warn('[RedOne Auth] Usando cuentas de respaldo:', err);
  }
  return FALLBACK_DEFAULT_EMPLOYEES;
}

function getAvailableAllyBranches() {
  const cfg = storageAdapter.getConfig();
  const branches = Array.isArray(cfg?.branches) ? cfg.branches : [];
  return branches.filter((b) => b && b.activa !== false && String(b.nombre || '').trim() !== '');
}

function formatRoleLabel(role) {
  const clean = String(role || '').toUpperCase();
  if (clean === ROLES.ADMIN) return 'Administrador';
  if (clean === ROLES.TECNICO) return 'Técnico';
  if (clean === ROLES.MOSTRADOR) return 'Mostrador';
  if (clean === ROLES.TIENDA_ALIADA) return 'Tienda Aliada';
  return clean || 'Staff';
}

function getRoleIcon(role) {
  const clean = String(role || '').toUpperCase();
  if (clean === ROLES.ADMIN) return 'fa-solid fa-shield-halved';
  if (clean === ROLES.TECNICO) return 'fa-solid fa-screwdriver-wrench';
  if (clean === ROLES.MOSTRADOR) return 'fa-solid fa-cash-register';
  return 'fa-solid fa-store';
}

export async function renderLoginGate(container, onAuthenticated) {
  ensureAuthKeypadStyles();
  const cfg = storageAdapter.getConfig();
  const workshopName = cfg.workshop?.nombre || 'RedOne';
  const employees = await getAvailableEmployees();
  const allyBranches = getAvailableAllyBranches();

  let activeMode = 'STAFF'; // 'STAFF' | 'ALLY'
  let selectedUserId = employees[0]?.id || '';
  let selectedBranchId = allyBranches[0]?.id || '';
  let keypadVisible = true;

  container.innerHTML = `
    <div
      class="w-full max-w-md rounded-2xl border p-3.5 sm:p-5 space-y-2.5"
      style="background:var(--bg-card);border-color:var(--border-subtle);color:var(--text-primary);box-shadow:0 20px 50px rgba(0,0,0,0.25);"
    >
      <!-- Portada Compacta con Logo Adaptable (Light / Dark) -->
      <div class="text-center space-y-0.5">
        <div class="auth-logo-wrap">
          ${renderThemedLogoHtml({ alt: workshopName, id: 'auth-main-logo', scale: 1.25 })}
        </div>
        <h2 class="text-base font-black" style="margin:0;color:var(--text-primary);">${escapeHtml(workshopName)}</h2>
        <p class="text-[11px]" style="margin:0;color:var(--text-muted);">Elige tu perfil o sucursal e ingresa tu PIN</p>
      </div>

      <!-- Selector de Tipo de Acceso: Personal RedOne vs Tienda Aliada -->
      <div
        class="grid grid-cols-2 gap-1.5 rounded-xl border p-1"
        role="tablist"
        aria-label="Tipo de acceso"
        style="background:var(--bg-input);border-color:var(--border-subtle);"
      >
        <button
          type="button"
          id="auth-mode-staff"
          role="tab"
          aria-selected="true"
          class="btn btn-primary btn-sm"
          style="min-height:2.1rem;padding:0.3rem 0.6rem;"
        >
          <i class="fa-solid fa-user-gear" aria-hidden="true"></i>
          <span>Personal RedOne</span>
        </button>
        <button
          type="button"
          id="auth-mode-ally"
          role="tab"
          aria-selected="false"
          class="btn btn-secondary btn-sm"
          style="min-height:2.1rem;padding:0.3rem 0.6rem;"
        >
          <i class="fa-solid fa-store" aria-hidden="true"></i>
          <span>Tienda Aliada</span>
        </button>
      </div>

      <!-- FORMULARIO DE ACCESO POR PIN -->
      <form id="auth-pin-form" class="space-y-2.5" novalidate>
        <!-- Tarjetas Visuales Personal RedOne -->
        <div id="auth-staff-group" class="space-y-1">
          <span class="text-[11px] font-bold block" style="color:var(--text-secondary);">Cuenta de Personal</span>
          <div id="auth-staff-cards" class="auth-account-list grid grid-cols-1 gap-1">
            ${employees
              .map(
                (u) => `
                  <button
                    type="button"
                    data-staff-card="${escapeHtml(u.id)}"
                    class="auth-account-card ${u.id === selectedUserId ? 'is-selected' : ''}"
                  >
                    <span class="flex items-center gap-2 min-w-0">
                      <span
                        class="flex items-center justify-center rounded-lg shrink-0"
                        style="width:1.65rem;height:1.65rem;background:var(--bg-card);border:1px solid var(--border-subtle);color:var(--theme-accent);font-size:0.75rem;"
                      >
                        <i class="${getRoleIcon(u.role)}" aria-hidden="true"></i>
                      </span>
                      <span class="truncate">
                        <strong class="text-xs font-black block truncate leading-tight">${escapeHtml(u.nombre || u.name || u.username)}</strong>
                        <span class="text-[10px] block leading-tight" style="color:var(--text-muted);">${escapeHtml(formatRoleLabel(u.role))}</span>
                      </span>
                    </span>
                    <i class="fa-solid ${u.id === selectedUserId ? 'fa-circle-check theme-text' : 'fa-circle'}" style="font-size:0.8rem;${u.id === selectedUserId ? '' : 'color:var(--border-strong);'}" aria-hidden="true"></i>
                  </button>
                `
              )
              .join('')}
          </div>
        </div>

        <!-- Tarjetas Visuales Tienda Aliada -->
        <div id="auth-ally-group" class="space-y-1 hidden">
          <span class="text-[11px] font-bold block" style="color:var(--text-secondary);">Tienda Aliada</span>
          <div id="auth-ally-cards" class="auth-account-list grid grid-cols-1 gap-1">
            ${
              allyBranches.length === 0
                ? `<div class="rounded-xl border p-2.5 text-center text-xs" style="background:var(--bg-input);border-color:var(--border-subtle);color:var(--text-muted);">Sin tiendas aliadas activas configuradas.</div>`
                : allyBranches
                    .map(
                      (b) => `
                        <button
                          type="button"
                          data-ally-card="${escapeHtml(b.id)}"
                          class="auth-account-card ${b.id === selectedBranchId ? 'is-selected' : ''}"
                        >
                          <span class="flex items-center gap-2 min-w-0">
                            <span
                              class="flex items-center justify-center rounded-lg shrink-0"
                              style="width:1.65rem;height:1.65rem;background:var(--bg-card);border:1px solid var(--border-subtle);color:var(--theme-accent);font-size:0.75rem;"
                            >
                              <i class="fa-solid fa-store" aria-hidden="true"></i>
                            </span>
                            <span class="truncate">
                              <strong class="text-xs font-black block truncate leading-tight">${escapeHtml(b.nombre)}</strong>
                              <span class="text-[10px] block leading-tight" style="color:var(--text-muted);">Sucursal Aliada</span>
                            </span>
                          </span>
                          <i class="fa-solid ${b.id === selectedBranchId ? 'fa-circle-check theme-text' : 'fa-circle'}" style="font-size:0.8rem;${b.id === selectedBranchId ? '' : 'color:var(--border-strong);'}" aria-hidden="true"></i>
                        </button>
                      `
                    )
                    .join('')
            }
          </div>
        </div>

        <!-- Campo de PIN + Alternador de Teclado en Pantalla -->
        <div class="form-group" style="gap:0.2rem;">
          <div class="flex items-center justify-between gap-2">
            <label for="auth-pin-input" class="form-label" style="margin:0;font-size:0.7rem;">
              <span id="auth-pin-label">PIN de Acceso Personal</span>
            </label>
            <button
              type="button"
              id="auth-toggle-keypad"
              class="btn btn-secondary btn-sm"
              style="min-height:1.65rem;padding:0.15rem 0.5rem;font-size:0.68rem;"
            >
              <i class="fa-solid fa-grid" aria-hidden="true"></i>
              <span id="auth-toggle-keypad-text">Ocultar teclado</span>
            </button>
          </div>
          <input
            type="password"
            id="auth-pin-input"
            inputmode="numeric"
            maxlength="12"
            autocomplete="current-password"
            placeholder="••••"
            class="form-input form-input-mono text-center text-base font-black"
            style="min-height:2.25rem;padding:0.35rem 0.65rem;letter-spacing:0.35em;"
            required
          />
        </div>

        <!-- Teclado Numérico Táctil en Pantalla -->
        <div id="auth-keypad-box" class="auth-pinpad-grid" aria-label="Teclado numérico en pantalla">
          ${['1', '2', '3', '4', '5', '6', '7', '8', '9']
            .map(
              (digit) => `
                <button type="button" data-pin-digit="${digit}" class="auth-pin-key font-mono">${digit}</button>
              `
            )
            .join('')}
          <button type="button" id="auth-pin-clear" class="auth-pin-key is-action" title="Limpiar PIN">
            <i class="fa-solid fa-rotate-left" aria-hidden="true"></i>
          </button>
          <button type="button" data-pin-digit="0" class="auth-pin-key font-mono">0</button>
          <button type="button" id="auth-pin-backspace" class="auth-pin-key is-action" title="Borrar último dígito">
            <i class="fa-solid fa-delete-left" aria-hidden="true"></i>
          </button>
        </div>

        <button
          type="submit"
          id="auth-submit-btn"
          class="btn btn-primary btn-block"
          style="min-height:2.45rem;padding:0.45rem 1rem;font-size:0.85rem;"
        >
          <i class="fa-solid fa-right-to-bracket" aria-hidden="true"></i>
          <span id="auth-submit-text">Entrar al Sistema</span>
        </button>
      </form>

      <!-- Mensaje de Estado / Error -->
      <div
        id="auth-feedback"
        role="alert"
        class="hidden rounded-xl border p-2 text-center text-xs font-bold"
        style="border-color:rgba(239,68,68,0.45);background:rgba(239,68,68,0.14);color:var(--text-primary);"
      ></div>
    </div>
  `;

  syncThemedLogosInDom(container);

  if (typeof MutationObserver !== 'undefined' && document.documentElement) {
    const observer = new MutationObserver(() => {
      syncThemedLogosInDom(container);
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class', 'data-surface', 'data-theme', 'data-base', 'data-mode']
    });
    if (document.body) {
      observer.observe(document.body, {
        attributes: true,
        attributeFilter: ['class', 'data-surface', 'data-theme', 'data-base', 'data-mode']
      });
    }
  }

  const modeStaffBtn = container.querySelector('#auth-mode-staff');
  const modeAllyBtn = container.querySelector('#auth-mode-ally');
  const staffGroup = container.querySelector('#auth-staff-group');
  const allyGroup = container.querySelector('#auth-ally-group');
  const pinLabelEl = container.querySelector('#auth-pin-label');
  const pinInputEl = container.querySelector('#auth-pin-input');
  const submitBtnEl = container.querySelector('#auth-submit-btn');
  const submitTextEl = container.querySelector('#auth-submit-text');
  const feedbackEl = container.querySelector('#auth-feedback');
  const pinFormEl = container.querySelector('#auth-pin-form');
  const keypadBoxEl = container.querySelector('#auth-keypad-box');
  const toggleKeypadBtn = container.querySelector('#auth-toggle-keypad');
  const toggleKeypadTextEl = container.querySelector('#auth-toggle-keypad-text');

  function showAuthError(msg) {
    if (!feedbackEl) return;
    feedbackEl.textContent = msg;
    feedbackEl.classList.remove('hidden');
  }

  function clearAuthError() {
    if (!feedbackEl) return;
    feedbackEl.textContent = '';
    feedbackEl.classList.add('hidden');
  }

  function syncCardSelection(attrName, activeId) {
    container.querySelectorAll(`[${attrName}]`).forEach((card) => {
      const isSelected = card.getAttribute(attrName) === activeId;
      card.classList.toggle('is-selected', isSelected);
      const icon = card.querySelector('.fa-circle-check, .fa-circle');
      if (icon) {
        icon.className = `fa-solid ${isSelected ? 'fa-circle-check theme-text' : 'fa-circle'}`;
        icon.style.color = isSelected ? '' : 'var(--border-strong)';
      }
    });
  }

  function switchLoginMode(nextMode) {
    activeMode = nextMode;
    clearAuthError();
    if (pinInputEl) pinInputEl.value = '';

    const isStaff = activeMode === 'STAFF';
    if (modeStaffBtn) {
      modeStaffBtn.className = `btn btn-sm ${isStaff ? 'btn-primary' : 'btn-secondary'}`;
      modeStaffBtn.style.minHeight = '2.1rem';
      modeStaffBtn.style.padding = '0.3rem 0.6rem';
      modeStaffBtn.setAttribute('aria-selected', isStaff ? 'true' : 'false');
    }
    if (modeAllyBtn) {
      modeAllyBtn.className = `btn btn-sm ${!isStaff ? 'btn-primary' : 'btn-secondary'}`;
      modeAllyBtn.style.minHeight = '2.1rem';
      modeAllyBtn.style.padding = '0.3rem 0.6rem';
      modeAllyBtn.setAttribute('aria-selected', !isStaff ? 'true' : 'false');
    }

    staffGroup?.classList.toggle('hidden', !isStaff);
    allyGroup?.classList.toggle('hidden', isStaff);

    if (pinLabelEl) {
      pinLabelEl.textContent = isStaff ? 'PIN de Acceso Personal' : 'PIN de Tienda Aliada';
    }
    if (submitTextEl) {
      submitTextEl.textContent = isStaff ? 'Entrar al Sistema' : 'Entrar como Tienda Aliada';
    }
    if (submitBtnEl) {
      submitBtnEl.disabled = !isStaff && allyBranches.length === 0;
    }
  }

  modeStaffBtn?.addEventListener('click', () => switchLoginMode('STAFF'));
  modeAllyBtn?.addEventListener('click', () => switchLoginMode('ALLY'));

  container.querySelectorAll('[data-staff-card]').forEach((card) => {
    card.addEventListener('click', () => {
      const id = card.getAttribute('data-staff-card');
      if (!id) return;
      selectedUserId = id;
      syncCardSelection('data-staff-card', selectedUserId);
      clearAuthError();
      if (pinInputEl) pinInputEl.value = '';
    });
  });

  container.querySelectorAll('[data-ally-card]').forEach((card) => {
    card.addEventListener('click', () => {
      const id = card.getAttribute('data-ally-card');
      if (!id) return;
      selectedBranchId = id;
      syncCardSelection('data-ally-card', selectedBranchId);
      clearAuthError();
      if (pinInputEl) pinInputEl.value = '';
    });
  });

  toggleKeypadBtn?.addEventListener('click', () => {
    keypadVisible = !keypadVisible;
    keypadBoxEl?.classList.toggle('hidden', !keypadVisible);
    if (toggleKeypadTextEl) {
      toggleKeypadTextEl.textContent = keypadVisible ? 'Ocultar teclado' : 'Mostrar teclado';
    }
  });

  container.querySelectorAll('[data-pin-digit]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!pinInputEl) return;
      const maxLen = Number(pinInputEl.getAttribute('maxlength')) || 12;
      if (pinInputEl.value.length >= maxLen) return;
      pinInputEl.value += btn.getAttribute('data-pin-digit') || '';
      clearAuthError();
    });
  });

  container.querySelector('#auth-pin-clear')?.addEventListener('click', () => {
    if (!pinInputEl) return;
    pinInputEl.value = '';
    clearAuthError();
  });

  container.querySelector('#auth-pin-backspace')?.addEventListener('click', () => {
    if (!pinInputEl) return;
    pinInputEl.value = pinInputEl.value.slice(0, -1);
    clearAuthError();
  });

  pinFormEl?.addEventListener('submit', (e) => {
    e.preventDefault();
    clearAuthError();

    const typedPin = String(pinInputEl?.value || '').trim();
    if (!typedPin) {
      showAuthError('Ingresa tu PIN de acceso.');
      return;
    }

    if (activeMode === 'STAFF') {
      const currentUser = employees.find((u) => u.id === selectedUserId) || employees[0];
      const validPin = String(currentUser?.pin || currentUser?.password || '').trim();

      if (!currentUser || typedPin !== validPin) {
        showAuthError('PIN incorrecto para la cuenta seleccionada.');
        if (pinInputEl) pinInputEl.value = '';
        return;
      }

      const session = saveActiveSession(currentUser);
      if (typeof onAuthenticated === 'function') {
        onAuthenticated(session);
      }
      return;
    }

    const branch = allyBranches.find((b) => b.id === selectedBranchId) || allyBranches[0];
    if (!branch) {
      showAuthError('No hay tiendas aliadas activas configuradas.');
      return;
    }

    const validBranchPin = String(branch.pin || '').trim();
    if (!validBranchPin || typedPin !== validBranchPin) {
      showAuthError(`PIN incorrecto para ${branch.nombre}.`);
      if (pinInputEl) pinInputEl.value = '';
      return;
    }

    const allySession = saveActiveSession({
      id: branch.id,
      nombre: branch.nombre,
      username: branch.id,
      role: ROLES.TIENDA_ALIADA,
      branchId: branch.id,
      branchName: branch.nombre
    });

    if (typeof onAuthenticated === 'function') {
      onAuthenticated(allySession);
    }
  });
}

export default {
  getActiveSession,
  saveActiveSession,
  logoutSession,
  isLightBaseActive,
  resolveThemeLogoSrc,
  renderThemedLogoHtml,
  syncThemedLogosInDom,
  renderLoginGate
};
