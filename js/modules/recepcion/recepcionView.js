/**
 * ============================================================================
 * REDONE V5.0 — VISTA DE RECEPCIÓN DE EQUIPOS EN TALLER
 * Archivo: js/modules/recepcion/recepcionView.js
 * ============================================================================
 * - Registro ágil de equipos (Público General o Sucursal Aliada B2B).
 * - Secciones contraíbles (acordeón) con resumen en vivo y botones para
 *   expandir o contraer todo sin exceso de scroll en móvil.
 * - Captura y compresión de fotografía del equipo (cámara trasera / archivo).
 * - Patrón táctil 3x3 interactivo con trazo SVG continuo para desbloqueo.
 * - Checklist de accesorios con alerta en tiempo real de accesorios NO
 *   recibidos (Tarjeta SIM, Memoria SD, Funda, Cargador).
 * - Sección desplegable de Costos Extra / Servicios Adicionales con suma
 *   automática al presupuesto y al detalle del servicio.
 * - Campo interno de Mano de Obra (MXN) en Presupuesto y Anticipo: visible
 *   para personal autorizado y contabilizado sin duplicarse al importar desde
 *   el Cotizador o editar órdenes existentes, sin imprimirse en el ticket.
 * - Botón flotante de Inventario Rápido: descuenta stock al guardar la orden
 *   y permite devolver stock al eliminar la orden (releaseOrderInventoryStock).
 * - Sincroniza automáticamente las órdenes creadas/editadas en la nube y
 *   refleja ajustes de stock vinculados al guardar la orden.
 * - Soporta borrador enviado desde el Cotizador y edición de órdenes existentes.
 * - Acceso directo tras guardar para imprimir Ticket Cliente o Imprimir QR.
 * - Compatible con todas las Bases Visuales y Colores de Tema (--theme-accent).
 * - Respeta Modo Mostrador ocultando costos internos.
 * - Moneda estricta: Pesos Mexicanos ($0.00 MXN).
 */

import { registerRoute } from '../../core/router.js';
import { canViewInternalCosts } from '../../core/permissions.js';
import { storageAdapter, STORES } from '../../services/storageAdapter.js';
import {
  createServiceOrder,
  updateOrderFull,
  formatMXN,
  evaluateAccessoriesChecklist,
  buildOrderWhatsAppLink
} from '../../services/orderService.js';
import { openThermalTicketModal } from '../../services/ticketService.js';
import {
  mountInventoryQuickPicker,
  unmountInventoryQuickPicker,
  adjustInventoryStockById
} from '../../services/inventoryQuickPicker.js';
import { cloudSyncService } from '../../services/cloudSyncService.js';

const REC_STYLE_ID = 'redone-recepcion-accordion-styles-v4';

const EXTRA_SUGGESTIONS = [
  { label: 'Limpieza interna / polvo', costo: 0, precio: 120 },
  { label: 'Mica / Protector pantalla', costo: 20, precio: 80 },
  { label: 'Respaldo / Transferencia datos', costo: 0, precio: 150 },
  { label: 'Instalación software / drivers', costo: 0, precio: 180 },
  { label: 'Cable / Adaptador adicional', costo: 35, precio: 90 }
];

function sanitizeEquipoField(value) {
  const clean = String(value || '').trim();
  if (!clean) return '';
  const lower = clean.toLowerCase();
  if (
    lower === 'equipo por confirmar' ||
    lower === 'sin modelo' ||
    lower === 'sin equipo' ||
    lower === 'por confirmar'
  ) {
    return '';
  }
  return clean;
}

function extractOrderInventoryIds(order = {}) {
  const ids = [];
  if (Array.isArray(order.inventoryPartIds)) {
    order.inventoryPartIds.forEach((id) => {
      const clean = String(id || '').trim();
      if (clean) ids.push(clean);
    });
  }
  if (Array.isArray(order.extrasRecepcion)) {
    order.extrasRecepcion.forEach((ex) => {
      const clean = String(ex?.inventoryId || '').trim();
      if (clean) ids.push(clean);
    });
  }
  return ids;
}

export async function releaseOrderInventoryStock(order) {
  const ids = extractOrderInventoryIds(order);
  const touchedIds = new Set();
  for (const invId of ids) {
    await adjustInventoryStockById(invId, 1);
    touchedIds.add(invId);
  }
  for (const invId of touchedIds) {
    const updatedPart = await storageAdapter.getById(STORES.INVENTORY, invId);
    if (updatedPart) {
      await cloudSyncService.saveAndSyncItem(STORES.INVENTORY, updatedPart, { forceSync: true });
    }
  }
}

async function applyInventoryDeltaForOrder(prevIds = [], nextIds = []) {
  const prevCounts = new Map();
  prevIds.forEach((id) => prevCounts.set(id, (prevCounts.get(id) || 0) + 1));

  const nextCounts = new Map();
  nextIds.forEach((id) => nextCounts.set(id, (nextCounts.get(id) || 0) + 1));

  const allIds = new Set([...prevCounts.keys(), ...nextCounts.keys()]);
  const changedIds = new Set();

  for (const id of allIds) {
    const before = prevCounts.get(id) || 0;
    const after = nextCounts.get(id) || 0;
    const diff = after - before;
    if (diff > 0) {
      for (let i = 0; i < diff; i++) {
        await adjustInventoryStockById(id, -1);
      }
      changedIds.add(id);
    } else if (diff < 0) {
      for (let i = 0; i < Math.abs(diff); i++) {
        await adjustInventoryStockById(id, 1);
      }
      changedIds.add(id);
    }
  }

  for (const id of changedIds) {
    const updatedPart = await storageAdapter.getById(STORES.INVENTORY, id);
    if (updatedPart) {
      await cloudSyncService.saveAndSyncItem(STORES.INVENTORY, updatedPart, { forceSync: true });
    }
  }
}

function ensureRecepcionStyles() {
  if (typeof document === 'undefined') return;
  if (document.getElementById(REC_STYLE_ID)) return;

  const styleEl = document.createElement('style');
  styleEl.id = REC_STYLE_ID;
  styleEl.textContent = `
    .rec-section-box {
      padding: 0;
      overflow: hidden;
    }
    .rec-section-toggle {
      width: 100%;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.65rem;
      padding: 0.9rem 1rem;
      background: transparent;
      border: none;
      color: var(--text-primary);
      cursor: pointer;
      text-align: left;
    }
    .rec-section-toggle:hover {
      background: var(--theme-accent-soft);
    }
    .rec-section-body {
      padding: 0.25rem 1rem 1rem 1rem;
    }
    .rec-section-box.is-collapsed .rec-section-body {
      display: none;
    }
    .rec-section-box.is-collapsed .rec-section-chevron {
      transform: rotate(-90deg);
    }
    .rec-section-summary {
      font-size: 0.72rem;
      font-weight: 700;
      color: var(--text-muted);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      max-width: 11rem;
    }
    .rec-photo-preview-wrap {
      border: 1px solid var(--border-subtle);
      background: var(--bg-input);
      border-radius: 0.85rem;
      padding: 0.65rem;
    }
    .rec-photo-img {
      display: block;
      width: 100%;
      max-height: 15rem;
      object-fit: cover;
      border-radius: 0.65rem;
    }
    .rec-extra-item {
      border: 1px solid var(--border-subtle);
      background: var(--bg-input);
      border-radius: 0.75rem;
      padding: 0.6rem;
    }
    .rec-quote-origin-banner {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 0.75rem;
      padding: 0.85rem 1rem;
      border-radius: 0.9rem;
      border: 1px solid var(--theme-accent, #EF4444);
      background: var(--theme-accent-soft, rgba(239, 68, 68, 0.14));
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

function compressImageFileToDataUrl(file, maxWidth = 800, quality = 0.78) {
  return new Promise((resolve, reject) => {
    if (!file || !file.type?.startsWith('image/')) {
      reject(new Error('Selecciona una imagen válida.'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer la fotografía seleccionada.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('No se pudo procesar la imagen.'));
      img.onload = () => {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const targetW = Math.max(1, Math.round(img.width * scale));
        const targetH = Math.max(1, Math.round(img.height * scale));

        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;

        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('No se pudo inicializar el lienzo de imagen.'));
          return;
        }

        ctx.drawImage(img, 0, 0, targetW, targetH);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

export async function renderRecepcionView(container, session) {
  ensureRecepcionStyles();
  const cfg = storageAdapter.getConfig();
  const isAllySession = String(session?.role || '').trim().toUpperCase() === 'TIENDA_ALIADA';
  const showInternalCost = !isAllySession && canViewInternalCosts(session?.role);
  const branches = Array.isArray(cfg.branches) ? cfg.branches.filter((b) => b.activa !== false) : [];
  const deliveryTimes = cfg.catalogs?.deliveryTimes || ['Mismo día (2 a 4 horas)', '24 horas'];

  const sessionBranchName = String(session?.branchName || session?.name || '').trim();
  const matchedSessionBranch = isAllySession
    ? branches.find((b) => String(b.nombre || '').trim().toLowerCase() === sessionBranchName.toLowerCase()) ||
      null
    : null;

  let clientType = isAllySession ? 'SUCURSAL' : 'PUBLICO';
  let lockType = 'NINGUNO';
  let patternNodes = [];
  let isDrawingPattern = false;
  let lastCreatedOrder = null;
  let editingOrder = null;
  let previousOrderInventoryIds = [];
  let selectedMainInventoryIds = [];
  let capturedPhotoDataUrl = '';
  let extraItems = [];

  const allSectionKeys = ['cliente', 'equipo', 'foto', 'accesorios', 'bloqueo', 'extras', 'presupuesto'];
  const collapsedSections = new Set(['equipo', 'foto', 'accesorios', 'bloqueo', 'extras', 'presupuesto']);

  const accessoriesState = {
    sim: false,
    sd: false,
    funda: false,
    cargador: false
  };

  container.innerHTML = `
    <div class="space-y-5">
      <div class="view-header">
        <div>
          <h2 class="view-title">
            <i class="fa-solid fa-clipboard-check theme-text" aria-hidden="true"></i>
            <span id="rec-view-title">Recepción de Equipo en Taller</span>
          </h2>
          <p class="view-subtitle">
            Registro de ingreso, foto, patrón de desbloqueo, extras, exclusión de accesorios y ticket térmico · MXN
          </p>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <button type="button" id="rec-btn-expand-all" class="btn btn-secondary btn-sm">
            <i class="fa-solid fa-up-right-and-down-left-from-center" aria-hidden="true"></i>
            <span>Expandir todo</span>
          </button>
          <button type="button" id="rec-btn-collapse-all" class="btn btn-secondary btn-sm">
            <i class="fa-solid fa-down-left-and-up-right-to-center" aria-hidden="true"></i>
            <span>Contraer todo</span>
          </button>
          <a href="#control" class="btn btn-secondary btn-sm">
            <i class="fa-solid fa-screwdriver-wrench" aria-hidden="true"></i>
            <span>Ver Órdenes Activas</span>
          </a>
        </div>
      </div>

      <div id="rec-quote-origin-banner" class="hidden rec-quote-origin-banner"></div>

      <div
        id="rec-success-banner"
        class="hidden card"
        style="border-color:#10B981;background:rgba(16,185,129,0.12);"
      ></div>

      <form id="recepcion-order-form" class="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div class="space-y-4">
          <div class="card card-accent rec-section-box" data-rec-section="cliente">
            <button type="button" class="rec-section-toggle" data-toggle-rec-section="cliente" aria-expanded="true">
              <span class="card-title" style="margin:0;">
                <i class="fa-solid fa-user-tag theme-text" aria-hidden="true"></i>
                <span>1. Datos del Cliente / Procedencia</span>
              </span>
              <span class="flex items-center gap-2">
                <span id="rec-sum-cliente" class="rec-section-summary">Público General</span>
                <i class="fa-solid fa-chevron-down rec-section-chevron" aria-hidden="true"></i>
              </span>
            </button>

            <div class="rec-section-body space-y-4">
              <div class="grid grid-cols-2 gap-2">
                <button type="button" id="rec-type-publico" class="btn ${clientType === 'PUBLICO' ? 'btn-primary' : 'btn-secondary'} btn-sm">
                  <i class="fa-solid fa-user" aria-hidden="true"></i>
                  <span>Público General</span>
                </button>
                <button type="button" id="rec-type-sucursal" class="btn ${clientType === 'SUCURSAL' ? 'btn-primary' : 'btn-secondary'} btn-sm">
                  <i class="fa-solid fa-store" aria-hidden="true"></i>
                  <span>${escapeHtml(cfg.labels?.sucursalAliada || 'Sucursal Aliada')}</span>
                </button>
              </div>

              <div id="rec-branch-wrap" class="${clientType === 'SUCURSAL' ? '' : 'hidden'} form-group">
                <label for="rec-branch-select" class="form-label">
                  <span>Selecciona ${escapeHtml(cfg.labels?.sucursalAliada || 'Sucursal Aliada')}</span>
                </label>
                <select id="rec-branch-select" class="form-select">
                  <option value="">-- Seleccionar local --</option>
                  ${branches
                    .map(
                      (b) =>
                        `<option value="${escapeHtml(b.nombre)}" data-phone="${escapeHtml(b.whatsapp || '')}">${escapeHtml(b.nombre)}</option>`
                    )
                    .join('')}
                </select>
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div class="form-group">
                  <label for="rec-client-name" class="form-label">
                    <span>Nombre del Cliente *</span>
                  </label>
                  <input
                    type="text"
                    id="rec-client-name"
                    required
                    placeholder="Ej. Carlos Mendoza"
                    class="form-input"
                  />
                </div>

                <div class="form-group">
                  <label for="rec-client-phone" class="form-label">
                    <span>WhatsApp / Teléfono (10 dígitos)</span>
                  </label>
                  <input
                    type="tel"
                    id="rec-client-phone"
                    inputmode="tel"
                    placeholder="Ej. 7721234567"
                    class="form-input form-input-mono"
                  />
                </div>
              </div>
            </div>
          </div>

          <div class="card rec-section-box is-collapsed" data-rec-section="equipo">
            <button type="button" class="rec-section-toggle" data-toggle-rec-section="equipo" aria-expanded="false">
              <span class="card-title" style="margin:0;">
                <i class="fa-solid fa-mobile-screen-button theme-text" aria-hidden="true"></i>
                <span>2. Identificación del Equipo y Servicio</span>
              </span>
              <span class="flex items-center gap-2">
                <span id="rec-sum-equipo" class="rec-section-summary">Sin equipo</span>
                <i class="fa-solid fa-chevron-down rec-section-chevron" aria-hidden="true"></i>
              </span>
            </button>

            <div class="rec-section-body space-y-4">
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div class="form-group">
                  <label for="rec-brand" class="form-label"><span>Marca *</span></label>
                  <input
                    type="text"
                    id="rec-brand"
                    required
                    list="rec-brand-suggestions"
                    placeholder="Ej. Samsung, Motorola, iPhone"
                    class="form-input"
                  />
                  <datalist id="rec-brand-suggestions">
                    <option value="Samsung"></option>
                    <option value="Motorola"></option>
                    <option value="Xiaomi / Redmi / POCO"></option>
                    <option value="Apple iPhone"></option>
                    <option value="OPPO"></option>
                    <option value="Honor"></option>
                    <option value="Huawei"></option>
                    <option value="Realme"></option>
                    <option value="ZTE"></option>
                    <option value="Laptop / PC"></option>
                    <option value="Impresora"></option>
                  </datalist>
                </div>

                <div class="form-group">
                  <label for="rec-model" class="form-label"><span>Modelo *</span></label>
                  <input
                    type="text"
                    id="rec-model"
                    required
                    placeholder="Ej. Galaxy A54 / Moto G84"
                    class="form-input"
                  />
                </div>
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div class="form-group">
                  <label for="rec-imei" class="form-label"><span>IMEI o Número de Serie (Opcional)</span></label>
                  <input
                    type="text"
                    id="rec-imei"
                    placeholder="Últimos 6 dígitos o serie"
                    class="form-input form-input-mono"
                  />
                </div>

                <div class="form-group">
                  <label for="rec-delivery-time" class="form-label"><span>Tiempo Estimado de Entrega</span></label>
                  <select id="rec-delivery-time" class="form-select">
                    ${deliveryTimes
                      .map((dt) => `<option value="${escapeHtml(dt)}">${escapeHtml(dt)}</option>`)
                      .join('')}
                  </select>
                </div>
              </div>

              <div class="form-group">
                <label for="rec-service" class="form-label">
                  <span>Servicio / Reparación a Realizar *</span>
                </label>
                <input
                  type="text"
                  id="rec-service"
                  required
                  list="rec-service-suggestions"
                  placeholder="Ej. Cambio de pantalla OLED, Centro de carga, Cuenta FRP..."
                  class="form-input"
                />
                <datalist id="rec-service-suggestions">
                  <option value="Cambio de pantalla INCELL"></option>
                  <option value="Cambio de pantalla OLED / Original"></option>
                  <option value="Cambio de centro de carga"></option>
                  <option value="Cambio de batería"></option>
                  <option value="Desbloqueo / Cuenta FRP / Software"></option>
                  <option value="Mantenimiento por humedad / limpieza"></option>
                  <option value="Diagnóstico general en placa"></option>
                </datalist>
              </div>

              <div class="form-group">
                <label for="rec-fault" class="form-label"><span>Falla Reportada por el Cliente</span></label>
                <input
                  type="text"
                  id="rec-fault"
                  placeholder="Ej. Se cayó y no da imagen, sí vibra al entrar llamadas"
                  class="form-input"
                />
              </div>

              <div class="form-group">
                <label for="rec-physical" class="form-label">
                  <span>Estado Físico Estético al Recibir</span>
                </label>
                <textarea
                  id="rec-physical"
                  rows="2"
                  placeholder="Ej. Tapa trasera estrellada, marco con golpes en esquinas, bandeja SIM completa"
                  class="form-textarea"
                ></textarea>
              </div>
            </div>
          </div>

          <div class="card rec-section-box is-collapsed" data-rec-section="foto">
            <button type="button" class="rec-section-toggle" data-toggle-rec-section="foto" aria-expanded="false">
              <span class="card-title" style="margin:0;">
                <i class="fa-solid fa-camera theme-text" aria-hidden="true"></i>
                <span>6. Fotografía del Equipo</span>
              </span>
              <span class="flex items-center gap-2">
                <span id="rec-sum-foto" class="rec-section-summary">Sin foto</span>
                <i class="fa-solid fa-chevron-down rec-section-chevron" aria-hidden="true"></i>
              </span>
            </button>

            <div class="rec-section-body space-y-3">
              <p class="text-xs" style="margin:0;color:var(--text-muted);">
                Toma una foto del estado físico del equipo al recibirlo para respaldo visual.
              </p>

              <div class="flex flex-wrap gap-2">
                <label for="rec-photo-input" class="btn btn-primary btn-sm" style="cursor:pointer;margin:0;">
                  <i class="fa-solid fa-camera" aria-hidden="true"></i>
                  <span id="rec-photo-btn-label">Tomar / Elegir Foto</span>
                </label>
                <button type="button" id="rec-photo-clear" class="btn btn-danger btn-sm hidden">
                  <i class="fa-solid fa-trash-can" aria-hidden="true"></i>
                  <span>Quitar Foto</span>
                </button>
              </div>

              <input
                type="file"
                id="rec-photo-input"
                accept="image/*"
                capture="environment"
                class="hidden"
              />

              <div id="rec-photo-preview-box" class="hidden rec-photo-preview-wrap space-y-2">
                <img id="rec-photo-preview-img" src="" alt="Vista previa del equipo recibido" class="rec-photo-img" />
                <div class="text-[11px]" style="color:var(--text-muted);">
                  Foto lista para adjuntar a la orden.
                </div>
              </div>
            </div>
          </div>
        </div>

        <div class="space-y-4">
          <div class="card rec-section-box is-collapsed" data-rec-section="accesorios">
            <button type="button" class="rec-section-toggle" data-toggle-rec-section="accesorios" aria-expanded="false">
              <span class="card-title" style="margin:0;">
                <i class="fa-solid fa-box-open theme-text" aria-hidden="true"></i>
                <span>3. Control de Accesorios</span>
              </span>
              <span class="flex items-center gap-2">
                <span id="rec-sum-accesorios" class="rec-section-summary">0 recibidos</span>
                <i class="fa-solid fa-chevron-down rec-section-chevron" aria-hidden="true"></i>
              </span>
            </button>

            <div class="rec-section-body space-y-3">
              <p class="text-xs" style="margin:0;color:var(--text-muted);">
                Marca <strong style="color:var(--text-primary);">únicamente</strong> los accesorios que el cliente deja en el taller:
              </p>

              <div class="grid grid-cols-2 gap-2">
                <button type="button" data-acc-key="sim" class="chip-btn justify-center">
                  <i class="fa-solid fa-sim-card" aria-hidden="true"></i>
                  <span>Tarjeta SIM</span>
                </button>
                <button type="button" data-acc-key="sd" class="chip-btn justify-center">
                  <i class="fa-solid fa-sd-card" aria-hidden="true"></i>
                  <span>Memoria SD</span>
                </button>
                <button type="button" data-acc-key="funda" class="chip-btn justify-center">
                  <i class="fa-solid fa-shield" aria-hidden="true"></i>
                  <span>Funda / Protector</span>
                </button>
                <button type="button" data-acc-key="cargador" class="chip-btn justify-center">
                  <i class="fa-solid fa-plug" aria-hidden="true"></i>
                  <span>Cargador / Cable</span>
                </button>
              </div>

              <div
                id="rec-acc-exclusion-preview"
                class="rounded-xl border p-3 text-xs font-bold"
                style="border-color:rgba(245,158,11,0.45);background:rgba(245,158,11,0.12);color:var(--text-primary);"
              >
                NO SE RECIBE: Tarjeta SIM, Memoria SD, Funda / Protector, Cargador / Cable.
              </div>
            </div>
          </div>

          <div class="card rec-section-box is-collapsed" data-rec-section="bloqueo">
            <button type="button" class="rec-section-toggle" data-toggle-rec-section="bloqueo" aria-expanded="false">
              <span class="card-title" style="margin:0;">
                <i class="fa-solid fa-lock-open theme-text" aria-hidden="true"></i>
                <span>4. Método de Desbloqueo</span>
              </span>
              <span class="flex items-center gap-2">
                <span id="rec-sum-bloqueo" class="rec-section-summary">Sin bloqueo</span>
                <i class="fa-solid fa-chevron-down rec-section-chevron" aria-hidden="true"></i>
              </span>
            </button>

            <div class="rec-section-body space-y-3">
              <div class="grid grid-cols-3 gap-2">
                <button type="button" data-lock-mode="NINGUNO" class="btn btn-primary btn-sm">Sin Bloqueo</button>
                <button type="button" data-lock-mode="PATRON" class="btn btn-secondary btn-sm">Patrón 3x3</button>
                <button type="button" data-lock-mode="PIN" class="btn btn-secondary btn-sm">PIN / Clave</button>
              </div>

              <div id="rec-lock-pattern-box" class="hidden space-y-2 pt-2">
                <div
                  id="rec-pattern-board"
                  role="group"
                  aria-label="Patrón de desbloqueo del equipo del cliente"
                  class="mx-auto rounded-2xl border p-4"
                  style="position:relative;width:13.5rem;height:13.5rem;background:var(--bg-input);border-color:var(--border-subtle);user-select:none;touch-action:none;"
                >
                  <svg viewBox="0 0 216 216" style="position:absolute;inset:0;width:100%;height:100%;pointer-events:none;">
                    <polyline
                      id="rec-pattern-line"
                      fill="none"
                      stroke="var(--theme-accent, #EF4444)"
                      stroke-width="4"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      points=""
                    />
                  </svg>
                  <div style="position:relative;z-index:10;display:grid;grid-template-columns:repeat(3,1fr);grid-template-rows:repeat(3,1fr);width:100%;height:100%;place-items:center;">
                    ${[1, 2, 3, 4, 5, 6, 7, 8, 9]
                      .map(
                        (n) => `
                        <button
                          type="button"
                          data-rec-node="${n}"
                          aria-label="Punto ${n}"
                          class="rounded-full"
                          style="width:2.5rem;height:2.5rem;border:2px solid var(--border-subtle);background:var(--bg-card);display:flex;align-items:center;justify-content:center;cursor:pointer;"
                        >
                          <span style="width:0.65rem;height:0.65rem;border-radius:9999px;background:var(--text-muted);pointer-events:none;"></span>
                        </button>
                      `
                      )
                      .join('')}
                  </div>
                </div>
                <div class="flex items-center justify-between text-xs" style="color:var(--text-muted);">
                  <span id="rec-pattern-seq-text">Secuencia: Sin trazar</span>
                  <button type="button" id="rec-pattern-clear" class="btn btn-secondary btn-sm">Limpiar</button>
                </div>
              </div>

              <div id="rec-lock-pin-box" class="hidden form-group pt-1">
                <label for="rec-pin-value" class="form-label"><span>PIN o Contraseña Alfanumérica</span></label>
                <input
                  type="text"
                  id="rec-pin-value"
                  placeholder="Ej. 2580 o MiClave123"
                  class="form-input form-input-mono"
                />
              </div>
            </div>
          </div>

          <div class="card rec-section-box is-collapsed" data-rec-section="extras">
            <button type="button" class="rec-section-toggle" data-toggle-rec-section="extras" aria-expanded="false">
              <span class="card-title" style="margin:0;">
                <i class="fa-solid fa-plus-circle theme-text" aria-hidden="true"></i>
                <span>7. Costos Extra / Adicionales</span>
              </span>
              <span class="flex items-center gap-2">
                <span id="rec-sum-extras" class="rec-section-summary">0 extras ($0.00 MXN)</span>
                <i class="fa-solid fa-chevron-down rec-section-chevron" aria-hidden="true"></i>
              </span>
            </button>

            <div class="rec-section-body space-y-3">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <p class="text-xs" style="margin:0;color:var(--text-muted);">
                  Agrega conceptos extra que el cliente pida al momento de recibir el equipo.
                </p>
                <button type="button" id="rec-btn-add-extra" class="btn btn-secondary btn-sm">
                  <i class="fa-solid fa-plus" aria-hidden="true"></i>
                  <span>Agregar Extra</span>
                </button>
              </div>

              <div class="chip-group">
                ${EXTRA_SUGGESTIONS.map(
                  (sug, idx) => `
                  <button
                    type="button"
                    data-extra-quick="${idx}"
                    class="chip-btn chip-btn-sm"
                  >
                    <i class="fa-solid fa-bolt" aria-hidden="true"></i>
                    <span>${escapeHtml(sug.label)} (+$${sug.precio})</span>
                  </button>
                `
                ).join('')}
              </div>

              <div id="rec-extras-list" class="space-y-2"></div>
            </div>
          </div>

          <div class="card rec-section-box is-collapsed" data-rec-section="presupuesto">
            <button type="button" class="rec-section-toggle" data-toggle-rec-section="presupuesto" aria-expanded="false">
              <span class="card-title" style="margin:0;">
                <i class="fa-solid fa-money-bill-wave theme-text" aria-hidden="true"></i>
                <span>5. Presupuesto y Anticipo (MXN)</span>
              </span>
              <span class="flex items-center gap-2">
                <span id="rec-sum-presupuesto" class="rec-section-summary">$0.00 MXN</span>
                <i class="fa-solid fa-chevron-down rec-section-chevron" aria-hidden="true"></i>
              </span>
            </button>

            <div class="rec-section-body space-y-4">
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                ${
                  showInternalCost
                    ? `
                    <div class="form-group">
                      <label for="rec-part-cost" class="form-label">
                        <span>Costo Base Refacción (Interno MXN)</span>
                      </label>
                      <input
                        type="number"
                        id="rec-part-cost"
                        min="0"
                        step="1"
                        value="0"
                        class="form-input form-input-mono"
                      />
                    </div>

                    <div class="form-group">
                      <label for="rec-internal-labor" class="form-label">
                        <span>Mano de Obra (Interno MXN · No en ticket)</span>
                      </label>
                      <input
                        type="number"
                        id="rec-internal-labor"
                        min="0"
                        step="1"
                        value="0"
                        class="form-input form-input-mono font-bold"
                      />
                    </div>
                  `
                    : ''
                }

                <div class="form-group">
                  <label for="rec-total-price" class="form-label">
                    <span>${showInternalCost ? 'Precio Servicio / Refacción Cliente (MXN) *' : 'Precio Base al Cliente (MXN) *'}</span>
                  </label>
                  <input
                    type="number"
                    id="rec-total-price"
                    min="0"
                    step="1"
                    required
                    placeholder="0.00"
                    class="form-input form-input-mono font-bold"
                  />
                </div>

                <div class="form-group">
                  <label for="rec-deposit" class="form-label">
                    <span>Anticipo Recibido Hoy (MXN)</span>
                  </label>
                  <input
                    type="number"
                    id="rec-deposit"
                    min="0"
                    step="1"
                    value="0"
                    class="form-input form-input-mono"
                  />
                </div>

                <div class="form-group ${showInternalCost ? 'sm:col-span-2' : ''}">
                  <label for="rec-payment-method" class="form-label">
                    <span>Método de Pago Anticipo</span>
                  </label>
                  <select id="rec-payment-method" class="form-select">
                    <option value="EFECTIVO">Efectivo</option>
                    <option value="TRANSFERENCIA">Transferencia</option>
                    <option value="TARJETA">Tarjeta</option>
                  </select>
                </div>
              </div>

              <div
                class="rounded-xl border p-3.5 space-y-2"
                style="background:var(--bg-input);border-color:var(--border-subtle);"
              >
                <div class="flex flex-wrap items-center justify-between gap-2 text-xs" style="color:var(--text-secondary);">
                  ${
                    showInternalCost
                      ? `<span>Mano de obra (interna): <strong id="rec-labor-total-label" class="font-mono text-amber-400">$0.00 MXN</strong></span>`
                      : `<span></span>`
                  }
                  <span>Extras agregados: <strong id="rec-extras-total-label" class="font-mono theme-text">$0.00 MXN</strong></span>
                </div>
                <div class="flex flex-wrap items-center justify-between gap-2 text-xs" style="color:var(--text-secondary);">
                  <span>Total final orden: <strong id="rec-final-total-label" class="font-mono" style="color:var(--text-primary);">$0.00 MXN</strong></span>
                </div>
                <div class="flex items-center justify-between gap-3 pt-1 border-t">
                  <div>
                    <span class="text-xs block" style="color:var(--text-muted);">Saldo Pendiente al Entregar:</span>
                    <span id="rec-balance-preview" class="text-lg font-black font-mono text-emerald-400">$0.00 MXN</span>
                  </div>
                  <button type="submit" class="btn btn-primary btn-lg">
                    <i class="fa-solid fa-floppy-disk" aria-hidden="true"></i>
                    <span id="rec-submit-label">Registrar Orden</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </form>
    </div>
  `;

  const formEl = container.querySelector('#recepcion-order-form');
  const quoteOriginBanner = container.querySelector('#rec-quote-origin-banner');
  const btnPublico = container.querySelector('#rec-type-publico');
  const btnSucursal = container.querySelector('#rec-type-sucursal');
  const branchWrap = container.querySelector('#rec-branch-wrap');
  const branchSelect = container.querySelector('#rec-branch-select');
  const clientNameInput = container.querySelector('#rec-client-name');
  const clientPhoneInput = container.querySelector('#rec-client-phone');
  const accPreviewEl = container.querySelector('#rec-acc-exclusion-preview');

  const brandInput = container.querySelector('#rec-brand');
  const modelInput = container.querySelector('#rec-model');
  const serviceInput = container.querySelector('#rec-service');

  const photoInput = container.querySelector('#rec-photo-input');
  const photoClearBtn = container.querySelector('#rec-photo-clear');
  const photoBtnLabel = container.querySelector('#rec-photo-btn-label');
  const photoPreviewBox = container.querySelector('#rec-photo-preview-box');
  const photoPreviewImg = container.querySelector('#rec-photo-preview-img');

  const extrasListEl = container.querySelector('#rec-extras-list');
  const partCostInput = container.querySelector('#rec-part-cost');
  const internalLaborInput = container.querySelector('#rec-internal-labor');
  const totalInput = container.querySelector('#rec-total-price');
  const depositInput = container.querySelector('#rec-deposit');
  const laborTotalLabelEl = container.querySelector('#rec-labor-total-label');
  const extrasTotalLabelEl = container.querySelector('#rec-extras-total-label');
  const finalTotalLabelEl = container.querySelector('#rec-final-total-label');
  const balancePreviewEl = container.querySelector('#rec-balance-preview');

  const patternBox = container.querySelector('#rec-lock-pattern-box');
  const pinBox = container.querySelector('#rec-lock-pin-box');
  const pinInput = container.querySelector('#rec-pin-value');
  const patternBoard = container.querySelector('#rec-pattern-board');
  const patternLine = container.querySelector('#rec-pattern-line');
  const patternSeqText = container.querySelector('#rec-pattern-seq-text');

  // Guarda el monto de mano de obra que ya viene incluido dentro de precioTotal
  // cuando el usuario está en Modo Mostrador (sin ver los inputs internos).
  let hiddenIncludedLabor = 0;

  const hideQuoteOriginBanner = () => {
    if (!quoteOriginBanner) return;
    quoteOriginBanner.classList.add('hidden');
    quoteOriginBanner.innerHTML = '';
  };

  const showQuoteOriginBanner = (draft = {}) => {
    if (!quoteOriginBanner) return;
    const eqLabel = [sanitizeEquipoField(draft.marca), sanitizeEquipoField(draft.modelo)]
      .filter(Boolean)
      .join(' ');
    const totalLabel = Number(draft.precioTotal) > 0 ? formatMXN(draft.precioTotal) : '';
    quoteOriginBanner.classList.remove('hidden');
    quoteOriginBanner.innerHTML = `
      <div class="space-y-0.5">
        <div class="text-xs font-black uppercase tracking-wide theme-text">
          <i class="fa-solid fa-file-invoice-dollar" aria-hidden="true"></i>
          <span>Transferido desde Cotizador · Estás en Recepción de Equipos</span>
        </div>
        <p class="text-xs" style="margin:0;color:var(--text-primary);">
          ${eqLabel ? `Equipo: <strong>${escapeHtml(eqLabel)}</strong>` : 'Datos importados'}
          ${draft.servicioSolicitado ? ` · ${escapeHtml(draft.servicioSolicitado)}` : ''}
          ${totalLabel ? ` · Importe: <strong>${escapeHtml(totalLabel)}</strong>` : ''}
        </p>
      </div>
      <button type="button" id="rec-btn-clear-draft" class="btn btn-secondary btn-sm">
        <i class="fa-solid fa-rotate-left" aria-hidden="true"></i>
        <span>Limpiar borrador</span>
      </button>
    `;

    quoteOriginBanner.querySelector('#rec-btn-clear-draft')?.addEventListener('click', () => {
      formEl?.reset();
      extraItems = [];
      selectedMainInventoryIds = [];
      hiddenIncludedLabor = 0;
      renderExtrasList();
      renderPhotoUI('');
      setClientTypeUI(isAllySession ? 'SUCURSAL' : 'PUBLICO', matchedSessionBranch?.nombre || sessionBranchName);
      setLockModeUI('NINGUNO');
      patternNodes = [];
      renderClientPattern();
      updateBalancePreview();
      hideQuoteOriginBanner();
      clientNameInput?.focus();
    });
  };

  const getExtrasTotals = () => {
    let extraCost = 0;
    let extraPrice = 0;
    extraItems.forEach((item) => {
      extraCost += Math.max(0, Number(item.costo) || 0);
      extraPrice += Math.max(0, Number(item.precio) || 0);
    });
    return {
      extraCost: Math.round(extraCost * 100) / 100,
      extraPrice: Math.round(extraPrice * 100) / 100
    };
  };

  const getInternalLaborAmount = () => {
    if (!showInternalCost) return hiddenIncludedLabor;
    return Math.round(Math.max(0, Number(internalLaborInput?.value) || 0) * 100) / 100;
  };

  const getComputedFinalTotal = () => {
    const baseTotal = Math.max(0, Number(totalInput?.value) || 0);
    const laborVal = showInternalCost ? getInternalLaborAmount() : 0;
    const { extraPrice } = getExtrasTotals();
    return Math.round((baseTotal + laborVal + extraPrice) * 100) / 100;
  };

  const syncSectionCollapseState = () => {
    container.querySelectorAll('[data-rec-section]').forEach((box) => {
      const secKey = box.getAttribute('data-rec-section');
      const isCollapsed = collapsedSections.has(secKey);
      box.classList.toggle('is-collapsed', isCollapsed);
      const toggleBtn = box.querySelector('[data-toggle-rec-section]');
      if (toggleBtn) {
        toggleBtn.setAttribute('aria-expanded', isCollapsed ? 'false' : 'true');
      }
    });
  };

  const setSectionCollapsed = (secKey, collapsed) => {
    if (!secKey) return;
    if (collapsed) collapsedSections.add(secKey);
    else collapsedSections.delete(secKey);
    syncSectionCollapseState();
  };

  const updateSectionSummaries = () => {
    const sumCliente = container.querySelector('#rec-sum-cliente');
    const sumEquipo = container.querySelector('#rec-sum-equipo');
    const sumFoto = container.querySelector('#rec-sum-foto');
    const sumAcc = container.querySelector('#rec-sum-accesorios');
    const sumBloqueo = container.querySelector('#rec-sum-bloqueo');
    const sumExtras = container.querySelector('#rec-sum-extras');
    const sumPresupuesto = container.querySelector('#rec-sum-presupuesto');

    if (sumCliente) {
      const nameVal = String(clientNameInput?.value || '').trim();
      const baseType = clientType === 'SUCURSAL' ? branchSelect?.value || sessionBranchName || 'Sucursal' : 'Público';
      sumCliente.textContent = nameVal ? `${baseType} · ${nameVal}` : baseType;
    }

    if (sumEquipo) {
      const eq = [sanitizeEquipoField(brandInput?.value), sanitizeEquipoField(modelInput?.value)]
        .filter(Boolean)
        .join(' ');
      const srv = String(serviceInput?.value || '').trim();
      sumEquipo.textContent = eq || srv || 'Sin equipo';
    }

    if (sumFoto) {
      sumFoto.textContent = capturedPhotoDataUrl ? 'Foto lista' : 'Sin foto';
    }

    if (sumAcc) {
      const count = Object.values(accessoriesState).filter(Boolean).length;
      sumAcc.textContent = count === 0 ? '0 recibidos' : `${count} recibido(s)`;
    }

    if (sumBloqueo) {
      if (lockType === 'PATRON') {
        sumBloqueo.textContent = patternNodes.length ? `Patrón (${patternNodes.length})` : 'Patrón 3x3';
      } else if (lockType === 'PIN') {
        sumBloqueo.textContent = String(pinInput?.value || '').trim() ? 'PIN configurado' : 'PIN / Clave';
      } else {
        sumBloqueo.textContent = 'Sin bloqueo';
      }
    }

    const { extraPrice } = getExtrasTotals();
    if (sumExtras) {
      sumExtras.textContent =
        extraItems.length > 0 ? `${extraItems.length} extra(s) (${formatMXN(extraPrice)})` : '0 extras ($0.00 MXN)';
    }

    const finalTotal = getComputedFinalTotal();
    if (sumPresupuesto) {
      sumPresupuesto.textContent = finalTotal > 0 ? formatMXN(finalTotal) : '$0.00 MXN';
    }
  };

  const renderPhotoUI = (dataUrl) => {
    capturedPhotoDataUrl = String(dataUrl || '');
    if (capturedPhotoDataUrl) {
      photoPreviewBox?.classList.remove('hidden');
      photoClearBtn?.classList.remove('hidden');
      if (photoPreviewImg) photoPreviewImg.src = capturedPhotoDataUrl;
      if (photoBtnLabel) photoBtnLabel.textContent = 'Cambiar Foto';
    } else {
      photoPreviewBox?.classList.add('hidden');
      photoClearBtn?.classList.add('hidden');
      if (photoPreviewImg) photoPreviewImg.removeAttribute('src');
      if (photoBtnLabel) photoBtnLabel.textContent = 'Tomar / Elegir Foto';
      if (photoInput) photoInput.value = '';
    }
    updateSectionSummaries();
  };

  const updateBalancePreview = () => {
    const laborVal = getInternalLaborAmount();
    const { extraPrice } = getExtrasTotals();
    const finalTotal = getComputedFinalTotal();
    const deposit = Math.min(finalTotal, Math.max(0, Number(depositInput?.value) || 0));
    const balance = Math.max(0, finalTotal - deposit);

    if (laborTotalLabelEl) laborTotalLabelEl.textContent = formatMXN(laborVal);
    if (extrasTotalLabelEl) extrasTotalLabelEl.textContent = formatMXN(extraPrice);
    if (finalTotalLabelEl) finalTotalLabelEl.textContent = formatMXN(finalTotal);
    if (balancePreviewEl) balancePreviewEl.textContent = formatMXN(balance);
    updateSectionSummaries();
  };

  const renderExtrasList = () => {
    if (!extrasListEl) return;

    if (extraItems.length === 0) {
      extrasListEl.innerHTML = `
        <p class="text-xs" style="margin:0;color:var(--text-muted);">
          Sin costos extra agregados. Usa un acceso rápido o toca <strong>Agregar Extra</strong>.
        </p>
      `;
      updateBalancePreview();
      return;
    }

    extrasListEl.innerHTML = extraItems
      .map(
        (item, idx) => `
        <div class="rec-extra-item space-y-2" data-extra-row="${idx}">
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-1.5 flex-1 min-w-0">
              <input
                type="text"
                data-extra-concept="${idx}"
                value="${escapeHtml(item.concepto || '')}"
                placeholder="Ej. Limpieza interna, mica, cable..."
                class="form-input text-xs flex-1"
              />
              ${
                item.inventoryId
                  ? `<span class="badge badge-folio font-mono text-[10px] shrink-0" title="Vinculado a inventario">INV</span>`
                  : ''
              }
            </div>
            <button
              type="button"
              data-extra-remove="${idx}"
              class="btn btn-danger btn-sm"
              title="Quitar extra"
            >
              <i class="fa-solid fa-trash-can" aria-hidden="true"></i>
            </button>
          </div>

          <div class="grid grid-cols-2 gap-2">
            ${
              showInternalCost
                ? `
                <div class="form-group">
                  <label class="form-label"><span>Costo Extra (MXN)</span></label>
                  <input
                    type="number"
                    data-extra-cost="${idx}"
                    min="0"
                    step="1"
                    value="${Number(item.costo) || 0}"
                    class="form-input form-input-mono text-xs"
                  />
                </div>
              `
                : ''
            }
            <div class="form-group ${showInternalCost ? '' : 'col-span-full'}">
              <label class="form-label"><span>Cobro Extra Cliente (MXN)</span></label>
              <input
                type="number"
                data-extra-price="${idx}"
                min="0"
                step="1"
                value="${Number(item.precio) || 0}"
                class="form-input form-input-mono text-xs font-bold"
              />
            </div>
          </div>
        </div>
      `
      )
      .join('');

    extrasListEl.querySelectorAll('[data-extra-concept]').forEach((inp) => {
      inp.addEventListener('input', (e) => {
        const idx = Number(e.target.getAttribute('data-extra-concept'));
        if (extraItems[idx]) extraItems[idx].concepto = e.target.value;
      });
    });

    extrasListEl.querySelectorAll('[data-extra-cost]').forEach((inp) => {
      inp.addEventListener('input', (e) => {
        const idx = Number(e.target.getAttribute('data-extra-cost'));
        if (extraItems[idx]) extraItems[idx].costo = Math.max(0, Number(e.target.value) || 0);
        updateBalancePreview();
      });
    });

    extrasListEl.querySelectorAll('[data-extra-price]').forEach((inp) => {
      inp.addEventListener('input', (e) => {
        const idx = Number(e.target.getAttribute('data-extra-price'));
        if (extraItems[idx]) extraItems[idx].precio = Math.max(0, Number(e.target.value) || 0);
        updateBalancePreview();
      });
    });

    extrasListEl.querySelectorAll('[data-extra-remove]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.getAttribute('data-extra-remove'));
        extraItems.splice(idx, 1);
        renderExtrasList();
      });
    });

    updateBalancePreview();
  };

  const addExtraRow = (preset = {}) => {
    extraItems.push({
      id: `ext_${Date.now()}_${extraItems.length}`,
      concepto: String(preset.label || preset.concepto || '').trim(),
      costo: Math.max(0, Number(preset.costo) || 0),
      precio: Math.max(0, Number(preset.precio) || 0),
      inventoryId: preset.inventoryId ? String(preset.inventoryId).trim() : ''
    });
    renderExtrasList();
  };

  container.querySelector('#rec-btn-add-extra')?.addEventListener('click', () => addExtraRow());

  container.querySelectorAll('[data-extra-quick]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.getAttribute('data-extra-quick'));
      const sug = EXTRA_SUGGESTIONS[idx];
      if (sug) addExtraRow(sug);
    });
  });

  container.querySelectorAll('[data-toggle-rec-section]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const secKey = btn.getAttribute('data-toggle-rec-section');
      if (!secKey) return;
      setSectionCollapsed(secKey, !collapsedSections.has(secKey));
    });
  });

  container.querySelector('#rec-btn-expand-all')?.addEventListener('click', () => {
    collapsedSections.clear();
    syncSectionCollapseState();
  });

  container.querySelector('#rec-btn-collapse-all')?.addEventListener('click', () => {
    allSectionKeys.forEach((k) => collapsedSections.add(k));
    syncSectionCollapseState();
  });

  photoInput?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFileToDataUrl(file, 800, 0.78);
      renderPhotoUI(compressed);
      window.RedOne?.toast?.('Fotografía del equipo adjuntada.', 'success');
    } catch (err) {
      window.RedOne?.toast?.(err.message || 'No se pudo procesar la foto.', 'error');
    }
  });

  photoClearBtn?.addEventListener('click', () => {
    renderPhotoUI('');
    window.RedOne?.toast?.('Fotografía eliminada del borrador.', 'info');
  });

  const nodeCoords = {
    1: { x: 42, y: 42 },
    2: { x: 108, y: 42 },
    3: { x: 174, y: 42 },
    4: { x: 42, y: 108 },
    5: { x: 108, y: 108 },
    6: { x: 174, y: 108 },
    7: { x: 42, y: 174 },
    8: { x: 108, y: 174 },
    9: { x: 174, y: 174 }
  };

  const renderClientPattern = () => {
    if (patternLine) {
      const pts = patternNodes
        .map((n) => nodeCoords[n])
        .filter(Boolean)
        .map((c) => `${c.x},${c.y}`)
        .join(' ');
      patternLine.setAttribute('points', pts);
    }

    container.querySelectorAll('[data-rec-node]').forEach((btn) => {
      const n = Number(btn.getAttribute('data-rec-node'));
      const active = patternNodes.includes(n);
      btn.style.borderColor = active ? 'var(--theme-accent)' : 'var(--border-subtle)';
      btn.style.background = active ? 'var(--theme-accent-soft)' : 'var(--bg-card)';
      const dot = btn.querySelector('span');
      if (dot) dot.style.background = active ? 'var(--theme-accent)' : 'var(--text-muted)';
    });

    if (patternSeqText) {
      patternSeqText.textContent =
        patternNodes.length > 0
          ? `Secuencia: ${patternNodes.join(' → ')}`
          : 'Secuencia: Sin trazar';
    }
    updateSectionSummaries();
  };

  const setLockModeUI = (nextMode) => {
    lockType = nextMode || 'NINGUNO';
    container.querySelectorAll('[data-lock-mode]').forEach((b) => {
      const modeVal = b.getAttribute('data-lock-mode');
      b.className = modeVal === lockType ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm';
    });
    patternBox?.classList.toggle('hidden', lockType !== 'PATRON');
    pinBox?.classList.toggle('hidden', lockType !== 'PIN');
    updateSectionSummaries();
  };

  const setClientTypeUI = (nextType, branchName = '') => {
    clientType = nextType === 'SUCURSAL' ? 'SUCURSAL' : 'PUBLICO';
    if (btnPublico && btnSucursal) {
      btnPublico.className = clientType === 'PUBLICO' ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm';
      btnSucursal.className = clientType === 'SUCURSAL' ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm';
    }
    branchWrap?.classList.toggle('hidden', clientType !== 'SUCURSAL');
    if (clientType === 'SUCURSAL' && branchSelect) {
      const targetBranch = branchName || matchedSessionBranch?.nombre || '';
      if (targetBranch) {
        branchSelect.value = targetBranch;
      }
    }
    updateSectionSummaries();
  };

  const hydrateFormFromData = (data = {}) => {
    setClientTypeUI(data.tipoCliente || (isAllySession ? 'SUCURSAL' : 'PUBLICO'), data.sucursalAliada || '');
    if (clientNameInput) clientNameInput.value = data.clienteNombre || '';
    if (clientPhoneInput) clientPhoneInput.value = data.clienteTelefono || '';

    const imeiInp = container.querySelector('#rec-imei');
    const deliveryInp = container.querySelector('#rec-delivery-time');
    const faultInp = container.querySelector('#rec-fault');
    const physicalInp = container.querySelector('#rec-physical');
    const methodInp = container.querySelector('#rec-payment-method');

    if (brandInput) brandInput.value = sanitizeEquipoField(data.marca);
    if (modelInput) modelInput.value = sanitizeEquipoField(data.modelo);
    if (imeiInp) imeiInp.value = data.imeiSerie || '';
    if (deliveryInp && data.tiempoEntrega) deliveryInp.value = data.tiempoEntrega;
    if (serviceInput) serviceInput.value = data.servicioSolicitado || '';
    if (faultInp) faultInp.value = data.fallaReportada || '';
    if (physicalInp) physicalInp.value = data.estadoFisico || '';

    extraItems = Array.isArray(data.extrasRecepcion)
      ? data.extrasRecepcion.map((ex, i) => ({
          id: ex.id || `ext_${i}`,
          concepto: ex.concepto || '',
          costo: Math.max(0, Number(ex.costo) || 0),
          precio: Math.max(0, Number(ex.precio) || 0),
          inventoryId: ex.inventoryId ? String(ex.inventoryId).trim() : ''
        }))
      : [];

    selectedMainInventoryIds = Array.isArray(data.inventoryPartIds)
      ? data.inventoryPartIds.map((id) => String(id || '').trim()).filter(Boolean)
      : [];

    const existingExtrasPrice = extraItems.reduce((acc, ex) => acc + (Number(ex.precio) || 0), 0);
    const existingExtrasCost = extraItems.reduce((acc, ex) => acc + (Number(ex.costo) || 0), 0);
    const existingLabor = Math.max(0, Number(data.manoObra) || 0);
    const rawTotal = Math.max(0, Number(data.precioTotal) || 0);
    const totalWithoutExtras = Math.max(0, rawTotal - existingExtrasPrice);

    // En órdenes guardadas y en borradores del Cotizador, precioTotal ya incluye
    // la mano de obra. Descontamos existingLabor del campo base cuando los inputs
    // internos están visibles para que base + manoObra = precioTotal exacto.
    const includedLaborToSubtract =
      showInternalCost && totalWithoutExtras >= existingLabor ? existingLabor : 0;
    hiddenIncludedLabor = !showInternalCost ? existingLabor : 0;

    if (partCostInput) {
      partCostInput.value = Math.max(0, (Number(data.costoRefaccion) || 0) - existingExtrasCost);
    }
    if (internalLaborInput) {
      internalLaborInput.value = existingLabor;
    }
    if (totalInput) {
      totalInput.value = Math.max(0, totalWithoutExtras - includedLaborToSubtract);
    }
    if (depositInput) depositInput.value = Number(data.anticipo) || 0;
    if (methodInp && data.metodoPagoAnticipo) methodInp.value = data.metodoPagoAnticipo;

    const acc = data.accesorios || {};
    ['sim', 'sd', 'funda', 'cargador'].forEach((k) => {
      accessoriesState[k] = Boolean(acc[k]);
      const chipBtn = container.querySelector(`[data-acc-key="${k}"]`);
      chipBtn?.classList.toggle('is-selected', accessoriesState[k]);
    });
    if (accPreviewEl) {
      accPreviewEl.textContent = evaluateAccessoriesChecklist(accessoriesState).textoExclusion;
    }

    const nextLock = data.tipoBloqueo || 'NINGUNO';
    setLockModeUI(nextLock);
    patternNodes = nextLock === 'PATRON' && Array.isArray(data.patronDesbloqueo) ? [...data.patronDesbloqueo] : [];
    renderClientPattern();
    if (pinInput) pinInput.value = nextLock === 'PIN' ? data.pinDesbloqueo || '' : '';

    renderPhotoUI(data.fotoEquipo || '');
    renderExtrasList();
  };

  internalLaborInput?.addEventListener('input', updateBalancePreview);
  totalInput?.addEventListener('input', updateBalancePreview);
  depositInput?.addEventListener('input', updateBalancePreview);
  partCostInput?.addEventListener('input', updateBalancePreview);
  clientNameInput?.addEventListener('input', updateSectionSummaries);
  brandInput?.addEventListener('input', updateSectionSummaries);
  modelInput?.addEventListener('input', updateSectionSummaries);
  serviceInput?.addEventListener('input', updateSectionSummaries);
  pinInput?.addEventListener('input', updateSectionSummaries);

  btnPublico?.addEventListener('click', () => setClientTypeUI('PUBLICO'));
  btnSucursal?.addEventListener('click', () => setClientTypeUI('SUCURSAL'));

  branchSelect?.addEventListener('change', (e) => {
    const selectedOpt = e.target.selectedOptions?.[0];
    if (!selectedOpt || !selectedOpt.value) return;
    if (clientNameInput && !clientNameInput.value.trim()) {
      clientNameInput.value = selectedOpt.value;
    }
    const phone = selectedOpt.getAttribute('data-phone');
    if (clientPhoneInput && phone) {
      clientPhoneInput.value = phone;
    }
    updateSectionSummaries();
  });

  container.querySelectorAll('[data-acc-key]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.getAttribute('data-acc-key');
      accessoriesState[key] = !accessoriesState[key];
      btn.classList.toggle('is-selected', accessoriesState[key]);
      const evalAcc = evaluateAccessoriesChecklist(accessoriesState);
      if (accPreviewEl) {
        accPreviewEl.textContent = evalAcc.textoExclusion;
      }
      updateSectionSummaries();
    });
  });

  container.querySelectorAll('[data-lock-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      setLockModeUI(btn.getAttribute('data-lock-mode') || 'NINGUNO');
    });
  });

  const addClientPatternNode = (n) => {
    if (!n || patternNodes.includes(n)) return;
    patternNodes.push(n);
    renderClientPattern();
  };

  const handlePointerDown = (e) => {
    const nodeBtn = e.target.closest('[data-rec-node]');
    if (!nodeBtn) return;
    patternNodes = [];
    isDrawingPattern = true;
    addClientPatternNode(Number(nodeBtn.getAttribute('data-rec-node')));
  };

  const handlePointerMove = (e) => {
    if (!isDrawingPattern) return;
    const elem = document.elementFromPoint(e.clientX, e.clientY);
    const nodeBtn = elem?.closest?.('[data-rec-node]');
    if (nodeBtn) {
      addClientPatternNode(Number(nodeBtn.getAttribute('data-rec-node')));
    }
  };

  const handlePointerUp = () => {
    isDrawingPattern = false;
  };

  patternBoard?.addEventListener('pointerdown', handlePointerDown);
  patternBoard?.addEventListener('pointermove', handlePointerMove);
  window.addEventListener('pointerup', handlePointerUp);

  container.querySelector('#rec-pattern-clear')?.addEventListener('click', () => {
    patternNodes = [];
    renderClientPattern();
  });

  const hashStr = String(window.location.hash || '');
  const queryPart = hashStr.includes('?') ? hashStr.split('?')[1] : '';
  const urlParams = new URLSearchParams(queryPart);
  const editIdFromHash = urlParams.get('edit') || sessionStorage.getItem('redone_edit_order_id_v1');
  const titleEl = container.querySelector('#rec-view-title');
  const submitLabelEl = container.querySelector('#rec-submit-label');

  let loadedFromQuoteDraft = false;

  if (editIdFromHash) {
    sessionStorage.removeItem('redone_edit_order_id_v1');
    const foundOrder = await storageAdapter.getById(STORES.ORDERS, editIdFromHash);
    if (foundOrder) {
      editingOrder = foundOrder;
      previousOrderInventoryIds = extractOrderInventoryIds(foundOrder);
      hydrateFormFromData(foundOrder);
      collapsedSections.clear();
      if (titleEl) titleEl.textContent = `Editar Orden ${foundOrder.folio}`;
      if (submitLabelEl) submitLabelEl.textContent = `Guardar Cambios (${foundOrder.folio})`;
      window.RedOne?.toast?.(`Editando orden ${foundOrder.folio}`, 'info');
    }
  } else {
    const rawDraft = sessionStorage.getItem('redone_recepcion_draft_v1');
    if (rawDraft) {
      sessionStorage.removeItem('redone_recepcion_draft_v1');
      try {
        const draft = JSON.parse(rawDraft);
        hydrateFormFromData(draft);
        collapsedSections.delete('cliente');
        collapsedSections.delete('equipo');
        collapsedSections.delete('presupuesto');
        showQuoteOriginBanner(draft);
        loadedFromQuoteDraft = true;
        window.RedOne?.toast?.(
          'Cotización cargada en Recepción. Completa los datos del cliente arriba.',
          'info'
        );
      } catch (_) {}
    } else if (isAllySession && branchSelect) {
      setClientTypeUI('SUCURSAL', matchedSessionBranch?.nombre || sessionBranchName);
    }
  }

  renderExtrasList();
  syncSectionCollapseState();
  updateSectionSummaries();

  if (loadedFromQuoteDraft) {
    requestAnimationFrame(() => {
      window.scrollTo({ top: 0, behavior: 'instant' });
      clientNameInput?.focus({ preventScroll: true });
    });
  }

  if (!isAllySession) {
    mountInventoryQuickPicker({
      fabTitle: 'Agregar pieza desde inventario (descuenta al guardar orden)',
      subtitle: 'Se descontará al guardar la orden',
      actionLabel: '+ Usar (1)',
      requireStock: true,
      onSelect: (part) => {
        const refCost = Math.max(0, Number(part.costoCompra ?? part.precioPublico ?? 0) || 0);
        const salePrice = Math.max(0, Number(part.precioPublico ?? refCost) || 0);

        if (part.kind === 'CARGA' || part.kind === 'EXTRA') {
          setSectionCollapsed('extras', false);
          addExtraRow({
            label: part.nombre,
            costo: refCost,
            precio: salePrice,
            inventoryId: part.id
          });
          window.RedOne?.toast?.(`Extra agregado (descuenta al guardar): ${part.nombre}`, 'success');
          return;
        }

        setSectionCollapsed('equipo', false);
        setSectionCollapsed('presupuesto', false);
        if (serviceInput && !serviceInput.value.trim()) {
          serviceInput.value = `Cambio de ${part.nombre}`;
        }
        if (partCostInput) {
          partCostInput.value = Math.max(0, (Number(partCostInput.value) || 0) + refCost);
        }
        if (totalInput) {
          totalInput.value = Math.max(0, (Number(totalInput.value) || 0) + salePrice);
        }
        selectedMainInventoryIds.push(part.id);
        updateBalancePreview();
        window.RedOne?.toast?.(`Pieza vinculada (descuenta al guardar): ${part.nombre}`, 'success');
      }
    });
  }

  if (typeof window !== 'undefined') {
    const onRouteExit = () => {
      const currentHash = String(window.location.hash || '');
      if (!currentHash.startsWith('#recepcion')) {
        window.removeEventListener('pointerup', handlePointerUp);
        unmountInventoryQuickPicker();
        window.removeEventListener('hashchange', onRouteExit);
      }
    };
    window.addEventListener('hashchange', onRouteExit);
  }

  formEl?.addEventListener('submit', async (e) => {
    e.preventDefault();

    const selectedBranchVal =
      clientType === 'SUCURSAL'
        ? String(branchSelect?.value || matchedSessionBranch?.nombre || sessionBranchName || '').trim()
        : '';

    if (clientType === 'SUCURSAL' && branches.length > 0 && !selectedBranchVal) {
      setSectionCollapsed('cliente', false);
      branchSelect?.focus();
      window.RedOne?.toast?.('Selecciona la sucursal aliada antes de guardar.', 'warning');
      return;
    }

    const cleanExtras = extraItems
      .map((ex, idx) => ({
        id: ex.id || `ext_${Date.now()}_${idx}`,
        concepto: String(ex.concepto || '').trim() || `Extra ${idx + 1}`,
        costo: Math.max(0, Number(ex.costo) || 0),
        precio: Math.max(0, Number(ex.precio) || 0),
        inventoryId: ex.inventoryId ? String(ex.inventoryId).trim() : ''
      }))
      .filter((ex) => ex.concepto || ex.costo > 0 || ex.precio > 0);

    const { extraCost, extraPrice } = cleanExtras.reduce(
      (acc, ex) => ({
        extraCost: acc.extraCost + ex.costo,
        extraPrice: acc.extraPrice + ex.precio
      }),
      { extraCost: 0, extraPrice: 0 }
    );

    const baseService = String(serviceInput?.value || '').trim();
    const extrasNames = cleanExtras.map((ex) => `${ex.concepto} (${formatMXN(ex.precio)})`);
    const combinedService =
      extrasNames.length > 0 ? `${baseService} + Extra: ${extrasNames.join(', ')}` : baseService;

    const basePartCost = showInternalCost ? Math.max(0, Number(partCostInput?.value) || 0) : 0;
    const internalLabor = getInternalLaborAmount();
    const finalOrderTotal = getComputedFinalTotal();

    const combinedSupplies = [
      ...(basePartCost > 0 ? [{ id: 'ins_base_rec', concepto: 'Refacción / Pieza principal', costo: basePartCost }] : []),
      ...cleanExtras
        .filter((ex) => ex.costo > 0)
        .map((ex) => ({ id: ex.id, concepto: `Extra: ${ex.concepto}`, costo: ex.costo }))
    ];

    const allNextInventoryIds = [
      ...selectedMainInventoryIds,
      ...cleanExtras.map((ex) => ex.inventoryId).filter(Boolean)
    ];

    const isNewAllyOrder = !editingOrder && isAllySession;

    const payload = {
      tipoCliente: clientType,
      sucursalAliada: selectedBranchVal,
      branchId: matchedSessionBranch?.id || session?.branchId || '',
      ...(isNewAllyOrder
        ? {
            estado: 'POR_ENVIAR_TALLER',
            etapaAliado: 'POR_ENVIAR'
          }
        : {}),
      clienteNombre: clientNameInput?.value || '',
      clienteTelefono: clientPhoneInput?.value || '',
      marca: brandInput?.value || '',
      modelo: modelInput?.value || '',
      imeiSerie: container.querySelector('#rec-imei')?.value || '',
      tiempoEntrega: container.querySelector('#rec-delivery-time')?.value || '',
      servicioSolicitado: combinedService,
      fallaReportada: container.querySelector('#rec-fault')?.value || '',
      estadoFisico: container.querySelector('#rec-physical')?.value || '',
      fotoEquipo: capturedPhotoDataUrl || '',
      extrasRecepcion: cleanExtras,
      inventoryPartIds: [...selectedMainInventoryIds],
      insumos: combinedSupplies,
      accesorios: { ...accessoriesState },
      tipoBloqueo: lockType,
      patronDesbloqueo: lockType === 'PATRON' ? [...patternNodes] : [],
      pinDesbloqueo: lockType === 'PIN' ? pinInput?.value || '' : '',
      costoRefaccion: basePartCost + extraCost,
      manoObra: internalLabor,
      precioTotal: finalOrderTotal,
      anticipo: Number(depositInput?.value) || 0,
      metodoPagoAnticipo: container.querySelector('#rec-payment-method')?.value || 'EFECTIVO'
    };

    try {
      const wasEditing = Boolean(editingOrder);
      const savedOrder = wasEditing
        ? await updateOrderFull(editingOrder.id, payload, session)
        : await createServiceOrder(payload, session);

      const syncOrderRes = await cloudSyncService.saveAndSyncItem(STORES.ORDERS, savedOrder);
      lastCreatedOrder = syncOrderRes.record || savedOrder;

      await applyInventoryDeltaForOrder(
        wasEditing ? previousOrderInventoryIds : [],
        allNextInventoryIds
      );

      editingOrder = null;
      previousOrderInventoryIds = [];
      selectedMainInventoryIds = [];
      hiddenIncludedLabor = 0;
      hideQuoteOriginBanner();
      sessionStorage.removeItem('redone_edit_order_id_v1');
      if (titleEl) titleEl.textContent = 'Recepción de Equipo en Taller';
      if (submitLabelEl) submitLabelEl.textContent = 'Registrar Orden';

      window.RedOne?.toast?.(
        `Orden ${lastCreatedOrder.folio} ${wasEditing ? 'actualizada' : 'registrada'}${syncOrderRes.synced ? ' y sincronizada' : ''}`,
        'success'
      );

      const banner = container.querySelector('#rec-success-banner');
      if (banner && lastCreatedOrder) {
        const waUrl = buildOrderWhatsAppLink(lastCreatedOrder, 'ordenRecibida');
        banner.classList.remove('hidden');
        banner.innerHTML = `
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p class="text-sm font-black text-emerald-400" style="margin:0;">
                <i class="fa-solid fa-circle-check" aria-hidden="true"></i>
                Orden ${escapeHtml(lastCreatedOrder.folio)} ${wasEditing ? 'actualizada' : 'guardada'} · ${escapeHtml(lastCreatedOrder.equipoCompleto)}
              </p>
              <p class="text-xs" style="margin:0.2rem 0 0;color:var(--text-secondary);">
                Total: <strong>${escapeHtml(formatMXN(lastCreatedOrder.precioTotal))}</strong> ·
                Anticipo: <strong>${escapeHtml(formatMXN(lastCreatedOrder.anticipo))}</strong> ·
                Resto por pagar: <strong>${escapeHtml(formatMXN(lastCreatedOrder.saldoPendiente))}</strong>
              </p>
            </div>
            <div class="flex flex-wrap gap-2">
              <button type="button" id="btn-rec-print-created" class="btn btn-primary btn-sm">
                <i class="fa-solid fa-receipt" aria-hidden="true"></i>
                <span>Ticket Cliente</span>
              </button>
              <button type="button" id="btn-rec-print-qr" class="btn btn-secondary btn-sm">
                <i class="fa-solid fa-qrcode" aria-hidden="true"></i>
                <span>Imprimir QR</span>
              </button>
              <a href="${escapeHtml(waUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-success btn-sm">
                <i class="fa-brands fa-whatsapp" aria-hidden="true"></i>
                <span>Enviar por WhatsApp</span>
              </a>
            </div>
          </div>
        `;

        banner.querySelector('#btn-rec-print-created')?.addEventListener('click', () => {
          openThermalTicketModal('ORDER', lastCreatedOrder);
        });

        banner.querySelector('#btn-rec-print-qr')?.addEventListener('click', () => {
          openThermalTicketModal('QR_STICKER', lastCreatedOrder);
        });
      }

      formEl.reset();
      extraItems = [];
      selectedMainInventoryIds = [];
      hiddenIncludedLabor = 0;
      renderExtrasList();
      renderPhotoUI('');
      setClientTypeUI(isAllySession ? 'SUCURSAL' : 'PUBLICO', matchedSessionBranch?.nombre || sessionBranchName);
      setLockModeUI('NINGUNO');
      patternNodes = [];
      renderClientPattern();
      Object.keys(accessoriesState).forEach((k) => {
        accessoriesState[k] = false;
      });
      container.querySelectorAll('[data-acc-key]').forEach((b) => b.classList.remove('is-selected'));
      if (accPreviewEl) {
        accPreviewEl.textContent = evaluateAccessoriesChecklist(accessoriesState).textoExclusion;
      }
      collapsedSections.clear();
      ['equipo', 'foto', 'accesorios', 'bloqueo', 'extras', 'presupuesto'].forEach((k) =>
        collapsedSections.add(k)
      );
      syncSectionCollapseState();
      updateBalancePreview();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      window.RedOne?.toast?.(`Error al guardar orden: ${err.message}`, 'error');
    }
  });
}

registerRoute('recepcion', renderRecepcionView);

export default {
  renderRecepcionView,
  releaseOrderInventoryStock
};
