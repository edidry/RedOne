/**
 * ============================================================================
 * REDONE V5.0 — CONTROL Y SEGUIMIENTO DE ÓRDENES DE TALLER (B2B AUTO-SUMA)
 * Archivo: js/modules/control/controlView.js
 * ============================================================================
 * - Listado agrupable y desplegable (acordeones) por Tienda Aliada / Sucursal,
 *   por Empleado o en Vista General, con grupos y tarjetas contraídos por
 *   defecto para mayor rapidez y orden visual.
 * - Sección de filtros de estado plegable para ahorrar espacio en pantalla.
 * - Destaca órdenes POR RECIBIR de tiendas aliadas y su estatus de ENTREGADAS
 *   para otras tiendas, con recepción rápida en taller sincronizada.
 * - Desplegable interno en cada orden para consultar todos los datos generales
 *   tomados en recepción y la fotografía del equipo con visor modal seguro.
 * - Modal buscador de inventario en "Editar Costos e Insumos": búsqueda en vivo
 *   por código, nombre o compatibilidad, clasificación automática (OLED /
 *   INCELL / Costos Extra), descuento de stock al guardar y devolución
 *   automática al quitar una pieza o eliminar la orden.
 * - Cálculo automático en vivo: Insumos/Piezas + Mano de Obra = Total a Cobrar.
 * - Etiqueta POR PAGAR / PAGADO para órdenes de Tiendas Aliadas con botón de
 *   liquidación individual directa a Corte de Caja.
 * - Moneda estricta: Pesos Mexicanos ($0.00 MXN).
 */

import { registerRoute } from '../../core/router.js';
import { canViewInternalCosts } from '../../core/permissions.js';
import { storageAdapter, STORES } from '../../services/storageAdapter.js';
import {
  ORDER_STATUSES,
  STATUS_LABELS,
  formatMXN,
  isOrderFromAllyStore,
  updateOrderStatusAndPayment,
  updateOrderDetailsAndCosts,
  markAllyOrdersAsPaid,
  buildOrderWhatsAppLink
} from '../../services/orderService.js';
import { openThermalTicketModal } from '../../services/ticketService.js';
import { openQrScannerModal } from '../../services/qrService.js';
import { releaseOrderInventoryStock } from '../recepcion/recepcionView.js';
import { cloudSyncService } from '../../services/cloudSyncService.js';

const CONTROL_STYLE_ID = 'redone-control-styles-v11';
const QR_LOOKUP_STORAGE_KEY = 'redone_qr_lookup_folio';
let activeEscapeHandler = null;

const CONTROL_CSS = `
.ctrl-group-box {
  border-radius: 1rem;
  background: var(--bg-card);
  border: 1px solid var(--border-subtle);
  overflow: hidden;
}
.ctrl-group-header {
  width: 100%;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.65rem;
  padding: 0.85rem 1rem;
  background: transparent;
  border: none;
  color: var(--text-primary);
  cursor: pointer;
  text-align: left;
}
.ctrl-group-header:hover {
  background: var(--theme-accent-soft);
}
.ctrl-group-body {
  padding: 0.95rem;
  border-top: 1px solid var(--border-subtle);
}
.ctrl-group-box.is-collapsed .ctrl-group-body {
  display: none;
}
.ctrl-group-box.is-collapsed .ctrl-group-chevron {
  transform: rotate(-90deg);
}
.ctrl-card-toggle {
  cursor: pointer;
  user-select: none;
}
.ctrl-order-card.is-card-collapsed .ctrl-order-body {
  display: none;
}
.ctrl-filters-collapsible.is-filters-collapsed {
  display: none;
}
.ctrl-details-toggle {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  padding: 0.55rem 0.75rem;
  border-radius: 0.75rem;
  border: 1px solid var(--border-subtle);
  background: var(--bg-input);
  color: var(--text-primary);
  font-size: 0.76rem;
  font-weight: 800;
  cursor: pointer;
}
.ctrl-details-toggle:hover {
  border-color: var(--theme-accent);
  background: var(--theme-accent-soft);
}
.ctrl-details-panel {
  border-radius: 0.85rem;
  border: 1px solid var(--border-subtle);
  background: var(--bg-input);
  padding: 0.75rem;
}
.ctrl-edit-panel {
  border-radius: 0.85rem;
  background: var(--bg-input);
  border: 1px dashed var(--theme-accent);
  padding: 0.85rem;
}
.ctrl-inv-picker {
  border-radius: 0.75rem;
  border: 1px solid var(--border-subtle);
  background: var(--bg-card);
  padding: 0.65rem;
}
.ctrl-supply-row {
  display: grid;
  grid-template-columns: 1fr 6.5rem 2.2rem;
  gap: 0.4rem;
  align-items: center;
}
.ctrl-pay-pill {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  padding: 0.18rem 0.55rem;
  border-radius: 9999px;
  font-size: 0.68rem;
  font-weight: 800;
}
.ctrl-pay-pill.paid {
  background: rgba(16, 185, 129, 0.16);
  border: 1px solid rgba(16, 185, 129, 0.45);
  color: #10B981;
}
.ctrl-pay-pill.unpaid {
  background: rgba(245, 158, 11, 0.16);
  border: 1px solid rgba(245, 158, 11, 0.45);
  color: #D97706;
}
.ctrl-tag-pill {
  display: inline-flex;
  align-items: center;
  padding: 0.1rem 0.45rem;
  border-radius: 9999px;
  font-size: 0.65rem;
  font-weight: 800;
  background: var(--theme-accent-soft);
  color: var(--theme-accent);
}
.ctrl-order-photo {
  display: block;
  width: 100%;
  max-height: 13rem;
  object-fit: cover;
  border-radius: 0.65rem;
  border: 1px solid var(--border-subtle);
  cursor: zoom-in;
}
.ctrl-open-photo-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  padding: 0;
  border: none;
  background: transparent;
  font-size: 0.69rem;
  font-weight: 800;
  color: var(--theme-accent);
  cursor: pointer;
}
.ctrl-open-photo-btn:hover {
  text-decoration: underline;
}
.ctrl-photo-modal {
  position: fixed;
  inset: 0;
  z-index: 9999;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1rem;
  background: rgba(0, 0, 0, 0.82);
  backdrop-filter: blur(4px);
}
.ctrl-photo-modal.hidden {
  display: none;
}
.ctrl-photo-modal-card {
  width: 100%;
  max-width: 34rem;
  max-height: 90vh;
  border-radius: 1.15rem;
  background: var(--bg-card);
  border: 1px solid var(--border-subtle);
  color: var(--text-primary);
  padding: 0.9rem;
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  box-shadow: 0 24px 64px rgba(0, 0, 0, 0.55);
}
.ctrl-photo-modal-img {
  width: 100%;
  max-height: 68vh;
  object-fit: contain;
  border-radius: 0.75rem;
  background: #090d16;
  border: 1px solid var(--border-subtle);
}
.ctrl-inv-modal-card {
  width: 100%;
  max-width: 34rem;
  max-height: 86vh;
  border-radius: 1.15rem;
  background: var(--bg-card);
  border: 1px solid var(--border-subtle);
  color: var(--text-primary);
  padding: 0.95rem;
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  box-shadow: 0 24px 64px rgba(0, 0, 0, 0.55);
}
.ctrl-inv-results {
  overflow-y: auto;
  max-height: 55vh;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  padding-right: 0.15rem;
}
.ctrl-inv-result-item {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.65rem;
  padding: 0.65rem 0.75rem;
  border-radius: 0.8rem;
  border: 1px solid var(--border-subtle);
  background: var(--bg-input);
  color: var(--text-primary);
  text-align: left;
  cursor: pointer;
}
.ctrl-inv-result-item:hover:not(:disabled) {
  border-color: var(--theme-accent);
  background: var(--theme-accent-soft);
}
.ctrl-inv-result-item:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
`;

function ensureControlStyles() {
  if (typeof document === 'undefined') return;
  if (document.getElementById(CONTROL_STYLE_ID)) return;
  const styleEl = document.createElement('style');
  styleEl.id = CONTROL_STYLE_ID;
  styleEl.textContent = CONTROL_CSS;
  document.head.appendChild(styleEl);
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function isPendingAllyReceive(ord) {
  if (!isOrderFromAllyStore(ord)) return false;
  const st = String(ord?.estado || '').trim().toUpperCase();
  const etapa = String(ord?.etapaAliado || '').trim().toUpperCase();
  return (
    st === 'POR_ENVIAR_TALLER' ||
    st === 'POR_RECIBIR_TALLER' ||
    st === 'POR_RECIBIR' ||
    etapa === 'POR_ENVIAR'
  );
}

function belongsToSessionAlly(ord, session) {
  const role = String(session?.role || '').trim().toUpperCase();
  if (role !== 'TIENDA_ALIADA') return true;

  const branchId = String(session?.branchId || session?.userId || '').trim().toLowerCase();
  const branchName = String(session?.branchName || session?.name || '').trim().toLowerCase();

  const ordBranchId = String(ord?.branchId || ord?.allyBranchId || '').trim().toLowerCase();
  const ordBranchName = String(
    ord?.sucursalAliada || ord?.branchName || ord?.sucursal || ord?.nombreSucursal || ''
  )
    .trim()
    .toLowerCase();

  if (branchId && ordBranchId && branchId === ordBranchId) return true;
  if (branchName && ordBranchName && branchName === ordBranchName) return true;
  return false;
}

function getStatusBadgeStyle(status) {
  switch (status) {
    case 'POR_ENVIAR_TALLER':
    case 'POR_RECIBIR_TALLER':
    case 'POR_RECIBIR':
      return 'background:rgba(245,158,11,0.18);border:1px solid rgba(245,158,11,0.5);color:#FBBF24;';
    case 'RECIBIDO':
      return 'background:rgba(14,165,233,0.15);border:1px solid rgba(14,165,233,0.45);color:#0284C7;';
    case 'EN_DIAGNOSTICO':
    case 'EN_REPARACION':
      return 'background:rgba(245,158,11,0.16);border:1px solid rgba(245,158,11,0.45);color:#D97706;';
    case 'ESPERANDO_PIEZA':
      return 'background:rgba(239,68,68,0.15);border:1px solid rgba(239,68,68,0.45);color:#DC2626;';
    case 'LISTO':
      return 'background:rgba(16,185,129,0.16);border:1px solid rgba(16,185,129,0.45);color:#059669;';
    case 'ENTREGADO':
      return 'background:rgba(16,185,129,0.12);border:1px solid rgba(16,185,129,0.35);color:#34D399;';
    case 'CANCELADO':
      return 'background:rgba(239,68,68,0.12);border:1px solid rgba(239,68,68,0.35);color:#DC2626;';
    default:
      return 'background:var(--bg-input);border:1px solid var(--border-subtle);color:var(--text-primary);';
  }
}

function getWhatsAppEventForStatus(status) {
  if (status === 'LISTO') return 'ordenLista';
  if (status === 'ENTREGADO') return 'ordenEntregada';
  return 'ordenRecibida';
}

function getOrderGroupKeyAndLabel(ord, groupByMode) {
  if (groupByMode === 'TIENDA') {
    const isAlly = isOrderFromAllyStore(ord);
    const label = isAlly
      ? String(ord.sucursalAliada || ord.branchName || 'Tienda Aliada').trim()
      : 'Mostrador Directo RedOne';
    return { key: `tienda_${label.toLowerCase()}`, label, icon: isAlly ? 'fa-store' : 'fa-shop' };
  }

  if (groupByMode === 'EMPLEADO') {
    const staff = String(ord.recibidoPor || 'Staff RedOne').trim();
    return { key: `emp_${staff.toLowerCase()}`, label: staff, icon: 'fa-user-gear' };
  }

  return { key: 'general_all', label: 'Todas las Órdenes', icon: 'fa-layer-group' };
}

function formatReceivedAccessories(acc) {
  if (!acc || typeof acc !== 'object') return 'Ninguno marcado';
  const labels = {
    sim: 'Tarjeta SIM',
    sd: 'Memoria SD',
    funda: 'Funda / Protector',
    cargador: 'Cargador / Cable'
  };
  const received = Object.entries(labels)
    .filter(([key]) => Boolean(acc[key]))
    .map(([, text]) => text);
  return received.length > 0 ? received.join(', ') : 'Ninguno marcado';
}

function normalizeInventoryItem(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = String(raw.id || '').trim();
  const code = String(raw.codigoNumerico || raw.codigo || raw.sku || '').trim();
  const nombre = String(raw.nombre || raw.name || raw.titulo || raw.pieza || '').trim();
  if (!id && !nombre) return null;

  const stockRaw =
    raw.stock ?? raw.cantidad ?? raw.existencia ?? raw.qty ?? raw.unidades ?? 0;
  const stock = Math.max(0, Number(stockRaw) || 0);

  const precioVenta = Math.max(
    0,
    Number(raw.precioPublico ?? raw.precioVenta ?? raw.precio ?? raw.price ?? 0) || 0
  );
  const costoCompra = Math.max(
    0,
    Number(raw.costoCompra ?? raw.costo ?? raw.cost ?? precioVenta) || 0
  );
  const precioEfectivo = precioVenta > 0 ? precioVenta : costoCompra;
  const categoria = String(raw.categoria || raw.category || raw.tipo || raw.rubro || '').trim();
  const compatibilidad = String(raw.compatibilidad || raw.modelo || '').trim();

  return {
    id: id || code || nombre,
    code,
    nombre: nombre || code || id,
    stock,
    precio: precioEfectivo,
    costo: costoCompra,
    categoria,
    compatibilidad
  };
}

function classifyInventoryTarget(item) {
  const text = `${item.categoria || ''} ${item.nombre || ''}`.toUpperCase();
  if (text.includes('OLED') || text.includes('AMOLED')) {
    return { bucket: 'OLED', label: 'Pantalla OLED' };
  }
  if (text.includes('INCELL') || text.includes('INCEL')) {
    return { bucket: 'INCELL', label: 'Pantalla INCELL' };
  }
  if (text.includes('CENTRO DE CARGA') || text.includes('PIN DE CARGA') || text.includes('CARGA')) {
    return { bucket: 'EXTRA', label: 'Costos Extra · Centro de Carga' };
  }
  return { bucket: 'EXTRA', label: 'Costos Extra / Insumo' };
}

export async function renderControlView(container, session) {
  ensureControlStyles();
  const isAllySession = String(session?.role || '').trim().toUpperCase() === 'TIENDA_ALIADA';
  const showInternalCosts = !isAllySession && canViewInternalCosts(session?.role);
  const invStoreName = STORES.INVENTORY;

  if (cloudSyncService?.isEnabled?.()) {
    try {
      await cloudSyncService.pullRemoteChanges();
    } catch (_) {}
  }

  let allOrders = await storageAdapter.getAll(STORES.ORDERS);
  if (isAllySession) {
    allOrders = allOrders.filter((ord) => belongsToSessionAlly(ord, session));
  }
  allOrders.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));

  let inventoryItems = [];
  const loadInventoryItems = async () => {
    if (!showInternalCosts) {
      inventoryItems = [];
      return inventoryItems;
    }
    try {
      const rows = await storageAdapter.getAll(invStoreName);
      inventoryItems = (Array.isArray(rows) ? rows : [])
        .map(normalizeInventoryItem)
        .filter(Boolean);
    } catch (_) {
      inventoryItems = [];
    }
    return inventoryItems;
  };

  await loadInventoryItems();

  const adjustInventoryStock = async (inventoryId, delta) => {
    const cleanId = String(inventoryId || '').trim();
    const numericDelta = Number(delta) || 0;
    if (!cleanId || numericDelta === 0) return false;

    const currentRows = await storageAdapter.getAll(invStoreName);
    if (!Array.isArray(currentRows)) return false;

    const idx = currentRows.findIndex((r) => String(r?.id || '').trim() === cleanId);
    if (idx === -1) return false;

    const targetRow = { ...currentRows[idx] };
    const currentStock = Math.max(
      0,
      Number(targetRow.stock ?? targetRow.cantidad ?? targetRow.existencia ?? 0) || 0
    );
    const nextStock = Math.max(0, currentStock + numericDelta);

    if ('stock' in targetRow || targetRow.cantidad === undefined) {
      targetRow.stock = nextStock;
    }
    if ('cantidad' in targetRow) {
      targetRow.cantidad = nextStock;
    }
    if ('existencia' in targetRow) {
      targetRow.existencia = nextStock;
    }

    await storageAdapter.saveItem(invStoreName, targetRow);
    return true;
  };

  let activeFilter = 'ACTIVAS';
  let groupByMode = isAllySession ? 'GENERAL' : 'TIENDA';
  let searchQuery = '';
  let filtersCollapsed = true;

  const collapsedGroups = new Set();
  const collapsedCards = new Set();
  const expandedDetailsIds = new Set();
  const editingOrderIds = new Set();

  const collapseAllCurrentItems = (ordersList) => {
    collapsedCards.clear();
    collapsedGroups.clear();
    ordersList.forEach((ord) => {
      if (ord?.id) collapsedCards.add(ord.id);
      const { key } = getOrderGroupKeyAndLabel(ord, groupByMode);
      if (key) collapsedGroups.add(key);
    });
  };

  collapseAllCurrentItems(allOrders);

  let activeInventoryModalOrderId = null;
  let inventoryModalQuery = '';

  const applyQrLookupFolio = (rawFolio) => {
    const clean = String(rawFolio || '').trim();
    if (!clean) return;

    searchQuery = clean;
    const normalized = clean.toUpperCase();
    const matched = allOrders.find(
      (o) =>
        String(o.folio || '').trim().toUpperCase() === normalized ||
        String(o.id || '').trim().toUpperCase() === normalized
    );

    if (matched) {
      const st = String(matched.estado || '').toUpperCase();
      if (st === 'ENTREGADO' || st === 'CANCELADO') {
        activeFilter = 'TODAS';
      }
      collapsedCards.delete(matched.id);
      expandedDetailsIds.add(matched.id);
      const { key } = getOrderGroupKeyAndLabel(matched, groupByMode);
      collapsedGroups.delete(key);
    } else {
      activeFilter = 'TODAS';
    }

    const searchInput = container.querySelector('#control-search-input');
    if (searchInput) searchInput.value = clean;

    container.querySelectorAll('[data-filter-tab]').forEach((b) => {
      b.classList.toggle('is-selected', b.getAttribute('data-filter-tab') === activeFilter);
    });
  };

  try {
    const pendingQrFolio = sessionStorage.getItem(QR_LOOKUP_STORAGE_KEY);
    if (pendingQrFolio) {
      sessionStorage.removeItem(QR_LOOKUP_STORAGE_KEY);
      applyQrLookupFolio(pendingQrFolio);
    }
  } catch (_) {}

  const filterOrders = () => {
    return allOrders.filter((ord) => {
      const st = String(ord.estado || 'RECIBIDO').toUpperCase();

      if (activeFilter === 'POR_RECIBIR_TIENDAS') {
        if (!isPendingAllyReceive(ord)) return false;
      } else if (activeFilter === 'ACTIVAS') {
        if (st === 'ENTREGADO' || st === 'CANCELADO') return false;
      } else if (activeFilter === 'LISTAS') {
        if (st !== 'LISTO') return false;
      } else if (activeFilter === 'ENTREGADAS') {
        if (st !== 'ENTREGADO') return false;
      } else if (activeFilter === 'ENTREGADAS_TIENDAS') {
        if (!isOrderFromAllyStore(ord) || st !== 'ENTREGADO') return false;
      } else if (activeFilter === 'CANCELADAS') {
        if (st !== 'CANCELADO') return false;
      }

      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const haystack = [
          ord.folio,
          ord.folioTienda,
          ord.clienteNombre,
          ord.clienteTelefono,
          ord.sucursalAliada,
          ord.recibidoPor,
          ord.equipoCompleto,
          ord.servicioSolicitado,
          ord.imeiSerie
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();

        if (!haystack.includes(q)) return false;
      }

      return true;
    });
  };

  const openPhotoLightbox = (orderId) => {
    const targetOrder = allOrders.find((o) => o.id === orderId);
    if (!targetOrder || !targetOrder.fotoEquipo) return;

    const modalEl = container.querySelector('#ctrl-photo-lightbox');
    const imgEl = container.querySelector('#ctrl-photo-lightbox-img');
    const titleEl = container.querySelector('#ctrl-photo-lightbox-title');
    const subEl = container.querySelector('#ctrl-photo-lightbox-sub');

    if (!modalEl || !imgEl) return;

    imgEl.src = targetOrder.fotoEquipo;
    imgEl.alt = `Foto de ${targetOrder.equipoCompleto || targetOrder.folio || 'equipo'}`;
    if (titleEl) {
      titleEl.textContent = `${targetOrder.folio || 'Orden'} · ${targetOrder.equipoCompleto || 'Equipo'}`;
    }
    if (subEl) {
      subEl.textContent = targetOrder.clienteNombre || 'Cliente';
    }

    modalEl.classList.remove('hidden');
  };

  const closePhotoLightbox = () => {
    const modalEl = container.querySelector('#ctrl-photo-lightbox');
    const imgEl = container.querySelector('#ctrl-photo-lightbox-img');
    if (modalEl) modalEl.classList.add('hidden');
    if (imgEl) imgEl.removeAttribute('src');
  };

  const recalculateEditPreview = (orderId, autoFillTotal = true) => {
    const suppliesWrap = container.querySelector(`#supplies-list-${orderId}`);
    const laborInput = container.querySelector(`#edit-labor-${orderId}`);
    const totalInput = container.querySelector(`#edit-total-${orderId}`);
    const previewEl = container.querySelector(`#edit-preview-${orderId}`);
    if (!suppliesWrap || !previewEl) return;

    let suppliesTotal = 0;
    suppliesWrap.querySelectorAll('[data-sup-cost]').forEach((inp) => {
      suppliesTotal += Math.max(0, Number(inp.value) || 0);
    });

    const laborVal = Math.max(0, Number(laborInput?.value) || 0);
    const autoSum = Math.round((suppliesTotal + laborVal) * 100) / 100;

    if (autoFillTotal && totalInput && totalInput.getAttribute('data-manual-override') !== 'true') {
      totalInput.value = autoSum;
    }

    const totalVal = Math.max(0, Number(totalInput?.value) || autoSum);

    previewEl.innerHTML = `
      <span>Piezas: <strong class="font-mono" style="color:var(--text-primary);">${escapeHtml(formatMXN(suppliesTotal))}</strong></span>
      <span>Mano Obra: <strong class="font-mono theme-text">${escapeHtml(formatMXN(laborVal))}</strong></span>
      <span>Total a Cobrar: <strong class="font-mono text-emerald-500">${escapeHtml(formatMXN(totalVal))}</strong></span>
    `;
  };

  const appendSupplyRowToOrder = (orderId, { concepto = '', costo = '', inventoryId = '', inventoryTag = '' }) => {
    const suppliesWrap = container.querySelector(`#supplies-list-${orderId}`);
    if (!suppliesWrap) return;

    const row = document.createElement('div');
    row.className = 'ctrl-supply-row';
    row.setAttribute('data-supply-item', '');
    if (inventoryId) row.setAttribute('data-inventory-id', inventoryId);
    if (inventoryTag) row.setAttribute('data-inventory-tag', inventoryTag);

    row.innerHTML = `
      <div class="flex flex-col gap-1 min-w-0">
        <input
          type="text"
          data-sup-name
          class="form-input text-xs"
          placeholder="Nombre de pieza / costo extra..."
          value="${escapeHtml(concepto)}"
        />
        ${
          inventoryId
            ? `<span class="ctrl-tag-pill self-start"><i class="fa-solid fa-box mr-1" aria-hidden="true"></i>Inventario${inventoryTag ? ` · ${escapeHtml(inventoryTag)}` : ''}</span>`
            : ''
        }
      </div>
      <input
        type="number"
        data-sup-cost
        data-order-recalc="${escapeHtml(orderId)}"
        class="form-input form-input-mono text-xs"
        min="0"
        step="1"
        placeholder="Costo $"
        value="${costo !== '' && costo !== undefined ? Number(costo) : ''}"
      />
      <button
        type="button"
        data-remove-supply-row="${escapeHtml(orderId)}"
        class="btn btn-danger btn-sm"
        style="padding:0.4rem;"
        title="Quitar insumo"
      >
        <i class="fa-solid fa-xmark" aria-hidden="true"></i>
      </button>
    `;

    suppliesWrap.appendChild(row);

    row.querySelector('[data-sup-cost]')?.addEventListener('input', () => recalculateEditPreview(orderId, true));
    row.querySelector('[data-remove-supply-row]')?.addEventListener('click', () => {
      row.remove();
      recalculateEditPreview(orderId, true);
    });

    recalculateEditPreview(orderId, true);
  };

  const renderInventorySearchResults = () => {
    const resultsEl = container.querySelector('#ctrl-inv-modal-results');
    if (!resultsEl) return;

    const q = inventoryModalQuery.trim().toLowerCase();
    const matches = inventoryItems.filter((item) => {
      if (!q) return true;
      const hay = [item.code, item.nombre, item.categoria, item.compatibilidad]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });

    if (matches.length === 0) {
      resultsEl.innerHTML = `
        <div class="rounded-xl border p-4 text-center text-xs" style="background:var(--bg-input);border-color:var(--border-subtle);color:var(--text-muted);">
          No se encontraron artículos en el inventario con "${escapeHtml(inventoryModalQuery)}".
        </div>
      `;
      return;
    }

    const suppliesWrap = activeInventoryModalOrderId
      ? container.querySelector(`#supplies-list-${activeInventoryModalOrderId}`)
      : null;

    resultsEl.innerHTML = matches
      .slice(0, 40)
      .map((item) => {
        const cls = classifyInventoryTarget(item);
        const alreadySelected = suppliesWrap
          ? Array.from(suppliesWrap.querySelectorAll('[data-supply-item]')).filter(
              (r) => r.getAttribute('data-inventory-id') === item.id
            ).length
          : 0;
        const remainingStock = Math.max(0, item.stock - alreadySelected);
        const isDisabled = remainingStock <= 0;

        return `
          <button
            type="button"
            class="ctrl-inv-result-item"
            data-pick-inv-item="${escapeHtml(item.id)}"
            ${isDisabled ? 'disabled' : ''}
          >
            <div class="min-w-0 flex-1">
              <div class="flex flex-wrap items-center gap-1.5">
                ${item.code ? `<span class="badge badge-folio font-mono text-[10px]">#${escapeHtml(item.code)}</span>` : ''}
                <span class="ctrl-tag-pill">${escapeHtml(cls.label)}</span>
                <span class="text-[11px] font-mono font-bold ${remainingStock > 0 ? 'text-emerald-500' : 'text-red-500'}">
                  Stock disp.: ${remainingStock}
                </span>
              </div>
              <div class="text-xs font-black mt-1 truncate" style="color:var(--text-primary);">
                ${escapeHtml(item.nombre)}
              </div>
              ${
                item.compatibilidad
                  ? `<div class="text-[11px] truncate" style="color:var(--text-muted);">${escapeHtml(item.compatibilidad)}</div>`
                  : ''
              }
            </div>

            <div class="text-right shrink-0">
              <div class="text-xs font-black font-mono text-emerald-500">
                ${escapeHtml(formatMXN(item.precio))}
              </div>
              <div class="text-[11px] font-extrabold theme-text mt-0.5">
                ${isDisabled ? 'Sin stock' : '+ Agregar'}
              </div>
            </div>
          </button>
        `;
      })
      .join('');

    resultsEl.querySelectorAll('[data-pick-inv-item]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const invId = btn.getAttribute('data-pick-inv-item');
        const orderId = activeInventoryModalOrderId;
        if (!invId || !orderId) return;

        const invItem = inventoryItems.find((it) => it.id === invId);
        if (!invItem) return;

        const cls = classifyInventoryTarget(invItem);
        appendSupplyRowToOrder(orderId, {
          concepto: invItem.nombre,
          costo: invItem.precio,
          inventoryId: invItem.id,
          inventoryTag: cls.label
        });

        window.RedOne?.toast?.(`Agregado "${invItem.nombre}" a la orden.`, 'success');
        closeInventorySearchModal();
      });
    });
  };

  const openInventorySearchModal = async (orderId) => {
    if (!showInternalCosts) return;
    activeInventoryModalOrderId = orderId;
    inventoryModalQuery = '';
    await loadInventoryItems();

    const modalEl = container.querySelector('#ctrl-inv-search-modal');
    const inputEl = container.querySelector('#ctrl-inv-modal-input');
    const orderObj = allOrders.find((o) => o.id === orderId);
    const subEl = container.querySelector('#ctrl-inv-modal-sub');

    if (subEl) {
      subEl.textContent = orderObj
        ? `Orden ${orderObj.folio} · ${orderObj.equipoCompleto || orderObj.clienteNombre || ''}`
        : 'Selecciona una pieza para agregar';
    }

    if (modalEl) modalEl.classList.remove('hidden');
    if (inputEl) {
      inputEl.value = '';
      renderInventorySearchResults();
      setTimeout(() => inputEl.focus(), 40);
    }
  };

  const closeInventorySearchModal = () => {
    const modalEl = container.querySelector('#ctrl-inv-search-modal');
    if (modalEl) modalEl.classList.add('hidden');
    activeInventoryModalOrderId = null;
    inventoryModalQuery = '';
  };

  const renderSingleOrderCard = (ord) => {
    const waEvent = getWhatsAppEventForStatus(ord.estado);
    const waUrl = buildOrderWhatsAppLink(ord, waEvent);
    const isAlly = isOrderFromAllyStore(ord);
    const pendingReceive = isPendingAllyReceive(ord);
    const isDelivered = String(ord.estado || '').trim().toUpperCase() === 'ENTREGADO';

    const costoRef = Math.max(0, Number(ord.costoRefaccion) || 0);
    const manoObra = Math.max(0, Number(ord.manoObra) || 0);
    const rawTotal = Math.max(0, Number(ord.precioTotal) || 0);
    const precioTotal = rawTotal > 0 ? rawTotal : costoRef + manoObra;
    const isAllyPaid =
      isAlly && (Boolean(ord.pagadoTienda) || (precioTotal > 0 && (Number(ord.saldoPendiente) || 0) <= 0));
    const saldo = isAlly
      ? isAllyPaid
        ? 0
        : precioTotal
      : Math.max(0, precioTotal - (Number(ord.anticipo) || 0));
    const margenRestante = precioTotal - costoRef - manoObra;

    const isCardCollapsed = collapsedCards.has(ord.id);
    const isDetailsOpen = expandedDetailsIds.has(ord.id);
    const isEditing = editingOrderIds.has(ord.id);

    const existingSupplies =
      Array.isArray(ord.insumos) && ord.insumos.length > 0
        ? ord.insumos
        : costoRef > 0
        ? [{ id: 'ins_base', concepto: 'Refacción / Pieza principal', costo: costoRef }]
        : [{ id: 'ins_new_0', concepto: '', costo: '' }];

    let unlockInfo = 'Sin bloqueo';
    if (ord.tipoBloqueo === 'PATRON' && Array.isArray(ord.patronDesbloqueo) && ord.patronDesbloqueo.length > 0) {
      unlockInfo = `Patrón: ${ord.patronDesbloqueo.join('→')}`;
    } else if (ord.valorDesbloqueo) {
      unlockInfo = `${ord.tipoBloqueo || 'Clave'}: ${ord.valorDesbloqueo}`;
    } else if (ord.tipoBloqueo === 'PIN' && ord.pinDesbloqueo) {
      unlockInfo = `PIN: ${ord.pinDesbloqueo}`;
    }

    const receivedAccessoriesText = formatReceivedAccessories(ord.accesorios);
    const origenLabel = isAlly
      ? `Sucursal Aliada (${ord.sucursalAliada || 'Sin nombre'})${ord.folioTienda ? ` · Fol. Tienda: ${ord.folioTienda}` : ''}`
      : 'Público General';

    const statusText = pendingReceive
      ? 'Por recibir en taller'
      : isDelivered && isAlly
      ? 'Entregada a tienda'
      : STATUS_LABELS[ord.estado] || ord.estado;

    return `
      <article class="card space-y-3 ctrl-order-card ${isCardCollapsed ? 'is-card-collapsed' : ''}" data-order-card="${escapeHtml(ord.id)}">
        <div class="flex items-start justify-between gap-2 ctrl-card-toggle" data-toggle-card="${escapeHtml(ord.id)}" title="Toca para contraer o desplegar esta orden">
          <div class="min-w-0 flex-1">
            <div class="flex flex-wrap items-center gap-1.5">
              <span class="badge badge-folio font-mono">${escapeHtml(ord.folio)}</span>
              <span class="badge" style="${getStatusBadgeStyle(ord.estado)}">
                ${escapeHtml(statusText)}
              </span>
              ${
                isAlly
                  ? `<span class="ctrl-pay-pill ${isAllyPaid ? 'paid' : 'unpaid'}">
                      ${isAllyPaid ? '● PAGADO' : '● POR PAGAR'}
                    </span>`
                  : ''
              }
            </div>
            <h3 class="text-base font-black mt-1" style="margin-bottom:0;color:var(--text-primary);">
              ${escapeHtml(ord.equipoCompleto)}
            </h3>
            <p class="text-xs" style="margin:0.15rem 0 0;color:var(--text-muted);">
              <i class="fa-solid ${isAlly ? 'fa-store theme-text' : 'fa-user'}" aria-hidden="true"></i>
              <strong style="color:var(--text-secondary);">${escapeHtml(ord.clienteNombre)}</strong>
              ${
                ord.sucursalAliada
                  ? ` · <span class="theme-text font-bold">${escapeHtml(ord.sucursalAliada)}</span>`
                  : ''
              }
            </p>
          </div>

          <div class="text-right shrink-0 flex flex-col items-end gap-1">
            <span class="text-[11px] block" style="color:var(--text-muted);">${isAlly ? 'Total Tienda' : 'Total'}</span>
            <span class="text-sm font-black font-mono" style="color:var(--text-primary);">${escapeHtml(formatMXN(precioTotal))}</span>
            <span class="text-[11px]" style="color:var(--text-muted);">
              <i class="fa-solid ${isCardCollapsed ? 'fa-chevron-down' : 'fa-chevron-up'}" aria-hidden="true"></i>
              ${isCardCollapsed ? 'Ver' : 'Ocultar'}
            </span>
          </div>
        </div>

        <div class="ctrl-order-body space-y-3 border-t pt-3">
          ${
            pendingReceive && !isAllySession
              ? `
              <div class="rounded-xl border p-2.5 flex flex-wrap items-center justify-between gap-2" style="background:rgba(245,158,11,0.12);border-color:rgba(245,158,11,0.45);">
                <div class="text-xs">
                  <strong class="text-amber-400 block">
                    <i class="fa-solid fa-truck-pickup mr-1" aria-hidden="true"></i>
                    Por recibir de ${escapeHtml(ord.sucursalAliada || 'Tienda Aliada')}
                  </strong>
                  <span style="color:var(--text-secondary);">Recibió en tienda: ${escapeHtml(ord.recibidoPor || 'No indicado')}</span>
                </div>
                <button
                  type="button"
                  data-receive-ally-order="${escapeHtml(ord.id)}"
                  class="btn btn-primary btn-sm"
                >
                  <i class="fa-solid fa-check-double" aria-hidden="true"></i>
                  <span>Marcar Recibido</span>
                </button>
              </div>
            `
              : ''
          }

          <div class="space-y-2">
            <button
              type="button"
              data-toggle-order-details="${escapeHtml(ord.id)}"
              aria-expanded="${isDetailsOpen ? 'true' : 'false'}"
              class="ctrl-details-toggle"
            >
              <span>
                <i class="fa-solid fa-list-check theme-text mr-1.5" aria-hidden="true"></i>
                ${isDetailsOpen ? 'Ocultar ficha completa y foto' : 'Ver ficha completa y foto del equipo'}
              </span>
              <span class="text-[11px] font-mono" style="color:var(--text-muted);">
                ${ord.fotoEquipo ? 'Con foto · ' : ''}<i class="fa-solid ${isDetailsOpen ? 'fa-chevron-up' : 'fa-chevron-down'}" aria-hidden="true"></i>
              </span>
            </button>

            ${
              isDetailsOpen
                ? `
                <div class="ctrl-details-panel space-y-3 text-xs">
                  <div class="space-y-1.5">
                    <div class="flex justify-between gap-2">
                      <span style="color:var(--text-muted);">Procedencia:</span>
                      <strong class="text-right" style="color:var(--text-primary);">${escapeHtml(origenLabel)}</strong>
                    </div>
                    <div class="flex justify-between gap-2">
                      <span style="color:var(--text-muted);">Teléfono / WA:</span>
                      <span class="font-mono text-right" style="color:var(--text-primary);">${escapeHtml(ord.clienteTelefono || 'No registrado')}</span>
                    </div>
                    <div class="flex justify-between gap-2">
                      <span style="color:var(--text-muted);">IMEI / Serie:</span>
                      <span class="font-mono text-right" style="color:var(--text-primary);">${escapeHtml(ord.imeiSerie || 'No registrado')}</span>
                    </div>
                    <div class="flex justify-between gap-2">
                      <span style="color:var(--text-muted);">Accesorios recibidos:</span>
                      <span class="text-right font-bold" style="color:var(--text-primary);">${escapeHtml(receivedAccessoriesText)}</span>
                    </div>
                    <div class="flex justify-between gap-2">
                      <span style="color:var(--text-muted);">Estado físico:</span>
                      <span class="text-right" style="color:var(--text-secondary);">${escapeHtml(ord.estadoFisico || 'Sin observaciones estéticas')}</span>
                    </div>
                  </div>

                  <div class="rounded-lg border p-2 space-y-1.5" style="background:var(--bg-card);border-color:var(--border-subtle);">
                    <div class="flex items-center justify-between text-[11px]" style="color:var(--text-muted);">
                      <span><i class="fa-solid fa-camera theme-text mr-1" aria-hidden="true"></i>Fotografía del equipo</span>
                      ${
                        ord.fotoEquipo
                          ? `<button type="button" data-open-order-photo="${escapeHtml(ord.id)}" class="ctrl-open-photo-btn">Abrir imagen</button>`
                          : `<span>Sin fotografía</span>`
                      }
                    </div>
                    ${
                      ord.fotoEquipo
                        ? `<img src="${escapeHtml(ord.fotoEquipo)}" data-open-order-photo="${escapeHtml(ord.id)}" alt="Foto de ${escapeHtml(ord.equipoCompleto || ord.folio)}" class="ctrl-order-photo" />`
                        : `<p class="text-[11px]" style="margin:0;color:var(--text-muted);">No se adjuntó foto al recibir esta orden.</p>`
                    }
                  </div>
                </div>
              `
                : ''
            }
          </div>

          <div class="space-y-1.5 text-xs">
            <div class="flex justify-between gap-2">
              <span style="color:var(--text-muted);">Servicio:</span>
              <strong class="text-right" style="color:var(--text-primary);">${escapeHtml(ord.servicioSolicitado || 'Por definir')}</strong>
            </div>
            ${
              ord.fallaReportada
                ? `<div class="flex justify-between gap-2"><span style="color:var(--text-muted);">Falla:</span><span class="text-right" style="color:var(--text-secondary);">${escapeHtml(ord.fallaReportada)}</span></div>`
                : ''
            }
            <div class="flex justify-between gap-2">
              <span style="color:var(--text-muted);">Desbloqueo:</span>
              <span class="font-mono font-bold" style="color:var(--text-primary);">${escapeHtml(unlockInfo)}</span>
            </div>
            <div class="flex justify-between gap-2">
              <span style="color:var(--text-muted);">Entrega est.:</span>
              <span style="color:var(--text-secondary);">${escapeHtml(ord.tiempoEntrega || 'Por confirmar')}</span>
            </div>
            <div class="flex justify-between gap-2">
              <span style="color:var(--text-muted);">Recibió:</span>
              <span style="color:var(--text-secondary);">${escapeHtml(ord.recibidoPor || 'Staff RedOne')}</span>
            </div>
            <div class="rounded-xl border p-2 text-[11px] font-bold" style="background:rgba(245,158,11,0.12);border-color:rgba(245,158,11,0.4);color:var(--text-primary);">
              ${escapeHtml(ord.accesoriosExclusionTexto || 'Sin accesorios extra declarados')}
            </div>
          </div>

          <div class="rounded-xl border p-2.5 space-y-1 text-xs" style="background:var(--bg-input);border-color:var(--border-subtle);">
            ${
              isAlly
                ? `
                <div class="flex justify-between">
                  <span style="color:var(--text-muted);">Estado de Cobro Tienda:</span>
                  <span class="font-bold ${isAllyPaid ? 'text-emerald-500' : 'text-amber-500'}">
                    ${isAllyPaid ? 'PAGADO POR TIENDA' : 'POR PAGAR A REDONE'}
                  </span>
                </div>
                <div class="flex justify-between">
                  <span style="color:var(--text-muted);">Saldo por Cobrar (Piezas + MO):</span>
                  <span class="font-mono font-black ${saldo > 0 ? 'text-amber-500' : 'text-emerald-500'}">
                    ${escapeHtml(formatMXN(saldo))}
                  </span>
                </div>
              `
                : `
                <div class="flex justify-between">
                  <span style="color:var(--text-muted);">Anticipo / Abonado:</span>
                  <span class="font-mono text-emerald-500 font-bold">${escapeHtml(formatMXN(ord.anticipo))}</span>
                </div>
                <div class="flex justify-between">
                  <span style="color:var(--text-muted);">Saldo Pendiente:</span>
                  <span class="font-mono font-black ${saldo > 0 ? 'text-amber-500' : 'text-emerald-500'}">
                    ${escapeHtml(formatMXN(saldo))}
                  </span>
                </div>
              `
            }
            ${
              showInternalCosts
                ? `
                <div class="border-t pt-1.5 mt-1.5 space-y-1 text-[11px]">
                  <div class="flex justify-between">
                    <span style="color:var(--text-muted);">Piezas / Insumos: <strong class="font-mono" style="color:var(--text-primary);">${escapeHtml(formatMXN(costoRef))}</strong></span>
                    <span style="color:var(--text-muted);">Mano Obra: <strong class="font-mono theme-text">${escapeHtml(formatMXN(manoObra))}</strong></span>
                  </div>
                  <div class="flex justify-between">
                    <span style="color:var(--text-muted);">${Array.isArray(ord.insumos) && ord.insumos.length > 0 ? `${ord.insumos.length} insumo(s) registrados` : 'Sin desglose de insumos'}</span>
                    <span class="${margenRestante >= 0 ? 'text-emerald-500' : 'text-red-500'} font-mono font-bold">
                      Margen libre: ${escapeHtml(formatMXN(margenRestante))}
                    </span>
                  </div>
                </div>
              `
                : ''
            }
          </div>

          ${
            showInternalCosts
              ? `
              <div class="flex flex-wrap gap-2">
                <button
                  type="button"
                  data-toggle-edit-costs="${escapeHtml(ord.id)}"
                  class="btn btn-secondary btn-sm flex-1"
                >
                  <i class="fa-solid fa-pen-to-square theme-text" aria-hidden="true"></i>
                  <span>${isEditing ? 'Cerrar Edición' : 'Editar Costos e Insumos'}</span>
                </button>
                ${
                  isAlly && !isAllyPaid && precioTotal > 0
                    ? `
                    <button
                      type="button"
                      data-mark-ally-paid="${escapeHtml(ord.id)}"
                      class="btn btn-success btn-sm"
                      title="Marcar esta orden como pagada por la tienda aliada"
                    >
                      <i class="fa-solid fa-circle-check" aria-hidden="true"></i>
                      <span>Marcar Pagado</span>
                    </button>
                  `
                    : ''
                }
              </div>
            `
              : ''
          }

          ${
            showInternalCosts && isEditing
              ? `
              <div class="ctrl-edit-panel space-y-3" data-edit-panel="${escapeHtml(ord.id)}">
                <div class="text-xs font-extrabold" style="color:var(--text-primary);">
                  <i class="fa-solid fa-screwdriver-wrench theme-text mr-1" aria-hidden="true"></i>
                  Desglose de Insumos, Inventario, Mano de Obra y Total (${escapeHtml(ord.folio)})
                </div>

                <div class="ctrl-inv-picker flex items-center justify-between gap-2">
                  <div class="min-w-0">
                    <span class="text-[11px] font-black block" style="color:var(--text-primary);">
                      <i class="fa-solid fa-boxes-stacked theme-text mr-1" aria-hidden="true"></i>
                      Inventario (${inventoryItems.length} artículos)
                    </span>
                    <span class="text-[10px]" style="color:var(--text-muted);">
                      OLED · INCELL · Costos Extra
                    </span>
                  </div>
                  <button
                    type="button"
                    data-open-inv-search="${escapeHtml(ord.id)}"
                    class="btn btn-primary btn-sm shrink-0"
                  >
                    <i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i>
                    <span>Buscar Pieza</span>
                  </button>
                </div>

                <div class="grid grid-cols-1 gap-2">
                  <div class="form-group">
                    <label class="form-label"><span>Servicio / Reparación</span></label>
                    <input type="text" id="edit-srv-${escapeHtml(ord.id)}" class="form-input text-xs" value="${escapeHtml(ord.servicioSolicitado || '')}" />
                  </div>
                  <div class="form-group">
                    <label class="form-label"><span>Falla / Notas técnicas</span></label>
                    <input type="text" id="edit-falla-${escapeHtml(ord.id)}" class="form-input text-xs" value="${escapeHtml(ord.fallaReportada || '')}" />
                  </div>
                </div>

                <div class="space-y-2">
                  <div class="flex items-center justify-between">
                    <span class="form-label" style="margin:0;">Insumos / Piezas / Costos Extra (MXN)</span>
                    <button
                      type="button"
                      data-add-supply-row="${escapeHtml(ord.id)}"
                      class="btn btn-secondary btn-sm"
                      style="padding:0.25rem 0.55rem;font-size:0.7rem;"
                    >
                      <i class="fa-solid fa-plus" aria-hidden="true"></i>
                      <span>Fila Manual</span>
                    </button>
                  </div>

                  <div id="supplies-list-${escapeHtml(ord.id)}" class="space-y-1.5">
                    ${existingSupplies
                      .map((sup) => {
                        const invId = sup.inventoryId || sup.productId || '';
                        const invTag = sup.inventoryTag || sup.apartado || '';
                        return `
                      <div
                        class="ctrl-supply-row"
                        data-supply-item
                        data-inventory-id="${escapeHtml(invId)}"
                        data-inventory-tag="${escapeHtml(invTag)}"
                      >
                        <div class="flex flex-col gap-1 min-w-0">
                          <input
                            type="text"
                            data-sup-name
                            class="form-input text-xs"
                            placeholder="Ej. Pantalla OLED, Centro carga..."
                            value="${escapeHtml(sup.concepto || '')}"
                          />
                          ${
                            invId
                              ? `<span class="ctrl-tag-pill self-start"><i class="fa-solid fa-box mr-1" aria-hidden="true"></i>Inventario${invTag ? ` · ${escapeHtml(invTag)}` : ''}</span>`
                              : ''
                          }
                        </div>
                        <input
                          type="number"
                          data-sup-cost
                          data-order-recalc="${escapeHtml(ord.id)}"
                          class="form-input form-input-mono text-xs"
                          min="0"
                          step="1"
                          placeholder="Costo $"
                          value="${sup.costo !== '' && sup.costo !== undefined ? Number(sup.costo) : ''}"
                        />
                        <button
                          type="button"
                          data-remove-supply-row="${escapeHtml(ord.id)}"
                          class="btn btn-danger btn-sm"
                          style="padding:0.4rem;"
                          title="Quitar insumo"
                        >
                          <i class="fa-solid fa-xmark" aria-hidden="true"></i>
                        </button>
                      </div>
                    `;
                      })
                      .join('')}
                  </div>
                </div>

                <div class="grid grid-cols-2 gap-2">
                  <div class="form-group">
                    <label class="form-label"><span>Mano de Obra (MXN)</span></label>
                    <input
                      type="number"
                      id="edit-labor-${escapeHtml(ord.id)}"
                      data-order-recalc="${escapeHtml(ord.id)}"
                      class="form-input form-input-mono text-xs"
                      min="0"
                      step="1"
                      value="${manoObra}"
                    />
                  </div>
                  <div class="form-group">
                    <label class="form-label"><span>Total a Cobrar (Auto: Piezas+MO)</span></label>
                    <input
                      type="number"
                      id="edit-total-${escapeHtml(ord.id)}"
                      data-order-total-input="${escapeHtml(ord.id)}"
                      data-manual-override="${rawTotal > 0 && rawTotal !== costoRef + manoObra ? 'true' : 'false'}"
                      class="form-input form-input-mono text-xs font-bold text-emerald-500"
                      min="0"
                      step="1"
                      value="${precioTotal}"
                    />
                  </div>
                </div>

                <div id="edit-preview-${escapeHtml(ord.id)}" class="rounded-lg border p-2 text-[11px] flex flex-wrap justify-between gap-2" style="background:var(--bg-card);border-color:var(--border-subtle);">
                  <span>Piezas: <strong class="font-mono" style="color:var(--text-primary);">${escapeHtml(formatMXN(costoRef))}</strong></span>
                  <span>Mano Obra: <strong class="font-mono theme-text">${escapeHtml(formatMXN(manoObra))}</strong></span>
                  <span>Total a Cobrar: <strong class="font-mono text-emerald-500">${escapeHtml(formatMXN(precioTotal))}</strong></span>
                </div>

                <div class="flex justify-end gap-2">
                  <button type="button" data-toggle-edit-costs="${escapeHtml(ord.id)}" class="btn btn-secondary btn-sm">
                    Cancelar
                  </button>
                  <button type="button" data-save-edit-costs="${escapeHtml(ord.id)}" class="btn btn-primary btn-sm">
                    <i class="fa-solid fa-floppy-disk" aria-hidden="true"></i>
                    <span>Guardar Costos e Insumos</span>
                  </button>
                </div>
              </div>
            `
              : ''
          }

          ${
            !isAllySession
              ? `
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                <div class="form-group">
                  <label class="form-label" for="status-sel-${escapeHtml(ord.id)}"><span>Actualizar Estado</span></label>
                  <select id="status-sel-${escapeHtml(ord.id)}" data-order-status="${escapeHtml(ord.id)}" class="form-select text-xs font-bold">
                    ${ORDER_STATUSES.map(
                      (st) =>
                        `<option value="${st}" ${ord.estado === st ? 'selected' : ''}>${escapeHtml(STATUS_LABELS[st] || st)}</option>`
                    ).join('')}
                  </select>
                </div>

                <div class="form-group">
                  <label class="form-label" for="abono-inp-${escapeHtml(ord.id)}">
                    <span>${saldo > 0 ? 'Abonar / Liquidar (MXN)' : 'Saldo Liquidado'}</span>
                  </label>
                  <div class="flex gap-1.5">
                    <input
                      type="number"
                      id="abono-inp-${escapeHtml(ord.id)}"
                      min="0"
                      max="${saldo}"
                      step="1"
                      placeholder="${saldo > 0 ? saldo : '0'}"
                      ${saldo <= 0 ? 'disabled' : ''}
                      class="form-input form-input-mono text-xs"
                    />
                    <button
                      type="button"
                      data-order-save="${escapeHtml(ord.id)}"
                      class="btn btn-primary btn-sm shrink-0"
                      title="Guardar cambios de estado o abono"
                    >
                      <i class="fa-solid fa-check" aria-hidden="true"></i>
                    </button>
                  </div>
                </div>
              </div>
            `
              : ''
          }

          <div class="grid grid-cols-3 gap-1.5 pt-1">
            <button
              type="button"
              data-order-ticket="${escapeHtml(ord.id)}"
              class="btn btn-secondary btn-sm"
              title="Imprimir ticket compacto para el cliente"
            >
              <i class="fa-solid fa-receipt" aria-hidden="true"></i>
              <span>Ticket Cliente</span>
            </button>
            <button
              type="button"
              data-order-qr-sticker="${escapeHtml(ord.id)}"
              class="btn btn-secondary btn-sm"
              title="Imprimir solo el QR para pegar atrás del equipo"
            >
              <i class="fa-solid fa-qrcode" aria-hidden="true"></i>
              <span>Imprimir QR</span>
            </button>
            <a
              href="${escapeHtml(waUrl)}"
              target="_blank"
              rel="noopener noreferrer"
              class="btn btn-success btn-sm"
            >
              <i class="fa-brands fa-whatsapp" aria-hidden="true"></i>
              <span>WhatsApp</span>
            </a>
          </div>

          ${
            !isAllySession
              ? `
              <div class="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  data-order-edit="${escapeHtml(ord.id)}"
                  class="btn btn-secondary btn-sm"
                  title="Editar datos de la orden en Recepción"
                >
                  <i class="fa-solid fa-pen" aria-hidden="true"></i>
                  <span>Editar</span>
                </button>
                <button
                  type="button"
                  data-order-delete="${escapeHtml(ord.id)}"
                  class="btn btn-danger btn-sm"
                  title="Eliminar orden guardada"
                >
                  <i class="fa-solid fa-trash-can" aria-hidden="true"></i>
                  <span>Eliminar</span>
                </button>
              </div>
            `
              : ''
          }
        </div>
      </article>
    `;
  };

  const renderOrderCards = () => {
    const listEl = container.querySelector('#control-orders-list');
    const countEl = container.querySelector('#control-orders-count');
    if (!listEl) return;

    const filtered = filterOrders();
    if (countEl) {
      countEl.textContent = `${filtered.length} ${filtered.length === 1 ? 'orden' : 'órdenes'}`;
    }

    if (filtered.length === 0) {
      listEl.innerHTML = `
        <div class="card text-center py-10 space-y-3">
          <i class="fa-solid fa-folder-open text-2xl" style="color:var(--text-muted);" aria-hidden="true"></i>
          <p class="text-sm font-extrabold" style="margin:0;color:var(--text-primary);">Sin órdenes en esta vista</p>
          <p class="text-xs" style="margin:0;color:var(--text-muted);">
            Cambia el filtro superior o registra un equipo nuevo en Recepción.
          </p>
          <div>
            <a href="#recepcion" class="btn btn-primary btn-sm">
              <i class="fa-solid fa-plus" aria-hidden="true"></i>
              <span>Nueva Orden</span>
            </a>
          </div>
        </div>
      `;
      return;
    }

    if (groupByMode === 'GENERAL') {
      listEl.innerHTML = `
        <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          ${filtered.map((ord) => renderSingleOrderCard(ord)).join('')}
        </div>
      `;
    } else {
      const groupsMap = new Map();
      filtered.forEach((ord) => {
        const { key, label, icon } = getOrderGroupKeyAndLabel(ord, groupByMode);
        if (!groupsMap.has(key)) {
          groupsMap.set(key, { key, label, icon, orders: [] });
        }
        groupsMap.get(key).orders.push(ord);
      });

      listEl.innerHTML = Array.from(groupsMap.values())
        .map((grp) => {
          const isCollapsed = collapsedGroups.has(grp.key);
          const pendingCount = grp.orders.filter((o) => isPendingAllyReceive(o)).length;
          const deliveredCount = grp.orders.filter(
            (o) => String(o.estado || '').trim().toUpperCase() === 'ENTREGADO'
          ).length;
          const groupTotal = grp.orders.reduce((acc, o) => {
            const t = Number(o.precioTotal) || (Number(o.costoRefaccion) || 0) + (Number(o.manoObra) || 0);
            return acc + t;
          }, 0);
          const groupPending = grp.orders.reduce((acc, o) => {
            if (isOrderFromAllyStore(o) && o.pagadoTienda) return acc;
            const t = Number(o.precioTotal) || (Number(o.costoRefaccion) || 0) + (Number(o.manoObra) || 0);
            const s = o.saldoPendiente !== undefined ? Number(o.saldoPendiente) : t;
            return acc + Math.max(0, s);
          }, 0);

          return `
            <section class="ctrl-group-box ${isCollapsed ? 'is-collapsed' : ''}" data-group-box="${escapeHtml(grp.key)}">
              <button
                type="button"
                class="ctrl-group-header"
                data-toggle-group="${escapeHtml(grp.key)}"
                aria-expanded="${isCollapsed ? 'false' : 'true'}"
              >
                <div class="flex items-center gap-2.5 min-w-0">
                  <span class="w-8 h-8 rounded-lg flex items-center justify-center shrink-0" style="background:var(--theme-accent-soft);color:var(--theme-accent);">
                    <i class="fa-solid ${escapeHtml(grp.icon)}" aria-hidden="true"></i>
                  </span>
                  <div class="min-w-0">
                    <div class="flex flex-wrap items-center gap-1.5">
                      <span class="text-sm font-black truncate" style="color:var(--text-primary);">
                        ${escapeHtml(grp.label)}
                      </span>
                      <span class="badge badge-folio font-mono">${grp.orders.length} ${grp.orders.length === 1 ? 'equipo' : 'equipos'}</span>
                      ${
                        pendingCount > 0
                          ? `<span class="ctrl-pay-pill unpaid">Por recibir: ${pendingCount}</span>`
                          : ''
                      }
                      ${
                        deliveredCount > 0
                          ? `<span class="ctrl-pay-pill paid">Entregadas: ${deliveredCount}</span>`
                          : ''
                      }
                    </div>
                    <div class="text-[11px] mt-0.5" style="color:var(--text-muted);">
                      Total grupo: <strong class="font-mono" style="color:var(--text-primary);">${escapeHtml(formatMXN(groupTotal))}</strong> ·
                      Por cobrar: <strong class="font-mono text-amber-500">${escapeHtml(formatMXN(groupPending))}</strong>
                    </div>
                  </div>
                </div>

                <div class="flex items-center gap-2 text-xs" style="color:var(--text-muted);">
                  <span>${isCollapsed ? 'Desplegar' : 'Contraer'}</span>
                  <i class="fa-solid fa-chevron-down ctrl-group-chevron" aria-hidden="true"></i>
                </div>
              </button>

              <div class="ctrl-group-body">
                <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                  ${grp.orders.map((ord) => renderSingleOrderCard(ord)).join('')}
                </div>
              </div>
            </section>
          `;
        })
        .join('');
    }

    bindOrderListEvents(listEl);
  };

  const bindOrderListEvents = (listEl) => {
    listEl.querySelectorAll('[data-receive-ally-order]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-receive-ally-order');
        if (!id) return;
        try {
          const existing = allOrders.find((o) => o.id === id);
          let updated = await updateOrderStatusAndPayment(
            id,
            {
              nuevoEstado: 'RECIBIDO',
              nota: 'Recibido en taller desde Control de Órdenes'
            },
            session
          );
          updated = await storageAdapter.saveItem(
            STORES.ORDERS,
            {
              ...(existing || {}),
              ...updated,
              estado: 'RECIBIDO',
              etapaAliado: 'RECIBIDO_TALLER',
              recibidoEnTallerAt: new Date().toISOString(),
              recibidoEnTallerPor: session?.name || 'Staff RedOne'
            },
            { triggerSync: false }
          );
          const syncRes = await cloudSyncService.saveAndSyncItem(STORES.ORDERS, updated);
          updated = syncRes.record || updated;
          allOrders = allOrders.map((o) => (o.id === id ? updated : o));
          window.RedOne?.toast?.(
            `Orden ${updated.folio} marcada como RECIBIDA en taller${syncRes.synced ? ' · Sincronizada' : ''}.`,
            'success'
          );
          renderOrderCards();
        } catch (err) {
          window.RedOne?.toast?.(`No se pudo marcar como recibida: ${err.message}`, 'error');
        }
      });
    });

    listEl.querySelectorAll('[data-toggle-group]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.getAttribute('data-toggle-group');
        if (!key) return;
        if (collapsedGroups.has(key)) collapsedGroups.delete(key);
        else collapsedGroups.add(key);
        renderOrderCards();
      });
    });

    listEl.querySelectorAll('[data-toggle-card]').forEach((header) => {
      header.addEventListener('click', () => {
        const id = header.getAttribute('data-toggle-card');
        if (!id) return;
        if (collapsedCards.has(id)) collapsedCards.delete(id);
        else collapsedCards.add(id);
        renderOrderCards();
      });
    });

    listEl.querySelectorAll('[data-toggle-order-details]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-toggle-order-details');
        if (!id) return;
        if (expandedDetailsIds.has(id)) expandedDetailsIds.delete(id);
        else expandedDetailsIds.add(id);
        renderOrderCards();
      });
    });

    listEl.querySelectorAll('[data-open-order-photo]').forEach((el) => {
      el.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const id = el.getAttribute('data-open-order-photo');
        if (id) openPhotoLightbox(id);
      });
    });

    listEl.querySelectorAll('[data-toggle-edit-costs]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-toggle-edit-costs');
        if (!id) return;
        if (editingOrderIds.has(id)) {
          editingOrderIds.delete(id);
        } else {
          await loadInventoryItems();
          editingOrderIds.add(id);
        }
        renderOrderCards();
      });
    });

    listEl.querySelectorAll('[data-mark-ally-paid]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-mark-ally-paid');
        if (!id) return;
        try {
          const { updatedOrders, totalCobrado } = await markAllyOrdersAsPaid([id], 'EFECTIVO', session);
          let finalOrder = updatedOrders[0];
          if (finalOrder) {
            const syncRes = await cloudSyncService.saveAndSyncItem(STORES.ORDERS, finalOrder);
            finalOrder = syncRes.record || finalOrder;
            allOrders = allOrders.map((o) => (o.id === id ? finalOrder : o));
          }
          window.RedOne?.toast?.(
            `Pago registrado en Caja (${formatMXN(totalCobrado)}) · Etiqueta actualizada a PAGADO.`,
            'success'
          );
          renderOrderCards();
        } catch (err) {
          window.RedOne?.toast?.(`No se pudo registrar el pago: ${err.message}`, 'error');
        }
      });
    });

    listEl.querySelectorAll('[data-open-inv-search]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-open-inv-search');
        if (id) openInventorySearchModal(id);
      });
    });

    listEl.querySelectorAll('[data-add-supply-row]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-add-supply-row');
        if (id) appendSupplyRowToOrder(id, {});
      });
    });

    listEl.querySelectorAll('[data-remove-supply-row]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-remove-supply-row');
        btn.closest('[data-supply-item]')?.remove();
        if (id) recalculateEditPreview(id, true);
      });
    });

    listEl.querySelectorAll('[data-order-recalc]').forEach((inp) => {
      inp.addEventListener('input', () => {
        const id = inp.getAttribute('data-order-recalc');
        if (id) recalculateEditPreview(id, true);
      });
    });

    listEl.querySelectorAll('[data-order-total-input]').forEach((inp) => {
      inp.addEventListener('input', () => {
        const id = inp.getAttribute('data-order-total-input');
        inp.setAttribute('data-manual-override', inp.value !== '' ? 'true' : 'false');
        if (id) recalculateEditPreview(id, false);
      });
    });

    listEl.querySelectorAll('[data-save-edit-costs]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-save-edit-costs');
        if (!id) return;

        const prevOrder = allOrders.find((o) => o.id === id);
        const prevCounts = new Map();
        (Array.isArray(prevOrder?.insumos) ? prevOrder.insumos : []).forEach((s) => {
          const invId = String(s?.inventoryId || s?.productId || '').trim();
          if (invId) {
            prevCounts.set(invId, (prevCounts.get(invId) || 0) + 1);
          }
        });

        const suppliesWrap = listEl.querySelector(`#supplies-list-${id}`);
        const supplies = [];
        const nextCounts = new Map();

        suppliesWrap?.querySelectorAll('[data-supply-item]').forEach((row, idx) => {
          const concepto = String(row.querySelector('[data-sup-name]')?.value || '').trim();
          const costo = Math.max(0, Number(row.querySelector('[data-sup-cost]')?.value) || 0);
          const inventoryId = String(row.getAttribute('data-inventory-id') || '').trim();
          const inventoryTag = String(row.getAttribute('data-inventory-tag') || '').trim();

          if (concepto || costo > 0 || inventoryId) {
            supplies.push({
              id: `ins_${Date.now()}_${idx}`,
              concepto: concepto || `Insumo ${idx + 1}`,
              costo,
              inventoryId: inventoryId || undefined,
              inventoryTag: inventoryTag || undefined
            });
            if (inventoryId) {
              nextCounts.set(inventoryId, (nextCounts.get(inventoryId) || 0) + 1);
            }
          }
        });

        const allInvIds = new Set([...prevCounts.keys(), ...nextCounts.keys()]);
        const changedInvIds = new Set();
        for (const invId of allInvIds) {
          const beforeQty = prevCounts.get(invId) || 0;
          const afterQty = nextCounts.get(invId) || 0;
          const diff = afterQty - beforeQty;
          if (diff !== 0) {
            const changed = await adjustInventoryStock(invId, -diff);
            if (changed) changedInvIds.add(invId);
          }
        }
        for (const invId of changedInvIds) {
          const updatedInv = await storageAdapter.getById(invStoreName, invId);
          if (updatedInv) {
            await cloudSyncService.saveAndSyncItem(invStoreName, updatedInv, { forceSync: true });
          }
        }
        await loadInventoryItems();

        const manoObra = Math.max(0, Number(listEl.querySelector(`#edit-labor-${id}`)?.value) || 0);
        const rawTotalVal = listEl.querySelector(`#edit-total-${id}`)?.value;
        const precioTotal =
          rawTotalVal !== undefined && rawTotalVal !== '' && Number(rawTotalVal) > 0
            ? Math.max(0, Number(rawTotalVal) || 0)
            : undefined;
        const servicioSolicitado = String(listEl.querySelector(`#edit-srv-${id}`)?.value || '').trim();
        const fallaReportada = String(listEl.querySelector(`#edit-falla-${id}`)?.value || '').trim();

        try {
          let updated = await updateOrderDetailsAndCosts(
            id,
            {
              insumos: supplies,
              manoObra,
              precioTotal,
              servicioSolicitado,
              fallaReportada
            },
            session
          );

          const syncOrderRes = await cloudSyncService.saveAndSyncItem(STORES.ORDERS, updated);
          updated = syncOrderRes.record || updated;

          allOrders = allOrders.map((o) => (o.id === id ? updated : o));
          editingOrderIds.delete(id);
          window.RedOne?.toast?.(
            `Guardado ${updated.folio} · Total: ${formatMXN(updated.precioTotal)}${syncOrderRes.synced ? ' · Sincronizada' : ''}`,
            'success'
          );
          renderOrderCards();
        } catch (err) {
          window.RedOne?.toast?.(`No se pudieron guardar los costos: ${err.message}`, 'error');
        }
      });
    });

    listEl.querySelectorAll('[data-order-ticket]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-order-ticket');
        const targetOrder = allOrders.find((o) => o.id === id);
        if (targetOrder) openThermalTicketModal('ORDER', targetOrder);
      });
    });

    listEl.querySelectorAll('[data-order-qr-sticker]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-order-qr-sticker');
        const targetOrder = allOrders.find((o) => o.id === id);
        if (targetOrder) openThermalTicketModal('QR_STICKER', targetOrder);
      });
    });

    listEl.querySelectorAll('[data-order-edit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-order-edit');
        if (!id) return;
        sessionStorage.setItem('redone_edit_order_id_v1', id);
        window.location.hash = `#recepcion?edit=${encodeURIComponent(id)}`;
      });
    });

    listEl.querySelectorAll('[data-order-delete]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-order-delete');
        const target = allOrders.find((o) => o.id === id);
        if (!id || !target) return;

        const ok = window.confirm(
          `¿Eliminar la orden ${target.folio} (${target.equipoCompleto || target.clienteNombre})? Si tenía piezas de inventario, regresarán al stock.`
        );
        if (!ok) return;

        try {
          await releaseOrderInventoryStock(target);

          const returnCounts = new Map();
          (Array.isArray(target.insumos) ? target.insumos : []).forEach((s) => {
            const invId = String(s?.inventoryId || s?.productId || '').trim();
            if (invId) {
              returnCounts.set(invId, (returnCounts.get(invId) || 0) + 1);
            }
          });
          for (const [invId, qty] of returnCounts.entries()) {
            const changed = await adjustInventoryStock(invId, qty);
            if (changed) {
              const updatedInv = await storageAdapter.getById(invStoreName, invId);
              if (updatedInv) {
                await cloudSyncService.saveAndSyncItem(invStoreName, updatedInv, { forceSync: true });
              }
            }
          }

          await cloudSyncService.deleteAndSyncItem(STORES.ORDERS, id);
          await loadInventoryItems();
          allOrders = allOrders.filter((o) => o.id !== id);
          editingOrderIds.delete(id);
          expandedDetailsIds.delete(id);
          collapsedCards.delete(id);
          window.RedOne?.toast?.(`Orden ${target.folio} eliminada y sincronizada`, 'success');
          renderOrderCards();
        } catch (err) {
          window.RedOne?.toast?.(`No se pudo eliminar la orden: ${err.message}`, 'error');
        }
      });
    });

    listEl.querySelectorAll('[data-order-save]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-order-save');
        const statusSelect = listEl.querySelector(`[data-order-status="${id}"]`);
        const abonoInput = listEl.querySelector(`#abono-inp-${id}`);

        const nuevoEstado = statusSelect?.value;
        const abonoExtra = Math.max(0, Number(abonoInput?.value) || 0);

        try {
          const existing = allOrders.find((o) => o.id === id);
          let updated = await updateOrderStatusAndPayment(
            id,
            {
              nuevoEstado,
              abonoExtra,
              metodoPago: 'EFECTIVO'
            },
            session
          );

          if (String(nuevoEstado || '').toUpperCase() === 'ENTREGADO') {
            updated = await storageAdapter.saveItem(
              STORES.ORDERS,
              {
                ...(existing || {}),
                ...updated,
                etapaAliado: 'ENTREGADO_TIENDA',
                fechaEntrega: updated.fechaEntrega || new Date().toISOString()
              },
              { triggerSync: false }
            );
          }

          const syncRes = await cloudSyncService.saveAndSyncItem(STORES.ORDERS, updated);
          updated = syncRes.record || updated;

          allOrders = allOrders.map((o) => (o.id === id ? updated : o));
          window.RedOne?.toast?.(
            `Orden ${updated.folio} actualizada (${STATUS_LABELS[updated.estado] || updated.estado})${syncRes.synced ? ' · Sincronizada' : ''}`,
            'success'
          );
          renderOrderCards();
        } catch (err) {
          window.RedOne?.toast?.(`No se pudo actualizar: ${err.message}`, 'error');
        }
      });
    });
  };

  container.innerHTML = `
    <div class="space-y-4">
      <div class="view-header">
        <div>
          <h2 class="view-title">
            <i class="fa-solid fa-screwdriver-wrench theme-text" aria-hidden="true"></i>
            <span>Control de Órdenes de Taller</span>
          </h2>
          <p class="view-subtitle">
            Listas y tarjetas contraídas por defecto · Filtros plegables · Control B2B
          </p>
        </div>

        <div class="flex items-center gap-2">
          <span id="control-orders-count" class="badge badge-folio font-mono">0 órdenes</span>
          <button type="button" id="btn-control-scan-qr" class="btn btn-secondary btn-sm">
            <i class="fa-solid fa-qrcode theme-text" aria-hidden="true"></i>
            <span>Escanear QR</span>
          </button>
          <a href="#recepcion" class="btn btn-primary btn-sm">
            <i class="fa-solid fa-plus" aria-hidden="true"></i>
            <span>Nueva Recepción</span>
          </a>
        </div>
      </div>

      <div class="card space-y-3">
        <div class="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
          <div class="form-group md:col-span-2">
            <label for="control-search-input" class="form-label">
              <span>Buscar por Folio, Cliente, Sucursal, Empleado, Equipo o Servicio</span>
            </label>
            <input
              type="search"
              id="control-search-input"
              value="${escapeHtml(searchQuery)}"
              placeholder="Ej. ORD-0001, Samsung A54, Tienda Aliada..."
              class="form-input"
            />
          </div>

          <div class="form-group">
            <label for="control-groupby-select" class="form-label">
              <span>Agrupar lista por</span>
            </label>
            <select id="control-groupby-select" class="form-select font-bold">
              <option value="TIENDA" ${groupByMode === 'TIENDA' ? 'selected' : ''}>Tienda / Sucursal Aliada</option>
              <option value="EMPLEADO" ${groupByMode === 'EMPLEADO' ? 'selected' : ''}>Empleado que recibió</option>
              <option value="GENERAL" ${groupByMode === 'GENERAL' ? 'selected' : ''}>Vista General (sin agrupar)</option>
            </select>
          </div>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div class="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              id="ctrl-btn-toggle-filters"
              class="btn btn-secondary btn-sm"
              aria-expanded="${filtersCollapsed ? 'false' : 'true'}"
            >
              <i class="fa-solid fa-sliders theme-text" aria-hidden="true"></i>
              <span id="ctrl-toggle-filters-label">${filtersCollapsed ? 'Mostrar Filtros' : 'Ocultar Filtros'}</span>
              <span class="badge badge-folio text-[10px]">${escapeHtml(activeFilter)}</span>
            </button>
          </div>

          <div class="flex items-center gap-1.5">
            <button type="button" id="ctrl-btn-expand-groups" class="btn btn-secondary btn-sm">Desplegar Todo</button>
            <button type="button" id="ctrl-btn-collapse-groups" class="btn btn-secondary btn-sm">Contraer Todo</button>
          </div>
        </div>

        <div
          id="ctrl-filters-panel"
          class="ctrl-filters-collapsible pt-1 ${filtersCollapsed ? 'is-filters-collapsed' : ''}"
        >
          <div class="chip-group" role="tablist" aria-label="Filtrar órdenes por estado">
            <button type="button" data-filter-tab="ACTIVAS" class="chip-btn ${activeFilter === 'ACTIVAS' ? 'is-selected' : ''}">Activas en Taller</button>
            <button type="button" data-filter-tab="POR_RECIBIR_TIENDAS" class="chip-btn ${activeFilter === 'POR_RECIBIR_TIENDAS' ? 'is-selected' : ''}">Por Recibir (Tiendas)</button>
            <button type="button" data-filter-tab="LISTAS" class="chip-btn ${activeFilter === 'LISTAS' ? 'is-selected' : ''}">Listas para Entrega</button>
            <button type="button" data-filter-tab="ENTREGADAS" class="chip-btn ${activeFilter === 'ENTREGADAS' ? 'is-selected' : ''}">Entregadas</button>
            <button type="button" data-filter-tab="ENTREGADAS_TIENDAS" class="chip-btn ${activeFilter === 'ENTREGADAS_TIENDAS' ? 'is-selected' : ''}">Entregadas (Tiendas)</button>
            <button type="button" data-filter-tab="TODAS" class="chip-btn ${activeFilter === 'TODAS' ? 'is-selected' : ''}">Todas</button>
            <button type="button" data-filter-tab="CANCELADAS" class="chip-btn ${activeFilter === 'CANCELADAS' ? 'is-selected' : ''}">Canceladas</button>
          </div>
        </div>
      </div>

      <div id="control-orders-list" class="space-y-3"></div>

      <div id="ctrl-inv-search-modal" class="ctrl-photo-modal hidden" role="dialog" aria-modal="true" aria-labelledby="ctrl-inv-modal-title">
        <div class="ctrl-inv-modal-card">
          <div class="flex items-start justify-between gap-2">
            <div class="min-w-0">
              <h3 id="ctrl-inv-modal-title" class="text-sm font-black truncate" style="margin:0;color:var(--text-primary);">
                <i class="fa-solid fa-magnifying-glass theme-text mr-1" aria-hidden="true"></i>
                Buscar pieza en Inventario
              </h3>
              <p id="ctrl-inv-modal-sub" class="text-xs truncate" style="margin:0.1rem 0 0;color:var(--text-muted);"></p>
            </div>
            <button type="button" id="ctrl-inv-modal-close" class="btn btn-secondary btn-sm shrink-0">
              <i class="fa-solid fa-xmark" aria-hidden="true"></i>
              <span>Cerrar</span>
            </button>
          </div>

          <input
            type="search"
            id="ctrl-inv-modal-input"
            class="form-input text-xs font-bold"
            placeholder="Escribe código (#101), modelo o nombre de pieza..."
            autocomplete="off"
          />

          <div id="ctrl-inv-modal-results" class="ctrl-inv-results"></div>
        </div>
      </div>

      <div id="ctrl-photo-lightbox" class="ctrl-photo-modal hidden" role="dialog" aria-modal="true" aria-labelledby="ctrl-photo-lightbox-title">
        <div class="ctrl-photo-modal-card">
          <div class="flex items-start justify-between gap-2">
            <div class="min-w-0">
              <h3 id="ctrl-photo-lightbox-title" class="text-sm font-black truncate" style="margin:0;color:var(--text-primary);">Fotografía del equipo</h3>
              <p id="ctrl-photo-lightbox-sub" class="text-xs truncate" style="margin:0.1rem 0 0;color:var(--text-muted);"></p>
            </div>
            <button type="button" id="ctrl-photo-lightbox-close" class="btn btn-secondary btn-sm shrink-0" aria-label="Cerrar fotografía">
              <i class="fa-solid fa-xmark" aria-hidden="true"></i>
              <span>Cerrar</span>
            </button>
          </div>
          <img id="ctrl-photo-lightbox-img" alt="Fotografía ampliada del equipo" class="ctrl-photo-modal-img" />
        </div>
      </div>
    </div>
  `;

  const lightboxEl = container.querySelector('#ctrl-photo-lightbox');
  container.querySelector('#ctrl-photo-lightbox-close')?.addEventListener('click', closePhotoLightbox);
  lightboxEl?.addEventListener('click', (e) => {
    if (e.target === lightboxEl) closePhotoLightbox();
  });

  const invModalEl = container.querySelector('#ctrl-inv-search-modal');
  container.querySelector('#ctrl-inv-modal-close')?.addEventListener('click', closeInventorySearchModal);
  invModalEl?.addEventListener('click', (e) => {
    if (e.target === invModalEl) closeInventorySearchModal();
  });

  container.querySelector('#ctrl-inv-modal-input')?.addEventListener('input', (e) => {
    inventoryModalQuery = e.target.value || '';
    renderInventorySearchResults();
  });

  if (typeof document !== 'undefined') {
    if (activeEscapeHandler) {
      document.removeEventListener('keydown', activeEscapeHandler);
    }
    activeEscapeHandler = (e) => {
      if (e.key === 'Escape') {
        const curInvModal = container.querySelector('#ctrl-inv-search-modal');
        const curLightbox = container.querySelector('#ctrl-photo-lightbox');
        if (curInvModal && !curInvModal.classList.contains('hidden')) {
          closeInventorySearchModal();
        } else if (curLightbox && !curLightbox.classList.contains('hidden')) {
          closePhotoLightbox();
        }
      }
    };
    document.addEventListener('keydown', activeEscapeHandler);
  }

  container.querySelector('#btn-control-scan-qr')?.addEventListener('click', () => {
    openQrScannerModal({
      onDecoded: (parsed, raw) => {
        const targetFolio = String(parsed?.folio || raw || '').trim();
        if (!targetFolio) {
          window.RedOne?.toast?.('No se detectó un folio válido en el QR.', 'warning');
          return;
        }
        applyQrLookupFolio(targetFolio);
        renderOrderCards();
        const found = allOrders.find(
          (o) =>
            String(o.folio || '').trim().toUpperCase() === targetFolio.toUpperCase() ||
            String(o.id || '').trim().toUpperCase() === targetFolio.toUpperCase()
        );
        if (found) {
          window.RedOne?.toast?.(
            `Orden ${found.folio} localizada (${found.equipoCompleto || found.clienteNombre || ''})`,
            'success'
          );
        } else {
          window.RedOne?.toast?.(`Filtrando por folio: ${targetFolio}`, 'info');
        }
      }
    });
  });

  container.querySelector('#ctrl-btn-toggle-filters')?.addEventListener('click', () => {
    filtersCollapsed = !filtersCollapsed;
    const panel = container.querySelector('#ctrl-filters-panel');
    const btn = container.querySelector('#ctrl-btn-toggle-filters');
    const lbl = container.querySelector('#ctrl-toggle-filters-label');
    if (panel) panel.classList.toggle('is-filters-collapsed', filtersCollapsed);
    if (btn) btn.setAttribute('aria-expanded', String(!filtersCollapsed));
    if (lbl) lbl.textContent = filtersCollapsed ? 'Mostrar Filtros' : 'Ocultar Filtros';
  });

  container.querySelector('#control-search-input')?.addEventListener('input', (e) => {
    searchQuery = e.target.value || '';
    renderOrderCards();
  });

  container.querySelector('#control-groupby-select')?.addEventListener('change', (e) => {
    groupByMode = e.target.value || 'TIENDA';
    collapseAllCurrentItems(allOrders);
    renderOrderCards();
  });

  container.querySelector('#ctrl-btn-expand-groups')?.addEventListener('click', () => {
    collapsedGroups.clear();
    collapsedCards.clear();
    renderOrderCards();
  });

  container.querySelector('#ctrl-btn-collapse-groups')?.addEventListener('click', () => {
    const filtered = filterOrders();
    collapseAllCurrentItems(filtered);
    renderOrderCards();
  });

  container.querySelectorAll('[data-filter-tab]').forEach((tabBtn) => {
    tabBtn.addEventListener('click', () => {
      activeFilter = tabBtn.getAttribute('data-filter-tab') || 'ACTIVAS';
      container.querySelectorAll('[data-filter-tab]').forEach((b) => {
        b.classList.toggle('is-selected', b === tabBtn);
      });
      collapseAllCurrentItems(filterOrders());
      renderOrderCards();
    });
  });

  renderOrderCards();
}

registerRoute('control', renderControlView);

export default {
  renderControlView
};
