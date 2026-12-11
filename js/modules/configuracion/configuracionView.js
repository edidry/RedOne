/**
 * ============================================================================
 * REDONE V5.0 — CONFIGURACIÓN CENTRALIZADA CON ACORDEONES, TEMAS Y TIENDAS B2B
 * Archivo: js/modules/configuracion/configuracionView.js
 * ============================================================================
 * - Ruta SPA: #configuracion (acceso exclusivo para ADMIN).
 * - Campos editables en blanco por defecto para facilitar captura y respaldo
 *   en Google Sheets, conservando Administrador (PIN 1234) y plantillas WhatsApp.
 * - Sincronización Nube con Google Sheets + Google Drive vía cloudSyncService.
 * - Selector independiente de Base Visual (Negro Carbono / Blanco Puro /
 *   Gris Pizarra / Crema Arena) separado del Color de Acento de Tema.
 * - Alta, edición completa, activación y eliminación de Tiendas Aliadas B2B.
 * - Redes Sociales (Facebook y TikTok) para la vista pública de seguimiento.
 * - Marca limpia: RedOne (sin R1) · Moneda: Pesos Mexicanos ($0.00 MXN).
 */

import { registerRoute } from '../../core/router.js';
import {
  storageAdapter,
  STORES,
  THEME_CATALOG,
  DEFAULT_WHATSAPP_TEMPLATES,
  getThemePresetById
} from '../../services/storageAdapter.js';
import {
  cloudSyncService,
  DEFAULT_APPS_SCRIPT_URL
} from '../../services/cloudSyncService.js';
import { isAdmin, isCounterModeActive } from '../../core/permissions.js';
import { formatMXN, roundMXN } from '../../utils/money.js';

const CONFIG_STYLE_ID = 'redone-config-styles-v3';

const SURFACE_OPTIONS = [
  {
    id: 'light',
    nombre: 'Blanco Puro',
    desc: 'Fondo claro luminoso y tarjetas blancas',
    canvasBg: '#F1F5F9',
    cardBg: '#FFFFFF',
    textSample: '#0F172A',
    borderSample: '#CBD5E1'
  },
  {
    id: 'dark',
    nombre: 'Negro Carbono',
    desc: 'Base oscura clásica de alto contraste',
    canvasBg: '#0F1218',
    cardBg: '#181C24',
    textSample: '#F8FAFC',
    borderSample: '#2B313E'
  },
  {
    id: 'slate',
    nombre: 'Gris Pizarra',
    desc: 'Tono gris azulado suave para laboratorio',
    canvasBg: '#1E293B',
    cardBg: '#28354B',
    textSample: '#F8FAFC',
    borderSample: '#3B4B64'
  },
  {
    id: 'warm',
    nombre: 'Crema / Arena',
    desc: 'Fondo cálido tipo papel para mostrador',
    canvasBg: '#F5F2EB',
    cardBg: '#FFFDF9',
    textSample: '#1C1917',
    borderSample: '#D6D0C2'
  }
];

const CONFIG_CSS = `
.cfg-wrap { display: flex; flex-direction: column; gap: 0.95rem; padding-bottom: 1.5rem; }
.cfg-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.75rem; }
.cfg-title { margin: 0; font-size: 1.2rem; font-weight: 900; color: var(--text-primary); }
.cfg-sub { margin: 0.2rem 0 0 0; font-size: 0.78rem; color: var(--text-muted); }
.cfg-grid-2 { display: grid; grid-template-columns: 1fr; gap: 0.85rem; }
@media (min-width: 1024px) { .cfg-grid-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
.cfg-form-grid { display: grid; grid-template-columns: 1fr; gap: 0.75rem; }
@media (min-width: 640px) {
  .cfg-form-grid.cols-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .cfg-form-grid.cols-3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .cfg-form-grid.cols-4 { grid-template-columns: repeat(4, minmax(0, 1fr)); }
}
.cfg-stack { display: flex; flex-direction: column; gap: 0.75rem; }

/* Acordeones compactos */
.cfg-accordion {
  border-radius: 1rem;
  background: var(--bg-card);
  border: 1px solid var(--border-subtle);
  overflow: hidden;
  box-shadow: var(--shadow-card);
  transition: border-color 0.18s ease;
}
.cfg-accordion.is-open {
  border-color: var(--theme-accent);
}
.cfg-acc-trigger {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  padding: 0.9rem 1rem;
  background: transparent;
  border: none;
  color: inherit;
  text-align: left;
  cursor: pointer;
}
.cfg-acc-trigger:hover {
  background: var(--bg-hover-subtle);
}
.cfg-acc-left {
  display: flex;
  align-items: flex-start;
  gap: 0.7rem;
  min-width: 0;
  flex: 1;
}
.cfg-acc-icon {
  width: 2.15rem;
  height: 2.15rem;
  border-radius: 0.65rem;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  background: var(--theme-accent-soft);
  color: var(--theme-accent);
  font-size: 0.95rem;
}
.cfg-acc-title {
  margin: 0;
  font-size: 0.92rem;
  font-weight: 800;
  color: var(--text-primary);
}
.cfg-acc-desc {
  margin: 0.18rem 0 0 0;
  font-size: 0.74rem;
  color: var(--text-muted);
  line-height: 1.35;
}
.cfg-acc-chevron {
  color: var(--text-muted);
  transition: transform 0.2s ease;
  flex-shrink: 0;
}
.cfg-accordion.is-open .cfg-acc-chevron {
  transform: rotate(180deg);
  color: var(--theme-accent);
}
.cfg-acc-body {
  padding: 0.95rem 1rem 1.05rem;
  border-top: 1px solid var(--border-subtle);
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
}
.cfg-accordion:not(.is-open) .cfg-acc-body {
  display: none;
}

/* Selector de Base Visual (Negro / Blanco / Pizarra / Crema) */
.cfg-surface-grid {
  display: grid;
  grid-template-columns: repeat(1, minmax(0, 1fr));
  gap: 0.6rem;
}
@media (min-width: 640px) {
  .cfg-surface-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (min-width: 1024px) {
  .cfg-surface-grid { grid-template-columns: repeat(4, minmax(0, 1fr)); }
}
.cfg-surface-btn {
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
  padding: 0.7rem 0.75rem;
  border-radius: 0.85rem;
  background: var(--bg-input);
  border: 2px solid var(--border-subtle);
  color: var(--text-primary);
  text-align: left;
  cursor: pointer;
  transition: border-color 0.15s ease, transform 0.1s ease;
}
.cfg-surface-btn:hover {
  border-color: var(--border-strong);
}
.cfg-surface-btn.is-active {
  border-color: var(--theme-accent);
  background: var(--theme-accent-soft);
}
.cfg-surface-preview {
  width: 100%;
  height: 2.35rem;
  border-radius: 0.55rem;
  padding: 0.35rem 0.5rem;
  display: flex;
  align-items: center;
  justify-content: space-between;
  border: 1px solid var(--prev-border, #CBD5E1);
  background: var(--prev-canvas, #F1F5F9);
}
.cfg-surface-card-chip {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  padding: 0.18rem 0.45rem;
  border-radius: 0.35rem;
  background: var(--prev-card, #FFFFFF);
  color: var(--prev-text, #0F172A);
  font-size: 0.66rem;
  font-weight: 800;
  border: 1px solid var(--prev-border, #CBD5E1);
}

/* Catálogo visual de temas */
.cfg-swatch-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.5rem;
}
@media (min-width: 640px) {
  .cfg-swatch-grid { grid-template-columns: repeat(4, minmax(0, 1fr)); }
}
.cfg-swatch-btn {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem 0.65rem;
  border-radius: 0.65rem;
  background: var(--bg-input);
  border: 1px solid var(--border-subtle);
  color: var(--text-secondary);
  font-size: 0.74rem;
  font-weight: 700;
  cursor: pointer;
  text-align: left;
}
.cfg-swatch-btn.is-active {
  border-color: var(--swatch-color, var(--theme-accent));
  background: var(--theme-accent-soft);
  color: var(--text-primary);
}
.cfg-swatch-dot {
  width: 0.95rem;
  height: 0.95rem;
  border-radius: 9999px;
  flex-shrink: 0;
  border: 2px solid rgba(148, 163, 184, 0.45);
}

/* Tiendas aliadas */
.cfg-branch-list { display: flex; flex-direction: column; gap: 0.65rem; }
.cfg-branch-card {
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
  padding: 0.8rem 0.9rem;
  border-radius: 0.85rem;
  background: var(--bg-input);
  border: 1px solid var(--border-subtle);
}
.cfg-branch-top {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.6rem;
}
.cfg-branch-info { min-width: 0; flex: 1; }
.cfg-branch-name {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.45rem;
  font-size: 0.88rem;
  font-weight: 800;
  color: var(--text-primary);
}
.cfg-branch-meta { font-size: 0.74rem; color: var(--text-muted); margin-top: 0.2rem; }
.cfg-branch-edit-box {
  padding: 0.8rem;
  border-radius: 0.75rem;
  background: var(--bg-card);
  border: 1px dashed var(--theme-accent);
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.cfg-textarea {
  width: 100%;
  min-height: 5.5rem;
  resize: vertical;
  background: var(--bg-input);
  color: var(--text-primary);
  border: 1px solid var(--border-subtle);
  border-radius: 0.75rem;
  padding: 0.65rem 0.75rem;
  font-size: 0.8rem;
  line-height: 1.45;
  outline: none;
}
.cfg-textarea:focus { border-color: var(--theme-accent); }
.cfg-pill {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  padding: 0.2rem 0.55rem;
  border-radius: 9999px;
  font-size: 0.69rem;
  font-weight: 800;
  background: rgba(16, 185, 129, 0.14);
  color: #059669;
  border: 1px solid rgba(16, 185, 129, 0.32);
}
html[data-surface="dark"] .cfg-pill,
html[data-surface="slate"] .cfg-pill {
  color: #6EE7B7;
}
.cfg-pill.off {
  background: rgba(148, 163, 184, 0.14);
  color: var(--text-secondary);
  border-color: rgba(148, 163, 184, 0.28);
}
.cfg-footer-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  padding: 0.95rem 1rem;
  border-radius: 1rem;
  background: var(--bg-card);
  border: 1px solid var(--border-subtle);
}
`;

function ensureConfigStyles() {
  if (typeof document === 'undefined') return;
  if (document.getElementById(CONFIG_STYLE_ID)) return;
  const styleEl = document.createElement('style');
  styleEl.id = CONFIG_STYLE_ID;
  styleEl.textContent = CONFIG_CSS;
  document.head.appendChild(styleEl);
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function notifyRedOne(msg, type = 'info') {
  if (typeof window !== 'undefined' && window.RedOne && typeof window.RedOne.toast === 'function') {
    window.RedOne.toast(msg, type);
  }
}

function getCurrentSurfaceId(cfg) {
  const fromLocal =
    typeof localStorage !== 'undefined' ? localStorage.getItem('redone_surface_theme') : '';
  const candidate =
    fromLocal || cfg?.surfaceTheme || cfg?.theme?.surface || 'dark';
  return SURFACE_OPTIONS.some((s) => s.id === candidate) ? candidate : 'dark';
}

function applySurfacePreference(surfaceId) {
  const valid = SURFACE_OPTIONS.some((s) => s.id === surfaceId) ? surfaceId : 'dark';
  try {
    localStorage.setItem('redone_surface_theme', valid);
  } catch {
    // ignorar si storage está restringido
  }
  if (typeof window !== 'undefined' && typeof window.applyRedOneSurface === 'function') {
    window.applyRedOneSurface(valid);
  } else if (typeof document !== 'undefined') {
    document.documentElement.setAttribute('data-surface', valid);
  }
  return valid;
}

function getNormalizedConfig() {
  const raw = storageAdapter.getConfig() || {};
  const workshop = raw.workshop || {};
  const social = raw.social || raw.redes || raw.socialLinks || {};
  const labor = raw.labor || raw.tarifas || {};
  const androidLabor = labor.android || {};
  const iphoneLabor = labor.iphone || {};
  const otherLabor = labor.otros || labor.categories || {};
  const warranty = raw.warranty || raw.garantia || {};
  const delivery = raw.delivery || raw.tiempos || {};
  const whatsapp = raw.whatsapp || {};
  const whatsappTemplates = raw.whatsappTemplates || {};
  const theme = raw.theme || {};
  const cloudSync = raw.cloudSync || {};
  const surface = getCurrentSurfaceId(raw);

  const branches = Array.isArray(raw.branches)
    ? raw.branches
        .filter((b) => b && (b.nombre || b.id))
        .map((b, idx) => {
          const preset = b?.themeId
            ? getThemePresetById(b.themeId)
            : THEME_CATALOG[idx % THEME_CATALOG.length];
          return {
            ...b,
            id: b.id || `b2b-${idx + 1}`,
            nombre: String(b.nombre || '').trim(),
            contacto: String(b.contacto || b.whatsapp || '').trim(),
            whatsapp: String(b.whatsapp || b.contacto || '').trim(),
            pin: String(b.pin || '').trim(),
            themeId: b.themeId || preset.id,
            accentColor: b.accentColor || preset.accentColor,
            activa: b.activa !== false
          };
        })
    : [];

  return {
    ...raw,
    surfaceTheme: surface,
    workshop: {
      nombre: workshop.nombre !== undefined ? String(workshop.nombre) : 'RedOne',
      telefono: workshop.telefono !== undefined ? String(workshop.telefono) : '',
      direccion: workshop.direccion !== undefined ? String(workshop.direccion) : '',
      pieTicket: workshop.pieTicket !== undefined ? String(workshop.pieTicket) : '',
      logoDark: workshop.logoDark || 'assets/logo-dark.png',
      logoLight: workshop.logoLight || 'assets/logo-light.png'
    },
    social: {
      facebook: social.facebook !== undefined ? String(social.facebook).trim() : '',
      tiktok: social.tiktok !== undefined ? String(social.tiktok).trim() : ''
    },
    theme: {
      surface,
      accentColor: theme.accentColor || '#EF4444',
      themeId: theme.themeId || 'redone_crimson',
      roleThemes: {
        ADMIN: theme.roleThemes?.ADMIN || 'redone_crimson',
        TECNICO: theme.roleThemes?.TECNICO || 'sapphire_blue',
        MOSTRADOR: theme.roleThemes?.MOSTRADOR || 'emerald_green'
      },
      employeeThemes: { ...(theme.employeeThemes || {}) },
      defaultAllyTheme: theme.defaultAllyTheme || 'electric_cyan'
    },
    labor: {
      android: {
        entrada: roundMXN(androidLabor.entrada ?? raw.androidEntrada ?? 0),
        media: roundMXN(androidLabor.media ?? raw.androidMedia ?? 0),
        premium: roundMXN(androidLabor.premium ?? raw.androidPremium ?? 0)
      },
      iphone: {
        entrada: roundMXN(iphoneLabor.entrada ?? raw.iphoneEntrada ?? 0),
        media: roundMXN(iphoneLabor.media ?? raw.iphoneMedia ?? 0),
        proMax: roundMXN(iphoneLabor.proMax ?? raw.iphoneProMax ?? 0)
      },
      otros: {
        laptop: roundMXN(otherLabor.laptop ?? 0),
        impresora: roundMXN(otherLabor.impresora ?? 0),
        general: roundMXN(otherLabor.general ?? 0)
      }
    },
    warranty: {
      defaultFundPercent: Number(warranty.defaultFundPercent ?? 0),
      discountThreshold: Number(warranty.discountThreshold ?? 0),
      standardDays: Number(warranty.standardDays ?? 0),
      fullWarrantyText:
        warranty.fullWarrantyText !== undefined ? String(warranty.fullWarrantyText) : '',
      reducedWarrantyText:
        warranty.reducedWarrantyText !== undefined ? String(warranty.reducedWarrantyText) : ''
    },
    delivery: {
      expressText: delivery.expressText !== undefined ? String(delivery.expressText) : '',
      normalText: delivery.normalText !== undefined ? String(delivery.normalText) : '',
      specialOrderText:
        delivery.specialOrderText !== undefined ? String(delivery.specialOrderText) : ''
    },
    branches,
    whatsappTemplates: {
      ...DEFAULT_WHATSAPP_TEMPLATES,
      ...whatsappTemplates
    },
    whatsapp: {
      quoteTemplate:
        whatsapp.quoteTemplate !== undefined
          ? String(whatsapp.quoteTemplate)
          : whatsappTemplates.presupuesto || DEFAULT_WHATSAPP_TEMPLATES.presupuesto,
      readyTemplate:
        whatsapp.readyTemplate !== undefined
          ? String(whatsapp.readyTemplate)
          : whatsappTemplates.ordenLista || DEFAULT_WHATSAPP_TEMPLATES.ordenLista,
      receiptTemplate:
        whatsapp.receiptTemplate !== undefined
          ? String(whatsapp.receiptTemplate)
          : whatsappTemplates.ordenRecibida || DEFAULT_WHATSAPP_TEMPLATES.ordenRecibida
    },
    cloudSync: {
      enabled: cloudSync.enabled !== undefined ? Boolean(cloudSync.enabled) : true,
      appsScriptUrl: String(cloudSync.appsScriptUrl || DEFAULT_APPS_SCRIPT_URL).trim(),
      googleDriveFolderId: String(cloudSync.googleDriveFolderId || '').trim(),
      lastSyncAt: cloudSync.lastSyncAt || null
    }
  };
}

function buildThemeSelectOptionsHtml(selectedThemeId, includeInheritOption = false) {
  const inheritHtml = includeInheritOption
    ? `<option value="" ${!selectedThemeId ? 'selected' : ''}>Usar tema de su rol</option>`
    : '';
  const optionsHtml = THEME_CATALOG.map(
    (t) =>
      `<option value="${escapeHtml(t.id)}" ${
        selectedThemeId === t.id ? 'selected' : ''
      }>${escapeHtml(t.nombre)} (${escapeHtml(t.accentColor)})</option>`
  ).join('');
  return inheritHtml + optionsHtml;
}

/**
 * Renderiza la vista de Configuración Centralizada (#configuracion)
 * @param {HTMLElement} container
 * @param {Object} session
 */
export async function renderConfiguracionView(container, session = {}) {
  if (!container) return;
  ensureConfigStyles();

  if (!isAdmin(session?.role)) {
    container.innerHTML = `
      <div class="card card-accent text-center py-10 space-y-3">
        <i class="fa-solid fa-lock text-2xl text-amber-400" aria-hidden="true"></i>
        <h2 class="text-base font-extrabold text-white">Acceso Restringido a Administración</h2>
        <p class="text-xs text-slate-400 max-w-md mx-auto">
          Solo el perfil ADMIN puede editar tarifas, garantías, sucursales B2B y plantillas en RedOne.
        </p>
        <div>
          <a href="#dashboard" data-route="dashboard" class="btn btn-primary btn-sm">Volver al Panel</a>
        </div>
      </div>
    `;
    return;
  }

  if (isCounterModeActive()) {
    container.innerHTML = `
      <div class="card card-accent text-center py-10 space-y-3">
        <i class="fa-solid fa-eye-slash text-2xl text-amber-400" aria-hidden="true"></i>
        <h2 class="text-base font-extrabold text-white">Modo Mostrador Activo</h2>
        <p class="text-xs text-slate-400 max-w-md mx-auto">
          Las tarifas internas, porcentajes de fondo de garantía y reglas confidenciales de descuento están ocultas mientras atiendes frente al cliente. Desactiva el Modo Mostrador en la barra lateral o superior para editar Configuración.
        </p>
        <div>
          <a href="#dashboard" data-route="dashboard" class="btn btn-primary btn-sm">Volver al Panel</a>
        </div>
      </div>
    `;
    return;
  }

  const uiState = {
    openSections: new Set(['nube', 'temas', 'tiendas', 'taller', 'redes']),
    editingBranchIdx: null,
    syncBusy: false,
    lastSyncMessage: ''
  };

  async function syncBranchesToCloud(branchesList) {
    if (!cloudSyncService?.isEnabled?.()) return;
    const list = Array.isArray(branchesList) ? branchesList : [];
    for (const branch of list) {
      if (branch?.id) {
        await cloudSyncService.saveAndSyncItem(STORES.BRANCHES, branch);
      }
    }
  }

  async function paint() {
    const cfg = getNormalizedConfig();
    applySurfacePreference(cfg.surfaceTheme);
    const employees = await storageAdapter.getAll(STORES.EMPLOYEES);
    const activeEmployees = employees.filter((e) => e && e.activo !== false);

    const renderAccordionSection = ({ id, icon, title, description, badgeText = '', bodyHtml }) => {
      const isOpen = uiState.openSections.has(id);
      return `
        <article class="cfg-accordion ${isOpen ? 'is-open' : ''}" data-acc-section="${escapeHtml(id)}">
          <button
            type="button"
            class="cfg-acc-trigger"
            data-acc-toggle="${escapeHtml(id)}"
            aria-expanded="${isOpen ? 'true' : 'false'}"
          >
            <div class="cfg-acc-left">
              <div class="cfg-acc-icon">
                <i class="fa-solid ${escapeHtml(icon)}" aria-hidden="true"></i>
              </div>
              <div>
                <h3 class="cfg-acc-title">
                  ${escapeHtml(title)}
                  ${badgeText ? `<span class="cfg-pill" style="margin-left:0.4rem;">${escapeHtml(badgeText)}</span>` : ''}
                </h3>
                <p class="cfg-acc-desc">${escapeHtml(description)}</p>
              </div>
            </div>
            <i class="fa-solid fa-chevron-down cfg-acc-chevron" aria-hidden="true"></i>
          </button>

          <div class="cfg-acc-body">
            ${bodyHtml}
          </div>
        </article>
      `;
    };

    const lastSyncLabel = cfg.cloudSync.lastSyncAt
      ? new Date(cfg.cloudSync.lastSyncAt).toLocaleString('es-MX')
      : 'Sin sincronizar aún';

    const cloudSyncBodyHtml = `
      <div class="cfg-form-grid cols-2">
        <div class="form-group">
          <label for="cfg-cloud-url" class="form-label"><span>URL Web App Google Apps Script (/exec)</span></label>
          <input
            type="url"
            id="cfg-cloud-url"
            class="form-input form-input-mono"
            value="${escapeHtml(cfg.cloudSync.appsScriptUrl)}"
            placeholder="https://script.google.com/macros/s/.../exec"
          />
        </div>

        <div class="form-group">
          <label for="cfg-cloud-folder" class="form-label"><span>ID Carpeta Raíz Google Drive (opcional)</span></label>
          <input
            type="text"
            id="cfg-cloud-folder"
            class="form-input form-input-mono"
            value="${escapeHtml(cfg.cloudSync.googleDriveFolderId)}"
            placeholder="ID de carpeta en Google Drive"
          />
        </div>
      </div>

      <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:0.65rem;">
        <label style="display:inline-flex;align-items:center;gap:0.45rem;font-size:0.78rem;font-weight:700;color:var(--text-primary);cursor:pointer;">
          <input
            type="checkbox"
            id="cfg-cloud-enabled"
            ${cfg.cloudSync.enabled ? 'checked' : ''}
          />
          <span>Activar sincronización en la nube (Google Sheets + Drive)</span>
        </label>

        <div class="cfg-sub" style="margin:0;">
          Última sincronización: <strong class="font-mono">${escapeHtml(lastSyncLabel)}</strong>
        </div>
      </div>

      <div style="display:flex;flex-wrap:wrap;gap:0.5rem;">
        <button
          type="button"
          id="cfg-btn-cloud-ping"
          class="btn btn-secondary btn-sm"
          ${uiState.syncBusy ? 'disabled' : ''}
        >
          <i class="fa-solid fa-plug" aria-hidden="true"></i>
          <span>Probar Conexión</span>
        </button>

        <button
          type="button"
          id="cfg-btn-cloud-sync"
          class="btn btn-primary btn-sm"
          ${uiState.syncBusy ? 'disabled' : ''}
        >
          <i class="fa-solid fa-cloud-arrow-up" aria-hidden="true"></i>
          <span>${uiState.syncBusy ? 'Sincronizando...' : 'Sincronizar Pendientes'}</span>
        </button>

        <button
          type="button"
          id="cfg-btn-cloud-full"
          class="btn btn-secondary btn-sm"
          ${uiState.syncBusy ? 'disabled' : ''}
        >
          <i class="fa-solid fa-database" aria-hidden="true"></i>
          <span>Subir Todo (Config, Inventario, Órdenes, Tiendas)</span>
        </button>
      </div>

      ${
        uiState.lastSyncMessage
          ? `<div class="rounded-lg border px-3 py-2 text-xs font-mono" style="background:var(--bg-input);border-color:var(--border-subtle);color:var(--text-secondary);">${escapeHtml(uiState.lastSyncMessage)}</div>`
          : ''
      }
    `;

    const branchesBodyHtml = `
      <div class="rounded-xl border p-3.5 space-y-3" style="background:var(--bg-input);border-color:var(--border-subtle);">
        <div class="text-xs font-extrabold text-white">
          <i class="fa-solid fa-plus-circle theme-text mr-1" aria-hidden="true"></i>
          Registrar Nueva Tienda Aliada / Sucursal
        </div>

        <div class="cfg-form-grid cols-4" style="align-items:end;">
          <div class="form-group">
            <label for="cfg-new-branch-name" class="form-label"><span>Nombre de la tienda *</span></label>
            <input type="text" id="cfg-new-branch-name" class="form-input" placeholder="Nombre de la tienda" />
          </div>

          <div class="form-group">
            <label for="cfg-new-branch-contact" class="form-label"><span>Contacto / Teléfono</span></label>
            <input type="text" id="cfg-new-branch-contact" class="form-input" placeholder="Teléfono o contacto" />
          </div>

          <div class="form-group">
            <label for="cfg-new-branch-pin" class="form-label"><span>PIN de acceso *</span></label>
            <input type="text" id="cfg-new-branch-pin" class="form-input form-input-mono font-bold" maxlength="10" placeholder="PIN (ej. 1111)" />
          </div>

          <div class="form-group">
            <label for="cfg-new-branch-theme" class="form-label"><span>Tema / Color de tienda</span></label>
            <select id="cfg-new-branch-theme" class="form-select">
              ${buildThemeSelectOptionsHtml('electric_cyan', false)}
            </select>
          </div>
        </div>

        <div style="display:flex;justify-content:flex-end;">
          <button type="button" id="cfg-btn-add-branch" class="btn btn-primary btn-sm">
            <i class="fa-solid fa-plus" aria-hidden="true"></i>
            <span>Agregar Tienda Aliada</span>
          </button>
        </div>
      </div>

      <div class="cfg-branch-list" id="cfg-branch-list">
        ${
          cfg.branches.length === 0
            ? `<div class="cfg-sub" style="padding:0.4rem 0;">No hay tiendas aliadas registradas todavía. Agrega una arriba.</div>`
            : cfg.branches
                .map((b, idx) => {
                  const preset = getThemePresetById(b.themeId);
                  const branchColor = b.accentColor || preset.accentColor;
                  const isEditing = uiState.editingBranchIdx === idx;

                  return `
              <div class="cfg-branch-card" style="border-left:4px solid ${escapeHtml(branchColor)};">
                <div class="cfg-branch-top">
                  <div class="cfg-branch-info">
                    <div class="cfg-branch-name">
                      <span>${escapeHtml(b.nombre)}</span>
                      <span class="cfg-pill ${b.activa !== false ? '' : 'off'}">
                        ${b.activa !== false ? 'Activa' : 'Inactiva'}
                      </span>
                      <span class="badge badge-folio font-mono">PIN: ${escapeHtml(b.pin || '----')}</span>
                      <span class="badge" style="background:${escapeHtml(branchColor)}22;color:${escapeHtml(branchColor)};border:1px solid ${escapeHtml(branchColor)}66;">
                        ● ${escapeHtml(preset.nombre)}
                      </span>
                    </div>
                    <div class="cfg-branch-meta">
                      Contacto / Teléfono: <strong>${escapeHtml(b.contacto || 'Sin contacto registrado')}</strong>
                    </div>
                  </div>

                  <div style="display:flex;flex-wrap:wrap;align-items:center;gap:0.4rem;">
                    <button type="button" data-branch-edit-open="${idx}" class="btn btn-secondary btn-sm">
                      <i class="fa-solid fa-pen-to-square" aria-hidden="true"></i>
                      <span>${isEditing ? 'Cerrar Edición' : 'Editar'}</span>
                    </button>
                    <button type="button" data-branch-toggle="${idx}" class="btn btn-secondary btn-sm">
                      ${b.activa !== false ? 'Desactivar' : 'Activar'}
                    </button>
                    <button type="button" data-branch-delete="${idx}" class="btn btn-danger btn-sm" aria-label="Eliminar tienda aliada">
                      <i class="fa-solid fa-trash" aria-hidden="true"></i>
                    </button>
                  </div>
                </div>

                ${
                  isEditing
                    ? `
                  <div class="cfg-branch-edit-box">
                    <div class="text-xs font-extrabold text-white">
                      Editando: ${escapeHtml(b.nombre)}
                    </div>
                    <div class="cfg-form-grid cols-4">
                      <div class="form-group">
                        <label class="form-label"><span>Nombre de la tienda *</span></label>
                        <input type="text" id="cfg-edit-branch-name-${idx}" class="form-input" value="${escapeHtml(b.nombre)}" />
                      </div>
                      <div class="form-group">
                        <label class="form-label"><span>Contacto / Teléfono</span></label>
                        <input type="text" id="cfg-edit-branch-contact-${idx}" class="form-input" value="${escapeHtml(b.contacto || '')}" placeholder="Encargado / Teléfono" />
                      </div>
                      <div class="form-group">
                        <label class="form-label"><span>PIN de acceso *</span></label>
                        <input type="text" id="cfg-edit-branch-pin-${idx}" class="form-input form-input-mono font-bold" maxlength="10" value="${escapeHtml(b.pin || '')}" />
                      </div>
                      <div class="form-group">
                        <label class="form-label"><span>Tema / Color</span></label>
                        <select id="cfg-edit-branch-theme-${idx}" class="form-select">
                          ${buildThemeSelectOptionsHtml(b.themeId || preset.id, false)}
                        </select>
                      </div>
                    </div>
                    <div style="display:flex;justify-content:flex-end;gap:0.5rem;">
                      <button type="button" data-branch-edit-cancel="${idx}" class="btn btn-secondary btn-sm">Cancelar</button>
                      <button type="button" data-branch-edit-save="${idx}" class="btn btn-primary btn-sm">
                        <i class="fa-solid fa-check" aria-hidden="true"></i>
                        <span>Guardar Cambios de Tienda</span>
                      </button>
                    </div>
                  </div>
                `
                    : ''
                }
              </div>
            `;
                })
                .join('')
        }
      </div>
    `;

    const themesBodyHtml = `
      <div class="space-y-4">
        <div class="rounded-xl border p-3.5 space-y-2.5" style="background:var(--bg-input);border-color:var(--border-subtle);">
          <div>
            <div class="text-xs font-extrabold text-white">
              <i class="fa-solid fa-circle-half-stroke theme-text mr-1" aria-hidden="true"></i>
              Base Visual / Fondo de Interfaz (Independiente del Color de Acento)
            </div>
            <p class="cfg-sub" style="margin-top:0.15rem;">
              Elige si deseas toda la aplicación en fondo Blanco, Negro, Gris Pizarra o Crema mientras conservas los colores de bordes y botones de cada tema.
            </p>
          </div>

          <div class="cfg-surface-grid">
            ${SURFACE_OPTIONS.map((surf) => {
              const isSelected = cfg.surfaceTheme === surf.id;
              return `
                <button
                  type="button"
                  data-select-surface="${escapeHtml(surf.id)}"
                  class="cfg-surface-btn ${isSelected ? 'is-active' : ''}"
                  aria-pressed="${isSelected ? 'true' : 'false'}"
                >
                  <div
                    class="cfg-surface-preview"
                    style="--prev-canvas:${surf.canvasBg};--prev-card:${surf.cardBg};--prev-text:${surf.textSample};--prev-border:${surf.borderSample};"
                  >
                    <span class="cfg-surface-card-chip">
                      <span style="width:8px;height:8px;border-radius:9999px;background:var(--theme-accent);display:inline-block;"></span>
                      <span>RedOne</span>
                    </span>
                    ${
                      isSelected
                        ? '<i class="fa-solid fa-circle-check theme-text" aria-hidden="true"></i>'
                        : ''
                    }
                  </div>
                  <div>
                    <div style="font-size:0.8rem;font-weight:800;">${escapeHtml(surf.nombre)}</div>
                    <div style="font-size:0.69rem;color:var(--text-muted);line-height:1.3;">${escapeHtml(surf.desc)}</div>
                  </div>
                </button>
              `;
            }).join('')}
          </div>
        </div>

        <div>
          <span class="form-label">Color de Acento y Bordes para tu Panel Administrador</span>
          <div class="cfg-swatch-grid">
            ${THEME_CATALOG.map((t) => {
              const isSelected = cfg.theme.themeId === t.id;
              return `
                <button
                  type="button"
                  data-select-admin-theme="${escapeHtml(t.id)}"
                  class="cfg-swatch-btn ${isSelected ? 'is-active' : ''}"
                  style="--swatch-color:${escapeHtml(t.accentColor)};"
                >
                  <span class="cfg-swatch-dot" style="background:${escapeHtml(t.accentColor)};"></span>
                  <span>${escapeHtml(t.nombre)}</span>
                </button>
              `;
            }).join('')}
          </div>
        </div>

        <div class="cfg-form-grid cols-3">
          <div class="form-group">
            <label for="cfg-theme-role-admin" class="form-label"><span>Tema Rol: Administrador</span></label>
            <select id="cfg-theme-role-admin" class="form-select">
              ${buildThemeSelectOptionsHtml(cfg.theme.roleThemes?.ADMIN || 'redone_crimson', false)}
            </select>
          </div>

          <div class="form-group">
            <label for="cfg-theme-role-tecnico" class="form-label"><span>Tema Rol: Técnico</span></label>
            <select id="cfg-theme-role-tecnico" class="form-select">
              ${buildThemeSelectOptionsHtml(cfg.theme.roleThemes?.TECNICO || 'sapphire_blue', false)}
            </select>
          </div>

          <div class="form-group">
            <label for="cfg-theme-role-mostrador" class="form-label"><span>Tema Rol: Mostrador</span></label>
            <select id="cfg-theme-role-mostrador" class="form-select">
              ${buildThemeSelectOptionsHtml(cfg.theme.roleThemes?.MOSTRADOR || 'emerald_green', false)}
            </select>
          </div>
        </div>

        <div class="cfg-form-grid cols-2">
          <div class="form-group">
            <label for="cfg-theme-custom-hex" class="form-label"><span>Color Personalizado Exacto (Hex)</span></label>
            <div style="display:flex;align-items:center;gap:0.5rem;">
              <input
                type="color"
                id="cfg-theme-custom-hex"
                value="${escapeHtml(cfg.theme.accentColor || '#EF4444')}"
                style="width:3rem;height:2.4rem;border:none;border-radius:0.5rem;background:transparent;cursor:pointer;"
              />
              <span class="text-xs font-mono text-slate-300">${escapeHtml(cfg.theme.accentColor || '#EF4444')}</span>
            </div>
          </div>

          <div class="form-group">
            <label for="cfg-theme-default-ally" class="form-label"><span>Tema Predeterminado para Tiendas Nuevas</span></label>
            <select id="cfg-theme-default-ally" class="form-select">
              ${buildThemeSelectOptionsHtml(cfg.theme.defaultAllyTheme || 'electric_cyan', false)}
            </select>
          </div>
        </div>

        ${
          activeEmployees.length > 0
            ? `
          <div class="rounded-xl border p-3 space-y-2.5" style="background:var(--bg-input);border-color:var(--border-subtle);">
            <div class="text-xs font-extrabold text-white">
              Tema Individual por Empleado (opcional, sobrescribe el tema de su rol)
            </div>
            <div class="cfg-form-grid cols-2">
              ${activeEmployees
                .map((emp) => {
                  const empThemeId = cfg.theme.employeeThemes?.[emp.id] || '';
                  return `
                    <div class="form-group">
                      <label for="cfg-emp-theme-${escapeHtml(emp.id)}" class="form-label">
                        <span>${escapeHtml(emp.nombre || emp.username)} (${escapeHtml(emp.role || 'STAFF')})</span>
                      </label>
                      <select id="cfg-emp-theme-${escapeHtml(emp.id)}" data-emp-theme-select="${escapeHtml(emp.id)}" class="form-select">
                        ${buildThemeSelectOptionsHtml(empThemeId, true)}
                      </select>
                    </div>
                  `;
                })
                .join('')}
            </div>
          </div>
        `
            : ''
        }
      </div>
    `;

    const workshopBodyHtml = `
      <div class="cfg-form-grid cols-3">
        <div class="form-group">
          <label for="cfg-ws-name" class="form-label"><span>Nombre comercial</span></label>
          <input type="text" id="cfg-ws-name" class="form-input" value="${escapeHtml(cfg.workshop.nombre)}" placeholder="Nombre de tu taller" />
        </div>
        <div class="form-group">
          <label for="cfg-ws-phone" class="form-label"><span>Teléfono / WhatsApp del taller</span></label>
          <input type="text" id="cfg-ws-phone" class="form-input form-input-mono" value="${escapeHtml(cfg.workshop.telefono)}" placeholder="Número de teléfono" />
        </div>
        <div class="form-group">
          <label for="cfg-ws-address" class="form-label"><span>Dirección / Ubicación</span></label>
          <input type="text" id="cfg-ws-address" class="form-input" value="${escapeHtml(cfg.workshop.direccion)}" placeholder="Dirección del taller" />
        </div>
      </div>

      <div class="form-group">
        <label for="cfg-ws-footer" class="form-label"><span>Mensaje legal / pie de ticket térmico</span></label>
        <input type="text" id="cfg-ws-footer" class="form-input" value="${escapeHtml(cfg.workshop.pieTicket)}" placeholder="Mensaje de pie de ticket" />
      </div>
    `;

    const socialBodyHtml = `
      <p class="cfg-sub" style="margin:0;">
        Estos enlaces se muestran en la página de seguimiento (<code>seguimiento.html</code>) para que tus clientes visiten tu Facebook y TikTok.
      </p>
      <div class="cfg-form-grid cols-2">
        <div class="form-group">
          <label for="cfg-social-facebook" class="form-label">
            <span><i class="fa-brands fa-facebook text-sky-400 mr-1" aria-hidden="true"></i>Enlace de Facebook</span>
          </label>
          <input
            type="url"
            id="cfg-social-facebook"
            class="form-input form-input-mono"
            value="${escapeHtml(cfg.social.facebook)}"
            placeholder="https://www.facebook.com/tu-pagina"
          />
        </div>

        <div class="form-group">
          <label for="cfg-social-tiktok" class="form-label">
            <span><i class="fa-brands fa-tiktok text-pink-400 mr-1" aria-hidden="true"></i>Enlace de TikTok</span>
          </label>
          <input
            type="url"
            id="cfg-social-tiktok"
            class="form-input form-input-mono"
            value="${escapeHtml(cfg.social.tiktok)}"
            placeholder="https://www.tiktok.com/@tu-usuario"
          />
        </div>
      </div>
    `;

    const laborBodyHtml = `
      <div class="cfg-grid-2">
        <div class="card cfg-stack" style="background:var(--bg-input);">
          <h4 class="card-title" style="font-size:0.86rem;">
            <i class="fa-brands fa-android text-emerald-400" aria-hidden="true"></i>
            <span>Celulares Android (MXN)</span>
          </h4>
          <div class="cfg-form-grid cols-3">
            <div class="form-group">
              <label for="cfg-and-entrada" class="form-label"><span>Gama Entrada</span></label>
              <input type="number" id="cfg-and-entrada" class="form-input form-input-mono" min="0" step="1" value="${cfg.labor.android.entrada}" />
            </div>
            <div class="form-group">
              <label for="cfg-and-media" class="form-label"><span>Gama Media</span></label>
              <input type="number" id="cfg-and-media" class="form-input form-input-mono" min="0" step="1" value="${cfg.labor.android.media}" />
            </div>
            <div class="form-group">
              <label for="cfg-and-premium" class="form-label"><span>Gama Premium</span></label>
              <input type="number" id="cfg-and-premium" class="form-input form-input-mono" min="0" step="1" value="${cfg.labor.android.premium}" />
            </div>
          </div>
        </div>

        <div class="card cfg-stack" style="background:var(--bg-input);">
          <h4 class="card-title" style="font-size:0.86rem;">
            <i class="fa-brands fa-apple text-sky-400" aria-hidden="true"></i>
            <span>Apple / iPhone (MXN)</span>
          </h4>
          <div class="cfg-form-grid cols-3">
            <div class="form-group">
              <label for="cfg-ios-entrada" class="form-label"><span>Entrada (7–12)</span></label>
              <input type="number" id="cfg-ios-entrada" class="form-input form-input-mono" min="0" step="1" value="${cfg.labor.iphone.entrada}" />
            </div>
            <div class="form-group">
              <label for="cfg-ios-media" class="form-label"><span>Serie Pro (12–18)</span></label>
              <input type="number" id="cfg-ios-media" class="form-input form-input-mono" min="0" step="1" value="${cfg.labor.iphone.media}" />
            </div>
            <div class="form-group">
              <label for="cfg-ios-promax" class="form-label"><span>Pro Max (12–18)</span></label>
              <input type="number" id="cfg-ios-promax" class="form-input form-input-mono" min="0" step="1" value="${cfg.labor.iphone.proMax}" />
            </div>
          </div>
        </div>
      </div>

      <div class="cfg-form-grid cols-3">
        <div class="form-group">
          <label for="cfg-other-laptop" class="form-label"><span>Base Laptops / PC (MXN)</span></label>
          <input type="number" id="cfg-other-laptop" class="form-input form-input-mono" min="0" step="1" value="${cfg.labor.otros.laptop}" />
        </div>
        <div class="form-group">
          <label for="cfg-other-printer" class="form-label"><span>Base Impresoras (MXN)</span></label>
          <input type="number" id="cfg-other-printer" class="form-input form-input-mono" min="0" step="1" value="${cfg.labor.otros.impresora}" />
        </div>
        <div class="form-group">
          <label for="cfg-other-general" class="form-label"><span>Base Otros Equipos (MXN)</span></label>
          <input type="number" id="cfg-other-general" class="form-input form-input-mono" min="0" step="1" value="${cfg.labor.otros.general}" />
        </div>
      </div>
    `;

    const warrantyDeliveryBodyHtml = `
      <div class="cfg-grid-2">
        <div class="space-y-3">
          <div class="text-xs font-extrabold text-white">Reglas de Garantía y Descuento</div>
          <div class="cfg-form-grid cols-3">
            <div class="form-group">
              <label for="cfg-war-fund" class="form-label"><span>Fondo garantía (%)</span></label>
              <input type="number" id="cfg-war-fund" class="form-input form-input-mono" min="0" max="50" step="1" value="${cfg.warranty.defaultFundPercent}" />
            </div>
            <div class="form-group">
              <label for="cfg-war-threshold" class="form-label"><span>Umbral desc. (%)</span></label>
              <input type="number" id="cfg-war-threshold" class="form-input form-input-mono" min="0" max="50" step="1" value="${cfg.warranty.discountThreshold}" />
            </div>
            <div class="form-group">
              <label for="cfg-war-days" class="form-label"><span>Días garantía</span></label>
              <input type="number" id="cfg-war-days" class="form-input form-input-mono" min="0" max="365" step="1" value="${cfg.warranty.standardDays}" />
            </div>
          </div>

          <div class="form-group">
            <label for="cfg-war-full-text" class="form-label"><span>Leyenda garantía completa (&lt; umbral)</span></label>
            <input type="text" id="cfg-war-full-text" class="form-input" value="${escapeHtml(cfg.warranty.fullWarrantyText)}" placeholder="Texto de garantía completa" />
          </div>

          <div class="form-group">
            <label for="cfg-war-reduced-text" class="form-label"><span>Leyenda garantía reducida (&ge; umbral)</span></label>
            <input type="text" id="cfg-war-reduced-text" class="form-input" value="${escapeHtml(cfg.warranty.reducedWarrantyText)}" placeholder="Texto de garantía reducida" />
          </div>
        </div>

        <div class="space-y-3">
          <div class="text-xs font-extrabold text-white">Tiempos Estimados de Entrega</div>
          <div class="form-group">
            <label for="cfg-del-express" class="form-label"><span>Servicio Express / En Stock</span></label>
            <input type="text" id="cfg-del-express" class="form-input" value="${escapeHtml(cfg.delivery.expressText)}" placeholder="Tiempo express" />
          </div>

          <div class="form-group">
            <label for="cfg-del-normal" class="form-label"><span>Servicio Estándar</span></label>
            <input type="text" id="cfg-del-normal" class="form-input" value="${escapeHtml(cfg.delivery.normalText)}" placeholder="Tiempo estándar" />
          </div>

          <div class="form-group">
            <label for="cfg-del-special" class="form-label"><span>Pieza Sobre Pedido / Especial</span></label>
            <input type="text" id="cfg-del-special" class="form-input" value="${escapeHtml(cfg.delivery.specialOrderText)}" placeholder="Tiempo sobre pedido" />
          </div>
        </div>
      </div>
    `;

    const whatsappBodyHtml = `
      <p class="cfg-sub" style="margin:0;">
        Variables disponibles: <code>{cliente}</code>, <code>{equipo}</code>, <code>{folio}</code>, <code>{total}</code>, <code>{anticipo}</code>, <code>{saldo}</code>, <code>{tiempo}</code>, <code>{garantia}</code>. Nunca revelan descuentos internos.
      </p>

      <div class="cfg-form-grid cols-3">
        <div class="form-group">
          <label for="cfg-wa-quote" class="form-label"><span>Plantilla Cotización</span></label>
          <textarea id="cfg-wa-quote" class="cfg-textarea">${escapeHtml(cfg.whatsapp.quoteTemplate)}</textarea>
        </div>
        <div class="form-group">
          <label for="cfg-wa-receipt" class="form-label"><span>Plantilla Recepción</span></label>
          <textarea id="cfg-wa-receipt" class="cfg-textarea">${escapeHtml(cfg.whatsapp.receiptTemplate)}</textarea>
        </div>
        <div class="form-group">
          <label for="cfg-wa-ready" class="form-label"><span>Plantilla Equipo Listo</span></label>
          <textarea id="cfg-wa-ready" class="cfg-textarea">${escapeHtml(cfg.whatsapp.readyTemplate)}</textarea>
        </div>
      </div>
    `;

    const activeSurfaceObj =
      SURFACE_OPTIONS.find((s) => s.id === cfg.surfaceTheme) || SURFACE_OPTIONS[1];

    container.innerHTML = `
      <section class="cfg-wrap" aria-label="Configuración General de RedOne">
        <div class="cfg-head">
          <div>
            <h2 class="cfg-title">Configuración General · RedOne</h2>
            <p class="cfg-sub">Toca cualquier sección para desplegar o contraer sus opciones.</p>
          </div>
          <div style="display:flex;gap:0.4rem;">
            <button type="button" id="cfg-btn-expand-all" class="btn btn-secondary btn-sm">Desplegar Todo</button>
            <button type="button" id="cfg-btn-collapse-all" class="btn btn-secondary btn-sm">Contraer Todo</button>
          </div>
        </div>

        <form id="cfg-main-form" class="cfg-stack">
          ${renderAccordionSection({
            id: 'nube',
            icon: 'fa-cloud-arrow-up',
            title: 'Sincronización Nube (Google Sheets + Google Drive)',
            description: 'Conecta tu Web App de Apps Script para sincronizar configuración, inventario, órdenes, caja y archivos en Drive.',
            badgeText: cfg.cloudSync.enabled ? 'Activa' : 'Pausada',
            bodyHtml: cloudSyncBodyHtml
          })}

          ${renderAccordionSection({
            id: 'temas',
            icon: 'fa-palette',
            title: 'Apariencia Base (Blanco / Negro) y Colores de Tema',
            description: 'Elige el fondo general de la app (Blanco, Negro, Pizarra o Crema) y los colores de acento por rol, empleado o tienda.',
            badgeText: activeSurfaceObj.nombre,
            bodyHtml: themesBodyHtml
          })}

          ${renderAccordionSection({
            id: 'tiendas',
            icon: 'fa-store',
            title: 'Tiendas Aliadas / Sucursales B2B',
            description: 'Agrega, edita nombre, contacto, PIN de acceso y tema de color de cada tienda aliada.',
            badgeText: `${cfg.branches.length} tiendas`,
            bodyHtml: branchesBodyHtml
          })}

          ${renderAccordionSection({
            id: 'taller',
            icon: 'fa-shop',
            title: 'Datos del Taller y Ticket Térmico',
            description: 'Nombre comercial, teléfono/WhatsApp principal, dirección y mensaje legal de ticket.',
            bodyHtml: workshopBodyHtml
          })}

          ${renderAccordionSection({
            id: 'redes',
            icon: 'fa-share-nodes',
            title: 'Redes Sociales (Facebook y TikTok)',
            description: 'Configura los enlaces públicos de Facebook y TikTok visibles en la página de seguimiento del cliente.',
            badgeText: 'Seguimiento',
            bodyHtml: socialBodyHtml
          })}

          ${renderAccordionSection({
            id: 'tarifas',
            icon: 'fa-hand-holding-dollar',
            title: 'Tarifas Base de Mano de Obra ($0.00 MXN)',
            description: 'Precios base por gama en Android, iPhone, Laptops, Impresoras y otros equipos.',
            bodyHtml: laborBodyHtml
          })}

          ${renderAccordionSection({
            id: 'garantias',
            icon: 'fa-shield-halved',
            title: 'Garantías, Descuentos y Tiempos de Entrega',
            description: 'Porcentaje de fondo de garantía, umbral de descuento y tiempos estimados de reparación.',
            bodyHtml: warrantyDeliveryBodyHtml
          })}

          ${renderAccordionSection({
            id: 'whatsapp',
            icon: 'fa-brands fa-whatsapp',
            title: 'Plantillas de Mensajes WhatsApp',
            description: 'Textos automáticos para cotizaciones, recepción de equipos y avisos de equipo listo.',
            bodyHtml: whatsappBodyHtml
          })}

          <div class="cfg-footer-actions">
            <div style="display:flex;flex-wrap:wrap;gap:0.5rem;">
              <button type="button" id="cfg-btn-export-json" class="btn btn-secondary btn-sm">
                <i class="fa-solid fa-download" aria-hidden="true"></i>
                <span>Respaldar Config JSON</span>
              </button>
              <button type="button" id="cfg-btn-reset-defaults" class="btn btn-danger btn-sm">
                <i class="fa-solid fa-rotate-left" aria-hidden="true"></i>
                <span>Limpiar Campos (Conservar Admin y WhatsApp)</span>
              </button>
            </div>
            <button type="submit" class="btn btn-primary">
              <i class="fa-solid fa-floppy-disk" aria-hidden="true"></i>
              <span>Guardar y Respaldar en Google Sheets</span>
            </button>
          </div>
        </form>
      </section>
    `;

    bindEvents();
  }

  function collectDraftFromDom() {
    const current = getNormalizedConfig();

    const adminRoleTheme = container.querySelector('#cfg-theme-role-admin')?.value || current.theme.roleThemes.ADMIN;
    const tecnicoRoleTheme = container.querySelector('#cfg-theme-role-tecnico')?.value || current.theme.roleThemes.TECNICO;
    const mostradorRoleTheme = container.querySelector('#cfg-theme-role-mostrador')?.value || current.theme.roleThemes.MOSTRADOR;
    const defaultAllyTheme = container.querySelector('#cfg-theme-default-ally')?.value || current.theme.defaultAllyTheme;
    const customHex = container.querySelector('#cfg-theme-custom-hex')?.value || current.theme.accentColor;
    const surface = getCurrentSurfaceId(current);

    const cloudUrlInput = container.querySelector('#cfg-cloud-url');
    const cloudFolderInput = container.querySelector('#cfg-cloud-folder');
    const cloudEnabledInput = container.querySelector('#cfg-cloud-enabled');

    const facebookInput = container.querySelector('#cfg-social-facebook');
    const tiktokInput = container.querySelector('#cfg-social-tiktok');

    const updatedEmployeeThemes = { ...(current.theme.employeeThemes || {}) };
    container.querySelectorAll('[data-emp-theme-select]').forEach((sel) => {
      const empId = sel.getAttribute('data-emp-theme-select');
      if (!empId) return;
      if (sel.value) {
        updatedEmployeeThemes[empId] = sel.value;
      } else {
        delete updatedEmployeeThemes[empId];
      }
    });

    const quoteTemplate = String(container.querySelector('#cfg-wa-quote')?.value ?? current.whatsapp.quoteTemplate);
    const receiptTemplate = String(container.querySelector('#cfg-wa-receipt')?.value ?? current.whatsapp.receiptTemplate);
    const readyTemplate = String(container.querySelector('#cfg-wa-ready')?.value ?? current.whatsapp.readyTemplate);

    return {
      ...current,
      surfaceTheme: surface,
      cloudSync: {
        ...current.cloudSync,
        enabled: cloudEnabledInput ? Boolean(cloudEnabledInput.checked) : current.cloudSync.enabled,
        appsScriptUrl: cloudUrlInput
          ? String(cloudUrlInput.value || '').trim()
          : current.cloudSync.appsScriptUrl,
        googleDriveFolderId: cloudFolderInput
          ? String(cloudFolderInput.value || '').trim()
          : current.cloudSync.googleDriveFolderId
      },
      workshop: {
        ...current.workshop,
        nombre: String(container.querySelector('#cfg-ws-name')?.value ?? ''),
        telefono: String(container.querySelector('#cfg-ws-phone')?.value ?? '').trim(),
        direccion: String(container.querySelector('#cfg-ws-address')?.value ?? '').trim(),
        pieTicket: String(container.querySelector('#cfg-ws-footer')?.value ?? '').trim()
      },
      social: {
        facebook: facebookInput ? String(facebookInput.value || '').trim() : current.social.facebook,
        tiktok: tiktokInput ? String(tiktokInput.value || '').trim() : current.social.tiktok
      },
      theme: {
        ...current.theme,
        surface,
        accentColor: customHex,
        themeId: adminRoleTheme,
        roleThemes: {
          ADMIN: adminRoleTheme,
          TECNICO: tecnicoRoleTheme,
          MOSTRADOR: mostradorRoleTheme
        },
        employeeThemes: updatedEmployeeThemes,
        defaultAllyTheme
      },
      labor: {
        android: {
          entrada: roundMXN(container.querySelector('#cfg-and-entrada')?.value ?? 0),
          media: roundMXN(container.querySelector('#cfg-and-media')?.value ?? 0),
          premium: roundMXN(container.querySelector('#cfg-and-premium')?.value ?? 0)
        },
        iphone: {
          entrada: roundMXN(container.querySelector('#cfg-ios-entrada')?.value ?? 0),
          media: roundMXN(container.querySelector('#cfg-ios-media')?.value ?? 0),
          proMax: roundMXN(container.querySelector('#cfg-ios-promax')?.value ?? 0)
        },
        otros: {
          laptop: roundMXN(container.querySelector('#cfg-other-laptop')?.value ?? 0),
          impresora: roundMXN(container.querySelector('#cfg-other-printer')?.value ?? 0),
          general: roundMXN(container.querySelector('#cfg-other-general')?.value ?? 0)
        }
      },
      warranty: {
        defaultFundPercent: Math.min(50, Math.max(0, Number(container.querySelector('#cfg-war-fund')?.value ?? 0))),
        discountThreshold: Math.min(50, Math.max(0, Number(container.querySelector('#cfg-war-threshold')?.value ?? 0))),
        standardDays: Math.max(0, Number(container.querySelector('#cfg-war-days')?.value ?? 0)),
        fullWarrantyText: String(container.querySelector('#cfg-war-full-text')?.value ?? '').trim(),
        reducedWarrantyText: String(container.querySelector('#cfg-war-reduced-text')?.value ?? '').trim()
      },
      delivery: {
        expressText: String(container.querySelector('#cfg-del-express')?.value ?? '').trim(),
        normalText: String(container.querySelector('#cfg-del-normal')?.value ?? '').trim(),
        specialOrderText: String(container.querySelector('#cfg-del-special')?.value ?? '').trim()
      },
      whatsapp: {
        quoteTemplate,
        receiptTemplate,
        readyTemplate
      },
      whatsappTemplates: {
        ...DEFAULT_WHATSAPP_TEMPLATES,
        ...(current.whatsappTemplates || {}),
        presupuesto: quoteTemplate || DEFAULT_WHATSAPP_TEMPLATES.presupuesto,
        ordenRecibida: receiptTemplate || DEFAULT_WHATSAPP_TEMPLATES.ordenRecibida,
        ordenLista: readyTemplate || DEFAULT_WHATSAPP_TEMPLATES.ordenLista
      }
    };
  }

  function persistCloudSettingsFromDom() {
    const draft = collectDraftFromDom();
    storageAdapter.saveConfig(draft, { markDirty: true, triggerSync: false });
    return cloudSyncService.configure(draft.cloudSync, { markDirty: false, triggerSync: false });
  }

  function bindEvents() {
    container.querySelectorAll('[data-acc-toggle]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const secId = btn.getAttribute('data-acc-toggle');
        if (!secId) return;
        if (uiState.openSections.has(secId)) {
          uiState.openSections.delete(secId);
        } else {
          uiState.openSections.add(secId);
        }
        const article = container.querySelector(`[data-acc-section="${secId}"]`);
        const isNowOpen = uiState.openSections.has(secId);
        if (article) article.classList.toggle('is-open', isNowOpen);
        btn.setAttribute('aria-expanded', isNowOpen ? 'true' : 'false');
      });
    });

    container.querySelector('#cfg-btn-expand-all')?.addEventListener('click', () => {
      ['nube', 'temas', 'tiendas', 'taller', 'redes', 'tarifas', 'garantias', 'whatsapp'].forEach((id) =>
        uiState.openSections.add(id)
      );
      paint();
    });

    container.querySelector('#cfg-btn-collapse-all')?.addEventListener('click', () => {
      uiState.openSections.clear();
      paint();
    });

    container.querySelector('#cfg-btn-cloud-ping')?.addEventListener('click', async () => {
      persistCloudSettingsFromDom();
      uiState.syncBusy = true;
      await paint();
      try {
        const res = await cloudSyncService.ping();
        uiState.lastSyncMessage = `Conexión OK con ${res.app || 'RedOne'} (${res.currency || 'MXN'}).`;
        notifyRedOne('Conexión exitosa con Google Apps Script.', 'success');
      } catch (err) {
        uiState.lastSyncMessage = `Error de conexión: ${err?.message || err}`;
        notifyRedOne(uiState.lastSyncMessage, 'warning');
      } finally {
        uiState.syncBusy = false;
        await paint();
      }
    });

    container.querySelector('#cfg-btn-cloud-sync')?.addEventListener('click', async () => {
      persistCloudSettingsFromDom();
      uiState.syncBusy = true;
      await paint();
      try {
        const res = await cloudSyncService.syncAll({ forceFull: false });
        if (res.ok) {
          uiState.lastSyncMessage = `Sincronizado: ${res.pushedItems} enviados, ${res.importedCount} recibidos desde Google Sheets.`;
          notifyRedOne('Sincronización con Google Sheets completada.', 'success');
        } else {
          uiState.lastSyncMessage = res.message || 'No se pudo sincronizar.';
          notifyRedOne(uiState.lastSyncMessage, 'warning');
        }
      } catch (err) {
        uiState.lastSyncMessage = `Error al sincronizar: ${err?.message || err}`;
        notifyRedOne(uiState.lastSyncMessage, 'warning');
      } finally {
        uiState.syncBusy = false;
        await paint();
      }
    });

    container.querySelector('#cfg-btn-cloud-full')?.addEventListener('click', async () => {
      persistCloudSettingsFromDom();
      uiState.syncBusy = true;
      await paint();
      try {
        const res = await cloudSyncService.syncAll({ forceFull: true });
        if (res.ok) {
          uiState.lastSyncMessage = `Carga completa: ${res.pushedItems} registros enviados a Google Sheets, ${res.importedCount} fusionados.`;
          notifyRedOne('Catálogo completo enviado a Google Sheets.', 'success');
        } else {
          uiState.lastSyncMessage = res.message || 'No se pudo completar la carga.';
          notifyRedOne(uiState.lastSyncMessage, 'warning');
        }
      } catch (err) {
        uiState.lastSyncMessage = `Error en carga completa: ${err?.message || err}`;
        notifyRedOne(uiState.lastSyncMessage, 'warning');
      } finally {
        uiState.syncBusy = false;
        await paint();
      }
    });

    container.querySelectorAll('[data-select-surface]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const surfaceId = btn.getAttribute('data-select-surface') || 'dark';
        const applied = applySurfacePreference(surfaceId);
        const draft = collectDraftFromDom();
        draft.surfaceTheme = applied;
        draft.theme.surface = applied;
        storageAdapter.saveConfig(draft, { markDirty: true, triggerSync: false });
        await cloudSyncService.syncConfigNow(draft);
        const labelObj = SURFACE_OPTIONS.find((s) => s.id === applied);
        notifyRedOne(`Base visual "${labelObj?.nombre || applied}" aplicada.`, 'success');
        await paint();
      });
    });

    container.querySelectorAll('[data-select-admin-theme]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const themeId = btn.getAttribute('data-select-admin-theme');
        const preset = getThemePresetById(themeId);
        const draft = collectDraftFromDom();
        draft.theme.themeId = preset.id;
        draft.theme.accentColor = preset.accentColor;
        draft.theme.roleThemes.ADMIN = preset.id;
        storageAdapter.saveConfig(draft, { markDirty: true, triggerSync: false });
        if (window.RedOne?.refreshTheme) window.RedOne.refreshTheme();
        await cloudSyncService.syncConfigNow(draft);
        notifyRedOne(`Color de tema "${preset.nombre}" aplicado.`, 'success');
        await paint();
      });
    });

    container.querySelector('#cfg-theme-custom-hex')?.addEventListener('change', async (e) => {
      const hex = e.target.value;
      const draft = collectDraftFromDom();
      draft.theme.accentColor = hex;
      storageAdapter.saveConfig(draft, { markDirty: true, triggerSync: false });
      if (window.RedOne?.refreshTheme) window.RedOne.refreshTheme();
      await cloudSyncService.syncConfigNow(draft);
      notifyRedOne(`Color personalizado ${hex} aplicado.`, 'success');
      await paint();
    });

    container.querySelector('#cfg-btn-add-branch')?.addEventListener('click', async () => {
      const nombre = String(container.querySelector('#cfg-new-branch-name')?.value || '').trim();
      const contacto = String(container.querySelector('#cfg-new-branch-contact')?.value || '').trim();
      const pin = String(container.querySelector('#cfg-new-branch-pin')?.value || '').trim();
      const themeId = container.querySelector('#cfg-new-branch-theme')?.value || 'electric_cyan';
      const preset = getThemePresetById(themeId);

      if (!nombre) {
        notifyRedOne('Escribe el nombre de la tienda aliada.', 'warning');
        return;
      }
      if (!pin) {
        notifyRedOne('Asigna un PIN de acceso para la tienda aliada.', 'warning');
        return;
      }

      const draft = collectDraftFromDom();
      const exists = draft.branches.some(
        (b) => String(b?.nombre || '').trim().toLowerCase() === nombre.toLowerCase()
      );
      if (exists) {
        notifyRedOne('Esa tienda aliada ya está registrada.', 'warning');
        return;
      }

      const newBranch = {
        id: `b2b-${Date.now()}`,
        nombre,
        contacto,
        whatsapp: contacto,
        pin,
        themeId: preset.id,
        accentColor: preset.accentColor,
        activa: true
      };
      draft.branches.push(newBranch);

      storageAdapter.saveConfig(draft, { markDirty: true, triggerSync: false });
      await cloudSyncService.saveAndSyncItem(STORES.BRANCHES, newBranch);
      await cloudSyncService.syncConfigNow(draft);
      notifyRedOne(`Tienda aliada "${nombre}" agregada con PIN ${pin}.`, 'success');
      await paint();
    });

    container.querySelectorAll('[data-branch-edit-open]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.getAttribute('data-branch-edit-open'));
        uiState.editingBranchIdx = uiState.editingBranchIdx === idx ? null : idx;
        paint();
      });
    });

    container.querySelectorAll('[data-branch-edit-cancel]').forEach((btn) => {
      btn.addEventListener('click', () => {
        uiState.editingBranchIdx = null;
        paint();
      });
    });

    container.querySelectorAll('[data-branch-edit-save]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const idx = Number(btn.getAttribute('data-branch-edit-save'));
        const draft = collectDraftFromDom();
        if (!draft.branches[idx]) return;

        const nombre = String(container.querySelector(`#cfg-edit-branch-name-${idx}`)?.value || '').trim();
        const contacto = String(container.querySelector(`#cfg-edit-branch-contact-${idx}`)?.value || '').trim();
        const pin = String(container.querySelector(`#cfg-edit-branch-pin-${idx}`)?.value || '').trim();
        const themeId = container.querySelector(`#cfg-edit-branch-theme-${idx}`)?.value || 'electric_cyan';
        const preset = getThemePresetById(themeId);

        if (!nombre) {
          notifyRedOne('El nombre de la tienda no puede quedar vacío.', 'warning');
          return;
        }
        if (!pin) {
          notifyRedOne('El PIN de la tienda no puede quedar vacío.', 'warning');
          return;
        }

        const updatedBranch = {
          ...draft.branches[idx],
          nombre,
          contacto,
          whatsapp: contacto,
          pin,
          themeId: preset.id,
          accentColor: preset.accentColor
        };
        draft.branches[idx] = updatedBranch;

        storageAdapter.saveConfig(draft, { markDirty: true, triggerSync: false });
        await cloudSyncService.saveAndSyncItem(STORES.BRANCHES, updatedBranch);
        await cloudSyncService.syncConfigNow(draft);
        uiState.editingBranchIdx = null;
        notifyRedOne(`Tienda "${nombre}" actualizada correctamente.`, 'success');
        await paint();
      });
    });

    container.querySelectorAll('[data-branch-toggle]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const idx = Number(btn.getAttribute('data-branch-toggle'));
        const draft = collectDraftFromDom();
        if (!draft.branches[idx]) return;
        draft.branches[idx].activa = draft.branches[idx].activa === false;
        storageAdapter.saveConfig(draft, { markDirty: true, triggerSync: false });
        await cloudSyncService.saveAndSyncItem(STORES.BRANCHES, draft.branches[idx]);
        await cloudSyncService.syncConfigNow(draft);
        notifyRedOne('Estado de tienda aliada actualizado.', 'info');
        await paint();
      });
    });

    container.querySelectorAll('[data-branch-delete]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const idx = Number(btn.getAttribute('data-branch-delete'));
        const draft = collectDraftFromDom();
        if (!draft.branches[idx]) return;
        const removedBranch = draft.branches[idx];
        const removedName = removedBranch.nombre;
        draft.branches.splice(idx, 1);
        if (uiState.editingBranchIdx === idx) uiState.editingBranchIdx = null;
        storageAdapter.saveConfig(draft, { markDirty: true, triggerSync: false });
        if (removedBranch.id) {
          await cloudSyncService.deleteAndSyncItem(STORES.BRANCHES, removedBranch.id);
        }
        await cloudSyncService.syncConfigNow(draft);
        notifyRedOne(`Tienda "${removedName}" eliminada.`, 'info');
        await paint();
      });
    });

    container.querySelector('#cfg-main-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const updated = collectDraftFromDom();
      storageAdapter.saveConfig(updated, { markDirty: true, triggerSync: false });
      applySurfacePreference(updated.surfaceTheme);
      if (window.RedOne?.refreshTheme) window.RedOne.refreshTheme();
      await syncBranchesToCloud(updated.branches);
      const syncRes = await cloudSyncService.syncConfigNow(updated);
      notifyRedOne(
        syncRes?.ok
          ? `Configuración guardada y respaldada en Google Sheets (Entrada Android ${formatMXN(updated.labor.android.entrada)} / iPhone ${formatMXN(updated.labor.iphone.entrada)}).`
          : `Configuración guardada localmente (Entrada Android ${formatMXN(updated.labor.android.entrada)} / iPhone ${formatMXN(updated.labor.iphone.entrada)}).`,
        'success'
      );
      await paint();
    });

    container.querySelector('#cfg-btn-export-json')?.addEventListener('click', () => {
      const current = collectDraftFromDom();
      const blob = new Blob([JSON.stringify(current, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'RedOne-Config-MXN.json';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      notifyRedOne('Respaldo JSON de configuración descargado.', 'success');
    });

    container.querySelector('#cfg-btn-reset-defaults')?.addEventListener('click', async () => {
      const prevBranches = getNormalizedConfig().branches || [];
      storageAdapter.resetConfigToDefaults({ preserveCloudSync: true });
      await storageAdapter.ensureDefaultAdminSeed();
      applySurfacePreference('dark');
      uiState.editingBranchIdx = null;
      if (window.RedOne?.refreshTheme) window.RedOne.refreshTheme();
      const nextCfg = getNormalizedConfig();
      const nextIds = new Set((nextCfg.branches || []).map((b) => b.id));
      for (const oldB of prevBranches) {
        if (oldB.id && !nextIds.has(oldB.id)) {
          await cloudSyncService.deleteAndSyncItem(STORES.BRANCHES, oldB.id);
        }
      }
      await syncBranchesToCloud(nextCfg.branches);
      await cloudSyncService.syncConfigNow(nextCfg);
      notifyRedOne('Campos limpiados: se conservaron Administrador (1234) y plantillas WhatsApp.', 'info');
      await paint();
    });
  }

  await paint();
}

registerRoute('configuracion', renderConfiguracionView);

export default {
  renderConfiguracionView
};
