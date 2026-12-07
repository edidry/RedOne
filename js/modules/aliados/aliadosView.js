/**
 * ============================================================================
 * REDONE V5.0 — PORTAL EXCLUSIVO PARA TIENDAS ALIADAS (B2B)
 * Archivo: js/modules/aliados/aliadosView.js
 * ============================================================================
 * - Registra la ruta '#aliados' en el enrutador SPA.
 * - Ofrece únicamente las 3 secciones autorizadas para tiendas aliadas:
 *   1) Nueva Recepción (tarjetas de marca, falla, INCELL vs AMOLED, desbloqueo
 *      con PIN o Patrón 3x3 dibujable que se guarda e imprime en números,
 *      casillas de accesorios Con SIM / Con Micro SD / Con Funda / Con Cable,
 *      ticket trasero limpio y aviso inmediato por WhatsApp).
 *   2) Por Enviar a RedOne (equipos recibidos en la tienda en espera de
 *      recolección / recepción en taller).
 *   3) Recibidos / Seguimiento (equipos ya recibidos o en taller de RedOne,
 *      listos y entregados en tienda, con informe detallado de piezas/insumos,
 *      mano de obra, total a pagar en MXN y etiqueta POR PAGAR / PAGADO).
 * - Marca limpia: RedOne (sin R1) · Moneda: Pesos Mexicanos ($0.00 MXN).
 */

import { registerRoute } from '../../core/router.js';
import { storageAdapter, STORES } from '../../services/storageAdapter.js';
import { openAllyBackTicketModal } from '../../services/ticketService.js';
import { formatMXN } from '../../services/orderService.js';
import { cloudSyncService } from '../../services/cloudSyncService.js';

const BRAND_CARDS = [
  { id: 'Samsung', label: 'Samsung', icon: 'fa-mobile-screen' },
  { id: 'Apple / iPhone', label: 'iPhone', icon: 'fa-brands fa-apple' },
  { id: 'Motorola', label: 'Motorola', icon: 'fa-mobile-screen-button' },
  { id: 'Xiaomi / Redmi', label: 'Xiaomi / Redmi', icon: 'fa-mobile' },
  { id: 'Huawei', label: 'Huawei', icon: 'fa-mobile-screen' },
  { id: 'Oppo / Realme', label: 'Oppo / Realme', icon: 'fa-mobile-screen-button' },
  { id: 'Honor / ZTE', label: 'Honor / ZTE', icon: 'fa-mobile' },
  { id: 'OTRA', label: 'Otra marca', icon: 'fa-pen-to-square' }
];

const REPAIR_CARDS = [
  { id: 'Cambio de Pantalla', label: 'Cambio de Pantalla', icon: 'fa-display', isScreen: true },
  { id: 'Centro de Carga', label: 'Centro de Carga', icon: 'fa-plug-circle-bolt', isScreen: false },
  { id: 'Cambio de Batería', label: 'Cambio de Batería', icon: 'fa-battery-half', isScreen: false },
  { id: 'Micrófono / Bocina', label: 'Micrófono / Bocina', icon: 'fa-microphone-lines', isScreen: false },
  { id: 'Software / Cuenta', label: 'Software / Cuenta', icon: 'fa-code', isScreen: false },
  { id: 'OTRA', label: 'Otra falla', icon: 'fa-screwdriver-wrench', isScreen: false }
];

const PATTERN_NODE_CENTERS = {
  1: { x: 48, y: 48 },
  2: { x: 120, y: 48 },
  3: { x: 192, y: 48 },
  4: { x: 48, y: 120 },
  5: { x: 120, y: 120 },
  6: { x: 192, y: 120 },
  7: { x: 48, y: 192 },
  8: { x: 120, y: 192 },
  9: { x: 192, y: 192 }
};

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatDateTimeMX(isoString) {
  const dt = isoString ? new Date(isoString) : new Date();
  if (Number.isNaN(dt.getTime())) return new Date().toLocaleString('es-MX');
  return dt.toLocaleString('es-MX', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function notify(message, type = 'info') {
  if (typeof window !== 'undefined' && window.RedOne && typeof window.RedOne.toast === 'function') {
    window.RedOne.toast(message, type);
  }
}

function scrollPageToTop() {
  if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  const mainCol = document.querySelector('.main-column');
  if (mainCol && typeof mainCol.scrollTo === 'function') {
    mainCol.scrollTo({ top: 0, behavior: 'smooth' });
  }
}

function normalizeWaPhone(rawPhone) {
  const digits = String(rawPhone || '').replace(/\D+/g, '');
  if (!digits) return '';
  if (digits.length === 10) return `52${digits}`;
  return digits;
}

function getWorkshopWhatsAppPhone() {
  const cfg = storageAdapter.getConfig();
  return normalizeWaPhone(cfg?.workshop?.telefono || '');
}

function openDirectWhatsApp(messageText) {
  if (typeof window === 'undefined') return;
  const phone = getWorkshopWhatsAppPhone();
  const encoded = encodeURIComponent(String(messageText || ''));
  const url = phone
    ? `https://wa.me/${phone}?text=${encoded}`
    : `https://api.whatsapp.com/send?text=${encoded}`;
  window.open(url, '_blank', 'noopener,noreferrer');
}

function buildAccessoriesText(acc = {}) {
  const items = [];
  if (acc.sim) items.push('Con SIM');
  if (acc.microSd) items.push('Con Micro SD');
  if (acc.funda) items.push('Con Funda');
  if (acc.cable) items.push('Con Cable');
  return items.length > 0 ? items.join(', ') : 'Solo equipo (sin accesorios)';
}

function buildMissingAccessoriesText(acc = {}) {
  const missing = [];
  if (!acc.sim) missing.push('SIN Tarjeta SIM');
  if (!acc.microSd) missing.push('SIN Micro SD');
  if (!acc.funda) missing.push('SIN Funda');
  if (!acc.cable) missing.push('SIN Cable');
  return missing.join(', ');
}

function formatUnlockSummary(order) {
  const type = String(order?.tipoDesbloqueo || '').toUpperCase();
  const val = String(order?.valorDesbloqueo || '').trim();
  if (type === 'PATRON' && val) return `Patrón (${val})`;
  if (type === 'PIN' && val) return `PIN / Clave (${val})`;
  return 'Sin bloqueo';
}

function getAllyOrderTotal(order) {
  const parts = Math.max(0, Number(order?.costoRefaccion) || 0);
  const labor = Math.max(0, Number(order?.manoObra) || 0);
  const rawTotal = Math.max(0, Number(order?.precioTotal) || 0);
  return rawTotal > 0 ? rawTotal : parts + labor;
}

function isAllyOrderPaid(order) {
  const total = getAllyOrderTotal(order);
  if (Boolean(order?.pagadoTienda) || Boolean(order?.pagadoB2B)) return true;
  return total > 0 && (Number(order?.saldoPendiente) || 0) <= 0;
}

function getAllySuppliesBreakdownText(order) {
  if (Array.isArray(order?.insumos) && order.insumos.length > 0) {
    const items = order.insumos
      .filter((it) => it?.concepto || Number(it?.costo) > 0)
      .map((it) => `${it.concepto || 'Pieza'} (${formatMXN(it.costo || 0)})`);
    if (items.length > 0) return items.join(' + ');
  }
  const parts = Math.max(0, Number(order?.costoRefaccion) || 0);
  if (parts > 0) return `Pieza / Refacción (${formatMXN(parts)})`;
  return 'Sin insumos cargados aún';
}

function buildNewEquipmentWhatsAppMessage(order) {
  const accSummary = buildAccessoriesText(order.accesoriosAliados);
  const unlockSummary = formatUnlockSummary(order);
  const screenInfo =
    order.calidadPantalla && order.calidadPantalla !== 'NO_APLICA'
      ? ` (${order.calidadPantalla})`
      : '';

  return [
    `*RedOne · Nuevo Equipo de Tienda Aliada*`,
    `• *Tienda:* ${order.sucursalAliada}`,
    order.folioTienda ? `• *Folio Tienda:* ${order.folioTienda}` : '',
    `• *Recibió:* ${order.recibidoPor}`,
    `• *Fecha:* ${formatDateTimeMX(order.createdAt)}`,
    `• *Equipo:* ${order.equipoCompleto}`,
    `• *Reparación:* ${order.servicioSolicitado}${screenInfo}`,
    `• *Desbloqueo:* ${unlockSummary}`,
    `• *Accesorios:* ${accSummary}`,
    order.estadoFisico ? `• *Notas:* ${order.estadoFisico}` : '',
    ``,
    `El equipo ya está registrado y *por recibir* en el taller RedOne.`
  ]
    .filter(Boolean)
    .join('\n');
}

function generateInternalOrderFolio() {
  const now = new Date();
  const yy = String(now.getFullYear()).slice(-2);
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `RO-${yy}${mm}${dd}-${rand}`;
}

export async function renderAliadosView(container, session = {}) {
  if (!container) return;

  const cfg = storageAdapter.getConfig();
  const allBranches = Array.isArray(cfg?.branches) ? cfg.branches.filter((b) => b.activa !== false) : [];
  const isAllySession = String(session?.role || '').toUpperCase() === 'TIENDA_ALIADA';

  const activeBranchName = isAllySession
    ? (session.branchName || session.name || 'Tienda Aliada')
    : (allBranches[0]?.nombre || 'Tienda Aliada');

  const state = {
    activeTab: 'recepcion',
    recibidosSubFilter: 'TODOS',
    selectedBranchName: activeBranchName,
    folioTienda: '',
    recibidoPor: '',
    selectedBrand: 'Samsung',
    customBrand: '',
    modelo: '',
    selectedRepair: 'Cambio de Pantalla',
    customRepair: '',
    calidadPantalla: 'INCELL',
    unlockType: 'NINGUNO',
    pinCode: '',
    patternNodes: [],
    accesorios: {
      sim: false,
      microSd: false,
      funda: false,
      cable: false
    },
    notas: '',
    printBackTicketOnSave: true,
    lastSavedOrder: null,
    searchQuery: ''
  };

  let isDrawingPattern = false;

  async function loadBranchOrders() {
    if (cloudSyncService?.isEnabled?.()) {
      try {
        await cloudSyncService.pullRemoteChanges();
      } catch (_err) {}
    }
    const allOrders = await storageAdapter.getAll(STORES.ORDERS);
    return allOrders
      .filter((o) => {
        if (o?.tipoCliente !== 'SUCURSAL') return false;
        const orderBranch = String(o?.sucursalAliada || '').trim().toLowerCase();
        const targetBranch = String(state.selectedBranchName || '').trim().toLowerCase();
        return orderBranch === targetBranch;
      })
      .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
  }

  function isPendingPickupByRedOne(order) {
    const st = String(order?.estado || '').toUpperCase();
    return (
      st === 'POR_ENVIAR_TALLER' ||
      st === 'POR_RECIBIR_TALLER' ||
      st === 'POR_RECIBIR' ||
      order?.etapaAliado === 'POR_ENVIAR'
    );
  }

  function isReadyForAllyReturn(order) {
    const st = String(order?.estado || '').toUpperCase();
    return st === 'LISTO' || st === 'LISTO_ENTREGA';
  }

  function isDeliveredToAlly(order) {
    const st = String(order?.estado || '').toUpperCase();
    return st === 'ENTREGADO';
  }

  function renderUnlockSectionHtml() {
    const patternNumericText =
      state.patternNodes.length > 0 ? state.patternNodes.join(' - ') : 'Sin trazo aún';

    const svgPoints = state.patternNodes
      .map((n) => PATTERN_NODE_CENTERS[n])
      .filter(Boolean)
      .map((c) => `${c.x},${c.y}`)
      .join(' ');

    return `
      <div class="form-group space-y-2.5">
        <span class="form-label">Desbloqueo del Equipo (PIN o Patrón)</span>

        <div class="grid grid-cols-3 gap-2" role="group" aria-label="Tipo de bloqueo del equipo">
          <button
            type="button"
            data-unlock-type="NINGUNO"
            class="btn ${state.unlockType === 'NINGUNO' ? 'btn-primary' : 'btn-secondary'}"
          >
            <i class="fa-solid fa-lock-open" aria-hidden="true"></i>
            <span>Sin bloqueo</span>
          </button>

          <button
            type="button"
            data-unlock-type="PIN"
            class="btn ${state.unlockType === 'PIN' ? 'btn-primary' : 'btn-secondary'}"
          >
            <i class="fa-solid fa-key" aria-hidden="true"></i>
            <span>PIN / Clave</span>
          </button>

          <button
            type="button"
            data-unlock-type="PATRON"
            class="btn ${state.unlockType === 'PATRON' ? 'btn-primary' : 'btn-secondary'}"
          >
            <i class="fa-solid fa-braille" aria-hidden="true"></i>
            <span>Patrón 3x3</span>
          </button>
        </div>

        ${
          state.unlockType === 'PIN'
            ? `
          <div class="rounded-2xl border p-3.5 space-y-2" style="background:var(--bg-input);border-color:var(--border-subtle);">
            <label for="ally-device-pin" class="form-label">
              <span>Escribe el PIN o Contraseña del teléfono</span>
            </label>
            <input
              type="text"
              id="ally-device-pin"
              class="form-input form-input-mono text-base font-extrabold"
              maxlength="30"
              placeholder="Ej. 2580 o clave alfanumérica"
              value="${escapeHtml(state.pinCode)}"
            />
          </div>
        `
            : ''
        }

        ${
          state.unlockType === 'PATRON'
            ? `
          <div class="rounded-2xl border p-4 space-y-3" style="background:var(--bg-input);border-color:var(--border-subtle);">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <span class="text-xs font-bold" style="color:var(--text-secondary);">
                Dibuja el patrón (en el ticket saldrá en números):
              </span>
              <span id="ally-pattern-numeric-badge" class="badge badge-folio font-mono text-xs" style="color:var(--text-primary);">
                ${escapeHtml(patternNumericText)}
              </span>
            </div>

            <div
              id="ally-unlock-pattern-board"
              role="group"
              aria-label="Tablero de patrón 3x3 numerado del 1 al 9"
              class="mx-auto rounded-2xl border p-4"
              style="position:relative;width:15.5rem;height:15.5rem;background:var(--bg-card);border-color:var(--border-subtle);user-select:none;touch-action:none;"
            >
              <svg
                id="ally-unlock-pattern-svg"
                viewBox="0 0 240 240"
                style="position:absolute;inset:0;width:100%;height:100%;pointer-events:none;"
              >
                <polyline
                  id="ally-unlock-pattern-line"
                  fill="none"
                  stroke="var(--theme-accent, #EF4444)"
                  stroke-width="5"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  points="${escapeHtml(svgPoints)}"
                />
              </svg>

              <div
                style="position:relative;z-index:10;display:grid;grid-template-columns:repeat(3,1fr);grid-template-rows:repeat(3,1fr);width:100%;height:100%;place-items:center;"
              >
                ${[1, 2, 3, 4, 5, 6, 7, 8, 9]
                  .map((n) => {
                    const isSelected = state.patternNodes.includes(n);
                    return `
                      <button
                        type="button"
                        data-pattern-node="${n}"
                        aria-label="Nodo ${n}"
                        class="rounded-full font-mono font-black text-xs"
                        style="width:2.85rem;height:2.85rem;border:2px solid ${
                          isSelected ? 'var(--theme-accent, #EF4444)' : 'var(--border-subtle)'
                        };background:${
                      isSelected ? 'var(--theme-accent-soft, rgba(239,68,68,0.2))' : 'var(--bg-input)'
                    };color:${
                      isSelected ? 'var(--text-primary)' : 'var(--text-muted)'
                    };display:flex;align-items:center;justify-content:center;cursor:pointer;transform:${
                      isSelected ? 'scale(1.1)' : 'scale(1)'
                    };transition:transform 0.12s ease;"
                      >
                        ${n}
                      </button>
                    `;
                  })
                  .join('')}
              </div>
            </div>

            <div class="flex items-center justify-between text-xs" style="color:var(--text-muted);">
              <span>Desliza el dedo o toca los puntos en orden (1 al 9)</span>
              <button type="button" id="ally-pattern-clear-btn" class="btn btn-secondary btn-sm">
                <i class="fa-solid fa-rotate-left" aria-hidden="true"></i>
                <span>Borrar patrón</span>
              </button>
            </div>
          </div>
        `
            : ''
        }
      </div>
    `;
  }

  function renderRecepcionFormHtml() {
    const isScreenRepair = state.selectedRepair === 'Cambio de Pantalla';

    const branchFieldHtml = isAllySession
      ? `
        <div class="form-group">
          <label class="form-label"><span>Tienda Aliada</span></label>
          <div class="form-input font-extrabold flex items-center gap-2" style="background:var(--bg-input);">
            <i class="fa-solid fa-store theme-text" aria-hidden="true"></i>
            <span>${escapeHtml(state.selectedBranchName)}</span>
          </div>
        </div>
      `
      : allBranches.length > 0
      ? `
        <div class="form-group">
          <label for="ally-branch-select" class="form-label"><span>Tienda Aliada</span></label>
          <select id="ally-branch-select" class="form-select font-bold">
            ${allBranches
              .map(
                (b) =>
                  `<option value="${escapeHtml(b.nombre)}" ${
                    state.selectedBranchName === b.nombre ? 'selected' : ''
                  }>${escapeHtml(b.nombre)}</option>`
              )
              .join('')}
          </select>
        </div>
      `
      : `
        <div class="form-group">
          <label for="ally-branch-input" class="form-label"><span>Tienda Aliada</span></label>
          <input
            type="text"
            id="ally-branch-input"
            class="form-input font-bold"
            value="${escapeHtml(state.selectedBranchName)}"
            placeholder="Nombre de tienda aliada"
          />
        </div>
      `;

    const lastSavedHtml = state.lastSavedOrder
      ? `
        <div class="rounded-2xl border p-4 space-y-3" style="border-color:rgba(16,185,129,0.45);background:rgba(16,185,129,0.10);">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span class="text-xs font-black uppercase text-emerald-400">
                <i class="fa-solid fa-circle-check mr-1" aria-hidden="true"></i>
                Equipo Registrado · Folio Tienda: ${escapeHtml(state.lastSavedOrder.folioTienda || 'S/F')}
              </span>
              <p class="text-sm font-extrabold" style="margin:2px 0 0;color:var(--text-primary);">
                ${escapeHtml(state.lastSavedOrder.equipoCompleto)} — ${escapeHtml(state.lastSavedOrder.servicioSolicitado)}
              </p>
              <p class="text-xs" style="margin:2px 0 0;color:var(--text-secondary);">
                Desbloqueo: <strong>${escapeHtml(formatUnlockSummary(state.lastSavedOrder))}</strong> ·
                Accesorios: <strong>${escapeHtml(buildAccessoriesText(state.lastSavedOrder.accesoriosAliados))}</strong>
              </p>
            </div>

            <div class="flex flex-wrap gap-2">
              <button type="button" id="ally-reprint-last-btn" class="btn btn-secondary btn-sm">
                <i class="fa-solid fa-print" aria-hidden="true"></i>
                <span>Imprimir Ticket Trasero</span>
              </button>
              <button type="button" id="ally-wa-last-btn" class="btn btn-success btn-sm">
                <i class="fa-brands fa-whatsapp" aria-hidden="true"></i>
                <span>Avisar por WhatsApp</span>
              </button>
            </div>
          </div>
        </div>
      `
      : '';

    return `
      <form id="ally-recepcion-form" class="card card-accent space-y-5" novalidate>
        <div class="card-header">
          <div>
            <h2 class="card-title">
              <i class="fa-solid fa-clipboard-check theme-text" aria-hidden="true"></i>
              <span>Nueva Recepción de Equipo · ${escapeHtml(state.selectedBranchName)}</span>
            </h2>
            <p class="text-xs" style="margin:2px 0 0;color:var(--text-muted);">
              Llenado rápido por tarjetas · Notifica a RedOne para recepción y avisa por WhatsApp.
            </p>
          </div>
        </div>

        ${lastSavedHtml}

        <div class="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          ${branchFieldHtml}

          <div class="form-group">
            <label for="ally-folio-tienda" class="form-label">
              <span>N° Folio de Tienda Aliada *</span>
            </label>
            <input
              type="text"
              id="ally-folio-tienda"
              class="form-input form-input-mono font-bold"
              maxlength="40"
              placeholder="Ej. FOL-045"
              value="${escapeHtml(state.folioTienda)}"
              required
            />
          </div>

          <div class="form-group">
            <label for="ally-recibido-por" class="form-label">
              <span>¿Quién recibe el equipo? *</span>
            </label>
            <input
              type="text"
              id="ally-recibido-por"
              class="form-input"
              maxlength="60"
              placeholder="Nombre de la empleada / encargado"
              value="${escapeHtml(state.recibidoPor)}"
              required
            />
          </div>
        </div>

        <div class="form-group">
          <span class="form-label">Marca del Equipo *</span>
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-2" role="group" aria-label="Marca del equipo">
            ${BRAND_CARDS.map((b) => {
              const selected = state.selectedBrand === b.id;
              return `
                <button
                  type="button"
                  data-brand-card="${escapeHtml(b.id)}"
                  class="btn ${selected ? 'btn-primary' : 'btn-secondary'}"
                  style="justify-content:flex-start;padding:0.65rem 0.8rem;"
                >
                  <i class="${escapeHtml(b.icon)}" aria-hidden="true"></i>
                  <span>${escapeHtml(b.label)}</span>
                </button>
              `;
            }).join('')}
          </div>

          ${
            state.selectedBrand === 'OTRA'
              ? `
            <div class="mt-2">
              <input
                type="text"
                id="ally-custom-brand"
                class="form-input"
                maxlength="50"
                placeholder="Escribe la marca manualmente (Ej. Poco, Vivo, Google Pixel, iPad...)"
                value="${escapeHtml(state.customBrand)}"
                required
              />
            </div>
          `
              : ''
          }
        </div>

        <div class="form-group">
          <label for="ally-modelo" class="form-label">
            <span>Modelo del Teléfono *</span>
          </label>
          <input
            type="text"
            id="ally-modelo"
            class="form-input font-bold"
            maxlength="70"
            placeholder="Ej. Galaxy A54, iPhone 13 Pro, Moto G54, Redmi Note 13..."
            value="${escapeHtml(state.modelo)}"
            required
          />
        </div>

        <div class="form-group">
          <span class="form-label">Falla o Reparación a Realizar *</span>
          <div class="grid grid-cols-2 sm:grid-cols-3 gap-2" role="group" aria-label="Tipo de reparación">
            ${REPAIR_CARDS.map((r) => {
              const selected = state.selectedRepair === r.id;
              return `
                <button
                  type="button"
                  data-repair-card="${escapeHtml(r.id)}"
                  class="btn ${selected ? 'btn-primary' : 'btn-secondary'}"
                  style="justify-content:flex-start;padding:0.65rem 0.8rem;"
                >
                  <i class="fa-solid ${escapeHtml(r.icon)}" aria-hidden="true"></i>
                  <span>${escapeHtml(r.label)}</span>
                </button>
              `;
            }).join('')}
          </div>

          ${
            state.selectedRepair === 'OTRA'
              ? `
            <div class="mt-2">
              <input
                type="text"
                id="ally-custom-repair"
                class="form-input"
                maxlength="100"
                placeholder="Describe la reparación o falla manualmente..."
                value="${escapeHtml(state.customRepair)}"
                required
              />
            </div>
          `
              : ''
          }
        </div>

        ${
          isScreenRepair
            ? `
          <div class="rounded-2xl border p-3.5 space-y-2.5" style="background:var(--bg-input);border-color:var(--theme-accent);">
            <span class="form-label" style="color:var(--text-primary);">
              <span>Calidad de Pantalla Solicitada *</span>
            </span>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                data-screen-quality="INCELL"
                class="btn ${state.calidadPantalla === 'INCELL' ? 'btn-primary' : 'btn-secondary'}"
                style="padding:0.75rem;flex-direction:column;align-items:flex-start;gap:0.2rem;"
              >
                <span class="text-sm font-black">
                  <i class="fa-solid fa-display mr-1.5" aria-hidden="true"></i>Pantalla INCELL
                </span>
                <span class="text-[11px]" style="opacity:0.85;">Opción económica / estándar</span>
              </button>

              <button
                type="button"
                data-screen-quality="AMOLED"
                class="btn ${state.calidadPantalla === 'AMOLED' ? 'btn-primary' : 'btn-secondary'}"
                style="padding:0.75rem;flex-direction:column;align-items:flex-start;gap:0.2rem;"
              >
                <span class="text-sm font-black">
                  <i class="fa-solid fa-star mr-1.5" aria-hidden="true"></i>Pantalla AMOLED
                </span>
                <span class="text-[11px]" style="opacity:0.85;">Calidad original / brillo y color superior</span>
              </button>
            </div>
          </div>
        `
            : ''
        }

        ${renderUnlockSectionHtml()}

        <div class="form-group">
          <span class="form-label">
            <span>Accesorios Incluidos en el Equipo (marca los que SÍ vienen)</span>
          </span>
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <label class="chip-btn ${state.accesorios.sim ? 'is-selected' : ''}" style="justify-content:flex-start;padding:0.65rem 0.8rem;">
              <input type="checkbox" id="ally-acc-sim" ${state.accesorios.sim ? 'checked' : ''} />
              <span class="font-extrabold">Con SIM</span>
            </label>

            <label class="chip-btn ${state.accesorios.microSd ? 'is-selected' : ''}" style="justify-content:flex-start;padding:0.65rem 0.8rem;">
              <input type="checkbox" id="ally-acc-microsd" ${state.accesorios.microSd ? 'checked' : ''} />
              <span class="font-extrabold">Con Micro SD</span>
            </label>

            <label class="chip-btn ${state.accesorios.funda ? 'is-selected' : ''}" style="justify-content:flex-start;padding:0.65rem 0.8rem;">
              <input type="checkbox" id="ally-acc-funda" ${state.accesorios.funda ? 'checked' : ''} />
              <span class="font-extrabold">Con Funda</span>
            </label>

            <label class="chip-btn ${state.accesorios.cable ? 'is-selected' : ''}" style="justify-content:flex-start;padding:0.65rem 0.8rem;">
              <input type="checkbox" id="ally-acc-cable" ${state.accesorios.cable ? 'checked' : ''} />
              <span class="font-extrabold">Con Cable</span>
            </label>
          </div>
        </div>

        <div class="form-group">
          <label for="ally-notas" class="form-label">
            <span>Notas del Estado Físico / Observaciones</span>
          </label>
          <input
            type="text"
            id="ally-notas"
            class="form-input"
            maxlength="180"
            placeholder="Ej. Tapa trasera estrellada, entra apagado, sin bandeja..."
            value="${escapeHtml(state.notas)}"
          />
        </div>

        <div class="flex flex-wrap items-center justify-between gap-3 pt-2 border-t" style="border-color:var(--border-subtle);">
          <label class="inline-flex items-center gap-2 text-xs font-bold cursor-pointer" style="color:var(--text-secondary);">
            <input
              type="checkbox"
              id="ally-print-on-save"
              ${state.printBackTicketOnSave ? 'checked' : ''}
            />
            <span>Abrir ticket trasero para pegar en el equipo al guardar</span>
          </label>

          <div class="flex flex-wrap gap-2 w-full sm:w-auto">
            <button type="button" id="ally-clear-form-btn" class="btn btn-secondary">
              <i class="fa-solid fa-eraser" aria-hidden="true"></i>
              <span>Limpiar</span>
            </button>
            <button type="submit" class="btn btn-primary btn-lg flex-1 sm:flex-initial">
              <i class="fa-solid fa-floppy-disk" aria-hidden="true"></i>
              <span>Registrar Equipo</span>
            </button>
          </div>
        </div>
      </form>
    `;
  }

  function renderOrderListHtml(orders, mode) {
    const isToSendMode = mode === 'por_enviar';
    const q = String(state.searchQuery || '').trim().toLowerCase();

    let filtered = q
      ? orders.filter((o) =>
          [o.folioTienda, o.folio, o.equipoCompleto, o.servicioSolicitado, o.recibidoPor, o.estadoFisico]
            .filter(Boolean)
            .join(' ')
            .toLowerCase()
            .includes(q)
        )
      : orders;

    if (!isToSendMode) {
      if (state.recibidosSubFilter === 'POR_PAGAR') {
        filtered = filtered.filter((o) => !isAllyOrderPaid(o) && getAllyOrderTotal(o) > 0);
      } else if (state.recibidosSubFilter === 'RECIBIDOS') {
        filtered = filtered.filter((o) => isDeliveredToAlly(o));
      } else if (state.recibidosSubFilter === 'PAGADOS') {
        filtered = filtered.filter((o) => isAllyOrderPaid(o));
      }
    }

    const totalPorPagarTienda = orders.reduce((acc, o) => {
      if (isAllyOrderPaid(o)) return acc;
      return acc + getAllyOrderTotal(o);
    }, 0);

    const sectionTitle = isToSendMode
      ? 'Equipos Por Enviar a RedOne (En espera de recepción en taller)'
      : 'Equipos Recibidos / En Taller de RedOne';
    const sectionSubtitle = isToSendMode
      ? 'Equipos registrados en esta tienda que ya aparecen en RedOne como pendientes por recibir.'
      : 'Consulta equipos recibidos/en taller de RedOne, listos y entregados con su informe de piezas, mano de obra y estado de pago.';

    const cardsHtml =
      filtered.length === 0
        ? `
          <div class="rounded-2xl border p-8 text-center text-xs" style="border-style:dashed;border-color:var(--border-subtle);color:var(--text-muted);background:var(--bg-input);">
            ${
              isToSendMode
                ? 'No hay equipos pendientes por recibir en RedOne en este momento.'
                : 'No hay equipos recibidos o en seguimiento con este filtro.'
            }
          </div>
        `
        : filtered
            .map((order) => {
              const isReady = isReadyForAllyReturn(order);
              const isDelivered = isDeliveredToAlly(order);
              const isPaid = isAllyOrderPaid(order);
              const partsCost = Math.max(0, Number(order?.costoRefaccion) || 0);
              const laborCost = Math.max(0, Number(order?.manoObra) || 0);
              const totalToPay = getAllyOrderTotal(order);
              const suppliesDetail = getAllySuppliesBreakdownText(order);

              const accSummary = buildAccessoriesText(order.accesoriosAliados);
              const unlockSummary = formatUnlockSummary(order);
              const screenBadge =
                order.calidadPantalla && order.calidadPantalla !== 'NO_APLICA'
                  ? `<span class="badge badge-folio font-mono">${escapeHtml(order.calidadPantalla)}</span>`
                  : '';

              let statusBadge = `<span class="badge" style="background:rgba(245,158,11,0.16);color:#D97706;border:1px solid rgba(245,158,11,0.4);">Por Recibir en RedOne</span>`;
              let paymentBadge = '';

              if (!isToSendMode) {
                if (isDelivered) {
                  statusBadge = `<span class="badge" style="background:rgba(16,185,129,0.2);color:#059669;border:1px solid rgba(16,185,129,0.5);"><i class="fa-solid fa-check-double mr-1"></i>RECIBIDO EN TIENDA</span>`;
                } else if (isReady) {
                  statusBadge = `<span class="badge" style="background:rgba(16,185,129,0.2);color:#059669;border:1px solid rgba(16,185,129,0.5);">¡LISTO / REPARADO!</span>`;
                } else {
                  statusBadge = `<span class="badge" style="background:rgba(2,132,199,0.14);color:#0284C7;border:1px solid rgba(2,132,199,0.38);">Recibido / En Taller RedOne</span>`;
                }

                if (totalToPay > 0 || isDelivered) {
                  paymentBadge = isPaid
                    ? `<span class="badge" style="background:rgba(16,185,129,0.22);color:#059669;border:1px solid rgba(16,185,129,0.55);font-weight:900;">● PAGADO</span>`
                    : `<span class="badge" style="background:rgba(245,158,11,0.22);color:#D97706;border:1px solid rgba(245,158,11,0.55);font-weight:900;">● POR PAGAR</span>`;
                }
              }

              const borderColor = isPaid
                ? '#10B981'
                : isDelivered || isReady
                ? '#F59E0B'
                : 'var(--border-subtle)';

              const costReportHtml =
                !isToSendMode && (totalToPay > 0 || partsCost > 0 || laborCost > 0 || isDelivered)
                  ? `
                    <div class="rounded-xl border p-3 space-y-1.5 text-xs" style="background:var(--bg-card);border-color:${
                      isPaid ? 'rgba(16,185,129,0.45)' : 'rgba(245,158,11,0.45)'
                    };">
                      <div class="flex flex-wrap items-center justify-between gap-2 border-b pb-1.5" style="border-color:var(--border-subtle);">
                        <span class="font-extrabold" style="color:var(--text-primary);">
                          <i class="fa-solid fa-file-invoice-dollar theme-text mr-1" aria-hidden="true"></i>
                          Informe de Reparación y Cobro RedOne
                        </span>
                        <span class="font-mono font-black text-sm ${isPaid ? 'text-emerald-500' : 'text-amber-500'}">
                          ${escapeHtml(formatMXN(totalToPay))}
                        </span>
                      </div>

                      <div class="flex justify-between gap-2">
                        <span style="color:var(--text-muted);">Piezas / Insumos:</span>
                        <span class="font-semibold text-right" style="color:var(--text-primary);">${escapeHtml(suppliesDetail)}</span>
                      </div>

                      <div class="flex justify-between gap-2">
                        <span style="color:var(--text-muted);">Costo Piezas:</span>
                        <span class="font-mono font-semibold" style="color:var(--text-primary);">${escapeHtml(formatMXN(partsCost))}</span>
                      </div>

                      <div class="flex justify-between gap-2">
                        <span style="color:var(--text-muted);">Mano de Obra:</span>
                        <span class="font-mono font-semibold" style="color:var(--text-primary);">${escapeHtml(formatMXN(laborCost))}</span>
                      </div>

                      <div class="flex justify-between gap-2 pt-1 border-t" style="border-color:var(--border-subtle);">
                        <span class="font-bold" style="color:var(--text-secondary);">${isPaid ? 'Total Liquidado:' : 'Total a Pagar a RedOne:'}</span>
                        <span class="font-mono font-black ${isPaid ? 'text-emerald-500' : 'text-amber-500'}">
                          ${escapeHtml(formatMXN(totalToPay))}
                        </span>
                      </div>
                    </div>
                  `
                  : '';

              return `
                <article class="rounded-2xl border p-4 space-y-2.5" style="background:var(--bg-input);border-color:${borderColor};">
                  <div class="flex flex-wrap items-start justify-between gap-2">
                    <div class="space-y-1 flex-1 min-w-0">
                      <div class="flex flex-wrap items-center gap-1.5">
                        <span class="badge badge-folio font-mono">Folio Tienda: ${escapeHtml(
                          order.folioTienda || 'S/F'
                        )}</span>
                        ${order.folio ? `<span class="badge badge-folio font-mono">${escapeHtml(order.folio)}</span>` : ''}
                        ${statusBadge}
                        ${paymentBadge}
                        ${screenBadge}
                      </div>
                      <h3 class="text-sm font-black" style="margin:4px 0 0;color:var(--text-primary);">
                        ${escapeHtml(order.equipoCompleto)} — <span class="font-semibold" style="color:var(--text-secondary);">${escapeHtml(
                          order.servicioSolicitado
                        )}</span>
                      </h3>
                      <p class="text-xs" style="margin:0;color:var(--text-muted);">
                        Recibido en tienda: <strong style="color:var(--text-primary);">${escapeHtml(formatDateTimeMX(order.createdAt))}</strong>
                        ${order.recibidoPor ? ` · Por: <strong style="color:var(--text-primary);">${escapeHtml(order.recibidoPor)}</strong>` : ''}
                        ${
                          isDelivered && order.fechaEntrega
                            ? ` · Entregado por RedOne: <strong class="text-emerald-500">${escapeHtml(
                                formatDateTimeMX(order.fechaEntrega)
                              )}</strong>`
                            : ''
                        }
                      </p>
                      <p class="text-xs" style="margin:0;color:var(--text-secondary);">
                        Desbloqueo: <strong>${escapeHtml(unlockSummary)}</strong> ·
                        Accesorios: <strong>${escapeHtml(accSummary)}</strong>
                      </p>
                      ${
                        order.estadoFisico
                          ? `<p class="text-xs" style="margin:0;color:var(--text-muted);">Notas: ${escapeHtml(order.estadoFisico)}</p>`
                          : ''
                      }
                    </div>
                  </div>

                  ${costReportHtml}

                  <div class="flex flex-wrap items-center justify-end gap-2 pt-2 border-t" style="border-color:var(--border-subtle);">
                    <button type="button" data-print-back-id="${escapeHtml(order.id)}" class="btn btn-secondary btn-sm">
                      <i class="fa-solid fa-print" aria-hidden="true"></i>
                      <span>Ticket Trasero</span>
                    </button>

                    <button type="button" data-wa-order-id="${escapeHtml(order.id)}" class="btn btn-success btn-sm">
                      <i class="fa-brands fa-whatsapp" aria-hidden="true"></i>
                      <span>${isToSendMode ? 'Avisar para Recoger' : 'Consultar por WhatsApp'}</span>
                    </button>
                  </div>
                </article>
              `;
            })
            .join('');

    return `
      <section class="card card-accent space-y-4">
        <div class="card-header flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 class="card-title">
              <i class="fa-solid ${isToSendMode ? 'fa-truck-pickup text-amber-500' : 'fa-box-open text-emerald-500'}" aria-hidden="true"></i>
              <span>${sectionTitle} (${filtered.length})</span>
            </h2>
            <p class="text-xs" style="margin:2px 0 0;color:var(--text-muted);">${sectionSubtitle}</p>
          </div>

          ${
            !isToSendMode
              ? `
              <div class="rounded-xl border px-3 py-2 text-right" style="background:var(--bg-input);border-color:rgba(245,158,11,0.45);">
                <span class="text-[11px] block" style="color:var(--text-muted);">Saldo Total Por Pagar a RedOne</span>
                <span class="font-mono font-black text-sm text-amber-500">${escapeHtml(
                  formatMXN(totalPorPagarTienda)
                )}</span>
              </div>
            `
              : ''
          }
        </div>

        ${
          !isToSendMode
            ? `
            <div class="chip-group" role="tablist" aria-label="Filtrar equipos recibidos y pagos">
              <button type="button" data-recibidos-filter="TODOS" class="chip-btn ${state.recibidosSubFilter === 'TODOS' ? 'is-selected' : ''}">
                Todos (${orders.length})
              </button>
              <button type="button" data-recibidos-filter="POR_PAGAR" class="chip-btn ${state.recibidosSubFilter === 'POR_PAGAR' ? 'is-selected' : ''}">
                Por Pagar
              </button>
              <button type="button" data-recibidos-filter="RECIBIDOS" class="chip-btn ${state.recibidosSubFilter === 'RECIBIDOS' ? 'is-selected' : ''}">
                Recibidos en Tienda
              </button>
              <button type="button" data-recibidos-filter="PAGADOS" class="chip-btn ${state.recibidosSubFilter === 'PAGADOS' ? 'is-selected' : ''}">
                Pagados
              </button>
            </div>
          `
            : ''
        }

        <div class="form-group">
          <input
            type="search"
            id="ally-orders-search"
            class="form-input"
            placeholder="Buscar por folio de tienda, folio RedOne, modelo o falla..."
            value="${escapeHtml(state.searchQuery)}"
          />
        </div>

        <div class="space-y-3">
          ${cardsHtml}
        </div>
      </section>
    `;
  }

  function updatePatternBoardVisuals() {
    const svgLine = container.querySelector('#ally-unlock-pattern-line');
    const numericBadge = container.querySelector('#ally-pattern-numeric-badge');

    if (svgLine) {
      const pts = state.patternNodes
        .map((n) => PATTERN_NODE_CENTERS[n])
        .filter(Boolean)
        .map((c) => `${c.x},${c.y}`)
        .join(' ');
      svgLine.setAttribute('points', pts);
    }

    container.querySelectorAll('[data-pattern-node]').forEach((btn) => {
      const n = Number(btn.getAttribute('data-pattern-node'));
      const isSelected = state.patternNodes.includes(n);
      btn.style.borderColor = isSelected ? 'var(--theme-accent, #EF4444)' : 'var(--border-subtle)';
      btn.style.background = isSelected ? 'var(--theme-accent-soft, rgba(239,68,68,0.2))' : 'var(--bg-input)';
      btn.style.color = isSelected ? 'var(--text-primary)' : 'var(--text-muted)';
      btn.style.transform = isSelected ? 'scale(1.1)' : 'scale(1)';
    });

    if (numericBadge) {
      numericBadge.textContent =
        state.patternNodes.length > 0 ? state.patternNodes.join(' - ') : 'Sin trazo aún';
    }
  }

  function registerPatternNode(nodeNum) {
    if (!nodeNum || nodeNum < 1 || nodeNum > 9) return;
    if (state.patternNodes.includes(nodeNum)) return;
    state.patternNodes.push(nodeNum);
    updatePatternBoardVisuals();
  }

  async function paint() {
    const branchOrders = await loadBranchOrders();
    const porEnviarList = branchOrders.filter((o) => isPendingPickupByRedOne(o));
    const recibidosYSeguimientoList = branchOrders.filter((o) => !isPendingPickupByRedOne(o));
    const entregadosCount = recibidosYSeguimientoList.filter((o) => isDeliveredToAlly(o)).length;

    let activePanelHtml = '';
    if (state.activeTab === 'por_enviar') {
      activePanelHtml = renderOrderListHtml(porEnviarList, 'por_enviar');
    } else if (state.activeTab === 'recibidos') {
      activePanelHtml = renderOrderListHtml(recibidosYSeguimientoList, 'recibidos');
    } else {
      activePanelHtml = renderRecepcionFormHtml();
    }

    container.innerHTML = `
      <div class="space-y-4">
        <header class="view-header">
          <div>
            <h1 class="view-title">
              <i class="fa-solid fa-store theme-text" aria-hidden="true"></i>
              <span>Portal Tienda Aliada · ${escapeHtml(state.selectedBranchName)}</span>
            </h1>
            <p class="view-subtitle">
              Recepción rápida, etiqueta trasera y seguimiento de equipos recibidos y pagos con RedOne.
            </p>
          </div>

          <button type="button" id="ally-header-wa-btn" class="btn btn-success">
            <i class="fa-brands fa-whatsapp text-base" aria-hidden="true"></i>
            <span>Enviar WhatsApp a RedOne</span>
          </button>
        </header>

        <nav class="grid grid-cols-1 sm:grid-cols-3 gap-2.5" aria-label="Opciones de Tienda Aliada">
          <button
            type="button"
            data-ally-tab="recepcion"
            class="btn ${state.activeTab === 'recepcion' ? 'btn-primary' : 'btn-secondary'}"
            style="padding:0.75rem;"
          >
            <i class="fa-solid fa-plus-circle" aria-hidden="true"></i>
            <span>1. Nueva Recepción</span>
          </button>

          <button
            type="button"
            data-ally-tab="por_enviar"
            class="btn ${state.activeTab === 'por_enviar' ? 'btn-primary' : 'btn-secondary'}"
            style="padding:0.75rem;"
          >
            <i class="fa-solid fa-truck-pickup" aria-hidden="true"></i>
            <span>2. Por Enviar a RedOne (${porEnviarList.length})</span>
          </button>

          <button
            type="button"
            data-ally-tab="recibidos"
            class="btn ${state.activeTab === 'recibidos' ? 'btn-primary' : 'btn-secondary'}"
            style="padding:0.75rem;"
          >
            <i class="fa-solid fa-box-open" aria-hidden="true"></i>
            <span>3. Recibidos (${recibidosYSeguimientoList.length}${entregadosCount > 0 ? ` · ${entregadosCount} Entregados` : ''})</span>
          </button>
        </nav>

        ${activePanelHtml}
      </div>
    `;

    bindEvents(branchOrders);
  }

  function syncDraftInputs() {
    const branchSel = container.querySelector('#ally-branch-select');
    if (branchSel) state.selectedBranchName = branchSel.value;

    const branchInp = container.querySelector('#ally-branch-input');
    if (branchInp) state.selectedBranchName = branchInp.value;

    const folioInput = container.querySelector('#ally-folio-tienda');
    if (folioInput) state.folioTienda = folioInput.value;

    const recInput = container.querySelector('#ally-recibido-por');
    if (recInput) state.recibidoPor = recInput.value;

    const customBrandInput = container.querySelector('#ally-custom-brand');
    if (customBrandInput) state.customBrand = customBrandInput.value;

    const modelInput = container.querySelector('#ally-modelo');
    if (modelInput) state.modelo = modelInput.value;

    const customRepairInput = container.querySelector('#ally-custom-repair');
    if (customRepairInput) state.customRepair = customRepairInput.value;

    const pinInput = container.querySelector('#ally-device-pin');
    if (pinInput) state.pinCode = pinInput.value;

    const notasInput = container.querySelector('#ally-notas');
    if (notasInput) state.notas = notasInput.value;

    const simChk = container.querySelector('#ally-acc-sim');
    if (simChk) state.accesorios.sim = simChk.checked;

    const sdChk = container.querySelector('#ally-acc-microsd');
    if (sdChk) state.accesorios.microSd = sdChk.checked;

    const fundaChk = container.querySelector('#ally-acc-funda');
    if (fundaChk) state.accesorios.funda = fundaChk.checked;

    const cableChk = container.querySelector('#ally-acc-cable');
    if (cableChk) state.accesorios.cable = cableChk.checked;

    const printChk = container.querySelector('#ally-print-on-save');
    if (printChk) state.printBackTicketOnSave = printChk.checked;
  }

  function bindEvents(branchOrders) {
    container.querySelector('#ally-header-wa-btn')?.addEventListener('click', () => {
      const msg = `Hola *RedOne*, te escribimos de la tienda aliada *${state.selectedBranchName}* para seguimiento de equipos.`;
      openDirectWhatsApp(msg);
    });

    container.querySelectorAll('[data-ally-tab]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (state.activeTab === 'recepcion') syncDraftInputs();
        state.activeTab = btn.getAttribute('data-ally-tab') || 'recepcion';
        state.searchQuery = '';
        await paint();
      });
    });

    container.querySelectorAll('[data-recibidos-filter]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        state.recibidosSubFilter = btn.getAttribute('data-recibidos-filter') || 'TODOS';
        await paint();
      });
    });

    container.querySelector('#ally-branch-select')?.addEventListener('change', async (e) => {
      state.selectedBranchName = e.target.value;
      await paint();
    });

    container.querySelector('#ally-branch-input')?.addEventListener('change', async (e) => {
      state.selectedBranchName = String(e.target.value || '').trim() || 'Tienda Aliada';
      await paint();
    });

    container.querySelectorAll('[data-brand-card]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        syncDraftInputs();
        state.selectedBrand = btn.getAttribute('data-brand-card') || 'Samsung';
        await paint();
      });
    });

    container.querySelectorAll('[data-repair-card]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        syncDraftInputs();
        state.selectedRepair = btn.getAttribute('data-repair-card') || 'Cambio de Pantalla';
        await paint();
      });
    });

    container.querySelectorAll('[data-screen-quality]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        syncDraftInputs();
        state.calidadPantalla = btn.getAttribute('data-screen-quality') || 'INCELL';
        await paint();
      });
    });

    container.querySelectorAll('[data-unlock-type]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        syncDraftInputs();
        state.unlockType = btn.getAttribute('data-unlock-type') || 'NINGUNO';
        await paint();
      });
    });

    const patternBoard = container.querySelector('#ally-unlock-pattern-board');
    if (patternBoard) {
      patternBoard.addEventListener('pointerdown', (e) => {
        const nodeBtn = e.target.closest('[data-pattern-node]');
        if (!nodeBtn) return;
        state.patternNodes = [];
        isDrawingPattern = true;
        registerPatternNode(Number(nodeBtn.getAttribute('data-pattern-node')));
      });

      patternBoard.addEventListener('pointermove', (e) => {
        if (!isDrawingPattern) return;
        const elem = document.elementFromPoint(e.clientX, e.clientY);
        const nodeBtn = elem?.closest?.('[data-pattern-node]');
        if (nodeBtn) {
          registerPatternNode(Number(nodeBtn.getAttribute('data-pattern-node')));
        }
      });

      const stopDrawing = () => {
        isDrawingPattern = false;
      };
      patternBoard.addEventListener('pointerup', stopDrawing);
      patternBoard.addEventListener('pointercancel', stopDrawing);
    }

    container.querySelector('#ally-pattern-clear-btn')?.addEventListener('click', () => {
      state.patternNodes = [];
      isDrawingPattern = false;
      updatePatternBoardVisuals();
    });

    ['#ally-acc-sim', '#ally-acc-microsd', '#ally-acc-funda', '#ally-acc-cable'].forEach((selector) => {
      container.querySelector(selector)?.addEventListener('change', (e) => {
        const label = e.target.closest('label');
        if (label) label.classList.toggle('is-selected', e.target.checked);
      });
    });

    container.querySelector('#ally-clear-form-btn')?.addEventListener('click', async () => {
      state.folioTienda = '';
      state.customBrand = '';
      state.modelo = '';
      state.customRepair = '';
      state.calidadPantalla = 'INCELL';
      state.unlockType = 'NINGUNO';
      state.pinCode = '';
      state.patternNodes = [];
      state.accesorios = { sim: false, microSd: false, funda: false, cable: false };
      state.notas = '';
      await paint();
      scrollPageToTop();
    });

    container.querySelector('#ally-recepcion-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      syncDraftInputs();

      const branchName = String(state.selectedBranchName || '').trim();
      const folioTienda = String(state.folioTienda || '').trim();
      const recibidoPor = String(state.recibidoPor || '').trim();
      const brand =
        state.selectedBrand === 'OTRA'
          ? String(state.customBrand || '').trim()
          : String(state.selectedBrand || '').trim();
      const modelo = String(state.modelo || '').trim();
      const repair =
        state.selectedRepair === 'OTRA'
          ? String(state.customRepair || '').trim()
          : String(state.selectedRepair || '').trim();

      if (!branchName) {
        notify('Indica o selecciona la tienda aliada.', 'warning');
        return;
      }
      if (!folioTienda) {
        notify('Escribe el número de folio de la tienda aliada.', 'warning');
        container.querySelector('#ally-folio-tienda')?.focus();
        return;
      }
      if (!recibidoPor) {
        notify('Indica quién recibió el equipo en la tienda.', 'warning');
        container.querySelector('#ally-recibido-por')?.focus();
        return;
      }
      if (!brand) {
        notify('Selecciona o escribe la marca del equipo.', 'warning');
        return;
      }
      if (!modelo) {
        notify('Escribe el modelo del equipo.', 'warning');
        container.querySelector('#ally-modelo')?.focus();
        return;
      }
      if (!repair) {
        notify('Selecciona o escribe la falla o reparación.', 'warning');
        return;
      }

      let valorDesbloqueo = '';
      if (state.unlockType === 'PIN') {
        valorDesbloqueo = String(state.pinCode || '').trim();
        if (!valorDesbloqueo) {
          notify('Escribe el PIN / clave del equipo o elige "Sin bloqueo".', 'warning');
          container.querySelector('#ally-device-pin')?.focus();
          return;
        }
      } else if (state.unlockType === 'PATRON') {
        if (state.patternNodes.length < 2) {
          notify('Dibuja el patrón de al menos 2 puntos o elige "Sin bloqueo".', 'warning');
          return;
        }
        valorDesbloqueo = state.patternNodes.join(' - ');
      }

      const isScreen = state.selectedRepair === 'Cambio de Pantalla';
      const calidadPantalla = isScreen ? state.calidadPantalla : 'NO_APLICA';
      const equipoCompleto = `${brand} ${modelo}`.trim();
      const servicioCompleto = isScreen ? `${repair} (${calidadPantalla})` : repair;

      const draftRecord = {
        folio: generateInternalOrderFolio(),
        tipoCliente: 'SUCURSAL',
        origenTiendaAliada: true,
        sucursalAliada: branchName,
        folioTienda,
        clienteNombre: `${branchName} · Fol. ${folioTienda}`,
        recibidoPor,
        marca: brand,
        modelo,
        equipoCompleto,
        servicioSolicitado: servicioCompleto,
        fallaReportada: repair,
        calidadPantalla,
        tipoDesbloqueo: state.unlockType,
        valorDesbloqueo,
        patronDesbloqueo: state.unlockType === 'PATRON' ? valorDesbloqueo : '',
        pinDesbloqueo: state.unlockType === 'PIN' ? valorDesbloqueo : '',
        accesoriosAliados: { ...state.accesorios },
        accesoriosRecibidosTexto: buildAccessoriesText(state.accesorios),
        accesoriosExclusionTexto: buildMissingAccessoriesText(state.accesorios),
        estadoFisico: String(state.notas || '').trim(),
        estado: 'POR_ENVIAR_TALLER',
        etapaAliado: 'POR_ENVIAR',
        pagadoTienda: false,
        costoRefaccion: 0,
        manoObra: 0,
        precioTotal: 0,
        anticipo: 0,
        saldoPendiente: 0
      };

      const { record: orderRecord, synced } = await cloudSyncService.saveAndSyncItem(
        STORES.ORDERS,
        draftRecord
      );

      state.lastSavedOrder = orderRecord;
      notify(
        `Equipo registrado con Folio Tienda ${folioTienda}${synced ? ' · Sincronizado con RedOne' : ''}.`,
        'success'
      );

      state.folioTienda = '';
      state.customBrand = '';
      state.modelo = '';
      state.customRepair = '';
      state.unlockType = 'NINGUNO';
      state.pinCode = '';
      state.patternNodes = [];
      state.accesorios = { sim: false, microSd: false, funda: false, cable: false };
      state.notas = '';

      await paint();
      scrollPageToTop();

      if (state.printBackTicketOnSave) {
        openAllyBackTicketModal(orderRecord);
      }
    });

    container.querySelector('#ally-reprint-last-btn')?.addEventListener('click', () => {
      if (state.lastSavedOrder) {
        openAllyBackTicketModal(state.lastSavedOrder);
      }
    });

    container.querySelector('#ally-wa-last-btn')?.addEventListener('click', () => {
      if (state.lastSavedOrder) {
        openDirectWhatsApp(buildNewEquipmentWhatsAppMessage(state.lastSavedOrder));
      }
    });

    container.querySelector('#ally-orders-search')?.addEventListener('input', (e) => {
      state.searchQuery = String(e.target.value || '');
      paint().then(() => {
        const restored = container.querySelector('#ally-orders-search');
        if (restored) {
          restored.focus();
          const len = restored.value.length;
          restored.setSelectionRange(len, len);
        }
      });
    });

    container.querySelectorAll('[data-print-back-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-print-back-id');
        const found = branchOrders.find((o) => o.id === id);
        if (found) openAllyBackTicketModal(found);
      });
    });

    container.querySelectorAll('[data-wa-order-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-wa-order-id');
        const found = branchOrders.find((o) => o.id === id);
        if (!found) return;

        const isPendingPickup = isPendingPickupByRedOne(found);
        const totalToPay = getAllyOrderTotal(found);
        const paidLabel = isAllyOrderPaid(found) ? 'PAGADO' : 'POR PAGAR';

        const msg = isPendingPickup
          ? buildNewEquipmentWhatsAppMessage(found)
          : [
              `*RedOne · Consulta de Equipo (Tienda Aliada)*`,
              `• *Tienda:* ${found.sucursalAliada}`,
              found.folioTienda ? `• *Folio Tienda:* ${found.folioTienda}` : '',
              `• *Equipo:* ${found.equipoCompleto}`,
              `• *Servicio:* ${found.servicioSolicitado}`,
              `• *Estado:* ${found.estado}`,
              totalToPay > 0 ? `• *Total:* ${formatMXN(totalToPay)} (${paidLabel})` : ''
            ]
              .filter(Boolean)
              .join('\n');

        openDirectWhatsApp(msg);
      });
    });
  }

  await paint();
}

registerRoute('aliados', renderAliadosView);

export default {
  renderAliadosView
};
