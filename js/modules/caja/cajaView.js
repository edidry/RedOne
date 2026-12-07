/**
 * ============================================================================
 * REDONE V5.0 — CORTE DE CAJA, COBRO POR LOTE B2B Y COMPARATIVA POR RUBROS
 * Archivo: js/modules/caja/cajaView.js
 * ============================================================================
 * - Ruta SPA: #caja
 * - Moneda estricta: Pesos Mexicanos ($0.00 MXN). Marca: RedOne (sin R1).
 * - Compatible con todas las Bases Visuales (Blanco Puro, Negro Carbono,
 *   Gris Pizarra y Crema) y con cualquier Color de Tema (--theme-accent).
 * - Respeta Modo Mostrador y permisos de rol (ADMIN / TECNICO / MOSTRADOR),
 *   ocultando costos internos, egresos/pérdidas internas y utilidad neta cuando
 *   corresponde.
 * - Sincroniza con la nube (cloudSyncService) los movimientos manuales de caja,
 *   las liquidaciones por lote B2B y las órdenes cobradas en lote, manteniendo
 *   el inventario completo/masivo únicamente manual desde Configuración.
 * - Incluye:
 *   1) Corte diario o por rango de fechas + registro de entrada/salida + arqueo.
 *   2) Cobro por lote / periodo flexible para Tiendas Aliadas / B2B
 *      (sincronizado con etiquetas POR PAGAR / PAGADO en Portal Aliados,
 *      Control de Órdenes y Reportes).
 *   3) Comparativa por rubros (Recepción / Taller, Ventas Directas / POS,
 *      Otras Tiendas / B2B y Otros) indicando mayor ingreso y mayor egreso.
 */

import { registerRoute } from '../../core/router.js';
import { storageAdapter, STORES } from '../../services/storageAdapter.js';
import { canViewInternalCosts, isCounterModeActive } from '../../core/permissions.js';
import { formatMXN, roundMXN, sumMXN, fromCents, toCents } from '../../utils/money.js';
import { cloudSyncService } from '../../services/cloudSyncService.js';

const CAJA_STYLE_ID = 'redone-caja-styles-v3';

const RUBROS = [
  { id: 'TALLER', label: 'Recepción / Taller', icon: 'fa-screwdriver-wrench' },
  { id: 'POS', label: 'Ventas Directas / POS', icon: 'fa-cart-shopping' },
  { id: 'B2B_OTROS', label: 'Otras Tiendas / B2B y Otros', icon: 'fa-store' }
];

const CAJA_CSS = `
.caja-wrap { display: flex; flex-direction: column; gap: 1.1rem; }
.caja-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.75rem; }
.caja-title { margin: 0; font-size: 1.2rem; font-weight: 900; color: var(--text-primary); }
.caja-sub { margin: 0.2rem 0 0 0; font-size: 0.78rem; color: var(--text-muted); }
.caja-kpis { display: grid; grid-template-columns: repeat(1, minmax(0, 1fr)); gap: 0.85rem; }
@media (min-width: 640px) { .caja-kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (min-width: 1180px) { .caja-kpis { grid-template-columns: repeat(4, minmax(0, 1fr)); } }
.caja-kpi { background: var(--bg-card); border: 1px solid var(--border-subtle); border-radius: 1rem; padding: 0.95rem 1.05rem; display: flex; flex-direction: column; gap: 0.35rem; box-shadow: var(--shadow-card); }
.caja-kpi-top { display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; font-size: 0.74rem; font-weight: 800; color: var(--text-muted); }
.caja-kpi-val { font-size: 1.3rem; font-weight: 900; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; color: var(--text-primary); }
.caja-kpi-val.ok { color: #059669; }
.caja-kpi-val.sky { color: #0284C7; }
.caja-kpi-val.warn { color: #D97706; }
.caja-kpi-val.bad { color: #DC2626; }
html[data-surface="dark"] .caja-kpi-val.ok,
html[data-surface="slate"] .caja-kpi-val.ok { color: #34D399; }
html[data-surface="dark"] .caja-kpi-val.sky,
html[data-surface="slate"] .caja-kpi-val.sky { color: #38BDF8; }
html[data-surface="dark"] .caja-kpi-val.warn,
html[data-surface="slate"] .caja-kpi-val.warn { color: #FBBF24; }
html[data-surface="dark"] .caja-kpi-val.bad,
html[data-surface="slate"] .caja-kpi-val.bad { color: #F87171; }
.caja-kpi-foot { font-size: 0.72rem; color: var(--text-muted); }
.caja-grid-2 { display: grid; grid-template-columns: 1fr; gap: 1rem; }
@media (min-width: 1024px) { .caja-grid-2 { grid-template-columns: 1fr 1fr; } }
.caja-stack { display: flex; flex-direction: column; gap: 0.8rem; }
.caja-form-grid { display: grid; grid-template-columns: 1fr; gap: 0.7rem; }
@media (min-width: 640px) {
  .caja-form-grid.cols-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .caja-form-grid.cols-3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .caja-form-grid.cols-4 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (min-width: 1024px) {
  .caja-form-grid.cols-4 { grid-template-columns: repeat(4, minmax(0, 1fr)); }
}
.caja-rubros-grid { display: grid; grid-template-columns: 1fr; gap: 0.85rem; }
@media (min-width: 900px) { .caja-rubros-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
.caja-rubro-card { background: var(--bg-input); border: 1px solid var(--border-subtle); border-radius: 0.9rem; padding: 0.85rem 0.95rem; display: flex; flex-direction: column; gap: 0.45rem; }
.caja-rubro-card.is-top-income { border-color: rgba(16, 185, 129, 0.55); }
.caja-rubro-card.is-top-expense { border-color: rgba(239, 68, 68, 0.55); }
.caja-rubro-head { display: flex; align-items: center; justify-content: space-between; gap: 0.4rem; flex-wrap: wrap; }
.caja-rubro-title { font-size: 0.85rem; font-weight: 800; color: var(--text-primary); display: inline-flex; align-items: center; gap: 0.4rem; }
.caja-line { display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; font-size: 0.78rem; color: var(--text-secondary); }
.caja-line strong.mono { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
.caja-highlights { display: grid; grid-template-columns: 1fr; gap: 0.7rem; }
@media (min-width: 768px) { .caja-highlights { grid-template-columns: 1fr 1fr; } }
.caja-hl-box { padding: 0.75rem 0.9rem; border-radius: 0.85rem; background: var(--bg-input); border: 1px solid var(--border-subtle); font-size: 0.78rem; }
.caja-hl-box.inc { border-color: rgba(16, 185, 129, 0.45); }
.caja-hl-box.exp { border-color: rgba(239, 68, 68, 0.45); }
.caja-hl-title-inc { font-weight: 800; color: #059669; }
.caja-hl-title-exp { font-weight: 800; color: #DC2626; }
.caja-hl-title-warn { font-weight: 800; color: #D97706; }
html[data-surface="dark"] .caja-hl-title-inc,
html[data-surface="slate"] .caja-hl-title-inc { color: #6EE7B7; }
html[data-surface="dark"] .caja-hl-title-exp,
html[data-surface="slate"] .caja-hl-title-exp { color: #FCA5A5; }
html[data-surface="dark"] .caja-hl-title-warn,
html[data-surface="slate"] .caja-hl-title-warn { color: #FCD34D; }
.caja-hl-val { margin-top: 0.2rem; color: var(--text-primary); font-size: 0.85rem; font-weight: 800; }
.caja-b2b-box { background: var(--bg-input); border: 1px solid var(--border-subtle); border-radius: 0.9rem; padding: 0.85rem; display: flex; flex-direction: column; gap: 0.65rem; }
.caja-b2b-list { display: flex; flex-direction: column; gap: 0.45rem; max-height: 15rem; overflow-y: auto; }
.caja-b2b-item { display: flex; align-items: center; justify-content: space-between; gap: 0.6rem; padding: 0.55rem 0.7rem; border-radius: 0.65rem; background: var(--bg-card); border: 1px solid var(--border-subtle); font-size: 0.76rem; }
.caja-table-wrap { overflow: auto; max-height: 22rem; border: 1px solid var(--border-subtle); border-radius: 0.85rem; background: var(--bg-input); }
.caja-table { width: 100%; border-collapse: collapse; font-size: 0.76rem; }
.caja-table th { position: sticky; top: 0; background: var(--bg-surface); color: var(--text-secondary); text-align: left; padding: 0.55rem 0.75rem; border-bottom: 1px solid var(--border-subtle); white-space: nowrap; }
.caja-table td { padding: 0.55rem 0.75rem; color: var(--text-secondary); border-bottom: 1px solid var(--border-subtle); white-space: nowrap; }
.caja-pill { display: inline-flex; align-items: center; gap: 0.3rem; padding: 0.22rem 0.6rem; border-radius: 9999px; font-size: 0.7rem; font-weight: 800; background: rgba(56, 189, 248, 0.14); color: #0284C7; border: 1px solid rgba(56, 189, 248, 0.35); }
.caja-pill.ok { background: rgba(16, 185, 129, 0.14); color: #059669; border-color: rgba(16, 185, 129, 0.35); }
.caja-pill.warn { background: rgba(245, 158, 11, 0.14); color: #D97706; border-color: rgba(245, 158, 11, 0.38); }
.caja-pill.bad { background: rgba(239, 68, 68, 0.14); color: #DC2626; border-color: rgba(239, 68, 68, 0.38); }
html[data-surface="dark"] .caja-pill,
html[data-surface="slate"] .caja-pill { color: #7DD3FC; }
html[data-surface="dark"] .caja-pill.ok,
html[data-surface="slate"] .caja-pill.ok { color: #6EE7B7; }
html[data-surface="dark"] .caja-pill.warn,
html[data-surface="slate"] .caja-pill.warn { color: #FCD34D; }
html[data-surface="dark"] .caja-pill.bad,
html[data-surface="slate"] .caja-pill.bad { color: #FCA5A5; }
.caja-empty { text-align: center; padding: 1.35rem 1rem; font-size: 0.8rem; color: var(--text-muted); }
.caja-arqueo-result { padding: 0.75rem 0.9rem; border-radius: 0.8rem; background: var(--bg-input); border: 1px solid var(--border-subtle); font-size: 0.8rem; color: var(--text-primary); display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.5rem; }
`;

const cajaUiState = {
  dateFrom: '',
  dateTo: '',
  rubroFilter: 'TODOS',
  b2bStore: '',
  b2bDateFrom: '',
  b2bDateTo: '',
  physicalCountInput: ''
};

function ensureCajaStyles() {
  if (typeof document === 'undefined') return;
  if (document.getElementById(CAJA_STYLE_ID)) return;
  const styleEl = document.createElement('style');
  styleEl.id = CAJA_STYLE_ID;
  styleEl.textContent = CAJA_CSS;
  document.head.appendChild(styleEl);
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getTodayIsoDate() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function extractIsoDatePart(val) {
  if (!val) return '';
  const raw = String(val).trim();
  const match = raw.match(/^(\d{4}-\d{2}-\d{2})/);
  if (match) return match[1];
  const dt = new Date(raw);
  if (Number.isNaN(dt.getTime())) return '';
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function isWithinDateRange(isoDateStr, fromDate, toDate) {
  const d = extractIsoDatePart(isoDateStr);
  if (!d) return false;
  if (fromDate && d < fromDate) return false;
  if (toDate && d > toDate) return false;
  return true;
}

function getMovementAmount(mov) {
  return roundMXN(mov?.monto ?? mov?.amount ?? mov?.total ?? 0);
}

function isExpenseMovement(mov) {
  const tipo = String(mov?.tipo || mov?.type || mov?.direccion || '').trim().toLowerCase();
  return ['egreso', 'salida', 'retiro', 'gasto', 'expense', 'out'].includes(tipo);
}

function normalizeRubro(mov) {
  const raw = String(mov?.rubro ?? mov?.origen ?? mov?.categoria ?? '')
    .trim()
    .toLowerCase();

  if (['pos', 'ventas_directas', 'ventas directas', 'venta_libre', 'inventario'].includes(raw)) {
    return 'POS';
  }
  if (
    [
      'b2b',
      'b2b_otros',
      'liquidacion_b2b',
      'tiendas_aliadas',
      'tiendas aliadas',
      'tienda_aliada',
      'sucursales_aliadas',
      'otras_tiendas',
      'otras tiendas'
    ].includes(raw)
  ) {
    return 'B2B_OTROS';
  }
  return 'TALLER';
}

function getRubroLabel(rubroId) {
  return RUBROS.find((r) => r.id === rubroId)?.label || 'Recepción / Taller';
}

function getOrderPartCost(order) {
  if (Array.isArray(order?.insumos) && order.insumos.length > 0) {
    const sumSupplies = sumMXN(order.insumos, (it) => Math.max(0, Number(it?.costo) || 0));
    if (sumSupplies > 0) return sumSupplies;
  }
  return roundMXN(
    order?.costoRefaccion ??
      order?.costoReparacion ??
      order?.costoPieza ??
      order?.costoInsumo ??
      order?.costo ??
      0
  );
}

function getOrderLaborCost(order) {
  return roundMXN(order?.manoObra ?? order?.manoDeObra ?? order?.labor ?? 0);
}

function getOrderAmount(order) {
  const parts = getOrderPartCost(order);
  const labor = getOrderLaborCost(order);
  const total = roundMXN(
    order?.precioTotal ?? order?.total ?? order?.montoTotal ?? order?.cotizacionTotal ?? 0
  );
  if (total > 0) return total;
  return roundMXN(parts + labor);
}

function getOrderSuppliesSummary(order) {
  if (Array.isArray(order?.insumos) && order.insumos.length > 0) {
    const items = order.insumos
      .filter((it) => it?.concepto || Number(it?.costo) > 0)
      .map((it) => `${it.concepto || 'Pieza'} (${formatMXN(it.costo || 0)})`);
    if (items.length > 0) return items.join(' + ');
  }
  return String(
    order?.servicioSolicitado || order?.pieza || order?.refaccion || order?.fallaReportada || 'Servicio de reparación'
  ).trim();
}

function isB2BOrder(order) {
  const canal = String(
    order?.origen ?? order?.procedencia ?? order?.canal ?? order?.tipoCliente ?? ''
  )
    .trim()
    .toLowerCase();
  const tienda = String(
    order?.sucursalAliada ?? order?.tiendaAliada ?? order?.tiendaNombre ?? order?.sucursal ?? ''
  ).trim();
  if (tienda && !['publico', 'público', 'general'].includes(canal)) {
    return true;
  }
  return [
    'b2b',
    'tienda_aliada',
    'tienda aliada',
    'sucursal',
    'sucursal_aliada',
    'sucursal aliada',
    'aliada'
  ].includes(canal);
}

function getB2BStoreName(order) {
  return String(
    order?.sucursalAliada ||
      order?.tiendaAliada ||
      order?.tiendaNombre ||
      order?.sucursal ||
      'Tienda Aliada'
  ).trim();
}

function isB2BPaid(order) {
  if (typeof order?.pagadoTienda === 'boolean') return order.pagadoTienda;
  if (typeof order?.pagadoB2B === 'boolean') return order.pagadoB2B;
  if (typeof order?.cobradoLote === 'boolean') return order.cobradoLote;
  const estadoPago = String(order?.estadoPago ?? order?.pagoEstado ?? '')
    .trim()
    .toLowerCase();
  if (['pagado', 'cobrado', 'liquidado', 'paid'].includes(estadoPago)) return true;
  if (['pendiente', 'pendiente de pago', 'por cobrar', 'por pagar', 'unpaid'].includes(estadoPago)) return false;
  const total = getOrderAmount(order);
  const saldo = roundMXN(order?.saldoPendiente ?? order?.saldo ?? total);
  return total > 0 && saldo <= 0;
}

function getB2BChargeableAmount(order) {
  return getOrderAmount(order);
}

function notifyRedOne(msg, type = 'info') {
  if (typeof window !== 'undefined' && window.RedOne && typeof window.RedOne.toast === 'function') {
    window.RedOne.toast(msg, type);
  }
}

/**
 * Renderiza la vista de Corte de Caja, Cobro por Lote B2B y Comparativa por Rubros (#caja)
 * @param {HTMLElement} container
 * @param {Object} session
 */
export async function renderCajaView(container, session = {}) {
  if (!container) return;
  ensureCajaStyles();

  const todayStr = getTodayIsoDate();
  if (!cajaUiState.dateFrom) cajaUiState.dateFrom = todayStr;
  if (!cajaUiState.dateTo) cajaUiState.dateTo = todayStr;
  if (!cajaUiState.b2bDateTo) cajaUiState.b2bDateTo = todayStr;

  const role = session?.role || 'MOSTRADOR';
  const showInternalCosts = canViewInternalCosts(role);
  const counterMode = isCounterModeActive();
  const cfg = storageAdapter.getConfig();

  const configuredBranches = Array.isArray(cfg?.branches)
    ? cfg.branches.filter((b) => b?.activa !== false).map((b) => b.nombre).filter(Boolean)
    : [];

  const [movements, orders] = await Promise.all([
    storageAdapter.getAll(STORES.CASH_MOVEMENTS),
    storageAdapter.getAll(STORES.ORDERS)
  ]);

  const filteredMovements = movements
    .filter((m) => isWithinDateRange(m?.fecha || m?.createdAt, cajaUiState.dateFrom, cajaUiState.dateTo))
    .sort((a, b) => String(b?.createdAt || b?.fecha || '').localeCompare(String(a?.createdAt || a?.fecha || '')));

  const totalIngresos = sumMXN(
    filteredMovements.filter((m) => !isExpenseMovement(m)),
    (m) => getMovementAmount(m)
  );
  const totalEgresos = sumMXN(
    filteredMovements.filter((m) => isExpenseMovement(m)),
    (m) => getMovementAmount(m)
  );
  const balanceNeto = roundMXN(totalIngresos - totalEgresos);

  // Estadísticas por rubro
  const rubroStats = RUBROS.map((rb) => {
    const items = filteredMovements.filter((m) => normalizeRubro(m) === rb.id);
    const ingresos = sumMXN(
      items.filter((m) => !isExpenseMovement(m)),
      (m) => getMovementAmount(m)
    );
    const egresos = sumMXN(
      items.filter((m) => isExpenseMovement(m)),
      (m) => getMovementAmount(m)
    );
    const balance = roundMXN(ingresos - egresos);
    return {
      ...rb,
      ingresos,
      egresos,
      balance,
      count: items.length
    };
  });

  const topIncomeRubro = [...rubroStats].sort((a, b) => b.ingresos - a.ingresos)[0];
  const topExpenseRubro = [...rubroStats].sort((a, b) => b.egresos - a.egresos)[0];
  const hasAnyIncome = totalIngresos > 0;
  const hasAnyExpense = totalEgresos > 0;

  // Equipos pendientes (POR PAGAR) de Tiendas Aliadas / B2B
  const unpaidB2BAll = orders.filter((o) => isB2BOrder(o) && !isB2BPaid(o));
  const storeNamesSet = new Set([
    ...configuredBranches,
    ...unpaidB2BAll.map((o) => getB2BStoreName(o))
  ]);
  const storeOptions = Array.from(storeNamesSet).filter(Boolean);

  if (!cajaUiState.b2bStore && storeOptions.length > 0) {
    cajaUiState.b2bStore = storeOptions[0];
  }

  const b2bBatchOrders = unpaidB2BAll.filter((o) => {
    const matchesStore = !cajaUiState.b2bStore || getB2BStoreName(o) === cajaUiState.b2bStore;
    if (!matchesStore) return false;
    const orderDate = extractIsoDatePart(o?.fecha || o?.createdAt);
    if (cajaUiState.b2bDateFrom && orderDate && orderDate < cajaUiState.b2bDateFrom) return false;
    if (cajaUiState.b2bDateTo && orderDate && orderDate > cajaUiState.b2bDateTo) return false;
    return true;
  });

  const b2bBatchTotal = sumMXN(b2bBatchOrders, (o) => getB2BChargeableAmount(o));
  const totalPorCobrarB2BGlobal = sumMXN(unpaidB2BAll, (o) => getB2BChargeableAmount(o));

  const tableMovements =
    cajaUiState.rubroFilter === 'TODOS'
      ? filteredMovements
      : filteredMovements.filter((m) => normalizeRubro(m) === cajaUiState.rubroFilter);

  const physicalInputNum = Number(cajaUiState.physicalCountInput);
  const hasPhysicalCount =
    String(cajaUiState.physicalCountInput || '').trim() !== '' && !Number.isNaN(physicalInputNum);
  const physicalDiff = hasPhysicalCount
    ? fromCents(toCents(roundMXN(physicalInputNum)) - toCents(balanceNeto))
    : 0;

  container.innerHTML = `
    <section class="caja-wrap" aria-label="Corte de Caja y Comparativa por Rubros">
      <div class="caja-head">
        <div>
          <h2 class="caja-title">Corte de Caja y Comparativa · RedOne</h2>
          <p class="caja-sub">Operación en Pesos Mexicanos ($0.00 MXN) · ${escapeHtml(session?.name || 'Operador')}</p>
        </div>
        <span class="caja-pill ${counterMode ? 'warn' : 'ok'}">
          <i class="fa-solid ${counterMode ? 'fa-eye-slash' : 'fa-coins'}" aria-hidden="true"></i>
          <span>${counterMode ? 'Modo Mostrador Activo' : 'Moneda $0.00 MXN'}</span>
        </span>
      </div>

      <!-- Filtro de Corte Diario / Rango de Fechas -->
      <section class="card" aria-label="Rango de corte de caja">
        <div class="caja-form-grid cols-4" style="align-items:end;">
          <div class="form-group">
            <label for="caja-date-from" class="form-label"><span>Desde</span></label>
            <input type="date" id="caja-date-from" class="form-input form-input-mono" value="${escapeHtml(cajaUiState.dateFrom)}" />
          </div>
          <div class="form-group">
            <label for="caja-date-to" class="form-label"><span>Hasta</span></label>
            <input type="date" id="caja-date-to" class="form-input form-input-mono" value="${escapeHtml(cajaUiState.dateTo)}" />
          </div>
          <div class="form-group">
            <label for="caja-rubro-filter" class="form-label"><span>Filtrar historial por rubro</span></label>
            <select id="caja-rubro-filter" class="form-select">
              <option value="TODOS" ${cajaUiState.rubroFilter === 'TODOS' ? 'selected' : ''}>Todos los rubros</option>
              ${RUBROS.map(
                (r) => `<option value="${escapeHtml(r.id)}" ${cajaUiState.rubroFilter === r.id ? 'selected' : ''}>${escapeHtml(r.label)}</option>`
              ).join('')}
            </select>
          </div>
          <div style="display:flex;gap:0.45rem;flex-wrap:wrap;">
            <button type="button" id="caja-btn-today" class="btn btn-secondary btn-sm" style="flex:1;">Hoy</button>
            <button type="button" id="caja-btn-all-dates" class="btn btn-secondary btn-sm" style="flex:1;">Todo</button>
          </div>
        </div>
      </section>

      <!-- KPIs Principales de Caja vs Cuentas por Cobrar B2B -->
      <div class="caja-kpis">
        <article class="caja-kpi">
          <div class="caja-kpi-top">
            <span>Ingresos Cobrados en Caja</span>
            <i class="fa-solid fa-arrow-trend-up text-emerald-400" aria-hidden="true"></i>
          </div>
          <div class="caja-kpi-val ok">${formatMXN(totalIngresos)}</div>
          <div class="caja-kpi-foot">${filteredMovements.filter((m) => !isExpenseMovement(m)).length} entradas liquidadas</div>
        </article>

        ${
          showInternalCosts
            ? `
          <article class="caja-kpi">
            <div class="caja-kpi-top">
              <span>Egresos / Gastos Internos</span>
              <i class="fa-solid fa-arrow-trend-down text-red-400" aria-hidden="true"></i>
            </div>
            <div class="caja-kpi-val bad">${formatMXN(totalEgresos)}</div>
            <div class="caja-kpi-foot">${filteredMovements.filter((m) => isExpenseMovement(m)).length} salidas registradas</div>
          </article>

          <article class="caja-kpi">
            <div class="caja-kpi-top">
              <span>Efectivo / Balance Real en Caja</span>
              <i class="fa-solid fa-scale-balanced text-sky-400" aria-hidden="true"></i>
            </div>
            <div class="caja-kpi-val ${balanceNeto >= 0 ? 'sky' : 'bad'}">${formatMXN(balanceNeto)}</div>
            <div class="caja-kpi-foot">Dinero real disponible del periodo</div>
          </article>
        `
            : `
          <article class="caja-kpi">
            <div class="caja-kpi-top">
              <span>Privacidad de Costos</span>
              <i class="fa-solid fa-eye-slash text-amber-400" aria-hidden="true"></i>
            </div>
            <div class="caja-kpi-val warn">Oculto</div>
            <div class="caja-kpi-foot">${counterMode ? 'Modo Mostrador oculta egresos y utilidad' : 'Visible solo para Administrador'}</div>
          </article>

          <article class="caja-kpi">
            <div class="caja-kpi-top">
              <span>Cobros Registrados</span>
              <i class="fa-solid fa-receipt text-sky-400" aria-hidden="true"></i>
            </div>
            <div class="caja-kpi-val sky">${formatMXN(totalIngresos)}</div>
            <div class="caja-kpi-foot">Total de entradas en el rango</div>
          </article>
        `
        }

        <article class="caja-kpi">
          <div class="caja-kpi-top">
            <span>Cuentas por Cobrar B2B (Por Pagar)</span>
            <i class="fa-solid fa-store text-amber-400" aria-hidden="true"></i>
          </div>
          <div class="caja-kpi-val warn">${formatMXN(totalPorCobrarB2BGlobal)}</div>
          <div class="caja-kpi-foot">${unpaidB2BAll.length} ${unpaidB2BAll.length === 1 ? 'equipo pendiente' : 'equipos pendientes'} (Piezas + MO a tu favor)</div>
        </article>
      </div>

      <!-- Comparativa por Rubros -->
      <section class="card caja-stack" aria-labelledby="caja-rubros-heading">
        <div class="card-header">
          <div>
            <h3 class="card-title" id="caja-rubros-heading">
              <i class="fa-solid fa-chart-column text-sky-400" aria-hidden="true"></i>
              <span>Comparativa de Ingresos y Egresos por Rubro</span>
            </h3>
            <p class="caja-sub">Compara Recepción / Taller, Ventas Directas / POS y Otras Tiendas / B2B y Otros.</p>
          </div>
        </div>

        <div class="caja-highlights">
          <div class="caja-hl-box inc">
            <div class="caja-hl-title-inc">
              <i class="fa-solid fa-trophy" aria-hidden="true"></i>
              <span>Mayor fuente de ingresos: ${hasAnyIncome ? escapeHtml(topIncomeRubro.label) : 'Sin ingresos en el periodo'}</span>
            </div>
            <div class="font-mono caja-hl-val">
              ${hasAnyIncome ? `${formatMXN(topIncomeRubro.ingresos)} ingresados` : '$0.00 MXN'}
            </div>
          </div>

          ${
            showInternalCosts
              ? `
            <div class="caja-hl-box exp">
              <div class="caja-hl-title-exp">
                <i class="fa-solid fa-circle-exclamation" aria-hidden="true"></i>
                <span>Mayor concentración de pérdidas / egresos: ${hasAnyExpense ? escapeHtml(topExpenseRubro.label) : 'Sin egresos en el periodo'}</span>
              </div>
              <div class="font-mono caja-hl-val">
                ${hasAnyExpense ? `${formatMXN(topExpenseRubro.egresos)} en egresos/pérdidas` : '$0.00 MXN'}
              </div>
            </div>
          `
              : `
            <div class="caja-hl-box">
              <div class="caja-hl-title-warn">
                <i class="fa-solid fa-eye-slash" aria-hidden="true"></i>
                <span>Egresos y pérdidas internas ocultos</span>
              </div>
              <div style="margin-top:0.2rem;color:var(--text-muted);font-size:0.74rem;">
                ${counterMode ? 'Desactiva Modo Mostrador para comparar egresos por rubro.' : 'Disponible en sesión de Administrador.'}
              </div>
            </div>
          `
          }
        </div>

        <div class="caja-rubros-grid">
          ${rubroStats
            .map((rb) => {
              const isTopInc = hasAnyIncome && topIncomeRubro && rb.id === topIncomeRubro.id;
              const isTopExp = showInternalCosts && hasAnyExpense && topExpenseRubro && rb.id === topExpenseRubro.id;
              return `
                <article class="caja-rubro-card ${isTopInc ? 'is-top-income' : ''} ${isTopExp ? 'is-top-expense' : ''}">
                  <div class="caja-rubro-head">
                    <span class="caja-rubro-title">
                      <i class="fa-solid ${escapeHtml(rb.icon)} text-sky-400" aria-hidden="true"></i>
                      <span>${escapeHtml(rb.label)}</span>
                    </span>
                    ${isTopInc ? '<span class="caja-pill ok">Más ingresos</span>' : ''}
                    ${isTopExp ? '<span class="caja-pill bad">Más egresos</span>' : ''}
                  </div>
                  <div class="caja-line">
                    <span>Ingresos</span>
                    <strong class="mono text-emerald-400">${formatMXN(rb.ingresos)}</strong>
                  </div>
                  ${
                    showInternalCosts
                      ? `
                    <div class="caja-line">
                      <span>Pérdidas / Egresos</span>
                      <strong class="mono text-red-400">${formatMXN(rb.egresos)}</strong>
                    </div>
                    <div class="caja-line">
                      <span>Balance Neto</span>
                      <strong class="mono ${rb.balance >= 0 ? 'text-sky-400' : 'text-red-400'}">${formatMXN(rb.balance)}</strong>
                    </div>
                  `
                      : ''
                  }
                  <div class="caja-sub">${rb.count} ${rb.count === 1 ? 'movimiento' : 'movimientos'} en el rango</div>
                </article>
              `;
            })
            .join('')}
        </div>
      </section>

      <!-- Registro Manual + Cobro por Lote B2B -->
      <div class="caja-grid-2">
        <!-- Registro de Movimiento Manual y Arqueo -->
        <section class="card caja-stack" aria-labelledby="caja-mov-heading">
          <div class="card-header">
            <h3 class="card-title" id="caja-mov-heading">
              <i class="fa-solid fa-plus-circle text-emerald-400" aria-hidden="true"></i>
              <span>Registrar Movimiento en Caja</span>
            </h3>
          </div>

          <form id="caja-mov-form" class="caja-stack">
            <div class="caja-form-grid cols-2">
              <div class="form-group">
                <label for="caja-mov-type" class="form-label"><span>Tipo de movimiento</span></label>
                <select id="caja-mov-type" class="form-select">
                  <option value="ingreso">Entrada / Ingreso</option>
                  ${showInternalCosts ? '<option value="egreso">Salida / Egreso / Pérdida</option>' : ''}
                </select>
              </div>
              <div class="form-group">
                <label for="caja-mov-rubro" class="form-label"><span>Rubro</span></label>
                <select id="caja-mov-rubro" class="form-select">
                  ${RUBROS.map(
                    (r) => `<option value="${escapeHtml(r.id)}">${escapeHtml(r.label)}</option>`
                  ).join('')}
                </select>
              </div>
            </div>

            <div class="caja-form-grid cols-2">
              <div class="form-group">
                <label for="caja-mov-amount" class="form-label"><span>Monto (MXN)</span></label>
                <input
                  type="number"
                  id="caja-mov-amount"
                  class="form-input form-input-mono"
                  min="0.01"
                  step="0.01"
                  inputmode="decimal"
                  placeholder="0.00"
                  required
                />
              </div>
              <div class="form-group">
                <label for="caja-mov-method" class="form-label"><span>Método</span></label>
                <select id="caja-mov-method" class="form-select">
                  <option value="Efectivo">Efectivo</option>
                  <option value="Transferencia">Transferencia</option>
                  <option value="Tarjeta">Tarjeta</option>
                </select>
              </div>
            </div>

            <div class="form-group">
              <label for="caja-mov-concept" class="form-label"><span>Concepto / Motivo</span></label>
              <input
                type="text"
                id="caja-mov-concept"
                class="form-input"
                maxlength="140"
                placeholder="Ej. Fondo inicial, compra de insumo, abono..."
                required
              />
            </div>

            <button type="submit" class="btn btn-primary btn-block">
              <i class="fa-solid fa-check" aria-hidden="true"></i>
              <span>Guardar Movimiento en MXN</span>
            </button>
          </form>

          ${
            showInternalCosts
              ? `
            <div style="border-top:1px solid var(--border-subtle);padding-top:0.8rem;" class="caja-stack">
              <label for="caja-physical-count" class="form-label">
                <span>Arqueo Físico en Caja (MXN) — contra balance del periodo (${formatMXN(balanceNeto)})</span>
              </label>
              <input
                type="number"
                id="caja-physical-count"
                class="form-input form-input-mono"
                step="0.01"
                inputmode="decimal"
                placeholder="0.00"
                value="${escapeHtml(cajaUiState.physicalCountInput)}"
              />
              ${
                hasPhysicalCount
                  ? `
                <div class="caja-arqueo-result">
                  <span>Diferencia: <strong class="font-mono ${physicalDiff === 0 ? 'text-emerald-400' : physicalDiff > 0 ? 'text-sky-400' : 'text-red-400'}">${formatMXN(physicalDiff)}</strong></span>
                  <span class="caja-pill ${physicalDiff === 0 ? 'ok' : 'warn'}">${physicalDiff === 0 ? 'Cuadrado' : physicalDiff > 0 ? 'Sobrante' : 'Faltante'}</span>
                </div>
              `
                  : ''
              }
            </div>
          `
              : ''
          }
        </section>

        <!-- Cobro por Lote / Periodo Flexible a Tiendas Aliadas (B2B) -->
        <section class="card caja-stack" aria-labelledby="caja-b2b-heading">
          <div class="card-header">
            <div>
              <h3 class="card-title" id="caja-b2b-heading">
                <i class="fa-solid fa-store text-amber-400" aria-hidden="true"></i>
                <span>Cobro por Lote · Tiendas Aliadas (B2B)</span>
              </h3>
              <p class="caja-sub">Liquida en un solo cobro los equipos POR PAGAR (Piezas + Mano de Obra) y actualiza su etiqueta a PAGADO.</p>
            </div>
          </div>

          <div class="caja-b2b-box">
            <div class="caja-form-grid cols-3">
              <div class="form-group">
                <label for="caja-b2b-store" class="form-label"><span>Tienda Aliada</span></label>
                <select id="caja-b2b-store" class="form-select">
                  ${
                    storeOptions.length > 0
                      ? storeOptions
                          .map(
                            (st) =>
                              `<option value="${escapeHtml(st)}" ${cajaUiState.b2bStore === st ? 'selected' : ''}>${escapeHtml(st)}</option>`
                          )
                          .join('')
                      : '<option value="">Sin tiendas registradas</option>'
                  }
                </select>
              </div>
              <div class="form-group">
                <label for="caja-b2b-from" class="form-label"><span>Desde (opcional)</span></label>
                <input type="date" id="caja-b2b-from" class="form-input form-input-mono" value="${escapeHtml(cajaUiState.b2bDateFrom)}" />
              </div>
              <div class="form-group">
                <label for="caja-b2b-to" class="form-label"><span>Hasta</span></label>
                <input type="date" id="caja-b2b-to" class="form-input form-input-mono" value="${escapeHtml(cajaUiState.b2bDateTo)}" />
              </div>
            </div>

            ${
              b2bBatchOrders.length === 0
                ? `<div class="caja-empty">No hay equipos pendientes de cobro para <strong>${escapeHtml(cajaUiState.b2bStore || 'esta tienda')}</strong> en el rango seleccionado.</div>`
                : `
              <div class="caja-b2b-list">
                ${b2bBatchOrders
                  .map((ord) => {
                    const folioTienda = ord?.folioTienda || ord?.folio || ord?.id || 'S/F';
                    const equipoDesc =
                      ord?.equipoCompleto ||
                      [ord?.marca, ord?.modelo, ord?.equipo || ord?.dispositivo]
                        .filter(Boolean)
                        .join(' · ') ||
                      'Equipo';
                    const suppliesDesc = getOrderSuppliesSummary(ord);
                    const partCost = getOrderPartCost(ord);
                    const laborCost = getOrderLaborCost(ord);
                    const amt = getB2BChargeableAmount(ord);
                    return `
                      <div class="caja-b2b-item">
                        <div style="min-width:0;">
                          <div style="font-weight:800;color:var(--text-primary);">Fol. Tienda: <span class="font-mono text-sky-400">${escapeHtml(folioTienda)}</span> · ${escapeHtml(equipoDesc)}</div>
                          <div class="caja-sub">${escapeHtml(suppliesDesc)} · Piezas: ${formatMXN(partCost)} + MO: ${formatMXN(laborCost)}</div>
                        </div>
                        <div class="font-mono text-emerald-400" style="font-weight:800;flex-shrink:0;">${formatMXN(amt)}</div>
                      </div>
                    `;
                  })
                  .join('')}
              </div>

              <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:0.75rem;padding-top:0.35rem;">
                <div>
                  <div class="caja-sub">${b2bBatchOrders.length} ${b2bBatchOrders.length === 1 ? 'equipo a liquidar' : 'equipos a liquidar'}</div>
                  <div class="font-mono text-emerald-400" style="font-size:1.25rem;font-weight:900;">${formatMXN(b2bBatchTotal)}</div>
                </div>
                <button type="button" id="caja-btn-charge-b2b" class="btn btn-success">
                  <i class="fa-solid fa-circle-check" aria-hidden="true"></i>
                  <span>Cobrar Lote (${formatMXN(b2bBatchTotal)})</span>
                </button>
              </div>
            `
            }
          </div>
        </section>
      </div>

      <!-- Historial de Movimientos -->
      <section class="card caja-stack" aria-labelledby="caja-history-heading">
        <div class="card-header">
          <div>
            <h3 class="card-title" id="caja-history-heading">
              <i class="fa-solid fa-list-ul text-sky-400" aria-hidden="true"></i>
              <span>Movimientos Registrados (${tableMovements.length})</span>
            </h3>
          </div>
          <a href="#reportes" data-route="reportes" class="btn btn-secondary btn-sm">
            <i class="fa-solid fa-file-export" aria-hidden="true"></i>
            <span>Ver Reportes / Exportar</span>
          </a>
        </div>

        ${
          tableMovements.length === 0
            ? '<div class="caja-empty">No hay movimientos de caja en el filtro seleccionado.</div>'
            : `
          <div class="caja-table-wrap">
            <table class="caja-table">
              <thead>
                <tr>
                  <th scope="col">Fecha</th>
                  <th scope="col">Rubro</th>
                  <th scope="col">Concepto</th>
                  <th scope="col">Método</th>
                  <th scope="col">Monto (MXN)</th>
                </tr>
              </thead>
              <tbody>
                ${tableMovements
                  .map((m) => {
                    const expense = isExpenseMovement(m);
                    if (expense && !showInternalCosts) return '';
                    const rubroLabel = getRubroLabel(normalizeRubro(m));
                    const amt = getMovementAmount(m);
                    const fechaText = extractIsoDatePart(m?.fecha || m?.createdAt) || '—';
                    return `
                      <tr>
                        <td class="font-mono">${escapeHtml(fechaText)}</td>
                        <td><span class="caja-pill ${expense ? 'bad' : 'ok'}">${escapeHtml(rubroLabel)}</span></td>
                        <td style="color:var(--text-primary);font-weight:700;">${escapeHtml(m?.concepto || m?.descripcion || 'Movimiento')}</td>
                        <td>${escapeHtml(m?.metodoPago || m?.metodo || 'Efectivo')}</td>
                        <td class="font-mono ${expense ? 'text-red-400' : 'text-emerald-400'}" style="font-weight:800;">
                          ${expense ? '-' : '+'}${formatMXN(amt)}
                        </td>
                      </tr>
                    `;
                  })
                  .join('')}
              </tbody>
            </table>
          </div>
        `
        }
      </section>
    </section>
  `;

  // Eventos de filtros
  container.querySelector('#caja-date-from')?.addEventListener('change', (e) => {
    cajaUiState.dateFrom = e.target.value;
    renderCajaView(container, session);
  });

  container.querySelector('#caja-date-to')?.addEventListener('change', (e) => {
    cajaUiState.dateTo = e.target.value;
    renderCajaView(container, session);
  });

  container.querySelector('#caja-rubro-filter')?.addEventListener('change', (e) => {
    cajaUiState.rubroFilter = e.target.value;
    renderCajaView(container, session);
  });

  container.querySelector('#caja-btn-today')?.addEventListener('click', () => {
    const today = getTodayIsoDate();
    cajaUiState.dateFrom = today;
    cajaUiState.dateTo = today;
    renderCajaView(container, session);
  });

  container.querySelector('#caja-btn-all-dates')?.addEventListener('click', () => {
    cajaUiState.dateFrom = '';
    cajaUiState.dateTo = '';
    renderCajaView(container, session);
  });

  // Arqueo físico
  container.querySelector('#caja-physical-count')?.addEventListener('input', (e) => {
    cajaUiState.physicalCountInput = e.target.value;
    renderCajaView(container, session);
  });

  // Alta de movimiento manual sincronizada con la nube
  container.querySelector('#caja-mov-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const tipo = container.querySelector('#caja-mov-type')?.value || 'ingreso';
    const rubro = container.querySelector('#caja-mov-rubro')?.value || 'TALLER';
    const monto = roundMXN(container.querySelector('#caja-mov-amount')?.value || 0);
    const metodoPago = container.querySelector('#caja-mov-method')?.value || 'Efectivo';
    const concepto = String(container.querySelector('#caja-mov-concept')?.value || '').trim();

    if (monto <= 0) {
      notifyRedOne('Ingresa un monto mayor a $0.00 MXN.', 'warning');
      return;
    }
    if (!concepto) {
      notifyRedOne('Escribe un concepto para el movimiento.', 'warning');
      return;
    }
    if (tipo === 'egreso' && !showInternalCosts) {
      notifyRedOne('No tienes permiso para registrar egresos en esta vista.', 'warning');
      return;
    }

    const movPayload = {
      tipo,
      rubro,
      origen: rubro,
      monto,
      metodoPago,
      concepto,
      fecha: getTodayIsoDate(),
      operador: session?.name || session?.username || 'Operador'
    };

    const savedRes = await cloudSyncService.saveAndSyncItem(STORES.CASH_MOVEMENTS, movPayload, {
      forceSync: true
    });

    notifyRedOne(
      `Movimiento de ${formatMXN(monto)} registrado en Caja${savedRes.synced ? ' y sincronizado' : ''}.`,
      'success'
    );
    await renderCajaView(container, session);
  });

  // Filtros de Cobro por Lote B2B
  container.querySelector('#caja-b2b-store')?.addEventListener('change', (e) => {
    cajaUiState.b2bStore = e.target.value;
    renderCajaView(container, session);
  });

  container.querySelector('#caja-b2b-from')?.addEventListener('change', (e) => {
    cajaUiState.b2bDateFrom = e.target.value;
    renderCajaView(container, session);
  });

  container.querySelector('#caja-b2b-to')?.addEventListener('change', (e) => {
    cajaUiState.b2bDateTo = e.target.value;
    renderCajaView(container, session);
  });

  // Ejecutar Cobro por Lote B2B sincronizado con todas las vistas y con la nube
  container.querySelector('#caja-btn-charge-b2b')?.addEventListener('click', async () => {
    if (b2bBatchOrders.length === 0 || b2bBatchTotal <= 0) {
      notifyRedOne('No hay equipos pendientes para cobrar en este lote.', 'warning');
      return;
    }

    const paidAt = new Date().toISOString();
    const storeLabel = cajaUiState.b2bStore || 'Tienda Aliada';

    for (const ord of b2bBatchOrders) {
      const rowTotal = getB2BChargeableAmount(ord);
      const updatedOrderPayload = {
        ...ord,
        precioTotal: rowTotal,
        anticipo: rowTotal,
        pagadoTienda: true,
        pagadoB2B: true,
        cobradoLote: true,
        estadoPago: 'Pagado',
        saldo: 0,
        saldoPendiente: 0,
        fechaPagoTienda: paidAt,
        fechaLiquidacionB2B: paidAt,
        updatedAt: paidAt
      };
      await cloudSyncService.saveAndSyncItem(STORES.ORDERS, updatedOrderPayload, {
        forceSync: true
      });
    }

    const foliosList = b2bBatchOrders
      .map((o) => o?.folioTienda || o?.folio || o?.id)
      .filter(Boolean)
      .slice(0, 6)
      .join(', ');

    const batchCashPayload = {
      tipo: 'ingreso',
      rubro: 'B2B_OTROS',
      origen: 'B2B_OTROS',
      tiendaAliada: storeLabel,
      monto: b2bBatchTotal,
      metodoPago: 'Transferencia / Lote B2B',
      concepto: `Liquidación lote ${storeLabel} (${b2bBatchOrders.length} eq.)${foliosList ? ` · Fol: ${foliosList}` : ''}`,
      fecha: getTodayIsoDate(),
      operador: session?.name || session?.username || 'Operador'
    };

    const savedBatchRes = await cloudSyncService.saveAndSyncItem(
      STORES.CASH_MOVEMENTS,
      batchCashPayload,
      { forceSync: true }
    );

    notifyRedOne(
      `Lote de ${storeLabel} cobrado por ${formatMXN(b2bBatchTotal)} (${b2bBatchOrders.length} equipos) · Actualizado a PAGADO${savedBatchRes.synced ? ' y sincronizado' : ''}.`,
      'success'
    );
    await renderCajaView(container, session);
  });
}

registerRoute('caja', renderCajaView);

export default {
  renderCajaView
};
