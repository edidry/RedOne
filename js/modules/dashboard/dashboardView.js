/**
 * ============================================================================
 * REDONE V5.0 — PANEL GENERAL OPERATIVO Y FINANCIERO (TALLER + POS + B2B)
 * Archivo: js/modules/dashboard/dashboardView.js
 * ============================================================================
 * - Ruta SPA: #dashboard
 * - Resumen de órdenes de taller, Tiendas Aliadas / B2B, ventas POS,
 *   movimientos de caja y alertas de inventario bajo en Pesos Mexicanos
 *   ($0.00 MXN).
 * - Respeta estrictamente Modo Mostrador y permisos de rol (ADMIN / TECNICO /
 *   MOSTRADOR) ocultando costos internos, márgenes y utilidad neta cuando
 *   corresponde.
 * - Marca limpia: RedOne (sin R1).
 */

import { registerRoute } from '../../core/router.js';
import { storageAdapter, STORES } from '../../services/storageAdapter.js';
import { canViewInternalCosts, isCounterModeActive } from '../../core/permissions.js';
import { formatMXN, roundMXN, sumMXN } from '../../utils/money.js';

const DASHBOARD_STYLE_ID = 'redone-dashboard-styles';

const DASHBOARD_CSS = `
.dash-wrap { display: flex; flex-direction: column; gap: 1.1rem; }
.dash-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.75rem; }
.dash-title { margin: 0; font-size: 1.2rem; font-weight: 900; color: #FFFFFF; }
.dash-sub { margin: 0.2rem 0 0 0; font-size: 0.78rem; color: var(--text-muted); }
.dash-kpis { display: grid; grid-template-columns: repeat(1, minmax(0, 1fr)); gap: 0.85rem; }
@media (min-width: 640px) { .dash-kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (min-width: 1180px) { .dash-kpis { grid-template-columns: repeat(4, minmax(0, 1fr)); } }
.dash-kpi-card { background: var(--bg-card); border: 1px solid var(--border-subtle); border-radius: 1rem; padding: 0.95rem 1.05rem; display: flex; flex-direction: column; gap: 0.35rem; box-shadow: var(--shadow-card); }
.dash-kpi-top { display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; font-size: 0.74rem; font-weight: 800; color: var(--text-muted); }
.dash-kpi-val { font-size: 1.35rem; font-weight: 900; color: #FFFFFF; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
.dash-kpi-val.emerald { color: #34D399; }
.dash-kpi-val.sky { color: #38BDF8; }
.dash-kpi-val.amber { color: #FBBF24; }
.dash-kpi-val.red { color: #F87171; }
.dash-kpi-foot { font-size: 0.72rem; color: var(--text-muted); }
.dash-grid { display: grid; grid-template-columns: 1fr; gap: 1rem; }
@media (min-width: 1024px) { .dash-grid { grid-template-columns: 1.35fr 1fr; } }
.dash-stack { display: flex; flex-direction: column; gap: 0.85rem; }
.dash-list { display: flex; flex-direction: column; gap: 0.55rem; margin-top: 0.65rem; }
.dash-row { display: flex; align-items: center; justify-content: space-between; gap: 0.75rem; padding: 0.7rem 0.8rem; border-radius: 0.8rem; background: var(--bg-input); border: 1px solid var(--border-subtle); text-decoration: none; color: inherit; transition: border-color 0.15s ease; }
.dash-row:hover { border-color: var(--theme-accent); }
.dash-row-main { min-width: 0; flex: 1; }
.dash-row-title { font-size: 0.84rem; font-weight: 800; color: #FFFFFF; overflow-wrap: anywhere; }
.dash-row-meta { font-size: 0.72rem; color: var(--text-muted); margin-top: 0.12rem; overflow-wrap: anywhere; }
.dash-row-side { text-align: right; flex-shrink: 0; }
.dash-pill { display: inline-flex; align-items: center; gap: 0.3rem; padding: 0.22rem 0.6rem; border-radius: 9999px; font-size: 0.7rem; font-weight: 800; background: rgba(56, 189, 248, 0.14); color: #7DD3FC; border: 1px solid rgba(56, 189, 248, 0.3); }
.dash-pill.warn { background: rgba(245, 158, 11, 0.14); color: #FCD34D; border-color: rgba(245, 158, 11, 0.35); }
.dash-pill.ok { background: rgba(16, 185, 129, 0.14); color: #6EE7B7; border-color: rgba(16, 185, 129, 0.32); }
.dash-empty { text-align: center; padding: 1.4rem 1rem; font-size: 0.8rem; color: var(--text-muted); border: 1px dashed var(--border-subtle); border-radius: 0.85rem; margin-top: 0.65rem; }
.dash-quick-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.55rem; margin-top: 0.65rem; }
`;

function ensureDashboardStyles() {
  if (typeof document === 'undefined') return;
  if (document.getElementById(DASHBOARD_STYLE_ID)) return;
  const styleEl = document.createElement('style');
  styleEl.id = DASHBOARD_STYLE_ID;
  styleEl.textContent = DASHBOARD_CSS;
  document.head.appendChild(styleEl);
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getTodayDatePrefix() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function isSameLocalDay(isoOrDateStr, todayPrefix) {
  if (!isoOrDateStr) return false;
  const raw = String(isoOrDateStr);
  if (raw.startsWith(todayPrefix)) return true;
  const dt = new Date(raw);
  if (Number.isNaN(dt.getTime())) return false;
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}` === todayPrefix;
}

function getOrderAmount(order) {
  const total = roundMXN(order?.total ?? order?.montoTotal ?? order?.cotizacionTotal ?? 0);
  const saldo = roundMXN(order?.saldo ?? order?.saldoPendiente ?? 0);
  const anticipo = roundMXN(order?.anticipo ?? order?.abono ?? 0);
  if (total > 0) return total;
  return roundMXN(anticipo + saldo);
}

function getOrderBalance(order) {
  if (order?.saldo !== undefined || order?.saldoPendiente !== undefined) {
    return Math.max(0, roundMXN(order.saldo ?? order.saldoPendiente));
  }
  const total = getOrderAmount(order);
  const anticipo = roundMXN(order?.anticipo ?? order?.abono ?? 0);
  return Math.max(0, roundMXN(total - anticipo));
}

function isB2BOrder(order) {
  const canal = String(order?.procedencia ?? order?.canal ?? order?.tipoCliente ?? '').toLowerCase();
  const tienda = String(order?.tiendaAliada ?? order?.sucursalAliada ?? order?.sucursal ?? order?.tiendaNombre ?? '').trim();
  if (tienda && canal !== 'publico' && canal !== 'público' && canal !== 'general') {
    return true;
  }
  return ['b2b', 'tienda_aliada', 'tienda aliada', 'sucursal_aliada', 'sucursal aliada', 'aliada'].includes(canal);
}

function getB2BStoreName(order) {
  return String(
    order?.tiendaAliada ||
      order?.sucursalAliada ||
      order?.tiendaNombre ||
      order?.sucursal ||
      'Tienda Aliada'
  ).trim();
}

function isB2BPaid(order) {
  if (typeof order?.pagadoB2B === 'boolean') return order.pagadoB2B;
  if (typeof order?.cobradoLote === 'boolean') return order.cobradoLote;
  const estadoPago = String(order?.estadoPago ?? order?.pagoEstado ?? '').trim().toLowerCase();
  if (['pagado', 'cobrado', 'liquidado', 'paid'].includes(estadoPago)) return true;
  if (['pendiente', 'pendiente de pago', 'por cobrar', 'unpaid'].includes(estadoPago)) return false;
  return getOrderBalance(order) <= 0;
}

function isB2BMovement(mov) {
  const rubro = String(mov?.rubro ?? mov?.origen ?? mov?.categoria ?? '').trim().toLowerCase();
  return [
    'b2b',
    'tiendas_aliadas',
    'tiendas aliadas',
    'tienda_aliada',
    'sucursales_aliadas',
    'otras_tiendas',
    'otras tiendas'
  ].includes(rubro);
}

function getSaleTotal(sale) {
  return roundMXN(sale?.total ?? sale?.totalMXN ?? sale?.monto ?? 0);
}

function getMovementAmount(mov) {
  return roundMXN(mov?.monto ?? mov?.amount ?? mov?.total ?? 0);
}

function isExpenseMovement(mov) {
  const tipo = String(mov?.tipo || mov?.type || mov?.direccion || '').toLowerCase();
  return ['egreso', 'salida', 'retiro', 'gasto', 'expense', 'out'].includes(tipo);
}

function getItemStock(item) {
  return Number(item?.stock ?? item?.cantidad ?? item?.existencia ?? 0);
}

function getItemMinStock(item) {
  return Number(item?.stockMinimo ?? item?.minStock ?? 2);
}

function getItemCode(item) {
  return String(item?.codigo ?? item?.code ?? item?.sku ?? item?.id ?? '').trim();
}

function formatOrderStatusLabel(status) {
  const clean = String(status || 'Recibido').trim();
  return clean || 'Recibido';
}

function isClosedOrderStatus(status) {
  const clean = String(status || '').trim().toLowerCase();
  return clean === 'entregado' || clean === 'cancelado';
}

/**
 * Renderiza la vista completa de Panel General (#dashboard)
 * @param {HTMLElement} container
 * @param {Object} session
 */
export async function renderDashboardView(container, session = {}) {
  if (!container) return;
  ensureDashboardStyles();

  const role = session?.role || 'MOSTRADOR';
  const showInternalCosts = canViewInternalCosts(role);
  const counterMode = isCounterModeActive();
  const todayPrefix = getTodayDatePrefix();

  const [orders, sales, cashMovements, inventory] = await Promise.all([
    storageAdapter.getAll(STORES.ORDERS),
    storageAdapter.getAll(STORES.SALES),
    storageAdapter.getAll(STORES.CASH_MOVEMENTS),
    storageAdapter.getAll(STORES.INVENTORY)
  ]);

  const activeOrders = orders.filter((o) => !isClosedOrderStatus(o?.estado || o?.status));
  const todayOrders = orders.filter((o) => isSameLocalDay(o?.createdAt || o?.fecha, todayPrefix));
  const pendingBalanceTotal = sumMXN(activeOrders, (o) => getOrderBalance(o));

  const b2bOrders = orders.filter((o) => isB2BOrder(o));
  const unpaidB2BOrders = b2bOrders.filter((o) => !isB2BPaid(o));
  const b2bPendingAmount = sumMXN(unpaidB2BOrders, (o) => {
    const bal = getOrderBalance(o);
    return bal > 0 ? bal : getOrderAmount(o);
  });

  const todaySales = sales.filter((s) => isSameLocalDay(s?.createdAt || s?.fecha, todayPrefix));
  const todaySalesTotal = sumMXN(todaySales, (s) => getSaleTotal(s));

  const todayMovements = cashMovements.filter((m) =>
    isSameLocalDay(m?.createdAt || m?.fecha, todayPrefix)
  );
  const todayIncomeMovements = todayMovements.filter((m) => !isExpenseMovement(m));
  const todayExpenseMovements = todayMovements.filter((m) => isExpenseMovement(m));

  const todayB2BIncome = sumMXN(
    todayIncomeMovements.filter((m) => isB2BMovement(m)),
    (m) => getMovementAmount(m)
  );

  const todayCashIncome = sumMXN(todayIncomeMovements, (m) => getMovementAmount(m));
  const todayCashExpense = sumMXN(todayExpenseMovements, (m) => getMovementAmount(m));
  const todayNetBalance = roundMXN(todayCashIncome - todayCashExpense);

  const lowStockItems = inventory.filter((item) => getItemStock(item) <= getItemMinStock(item));

  const recentOrders = [...orders]
    .sort((a, b) => String(b?.createdAt || '').localeCompare(String(a?.createdAt || '')))
    .slice(0, 6);

  const fourthKpiHtml = showInternalCosts
    ? `
      <article class="dash-kpi-card">
        <div class="dash-kpi-top">
          <span>Balance de Caja Hoy</span>
          <i class="fa-solid fa-cash-register text-emerald-400" aria-hidden="true"></i>
        </div>
        <div class="dash-kpi-val ${todayNetBalance >= 0 ? 'emerald' : 'red'}">${formatMXN(todayNetBalance)}</div>
        <div class="dash-kpi-foot">Entradas ${formatMXN(todayCashIncome)} · Egresos ${formatMXN(todayCashExpense)}</div>
      </article>
    `
    : `
      <article class="dash-kpi-card">
        <div class="dash-kpi-top">
          <span>Entradas de Caja Hoy</span>
          <i class="fa-solid fa-wallet text-emerald-400" aria-hidden="true"></i>
        </div>
        <div class="dash-kpi-val emerald">${formatMXN(todayCashIncome)}</div>
        <div class="dash-kpi-foot">${counterMode ? 'Modo Mostrador activo (costos ocultos)' : 'Registro diario en MXN'}</div>
      </article>
    `;

  const recentOrdersHtml =
    recentOrders.length === 0
      ? `<div class="dash-empty">Aún no hay órdenes de taller registradas. Ve a <strong>Recepción Taller</strong> para crear la primera.</div>`
      : `<div class="dash-list">${recentOrders
          .map((ord) => {
            const folio = ord?.folio || ord?.numeroOrden || ord?.id || 'S/F';
            const b2b = isB2BOrder(ord);
            const originLabel = b2b
              ? `${getB2BStoreName(ord)}${ord?.folioTienda ? ` · Fol. Tienda: ${ord.folioTienda}` : ''}`
              : ord?.clienteNombre || ord?.cliente || 'Cliente General';
            const device = ord?.equipo || ord?.dispositivo || ord?.modelo || 'Equipo';
            const status = formatOrderStatusLabel(ord?.estado || ord?.status);
            const balance = getOrderBalance(ord);
            const amount = getOrderAmount(ord);
            return `
              <a href="#control" data-route="control" class="dash-row">
                <div class="dash-row-main">
                  <div class="dash-row-title">${escapeHtml(folio)} · ${escapeHtml(device)}</div>
                  <div class="dash-row-meta">${escapeHtml(originLabel)} · Estado: <strong style="color:#E2E8F0;">${escapeHtml(status)}</strong></div>
                </div>
                <div class="dash-row-side">
                  <div class="dash-row-title font-mono" style="color:#34D399;">${formatMXN(amount)}</div>
                  <div class="dash-row-meta">Saldo: ${formatMXN(balance)}</div>
                </div>
              </a>
            `;
          })
          .join('')}</div>`;

  const lowStockHtml =
    lowStockItems.length === 0
      ? `<div class="dash-empty"><i class="fa-solid fa-circle-check text-emerald-400" aria-hidden="true"></i><br />Todo el inventario tiene stock por encima del mínimo configurado.</div>`
      : `<div class="dash-list">${lowStockItems
          .slice(0, 6)
          .map((item) => {
            const code = getItemCode(item);
            const name = item?.nombre || item?.titulo || 'Artículo';
            const stock = getItemStock(item);
            const minStock = getItemMinStock(item);
            const unitPrice = roundMXN(item?.precioVenta ?? item?.precio ?? 0);
            const unitCost = roundMXN(item?.costo ?? item?.precioCompra ?? 0);
            const priceLine = showInternalCosts
              ? `Venta ${formatMXN(unitPrice)} · Costo ${formatMXN(unitCost)}`
              : `Precio ${formatMXN(unitPrice)}`;
            return `
              <a href="#inventario" data-route="inventario" class="dash-row">
                <div class="dash-row-main">
                  <div class="dash-row-title">${code ? `<span class="font-mono" style="color:#7DD3FC;">#${escapeHtml(code)}</span> · ` : ''}${escapeHtml(name)}</div>
                  <div class="dash-row-meta">${escapeHtml(priceLine)}</div>
                </div>
                <div class="dash-row-side">
                  <span class="badge dash-pill warn">Stock: ${stock} / mín ${minStock}</span>
                </div>
              </a>
            `;
          })
          .join('')}</div>`;

  container.innerHTML = `
    <section class="dash-wrap" aria-label="Panel General de RedOne">
      <div class="dash-head">
        <div>
          <h2 class="dash-title">Panel General · RedOne</h2>
          <p class="dash-sub">Resumen operativo y financiero en Pesos Mexicanos ($0.00 MXN) · ${escapeHtml(session?.name || 'Operador')}</p>
        </div>
        <span class="dash-pill ${counterMode ? 'warn' : 'ok'}">
          <i class="fa-solid ${counterMode ? 'fa-eye-slash' : 'fa-shield-halved'}" aria-hidden="true"></i>
          <span>${counterMode ? 'Modo Mostrador' : 'Moneda MXN'}</span>
        </span>
      </div>

      <div class="dash-kpis">
        <article class="dash-kpi-card">
          <div class="dash-kpi-top">
            <span>Órdenes Activas</span>
            <i class="fa-solid fa-screwdriver-wrench text-sky-400" aria-hidden="true"></i>
          </div>
          <div class="dash-kpi-val sky">${activeOrders.length}</div>
          <div class="dash-kpi-foot">${todayOrders.length} recibidas hoy · Total histórico: ${orders.length}</div>
        </article>

        <article class="dash-kpi-card">
          <div class="dash-kpi-top">
            <span>Por Cobrar (Taller + B2B)</span>
            <i class="fa-solid fa-store text-amber-400" aria-hidden="true"></i>
          </div>
          <div class="dash-kpi-val amber">${formatMXN(roundMXN(pendingBalanceTotal + b2bPendingAmount))}</div>
          <div class="dash-kpi-foot">Taller: ${formatMXN(pendingBalanceTotal)} · Tiendas B2B: ${formatMXN(b2bPendingAmount)} (${unpaidB2BOrders.length})</div>
        </article>

        <article class="dash-kpi-card">
          <div class="dash-kpi-top">
            <span>Ventas POS Hoy</span>
            <i class="fa-solid fa-cart-shopping text-sky-400" aria-hidden="true"></i>
          </div>
          <div class="dash-kpi-val sky">${formatMXN(todaySalesTotal)}</div>
          <div class="dash-kpi-foot">${todaySales.length} ${todaySales.length === 1 ? 'venta registrada' : 'ventas registradas'} hoy · Lotes B2B hoy: ${formatMXN(todayB2BIncome)}</div>
        </article>

        ${fourthKpiHtml}
      </div>

      <div class="dash-grid">
        <section class="card" aria-labelledby="dash-recent-orders-title">
          <div class="card-header">
            <h3 class="card-title" id="dash-recent-orders-title">
              <i class="fa-solid fa-clipboard-list text-sky-400" aria-hidden="true"></i>
              <span>Últimas Órdenes de Taller y B2B</span>
            </h3>
            <a href="#control" data-route="control" class="btn btn-secondary btn-sm">Ver tablero</a>
          </div>
          ${recentOrdersHtml}
        </section>

        <div class="dash-stack">
          <section class="card" aria-labelledby="dash-quick-actions-title">
            <div class="card-header">
              <h3 class="card-title" id="dash-quick-actions-title">
                <i class="fa-solid fa-bolt text-amber-400" aria-hidden="true"></i>
                <span>Accesos Rápidos</span>
              </h3>
            </div>
            <div class="dash-quick-grid">
              <a href="#recepcion" data-route="recepcion" class="btn btn-primary btn-sm">
                <i class="fa-solid fa-plus" aria-hidden="true"></i>
                <span>Nueva Orden</span>
              </a>
              <a href="#cotizador" data-route="cotizador" class="btn btn-secondary btn-sm">
                <i class="fa-solid fa-calculator" aria-hidden="true"></i>
                <span>Cotizador Pro</span>
              </a>
              <a href="#pos" data-route="pos" class="btn btn-secondary btn-sm">
                <i class="fa-solid fa-cart-shopping" aria-hidden="true"></i>
                <span>Punto de Venta</span>
              </a>
              <a href="#caja" data-route="caja" class="btn btn-secondary btn-sm">
                <i class="fa-solid fa-cash-register" aria-hidden="true"></i>
                <span>Corte de Caja</span>
              </a>
            </div>
          </section>

          <section class="card" aria-labelledby="dash-low-stock-title">
            <div class="card-header">
              <h3 class="card-title" id="dash-low-stock-title">
                <i class="fa-solid fa-triangle-exclamation text-amber-400" aria-hidden="true"></i>
                <span>Stock Bajo / Por Reponer</span>
              </h3>
              <span class="dash-pill warn">${lowStockItems.length}</span>
            </div>
            ${lowStockHtml}
          </section>
        </div>
      </div>
    </section>
  `;
}

registerRoute('dashboard', renderDashboardView);

export default {
  renderDashboardView
};
