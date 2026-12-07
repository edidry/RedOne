/**
 * ============================================================================
 * REDONE V5.0 — REPORTES FINANCIEROS, ESTADOS DE CUENTA B2B Y EXPORTACIÓN
 * Archivo: js/modules/reportes/reportesView.js
 * ============================================================================
 * - Ruta SPA: #reportes
 * - Moneda estricta: Pesos Mexicanos ($0.00 MXN). Marca: RedOne (sin R1).
 * - Compatible con todas las Bases Visuales (Blanco Puro, Negro Carbono,
 *   Gris Pizarra y Crema) y con cualquier Color de Tema (--theme-accent).
 * - Respeta Modo Mostrador y permisos de rol (ADMIN / TECNICO / MOSTRADOR).
 * - Estado de Cuenta por Tienda Aliada (B2B) listo para entregar impreso o en
 *   Excel/CSV/PDF: Insumos/Piezas + Mano de Obra = Total a Pagar (MXN),
 *   etiqueta POR PAGAR / PAGADO y botón de Liquidar Lote directo a Caja.
 */

import { registerRoute } from '../../core/router.js';
import { storageAdapter, STORES } from '../../services/storageAdapter.js';
import { canViewInternalCosts, isCounterModeActive } from '../../core/permissions.js';
import { formatMXN, roundMXN, sumMXN } from '../../utils/money.js';
import { markAllyOrdersAsPaid } from '../../services/orderService.js';

const REPORTES_STYLE_ID = 'redone-reportes-styles-v4';

const reportesUiState = {
  dateFrom: '',
  dateTo: '',
  b2bStore: 'TODAS',
  b2bPaymentFilter: 'PENDIENTES',
  reportTab: 'B2B'
};

const REPORTES_CSS = `
.rep-wrap { display: flex; flex-direction: column; gap: 1.1rem; }
.rep-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.75rem; }
.rep-title { margin: 0; font-size: 1.2rem; font-weight: 900; color: var(--text-primary); }
.rep-sub { margin: 0.2rem 0 0 0; font-size: 0.78rem; color: var(--text-muted); }
.rep-kpis { display: grid; grid-template-columns: repeat(1, minmax(0, 1fr)); gap: 0.85rem; }
@media (min-width: 640px) { .rep-kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (min-width: 1180px) { .rep-kpis { grid-template-columns: repeat(4, minmax(0, 1fr)); } }
.rep-kpi { background: var(--bg-card); border: 1px solid var(--border-subtle); border-radius: 1rem; padding: 0.95rem 1.05rem; display: flex; flex-direction: column; gap: 0.35rem; box-shadow: var(--shadow-card); }
.rep-kpi-top { display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; font-size: 0.74rem; font-weight: 800; color: var(--text-muted); }
.rep-kpi-val { font-size: 1.3rem; font-weight: 900; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; color: var(--text-primary); }
.rep-kpi-val.ok { color: #059669; }
.rep-kpi-val.sky { color: #0284C7; }
.rep-kpi-val.warn { color: #D97706; }
.rep-kpi-val.bad { color: #DC2626; }
html[data-surface="dark"] .rep-kpi-val.ok,
html[data-surface="slate"] .rep-kpi-val.ok { color: #34D399; }
html[data-surface="dark"] .rep-kpi-val.sky,
html[data-surface="slate"] .rep-kpi-val.sky { color: #38BDF8; }
html[data-surface="dark"] .rep-kpi-val.warn,
html[data-surface="slate"] .rep-kpi-val.warn { color: #FBBF24; }
html[data-surface="dark"] .rep-kpi-val.bad,
html[data-surface="slate"] .rep-kpi-val.bad { color: #F87171; }
.rep-kpi-foot { font-size: 0.72rem; color: var(--text-muted); }
.rep-form-grid { display: grid; grid-template-columns: 1fr; gap: 0.7rem; }
@media (min-width: 640px) {
  .rep-form-grid.cols-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .rep-form-grid.cols-4 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (min-width: 1024px) {
  .rep-form-grid.cols-4 { grid-template-columns: repeat(4, minmax(0, 1fr)); }
}
.rep-tabs { display: flex; flex-wrap: wrap; gap: 0.45rem; }
.rep-actions { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; }
.rep-table-wrap { overflow: auto; max-height: 28rem; border: 1px solid var(--border-subtle); border-radius: 0.85rem; background: var(--bg-input); }
.rep-table { width: 100%; border-collapse: collapse; font-size: 0.75rem; }
.rep-table th { position: sticky; top: 0; background: var(--bg-surface); color: var(--text-secondary); text-align: left; padding: 0.55rem 0.75rem; border-bottom: 1px solid var(--border-subtle); white-space: nowrap; }
.rep-table td { padding: 0.55rem 0.75rem; color: var(--text-secondary); border-bottom: 1px solid var(--border-subtle); white-space: nowrap; }
.rep-table tfoot td { position: sticky; bottom: 0; background: var(--bg-surface); color: var(--text-primary); font-weight: 800; border-top: 1px solid var(--border-strong); }
.rep-grid-2 { display: grid; grid-template-columns: 1fr; gap: 1rem; }
@media (min-width: 1024px) { .rep-grid-2 { grid-template-columns: 1fr 1fr; } }
.rep-list { display: flex; flex-direction: column; gap: 0.5rem; margin-top: 0.55rem; }
.rep-row { display: flex; align-items: center; justify-content: space-between; gap: 0.65rem; padding: 0.6rem 0.75rem; border-radius: 0.75rem; background: var(--bg-input); border: 1px solid var(--border-subtle); font-size: 0.78rem; }
.rep-pill { display: inline-flex; align-items: center; gap: 0.3rem; padding: 0.22rem 0.6rem; border-radius: 9999px; font-size: 0.7rem; font-weight: 800; background: rgba(56, 189, 248, 0.14); color: #0284C7; border: 1px solid rgba(56, 189, 248, 0.35); }
.rep-pill.ok { background: rgba(16, 185, 129, 0.14); color: #059669; border-color: rgba(16, 185, 129, 0.35); }
.rep-pill.warn { background: rgba(245, 158, 11, 0.14); color: #D97706; border-color: rgba(245, 158, 11, 0.38); }
html[data-surface="dark"] .rep-pill,
html[data-surface="slate"] .rep-pill { color: #7DD3FC; }
html[data-surface="dark"] .rep-pill.ok,
html[data-surface="slate"] .rep-pill.ok { color: #6EE7B7; }
html[data-surface="dark"] .rep-pill.warn,
html[data-surface="slate"] .rep-pill.warn { color: #FCD34D; }
.rep-empty { text-align: center; padding: 1.4rem 1rem; font-size: 0.8rem; color: var(--text-muted); }
`;

function ensureReportesStyles() {
  if (typeof document === 'undefined') return;
  if (document.getElementById(REPORTES_STYLE_ID)) return;
  const styleEl = document.createElement('style');
  styleEl.id = REPORTES_STYLE_ID;
  styleEl.textContent = REPORTES_CSS;
  document.head.appendChild(styleEl);
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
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
  if (!fromDate && !toDate) return true;
  const d = extractIsoDatePart(isoDateStr);
  if (!d) return false;
  if (fromDate && d < fromDate) return false;
  if (toDate && d > toDate) return false;
  return true;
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

function getOrderBalance(order) {
  if (isB2BOrder(order)) {
    return isB2BPaid(order) ? 0 : getOrderAmount(order);
  }
  if (order?.saldoPendiente !== undefined || order?.saldo !== undefined) {
    return Math.max(0, roundMXN(order.saldoPendiente ?? order.saldo));
  }
  const total = getOrderAmount(order);
  const anticipo = roundMXN(order?.anticipo ?? order?.abono ?? 0);
  return Math.max(0, roundMXN(total - anticipo));
}

function getOrderSuppliesSummary(order) {
  if (Array.isArray(order?.insumos) && order.insumos.length > 0) {
    const items = order.insumos
      .filter((it) => it?.concepto || Number(it?.costo) > 0)
      .map((it) => `${it.concepto || 'Pieza'} (${formatMXN(it.costo || 0)})`);
    if (items.length > 0) return items.join(' + ');
  }
  const partCost = getOrderPartCost(order);
  if (partCost > 0) {
    const label = String(order?.servicioSolicitado || order?.pieza || 'Pieza / Refacción').trim();
    return `${label} (${formatMXN(partCost)})`;
  }
  return String(
    order?.servicioSolicitado || order?.pieza || order?.refaccion || order?.fallaReportada || '—'
  ).trim();
}

function getOrderNetProfit(order) {
  const total = getOrderAmount(order);
  const partCost = getOrderPartCost(order);
  return roundMXN(total - partCost);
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

function getB2BRowTotal(order) {
  return getOrderAmount(order);
}

function getSaleTotal(sale) {
  return roundMXN(sale?.total ?? sale?.totalMXN ?? sale?.monto ?? 0);
}

function getMovementAmount(mov) {
  return roundMXN(mov?.monto ?? mov?.amount ?? mov?.total ?? 0);
}

function isExpenseMovement(mov) {
  const tipo = String(mov?.tipo || mov?.type || mov?.direccion || '').trim().toLowerCase();
  return ['egreso', 'salida', 'retiro', 'gasto', 'expense', 'out'].includes(tipo);
}

function escapeCsvCell(val) {
  const text = String(val ?? '');
  if (/[",\n\r]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

function triggerDownload(filename, content, mimeType) {
  if (typeof document === 'undefined' || typeof Blob === 'undefined') return;
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function exportTableAsCsv(filenameBase, headers, rows) {
  const bom = '\uFEFF';
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((r) => r.map(escapeCsvCell).join(','))
  ];
  triggerDownload(`${filenameBase}.csv`, bom + lines.join('\r\n'), 'text/csv;charset=utf-8;');
}

function exportTableAsExcel(filenameBase, title, subtitle, headers, rows, footerRow = []) {
  const htmlTable = `
    <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
    <head><meta charset="UTF-8" /></head>
    <body>
      <h2>${escapeHtml(title)}</h2>
      <p>${escapeHtml(subtitle)}</p>
      <table border="1" cellspacing="0" cellpadding="5">
        <thead>
          <tr style="background:#EFEFEF;">${headers.map((h) => `<th>${escapeHtml(h)}</th>`).join('')}</tr>
        </thead>
        <tbody>
          ${rows
            .map((r) => `<tr>${r.map((c) => `<td>${escapeHtml(c)}</td>`).join('')}</tr>`)
            .join('')}
        </tbody>
        ${
          footerRow.length > 0
            ? `<tfoot><tr style="background:#F7F7F7;">${footerRow
                .map((c) => `<td><strong>${escapeHtml(c)}</strong></td>`)
                .join('')}</tr></tfoot>`
            : ''
        }
      </table>
    </body>
    </html>
  `;
  triggerDownload(`${filenameBase}.xls`, htmlTable, 'application/vnd.ms-excel;charset=utf-8;');
}

function openPrintablePdfReport(title, subtitle, headers, rows, footerRow = []) {
  if (typeof window === 'undefined') return false;
  const win = window.open('', '_blank', 'width=1050,height=740');
  if (!win) return false;

  const fechaImpresion = new Date().toLocaleString('es-MX');

  win.document.write(`
    <!DOCTYPE html>
    <html lang="es-MX">
    <head>
      <meta charset="UTF-8" />
      <title>${escapeHtml(title)}</title>
      <style>
        body { font-family: system-ui, -apple-system, sans-serif; color: #111827; padding: 24px; }
        .doc-head { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #111827; padding-bottom: 12px; margin-bottom: 16px; }
        h1 { margin: 0 0 4px 0; font-size: 19px; }
        p { margin: 0; font-size: 12px; color: #374151; }
        table { width: 100%; border-collapse: collapse; font-size: 11px; margin-top: 8px; }
        th, td { border: 1px solid #9CA3AF; padding: 6px 8px; text-align: left; }
        th { background: #F3F4F6; font-weight: 800; color: #111827; }
        tfoot td { background: #E5E7EB; font-weight: 900; font-size: 12px; }
        .sign-box { margin-top: 36px; display: flex; justify-content: space-between; gap: 40px; font-size: 11px; color: #374151; }
        .sign-line { flex: 1; border-top: 1px solid #4B5563; padding-top: 6px; text-align: center; }
        @media print { .no-print { display: none; } }
      </style>
    </head>
    <body>
      <div class="no-print" style="margin-bottom:14px;">
        <button onclick="window.print()" style="padding:8px 16px;font-weight:700;cursor:pointer;background:#111827;color:#FFF;border:none;border-radius:6px;">
          Imprimir / Guardar PDF
        </button>
      </div>
      <div class="doc-head">
        <div>
          <h1>${escapeHtml(title)}</h1>
          <p>${escapeHtml(subtitle)}</p>
        </div>
        <div style="text-align:right;font-size:11px;color:#4B5563;">
          <strong>Fecha de emisión:</strong><br/>${escapeHtml(fechaImpresion)}
        </div>
      </div>
      <table>
        <thead><tr>${headers.map((h) => `<th>${escapeHtml(h)}</th>`).join('')}</tr></thead>
        <tbody>
          ${rows
            .map((r) => `<tr>${r.map((c) => `<td>${escapeHtml(c)}</td>`).join('')}</tr>`)
            .join('')}
        </tbody>
        ${
          footerRow.length > 0
            ? `<tfoot><tr>${footerRow.map((c) => `<td>${escapeHtml(c)}</td>`).join('')}</tr></tfoot>`
            : ''
        }
      </table>
      <div class="sign-box">
        <div class="sign-line">Entrega · Taller RedOne</div>
        <div class="sign-line">Recibe de Conformidad · Tienda Aliada</div>
      </div>
    </body>
    </html>
  `);
  win.document.close();
  win.focus();
  return true;
}

function notifyRedOne(msg, type = 'info') {
  if (typeof window !== 'undefined' && window.RedOne && typeof window.RedOne.toast === 'function') {
    window.RedOne.toast(msg, type);
  }
}

/**
 * Renderiza la vista de Reportes Financieros, Estados de Cuenta B2B y Exportación (#reportes)
 * @param {HTMLElement} container
 * @param {Object} session
 */
export async function renderReportesView(container, session = {}) {
  if (!container) return;
  ensureReportesStyles();

  const role = session?.role || 'MOSTRADOR';
  const showInternalCosts = canViewInternalCosts(role);
  const counterMode = isCounterModeActive();
  const cfg = storageAdapter.getConfig();
  const workshopName = cfg?.workshop?.nombre || 'RedOne';

  const configuredBranches = Array.isArray(cfg?.branches)
    ? cfg.branches.filter((b) => b?.activa !== false).map((b) => b.nombre).filter(Boolean)
    : [];

  const [orders, sales, cashMovements] = await Promise.all([
    storageAdapter.getAll(STORES.ORDERS),
    storageAdapter.getAll(STORES.SALES),
    storageAdapter.getAll(STORES.CASH_MOVEMENTS)
  ]);

  const rangedOrders = orders.filter((o) =>
    isWithinDateRange(o?.fecha || o?.createdAt, reportesUiState.dateFrom, reportesUiState.dateTo)
  );
  const rangedSales = sales.filter((s) =>
    isWithinDateRange(s?.fecha || s?.createdAt, reportesUiState.dateFrom, reportesUiState.dateTo)
  );
  const rangedMovements = cashMovements.filter((m) =>
    isWithinDateRange(m?.fecha || m?.createdAt, reportesUiState.dateFrom, reportesUiState.dateTo)
  );

  // Tiendas Aliadas / B2B
  const allB2BOrders = orders.filter((o) => isB2BOrder(o));
  const storeSet = new Set([
    ...configuredBranches,
    ...allB2BOrders.map((o) => getB2BStoreName(o))
  ]);
  const b2bStores = Array.from(storeSet).filter(Boolean);

  const filteredB2BOrders = rangedOrders.filter((o) => {
    if (!isB2BOrder(o)) return false;
    if (reportesUiState.b2bStore !== 'TODAS' && getB2BStoreName(o) !== reportesUiState.b2bStore) {
      return false;
    }
    const paid = isB2BPaid(o);
    if (reportesUiState.b2bPaymentFilter === 'PENDIENTES') return !paid;
    if (reportesUiState.b2bPaymentFilter === 'PAGADOS') return paid;
    return true;
  });

  const unpaidFilteredB2B = filteredB2BOrders.filter((o) => !isB2BPaid(o) && getB2BRowTotal(o) > 0);

  // Columnas limpias para entregar a la Tienda Aliada (Piezas + Mano de Obra = Total a Pagar)
  const b2bHeaders = [
    'Tienda Aliada',
    'Folio RedOne',
    'Folio Tienda',
    'Equipo (Marca / Modelo)',
    'Insumos / Piezas Utilizadas',
    'Costo Piezas (MXN)',
    'Mano de Obra (MXN)',
    'Total a Pagar (MXN)',
    'Estado'
  ];

  const b2bRows = filteredB2BOrders.map((ord) => {
    const store = getB2BStoreName(ord);
    const folioRedOne = ord?.folio || ord?.id || 'S/F';
    const folioTienda = ord?.folioTienda || ord?.folio || 'S/F';
    const equipo =
      ord?.equipoCompleto ||
      [ord?.marca, ord?.modelo, ord?.equipo, ord?.dispositivo].filter(Boolean).join(' ') ||
      '—';
    const insumosDetalle = getOrderSuppliesSummary(ord);
    const partCost = getOrderPartCost(ord);
    const laborCost = getOrderLaborCost(ord);
    const rowTotal = getB2BRowTotal(ord);
    const paidLabel = isB2BPaid(ord) ? 'Pagado' : 'Por Pagar';

    return [
      store,
      folioRedOne,
      folioTienda,
      equipo,
      insumosDetalle,
      formatMXN(partCost),
      formatMXN(laborCost),
      formatMXN(rowTotal),
      paidLabel
    ];
  });

  const b2bSumParts = sumMXN(filteredB2BOrders, (o) => getOrderPartCost(o));
  const b2bSumLabor = sumMXN(filteredB2BOrders, (o) => getOrderLaborCost(o));
  const b2bSumTotal = sumMXN(filteredB2BOrders, (o) => getB2BRowTotal(o));

  const b2bFooter = [
    'TOTAL GENERAL DEL LOTE',
    `${filteredB2BOrders.length} equipos`,
    '',
    '',
    '',
    formatMXN(b2bSumParts),
    formatMXN(b2bSumLabor),
    formatMXN(b2bSumTotal),
    ''
  ];

  // Resumen financiero y analítica general
  const ingresosMov = sumMXN(
    rangedMovements.filter((m) => !isExpenseMovement(m)),
    (m) => getMovementAmount(m)
  );
  const egresosMov = sumMXN(
    rangedMovements.filter((m) => isExpenseMovement(m)),
    (m) => getMovementAmount(m)
  );
  const ventasPosTotal = sumMXN(rangedSales, (s) => getSaleTotal(s));
  const utilidadNeta = roundMXN(ingresosMov - egresosMov);

  // Métodos de pago
  const methodTotalsMap = new Map();
  rangedMovements
    .filter((m) => !isExpenseMovement(m))
    .forEach((m) => {
      const method = String(m?.metodoPago || m?.metodo || 'Efectivo').trim() || 'Efectivo';
      const prev = methodTotalsMap.get(method) || 0;
      methodTotalsMap.set(method, roundMXN(prev + getMovementAmount(m)));
    });
  const methodRows = Array.from(methodTotalsMap.entries()).sort((a, b) => b[1] - a[1]);

  // Ranking productos POS
  const productCountMap = new Map();
  rangedSales.forEach((sale) => {
    const items = Array.isArray(sale?.items) ? sale.items : [];
    items.forEach((it) => {
      const name = String(it?.nombre || it?.concepto || it?.descripcion || 'Concepto POS').trim();
      const qty = Math.max(1, Number(it?.cantidad ?? it?.qty ?? 1));
      const cur = productCountMap.get(name) || { qty: 0, total: 0 };
      const lineTotal = roundMXN(
        it?.subtotal ?? it?.total ?? Number(it?.precioUnitario ?? it?.precio ?? 0) * qty
      );
      productCountMap.set(name, {
        qty: cur.qty + qty,
        total: roundMXN(cur.total + lineTotal)
      });
    });
  });
  const topProducts = Array.from(productCountMap.entries())
    .sort((a, b) => b[1].total - a[1].total)
    .slice(0, 6);

  // Servicios frecuentes de taller
  const serviceCountMap = new Map();
  rangedOrders.forEach((ord) => {
    const srvName = String(
      ord?.servicioSolicitado || ord?.servicio || ord?.pieza || ord?.fallaReportada || 'Reparación general'
    ).trim();
    const cur = serviceCountMap.get(srvName) || { count: 0, total: 0 };
    serviceCountMap.set(srvName, {
      count: cur.count + 1,
      total: roundMXN(cur.total + getOrderAmount(ord))
    });
  });
  const topServices = Array.from(serviceCountMap.entries())
    .sort((a, b) => b[1].count - a[1].count)
    .slice(0, 6);

  container.innerHTML = `
    <section class="rep-wrap" aria-label="Reportes Financieros y Tiendas Aliadas B2B">
      <div class="rep-head">
        <div>
          <h2 class="rep-title">Reportes y Estados de Cuenta · RedOne</h2>
          <p class="rep-sub">Desglose de piezas/insumos + mano de obra en Pesos Mexicanos ($0.00 MXN) y liquidación de lotes B2B</p>
        </div>
        <span class="rep-pill ${counterMode ? 'warn' : 'ok'}">
          <i class="fa-solid ${counterMode ? 'fa-eye-slash' : 'fa-chart-line'}" aria-hidden="true"></i>
          <span>${counterMode ? 'Modo Mostrador Activo' : 'Moneda $0.00 MXN'}</span>
        </span>
      </div>

      <!-- Rango de Fechas Global -->
      <section class="card" aria-label="Filtro de periodo">
        <div class="rep-form-grid cols-4" style="align-items:end;">
          <div class="form-group">
            <label for="rep-date-from" class="form-label"><span>Fecha desde</span></label>
            <input type="date" id="rep-date-from" class="form-input form-input-mono" value="${escapeHtml(reportesUiState.dateFrom)}" />
          </div>
          <div class="form-group">
            <label for="rep-date-to" class="form-label"><span>Fecha hasta</span></label>
            <input type="date" id="rep-date-to" class="form-input form-input-mono" value="${escapeHtml(reportesUiState.dateTo)}" />
          </div>
          <div class="rep-tabs" style="grid-column: span 2;">
            <button type="button" id="rep-tab-b2b" class="chip-btn ${reportesUiState.reportTab === 'B2B' ? 'is-selected' : ''}">
              <i class="fa-solid fa-store" aria-hidden="true"></i>
              <span>Estado de Cuenta Tiendas Aliadas (B2B)</span>
            </button>
            <button type="button" id="rep-tab-general" class="chip-btn ${reportesUiState.reportTab === 'GENERAL' ? 'is-selected' : ''}">
              <i class="fa-solid fa-chart-pie" aria-hidden="true"></i>
              <span>Analítica General y CSV</span>
            </button>
            <button type="button" id="rep-clear-dates" class="btn btn-secondary btn-sm">Todas las fechas</button>
          </div>
        </div>
      </section>

      <!-- KPIs -->
      <div class="rep-kpis">
        <article class="rep-kpi">
          <div class="rep-kpi-top">
            <span>Ingresos en Caja</span>
            <i class="fa-solid fa-arrow-trend-up text-emerald-400" aria-hidden="true"></i>
          </div>
          <div class="rep-kpi-val ok">${formatMXN(ingresosMov)}</div>
          <div class="rep-kpi-foot">${rangedMovements.filter((m) => !isExpenseMovement(m)).length} entradas en el rango</div>
        </article>

        <article class="rep-kpi">
          <div class="rep-kpi-top">
            <span>Ventas POS</span>
            <i class="fa-solid fa-cart-shopping text-sky-400" aria-hidden="true"></i>
          </div>
          <div class="rep-kpi-val sky">${formatMXN(ventasPosTotal)}</div>
          <div class="rep-kpi-foot">${rangedSales.length} ventas en el rango</div>
        </article>

        <article class="rep-kpi">
          <div class="rep-kpi-top">
            <span>Total Lote B2B Filtrado</span>
            <i class="fa-solid fa-file-invoice-dollar text-amber-400" aria-hidden="true"></i>
          </div>
          <div class="rep-kpi-val warn">${formatMXN(b2bSumTotal)}</div>
          <div class="rep-kpi-foot">${filteredB2BOrders.length} ${filteredB2BOrders.length === 1 ? 'equipo listado' : 'equipos listados'}</div>
        </article>

        ${
          showInternalCosts
            ? `
          <article class="rep-kpi">
            <div class="rep-kpi-top">
              <span>Balance / Utilidad Caja</span>
              <i class="fa-solid fa-scale-balanced text-emerald-400" aria-hidden="true"></i>
            </div>
            <div class="rep-kpi-val ${utilidadNeta >= 0 ? 'ok' : 'bad'}">${formatMXN(utilidadNeta)}</div>
            <div class="rep-kpi-foot">Egresos: ${formatMXN(egresosMov)}</div>
          </article>
        `
            : `
          <article class="rep-kpi">
            <div class="rep-kpi-top">
              <span>Privacidad de Costos</span>
              <i class="fa-solid fa-eye-slash text-amber-400" aria-hidden="true"></i>
            </div>
            <div class="rep-kpi-val warn">Oculto</div>
            <div class="rep-kpi-foot">${counterMode ? 'Modo Mostrador activo' : 'Solo administrador'}</div>
          </article>
        `
        }
      </div>

      ${
        reportesUiState.reportTab === 'B2B'
          ? `
        <!-- Informe Exportable y Cobro por Lote por Tienda Aliada / B2B -->
        <section class="card" style="display:flex;flex-direction:column;gap:0.85rem;" aria-labelledby="rep-b2b-title">
          <div class="rep-head">
            <div>
              <h3 class="card-title" id="rep-b2b-title">
                <i class="fa-solid fa-store text-amber-400" aria-hidden="true"></i>
                <span>Estado de Cuenta para Tienda Aliada / B2B</span>
              </h3>
              <p class="rep-sub">Desglose listo para imprimir o exportar: Insumos/Piezas + Mano de Obra = Total a Pagar por la tienda.</p>
            </div>
            <div class="rep-actions">
              ${
                showInternalCosts && unpaidFilteredB2B.length > 0
                  ? `
                  <button type="button" id="rep-b2b-liquidate-batch" class="btn btn-success btn-sm">
                    <i class="fa-solid fa-check-double" aria-hidden="true"></i>
                    <span>Liquidar Lote (${unpaidFilteredB2B.length} · ${formatMXN(
                      sumMXN(unpaidFilteredB2B, (o) => getB2BRowTotal(o))
                    )})</span>
                  </button>
                `
                  : ''
              }
              <button type="button" id="rep-b2b-csv" class="btn btn-secondary btn-sm">
                <i class="fa-solid fa-file-csv text-sky-400" aria-hidden="true"></i>
                <span>CSV</span>
              </button>
              <button type="button" id="rep-b2b-excel" class="btn btn-secondary btn-sm">
                <i class="fa-solid fa-file-excel text-emerald-400" aria-hidden="true"></i>
                <span>Excel</span>
              </button>
              <button type="button" id="rep-b2b-pdf" class="btn btn-primary btn-sm">
                <i class="fa-solid fa-file-pdf" aria-hidden="true"></i>
                <span>PDF / Imprimir</span>
              </button>
            </div>
          </div>

          <div class="rep-form-grid cols-2">
            <div class="form-group">
              <label for="rep-b2b-store" class="form-label"><span>Tienda Aliada</span></label>
              <select id="rep-b2b-store" class="form-select">
                <option value="TODAS" ${reportesUiState.b2bStore === 'TODAS' ? 'selected' : ''}>Todas las tiendas aliadas</option>
                ${b2bStores
                  .map(
                    (st) =>
                      `<option value="${escapeHtml(st)}" ${reportesUiState.b2bStore === st ? 'selected' : ''}>${escapeHtml(st)}</option>`
                  )
                  .join('')}
              </select>
            </div>

            <div class="form-group">
              <label for="rep-b2b-payment" class="form-label"><span>Estado de pago</span></label>
              <select id="rep-b2b-payment" class="form-select">
                <option value="PENDIENTES" ${reportesUiState.b2bPaymentFilter === 'PENDIENTES' ? 'selected' : ''}>Por Pagar (Pendientes)</option>
                <option value="PAGADOS" ${reportesUiState.b2bPaymentFilter === 'PAGADOS' ? 'selected' : ''}>Pagados</option>
                <option value="TODOS" ${reportesUiState.b2bPaymentFilter === 'TODOS' ? 'selected' : ''}>Todos los equipos B2B</option>
              </select>
            </div>
          </div>

          ${
            filteredB2BOrders.length === 0
              ? '<div class="rep-empty">No hay equipos de tiendas aliadas que coincidan con el filtro seleccionado.</div>'
              : `
            <div class="rep-table-wrap">
              <table class="rep-table">
                <thead>
                  <tr>
                    ${b2bHeaders.map((h) => `<th scope="col">${escapeHtml(h)}</th>`).join('')}
                  </tr>
                </thead>
                <tbody>
                  ${filteredB2BOrders
                    .map((ord) => {
                      const store = getB2BStoreName(ord);
                      const folioRedOne = ord?.folio || ord?.id || 'S/F';
                      const folioTienda = ord?.folioTienda || ord?.folio || 'S/F';
                      const equipo =
                        ord?.equipoCompleto ||
                        [ord?.marca, ord?.modelo, ord?.equipo, ord?.dispositivo].filter(Boolean).join(' ') ||
                        '—';
                      const insumosDetalle = getOrderSuppliesSummary(ord);
                      const partCost = getOrderPartCost(ord);
                      const laborCost = getOrderLaborCost(ord);
                      const rowTotal = getB2BRowTotal(ord);
                      const paid = isB2BPaid(ord);

                      return `
                        <tr>
                          <td style="color:var(--text-primary);font-weight:700;">${escapeHtml(store)}</td>
                          <td class="font-mono text-sky-400">${escapeHtml(folioRedOne)}</td>
                          <td class="font-mono">${escapeHtml(folioTienda)}</td>
                          <td style="color:var(--text-primary);font-weight:600;">${escapeHtml(equipo)}</td>
                          <td>${escapeHtml(insumosDetalle)}</td>
                          <td class="font-mono">${formatMXN(partCost)}</td>
                          <td class="font-mono">${formatMXN(laborCost)}</td>
                          <td class="font-mono text-emerald-400" style="font-weight:800;">${formatMXN(rowTotal)}</td>
                          <td><span class="rep-pill ${paid ? 'ok' : 'warn'}">${paid ? 'Pagado' : 'Por Pagar'}</span></td>
                        </tr>
                      `;
                    })
                    .join('')}
                </tbody>
                <tfoot>
                  <tr>
                    ${b2bFooter.map((cell) => `<td class="font-mono">${escapeHtml(cell)}</td>`).join('')}
                  </tr>
                </tfoot>
              </table>
            </div>
          `
          }
        </section>
      `
          : `
        <!-- Analítica General y Exportación CSV -->
        <section class="card" style="display:flex;flex-direction:column;gap:0.85rem;" aria-labelledby="rep-general-title">
          <div class="rep-head">
            <div>
              <h3 class="card-title" id="rep-general-title">
                <i class="fa-solid fa-file-csv text-sky-400" aria-hidden="true"></i>
                <span>Analítica Operativa y Exportación CSV</span>
              </h3>
              <p class="rep-sub">Métodos de pago, ranking de productos POS y exportación completa con desglose de refacciones y utilidades.</p>
            </div>
            <div class="rep-actions">
              <button type="button" id="rep-export-orders-csv" class="btn btn-primary btn-sm">
                <i class="fa-solid fa-download" aria-hidden="true"></i>
                <span>CSV Órdenes + Costos</span>
              </button>
              <button type="button" id="rep-export-sales-csv" class="btn btn-secondary btn-sm">
                <i class="fa-solid fa-download" aria-hidden="true"></i>
                <span>CSV Ventas POS</span>
              </button>
            </div>
          </div>

          <div class="rep-grid-2">
            <div class="card" style="background:var(--bg-input);">
              <h4 class="card-title" style="font-size:0.86rem;">Ingresos por Método de Pago</h4>
              ${
                methodRows.length === 0
                  ? '<div class="rep-empty">Sin entradas registradas en el rango.</div>'
                  : `<div class="rep-list">${methodRows
                      .map(
                        ([method, amt]) => `
                      <div class="rep-row">
                        <strong style="color:var(--text-primary);">${escapeHtml(method)}</strong>
                        <span class="font-mono text-emerald-400" style="font-weight:800;">${formatMXN(amt)}</span>
                      </div>
                    `
                      )
                      .join('')}</div>`
              }
            </div>

            <div class="card" style="background:var(--bg-input);">
              <h4 class="card-title" style="font-size:0.86rem;">Ranking Productos POS</h4>
              ${
                topProducts.length === 0
                  ? '<div class="rep-empty">Sin ventas POS en el rango.</div>'
                  : `<div class="rep-list">${topProducts
                      .map(
                        ([prod, info]) => `
                      <div class="rep-row">
                        <div>
                          <div style="font-weight:700;color:var(--text-primary);">${escapeHtml(prod)}</div>
                          <div class="rep-sub">${info.qty} ${info.qty === 1 ? 'unidad' : 'unidades'}</div>
                        </div>
                        <span class="font-mono text-sky-400" style="font-weight:800;">${formatMXN(info.total)}</span>
                      </div>
                    `
                      )
                      .join('')}</div>`
              }
            </div>
          </div>

          <div class="card" style="background:var(--bg-input);">
            <h4 class="card-title" style="font-size:0.86rem;">Servicios de Taller Más Frecuentes</h4>
            ${
              topServices.length === 0
                ? '<div class="rep-empty">Sin órdenes en el rango.</div>'
                : `<div class="rep-list">${topServices
                    .map(
                      ([srv, info]) => `
                    <div class="rep-row">
                      <div>
                        <div style="font-weight:700;color:var(--text-primary);">${escapeHtml(srv)}</div>
                        <div class="rep-sub">${info.count} ${info.count === 1 ? 'orden' : 'órdenes'}</div>
                      </div>
                      <span class="font-mono text-emerald-400" style="font-weight:800;">${formatMXN(info.total)}</span>
                    </div>
                  `
                    )
                    .join('')}</div>`
            }
          </div>
        </section>
      `
      }
    </section>
  `;

  // Eventos de filtros
  container.querySelector('#rep-date-from')?.addEventListener('change', (e) => {
    reportesUiState.dateFrom = e.target.value;
    renderReportesView(container, session);
  });

  container.querySelector('#rep-date-to')?.addEventListener('change', (e) => {
    reportesUiState.dateTo = e.target.value;
    renderReportesView(container, session);
  });

  container.querySelector('#rep-clear-dates')?.addEventListener('click', () => {
    reportesUiState.dateFrom = '';
    reportesUiState.dateTo = '';
    renderReportesView(container, session);
  });

  container.querySelector('#rep-tab-b2b')?.addEventListener('click', () => {
    reportesUiState.reportTab = 'B2B';
    renderReportesView(container, session);
  });

  container.querySelector('#rep-tab-general')?.addEventListener('click', () => {
    reportesUiState.reportTab = 'GENERAL';
    renderReportesView(container, session);
  });

  container.querySelector('#rep-b2b-store')?.addEventListener('change', (e) => {
    reportesUiState.b2bStore = e.target.value;
    renderReportesView(container, session);
  });

  container.querySelector('#rep-b2b-payment')?.addEventListener('change', (e) => {
    reportesUiState.b2bPaymentFilter = e.target.value;
    renderReportesView(container, session);
  });

  // Liquidar lote completo B2B y actualizar estado a PAGADO en Caja y Tiendas Aliadas
  container.querySelector('#rep-b2b-liquidate-batch')?.addEventListener('click', async () => {
    if (unpaidFilteredB2B.length === 0) return;
    const ids = unpaidFilteredB2B.map((o) => o.id).filter(Boolean);
    try {
      const { totalCobrado } = await markAllyOrdersAsPaid(ids, 'EFECTIVO', session);
      notifyRedOne(
        `Lote liquidado (${ids.length} equipos · ${formatMXN(totalCobrado)}) registrado en Caja como PAGADO.`,
        'success'
      );
      renderReportesView(container, session);
    } catch (err) {
      notifyRedOne(`No se pudo liquidar el lote: ${err.message}`, 'error');
    }
  });

  // Exportaciones B2B (CSV, Excel y PDF Imprimible con Piezas + Mano de Obra = Total)
  const b2bFileBase = `RedOne-EstadoCuenta-${(reportesUiState.b2bStore || 'Todas').replace(/\s+/g, '_')}`;
  const b2bTitle = `${workshopName} · Estado de Cuenta Tienda Aliada (${reportesUiState.b2bStore})`;
  const b2bSubtitle = `Moneda: Pesos Mexicanos ($0.00 MXN) · Equipos: ${filteredB2BOrders.length} · Piezas: ${formatMXN(
    b2bSumParts
  )} + Mano de Obra: ${formatMXN(b2bSumLabor)} = Total a Pagar: ${formatMXN(b2bSumTotal)}`;

  container.querySelector('#rep-b2b-csv')?.addEventListener('click', () => {
    if (b2bRows.length === 0) {
      notifyRedOne('No hay registros B2B para exportar.', 'warning');
      return;
    }
    exportTableAsCsv(b2bFileBase, b2bHeaders, [...b2bRows, b2bFooter]);
    notifyRedOne('Estado de cuenta B2B descargado en CSV.', 'success');
  });

  container.querySelector('#rep-b2b-excel')?.addEventListener('click', () => {
    if (b2bRows.length === 0) {
      notifyRedOne('No hay registros B2B para exportar.', 'warning');
      return;
    }
    exportTableAsExcel(b2bFileBase, b2bTitle, b2bSubtitle, b2bHeaders, b2bRows, b2bFooter);
    notifyRedOne('Estado de cuenta B2B descargado en Excel.', 'success');
  });

  container.querySelector('#rep-b2b-pdf')?.addEventListener('click', () => {
    if (b2bRows.length === 0) {
      notifyRedOne('No hay registros B2B para imprimir o guardar en PDF.', 'warning');
      return;
    }
    const opened = openPrintablePdfReport(b2bTitle, b2bSubtitle, b2bHeaders, b2bRows, b2bFooter);
    if (!opened) {
      notifyRedOne('Permite las ventanas emergentes para abrir el PDF imprimible.', 'warning');
    }
  });

  // Exportaciones CSV Generales con desglose de costos e insumos
  container.querySelector('#rep-export-orders-csv')?.addEventListener('click', () => {
    const headers = showInternalCosts
      ? [
          'Folio',
          'Fecha',
          'Cliente / Tienda',
          'Equipo',
          'Servicio',
          'Insumos / Piezas',
          'Costo Piezas (MXN)',
          'Mano de Obra (MXN)',
          'Precio Total (MXN)',
          'Utilidad Neta (MXN)',
          'Saldo (MXN)',
          'Estado'
        ]
      : ['Folio', 'Fecha', 'Cliente / Tienda', 'Equipo', 'Servicio', 'Estado', 'Total (MXN)', 'Saldo (MXN)'];

    const rows = rangedOrders.map((o) => {
      const partCost = getOrderPartCost(o);
      const laborCost = getOrderLaborCost(o);
      const total = getOrderAmount(o);
      const netProfit = getOrderNetProfit(o);

      if (showInternalCosts) {
        return [
          o?.folio || o?.id || 'S/F',
          extractIsoDatePart(o?.fecha || o?.createdAt) || '',
          isB2BOrder(o) ? getB2BStoreName(o) : o?.clienteNombre || o?.cliente || 'General',
          o?.equipoCompleto || [o?.marca, o?.modelo, o?.equipo].filter(Boolean).join(' ') || 'Equipo',
          o?.servicioSolicitado || o?.servicio || 'Reparación',
          getOrderSuppliesSummary(o),
          formatMXN(partCost),
          formatMXN(laborCost),
          formatMXN(total),
          formatMXN(netProfit),
          formatMXN(getOrderBalance(o)),
          o?.estado || 'Recibido'
        ];
      }

      return [
        o?.folio || o?.id || 'S/F',
        extractIsoDatePart(o?.fecha || o?.createdAt) || '',
        isB2BOrder(o) ? getB2BStoreName(o) : o?.clienteNombre || o?.cliente || 'General',
        o?.equipoCompleto || [o?.marca, o?.modelo, o?.equipo].filter(Boolean).join(' ') || 'Equipo',
        o?.servicioSolicitado || o?.servicio || 'Reparación',
        o?.estado || 'Recibido',
        formatMXN(total),
        formatMXN(getOrderBalance(o))
      ];
    });

    exportTableAsCsv('RedOne-Ordenes-Desglose-MXN', headers, rows);
    notifyRedOne('CSV de órdenes con desglose de costos e insumos descargado.', 'success');
  });

  container.querySelector('#rep-export-sales-csv')?.addEventListener('click', () => {
    const headers = ['ID Venta', 'Fecha', 'Método', 'Total (MXN)'];
    const rows = rangedSales.map((s) => [
      s?.id || '',
      extractIsoDatePart(s?.fecha || s?.createdAt) || '',
      s?.metodoPago || s?.metodo || 'Efectivo',
      formatMXN(getSaleTotal(s))
    ]);
    exportTableAsCsv('RedOne-Ventas-POS-MXN', headers, rows);
    notifyRedOne('CSV de ventas POS descargado.', 'success');
  });
}

registerRoute('reportes', renderReportesView);

export default {
  renderReportesView
};
