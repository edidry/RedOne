/**
 * ============================================================================
 * REDONE V5.0 — PUNTO DE VENTA (POS: BÚSQUEDA BAJO DEMANDA + VENTA LIBRE)
 * Archivo: js/modules/pos/posView.js
 * ============================================================================
 * - Catálogo de inventario oculto por defecto para evitar scroll interminable
 *   en celular; muestra resultados al instante al escribir código numérico,
 *   nombre/modelo, elegir categoría o pulsar "Ver todo el catálogo".
 * - Integra el botón flotante de Inventario Rápido (arrastrable) para buscar
 *   y agregar piezas/accesorios (case, cargadores, cables, audífonos) directo
 *   al carrito de venta.
 * - Tarjeta de Venta Libre contraída por defecto; se despliega al pulsar su
 *   botón para agregar conceptos sin alta previa en almacén.
 * - Selector de descuento por botones de porcentaje (0%, 10%, 15%, 20%, 30%,
 *   50%, 100%) o captura manual de porcentaje, calculado en $0.00 MXN.
 * - Ticket térmico real (58mm / 80mm) optimizado para Android y Bluetooth sin
 *   ventanas emergentes ni márgenes extra.
 * - Envío de comprobante/ticket de venta por WhatsApp con teléfono opcional.
 * - Exclusivo Administrador: eliminación/cancelación de ventas registradas con
 *   devolución automática de stock al inventario y limpieza de movimiento en Caja.
 * - Sincroniza ventas creadas o eliminadas con la nube (incluyendo ajustes
 *   de stock vinculados), manteniendo el inventario completo/masivo manual.
 * - Compatible con todas las Bases Visuales (Blanco Puro, Negro Carbono,
 *   Gris Pizarra y Crema) y con cualquier Color de Tema (--theme-accent).
 * - Respeta Modo Mostrador ocultando costos internos, utilidades y controles
 *   de borrado administrativo.
 * - Moneda estricta: Pesos Mexicanos ($0.00 MXN). Marca limpia: RedOne.
 */

import { registerRoute } from '../../core/router.js';
import { canViewInternalCosts, isAdmin } from '../../core/permissions.js';
import { storageAdapter, STORES } from '../../services/storageAdapter.js';
import {
  formatMXN,
  recordCashMovement
} from '../../services/orderService.js';
import {
  mountInventoryQuickPicker,
  unmountInventoryQuickPicker
} from '../../services/inventoryQuickPicker.js';
import { cloudSyncService } from '../../services/cloudSyncService.js';

const DISCOUNT_PRESETS = [0, 10, 15, 20, 30, 50, 100];
const POS_PRINT_STYLE_ID = 'redone-pos-thermal-print-style-v2';

function ensurePosThermalPrintStyles() {
  if (typeof document === 'undefined') return;
  if (document.getElementById(POS_PRINT_STYLE_ID)) return;

  const styleEl = document.createElement('style');
  styleEl.id = POS_PRINT_STYLE_ID;
  styleEl.textContent = `
    .pos-thermal-paper {
      background: #FFFFFF;
      color: #000000;
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace;
      margin: 0 auto;
      box-sizing: border-box;
      overflow-wrap: anywhere;
      word-break: break-word;
    }
    .pos-thermal-paper.pos-paper-58mm {
      width: 48mm;
      max-width: 48mm;
      padding: 1.5mm;
      font-size: 9.5px;
    }
    .pos-thermal-paper.pos-paper-80mm {
      width: 72mm;
      max-width: 72mm;
      padding: 2mm;
      font-size: 10.5px;
    }
    .pos-kv-table {
      width: 100%;
      table-layout: fixed;
      border-collapse: collapse;
    }
    .pos-kv-table td {
      vertical-align: top;
      padding: 1px 0;
    }
    .pos-kv-val {
      text-align: right;
      white-space: nowrap;
      padding-left: 4px;
    }

    @media print {
      @page {
        size: 58mm auto;
        margin: 0;
      }

      body.pos-printing-active,
      html:has(body.pos-printing-active) {
        width: 58mm !important;
        min-width: 58mm !important;
        max-width: 58mm !important;
        margin: 0 !important;
        padding: 0 !important;
        background: #FFFFFF !important;
        color: #000000 !important;
        overflow: visible !important;
      }

      body.pos-printing-active > *:not(#ticket-modal-root):not(#pos-sale-ticket-overlay) {
        display: none !important;
      }

      body.pos-printing-active #ticket-modal-root {
        position: static !important;
        inset: auto !important;
        width: 58mm !important;
        max-width: 58mm !important;
        margin: 0 !important;
        padding: 0 !important;
        background: #FFFFFF !important;
        display: block !important;
      }

      body.pos-printing-active #pos-sale-ticket-overlay {
        position: static !important;
        inset: auto !important;
        width: 58mm !important;
        max-width: 58mm !important;
        height: auto !important;
        max-height: none !important;
        padding: 0 !important;
        margin: 0 !important;
        background: #FFFFFF !important;
        backdrop-filter: none !important;
        overflow: visible !important;
        display: block !important;
      }

      body.pos-printing-active #pos-sale-ticket-overlay > div {
        max-width: 58mm !important;
        width: 58mm !important;
        padding: 0 !important;
        margin: 0 !important;
        border: none !important;
        border-radius: 0 !important;
        box-shadow: none !important;
        background: #FFFFFF !important;
      }

      body.pos-printing-active #pos-ticket-modal-header,
      body.pos-printing-active #pos-ticket-modal-footer {
        display: none !important;
      }

      body.pos-printing-active #pos-ticket-scroll-wrap {
        background: #FFFFFF !important;
        border: none !important;
        border-radius: 0 !important;
        padding: 0 !important;
        margin: 0 !important;
        max-height: none !important;
        overflow: visible !important;
        display: block !important;
      }

      body.pos-printing-active #pos-ticket-paper,
      body.pos-printing-active #pos-ticket-paper.pos-paper-58mm,
      body.pos-printing-active #pos-ticket-paper.pos-paper-80mm {
        width: 48mm !important;
        max-width: 48mm !important;
        margin: 0 auto !important;
        padding: 1mm 0 !important;
        border-radius: 0 !important;
        box-shadow: none !important;
        background: #FFFFFF !important;
        color: #000000 !important;
        box-sizing: border-box !important;
        transform: none !important;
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

function roundMXN(val) {
  const num = Number(val);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.round(num * 100) / 100;
}

function clampPercent(val) {
  const num = Number(val);
  if (!Number.isFinite(num) || num <= 0) return 0;
  if (num >= 100) return 100;
  return Math.round(num * 100) / 100;
}

function generateSaleFolio(existingSales) {
  const count = Array.isArray(existingSales) ? existingSales.length : 0;
  let maxNum = count;
  existingSales.forEach((s) => {
    const match = String(s.folio || '').match(/(\d+)$/);
    if (match) {
      const parsed = Number(match[1]);
      if (Number.isFinite(parsed) && parsed > maxNum) maxNum = parsed;
    }
  });
  return `VTA-${String(maxNum + 1).padStart(4, '0')}`;
}

function sanitizePhoneMX(rawPhone) {
  const digits = String(rawPhone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) return `52${digits}`;
  if (digits.length === 12 && digits.startsWith('52')) return digits;
  if (digits.length === 13 && digits.startsWith('521')) return `52${digits.slice(3)}`;
  return digits;
}

function buildSaleWhatsAppUrl(sale, overridePhone = '') {
  const cfg = storageAdapter.getConfig();
  const workshopName = cfg.workshop?.nombre || 'RedOne';
  const workshopPhone = cfg.workshop?.telefono || '';
  const fechaStr = sale.fecha
    ? new Date(sale.fecha).toLocaleString('es-MX', { dateStyle: 'short', timeStyle: 'short' })
    : new Date().toLocaleString('es-MX', { dateStyle: 'short', timeStyle: 'short' });

  const itemsLines = Array.isArray(sale.items)
    ? sale.items
        .map(
          (it) =>
            `• ${it.cantidad}x ${it.nombre} — ${formatMXN(roundMXN(it.importe || it.precioUnitario * it.cantidad))}`
        )
        .join('\n')
    : '• Venta en mostrador';

  const lines = [
    `*${workshopName.toUpperCase()} — COMPROBANTE DE VENTA*`,
    `Folio: *${sale.folio || 'VTA'}*`,
    `Fecha: ${fechaStr}`,
    `Cliente: ${sale.cliente || 'Público General'}`,
    `--------------------------------`,
    itemsLines,
    `--------------------------------`,
    `Subtotal: ${formatMXN(sale.subtotal || sale.total || 0)}`
  ];

  if (roundMXN(sale.descuento) > 0) {
    lines.push(`Descuento: -${formatMXN(sale.descuento)}`);
  }

  lines.push(`*TOTAL PAGADO: ${formatMXN(sale.total || 0)}*`);
  lines.push(`Método de pago: ${sale.metodoPago || 'EFECTIVO'}`);

  if (sale.metodoPago === 'EFECTIVO' && roundMXN(sale.cambio) > 0) {
    lines.push(`Cambio entregado: ${formatMXN(sale.cambio)}`);
  }

  lines.push(`--------------------------------`);
  lines.push(`¡Gracias por tu preferencia en *${workshopName}*!`);
  if (workshopPhone) {
    lines.push(`Contacto: ${workshopPhone}`);
  }

  const encodedText = encodeURIComponent(lines.join('\n'));
  const cleanPhone = sanitizePhoneMX(overridePhone || sale.telefono || '');
  return cleanPhone
    ? `https://wa.me/${cleanPhone}?text=${encodedText}`
    : `https://wa.me/?text=${encodedText}`;
}

/**
 * Abre la vista previa e impresión térmica (58mm / 80mm) exclusiva para Venta POS
 */
function openPosSaleTicketModal(sale) {
  ensurePosThermalPrintStyles();
  const modalRoot = document.getElementById('ticket-modal-root') || document.body;
  const cfg = storageAdapter.getConfig();
  const workshopName = cfg.workshop?.nombre || 'RedOne';
  const workshopSlogan =
    cfg.workshop?.slogan || cfg.workshop?.eslogan || 'Servicio Técnico Especializado y Accesorios';
  const workshopAddress = cfg.workshop?.direccion || 'Colonia El Carmen, Ixmiquilpan, Hidalgo';
  const workshopPhone = cfg.workshop?.telefono || '';

  const fechaStr = sale.fecha
    ? new Date(sale.fecha).toLocaleString('es-MX', { dateStyle: 'short', timeStyle: 'short' })
    : new Date().toLocaleString('es-MX', { dateStyle: 'short', timeStyle: 'short' });

  let paperWidth = cfg.workshop?.ticketSize === '80mm' ? '80mm' : '58mm';

  const existingModal = document.getElementById('pos-sale-ticket-overlay');
  if (existingModal) existingModal.remove();

  const overlay = document.createElement('div');
  overlay.id = 'pos-sale-ticket-overlay';
  overlay.style.cssText =
    'position:fixed;inset:0;z-index:9998;background:rgba(9,12,18,0.82);backdrop-filter:blur(4px);display:flex;align-items:center;justify-content:center;padding:16px;overflow-y:auto;';

  const renderTicketPaper = () => {
    const paperEl = overlay.querySelector('#pos-ticket-paper');
    if (!paperEl) return;

    const itemsRowsHtml = Array.isArray(sale.items)
      ? sale.items
          .map((it) => {
            const qty = Number(it.cantidad || 1);
            const unit = roundMXN(it.precioUnitario || 0);
            const imp = roundMXN(it.importe || unit * qty);
            return `
              <div style="margin-bottom:4px;border-bottom:1px dotted #999;padding-bottom:3px;">
                <div style="font-weight:800;font-size:9.5px;color:#000;">
                  ${escapeHtml(it.nombre || 'Artículo')}
                </div>
                <table class="pos-kv-table" style="font-size:9px;color:#000;margin-top:1px;">
                  <tr>
                    <td>${qty} × ${escapeHtml(formatMXN(unit))}</td>
                    <td class="pos-kv-val"><strong>${escapeHtml(formatMXN(imp))}</strong></td>
                  </tr>
                </table>
              </div>
            `;
          })
          .join('')
      : '';

    const hasDiscount = roundMXN(sale.descuento) > 0;
    const isCash = String(sale.metodoPago || 'EFECTIVO').toUpperCase() === 'EFECTIVO';

    paperEl.className = `pos-thermal-paper pos-paper-${paperWidth}`;
    paperEl.innerHTML = `
      <div style="text-align:center;margin-bottom:6px;">
        <img
          src="assets/logo-light.png"
          alt="${escapeHtml(workshopName)}"
          style="max-height:36px;max-width:100%;object-fit:contain;margin:0 auto 4px auto;display:block;"
          onerror="this.style.display='none';var fb=this.nextElementSibling;if(fb)fb.style.display='block';"
        />
        <div style="display:none;font-weight:900;font-size:14px;color:#000;">${escapeHtml(workshopName)}</div>
        <div style="font-weight:900;font-size:11px;color:#000;">${escapeHtml(workshopName)}</div>
        <div style="font-size:9px;color:#000;line-height:1.3;">${escapeHtml(workshopSlogan)}</div>
        <div style="font-size:9px;color:#000;line-height:1.3;margin-top:2px;">${escapeHtml(workshopAddress)}</div>
        ${workshopPhone ? `<div style="font-size:9px;color:#000;font-weight:700;margin-top:2px;">Tel / WhatsApp: ${escapeHtml(workshopPhone)}</div>` : ''}
      </div>

      <div style="border:1.5px solid #000;padding:4px;text-align:center;margin:6px 0;">
        <div style="font-weight:900;font-size:9.5px;color:#000;">TICKET DE VENTA · ${escapeHtml(sale.folio || 'VTA')}</div>
      </div>

      <div style="font-size:9.5px;color:#000;line-height:1.35;margin-bottom:6px;">
        <div><strong>Fecha:</strong> ${escapeHtml(fechaStr)}</div>
        <div><strong>Cliente:</strong> ${escapeHtml(sale.cliente || 'Público General')}</div>
        ${sale.telefono ? `<div><strong>Teléfono:</strong> ${escapeHtml(sale.telefono)}</div>` : ''}
        <div><strong>Atendió:</strong> ${escapeHtml(sale.usuario || 'Staff RedOne')}</div>
      </div>

      <div style="border-top:1px dashed #000;border-bottom:1px dashed #000;padding:5px 0;margin-bottom:6px;">
        <div style="font-size:9px;font-weight:800;text-transform:uppercase;color:#000;margin-bottom:4px;">
          Detalle de Venta
        </div>
        ${itemsRowsHtml}
      </div>

      <div style="font-size:9.5px;color:#000;line-height:1.4;">
        <table class="pos-kv-table">
          <tr>
            <td>Subtotal:</td>
            <td class="pos-kv-val"><strong>${escapeHtml(formatMXN(sale.subtotal || sale.total || 0))}</strong></td>
          </tr>
          ${
            hasDiscount
              ? `
              <tr>
                <td>Descuento:</td>
                <td class="pos-kv-val"><strong>-${escapeHtml(formatMXN(sale.descuento))}</strong></td>
              </tr>
            `
              : ''
          }
          <tr>
            <td style="font-size:11px;font-weight:900;border-top:1.5px solid #000;padding-top:3px;">TOTAL MXN:</td>
            <td class="pos-kv-val" style="font-size:11px;font-weight:900;border-top:1.5px solid #000;padding-top:3px;">${escapeHtml(formatMXN(sale.total || 0))}</td>
          </tr>
          <tr>
            <td style="font-size:9px;padding-top:2px;">Forma de pago:</td>
            <td class="pos-kv-val" style="font-size:9px;padding-top:2px;"><strong>${escapeHtml(sale.metodoPago || 'EFECTIVO')}</strong></td>
          </tr>
          ${
            isCash && roundMXN(sale.efectivoRecibido) > 0
              ? `
              <tr>
                <td style="font-size:9px;">Recibido:</td>
                <td class="pos-kv-val" style="font-size:9px;">${escapeHtml(formatMXN(sale.efectivoRecibido))}</td>
              </tr>
              <tr>
                <td style="font-size:9px;font-weight:700;">Cambio:</td>
                <td class="pos-kv-val" style="font-size:9px;font-weight:700;">${escapeHtml(formatMXN(sale.cambio || 0))}</td>
              </tr>
            `
              : ''
          }
        </table>
      </div>

      <div style="border-top:1px dashed #000;margin-top:8px;padding-top:6px;text-align:center;font-size:8.5px;color:#000;line-height:1.3;">
        <div style="font-weight:800;">¡Gracias por tu compra en ${escapeHtml(workshopName)}!</div>
        <div>Precios expresados en Pesos Mexicanos (MXN).</div>
        <div>Conserve este ticket para cualquier aclaración.</div>
      </div>
    `;
  };

  overlay.innerHTML = `
    <div style="width:100%;max-width:440px;background:var(--bg-card);border:1px solid var(--border-subtle);border-radius:18px;padding:18px;box-shadow:0 24px 60px rgba(0,0,0,0.55);color:var(--text-primary);">
      <div id="pos-ticket-modal-header" style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:14px;">
        <div style="display:flex;align-items:center;gap:8px;">
          <i class="fa-solid fa-print theme-text" style="font-size:16px;" aria-hidden="true"></i>
          <strong style="font-size:14px;font-weight:900;">Ticket de Venta · ${escapeHtml(sale.folio || 'VTA')}</strong>
        </div>

        <div style="display:flex;align-items:center;gap:6px;">
          <button type="button" data-ticket-width="58mm" class="btn btn-sm ${paperWidth === '58mm' ? 'btn-primary' : 'btn-secondary'}">58mm</button>
          <button type="button" data-ticket-width="80mm" class="btn btn-sm ${paperWidth === '80mm' ? 'btn-primary' : 'btn-secondary'}">80mm</button>
          <button type="button" id="btn-close-pos-ticket" class="btn btn-secondary btn-sm btn-icon-only" aria-label="Cerrar">
            <i class="fa-solid fa-xmark" aria-hidden="true"></i>
          </button>
        </div>
      </div>

      <div id="pos-ticket-scroll-wrap" style="background:var(--bg-input);border:1px solid var(--border-subtle);border-radius:14px;padding:16px;display:flex;justify-content:center;max-height:62vh;overflow-y:auto;">
        <div id="pos-ticket-paper" class="pos-thermal-paper pos-paper-${paperWidth}"></div>
      </div>

      <div id="pos-ticket-modal-footer" style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:14px;">
        <button type="button" id="btn-cancel-pos-ticket" class="btn btn-secondary w-full">Cerrar</button>
        <button type="button" id="btn-exec-print-pos-ticket" class="btn btn-primary w-full">
          <i class="fa-solid fa-print" aria-hidden="true"></i>
          <span>Imprimir Ticket</span>
        </button>
      </div>
    </div>
  `;

  modalRoot.appendChild(overlay);
  renderTicketPaper();

  overlay.querySelectorAll('[data-ticket-width]').forEach((btn) => {
    btn.addEventListener('click', () => {
      paperWidth = btn.getAttribute('data-ticket-width') || '58mm';
      overlay.querySelectorAll('[data-ticket-width]').forEach((b) => {
        const active = b === btn;
        b.classList.toggle('btn-primary', active);
        b.classList.toggle('btn-secondary', !active);
      });
      renderTicketPaper();
    });
  });

  const cleanupPrintClass = () => {
    document.body.classList.remove('pos-printing-active');
  };

  const closeModal = () => {
    cleanupPrintClass();
    window.removeEventListener('afterprint', cleanupPrintClass);
    overlay.remove();
  };

  window.addEventListener('afterprint', cleanupPrintClass);

  overlay.querySelector('#btn-close-pos-ticket')?.addEventListener('click', closeModal);
  overlay.querySelector('#btn-cancel-pos-ticket')?.addEventListener('click', closeModal);
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) closeModal();
  });

  overlay.querySelector('#btn-exec-print-pos-ticket')?.addEventListener('click', () => {
    document.body.classList.add('pos-printing-active');
    window.print();
    setTimeout(cleanupPrintClass, 1500);
  });
}

export async function renderPosView(container, session) {
  const showInternalCosts = canViewInternalCosts(session?.role);
  const userIsAdmin = isAdmin(session?.role);
  const canDeleteSales = userIsAdmin && showInternalCosts;

  let inventoryItems = await storageAdapter.getAll(STORES.INVENTORY);
  let salesHistory = await storageAdapter.getAll(STORES.SALES);
  salesHistory.sort((a, b) => new Date(b.fecha || b.createdAt || 0) - new Date(a.fecha || a.createdAt || 0));

  let searchQuery = '';
  let categoryFilter = 'NINGUNA'; // 'NINGUNA' (oculto por defecto) | 'TODOS' | Categoría específica
  let showAllCatalog = false;
  let cart = []; // { uid, isFreeSale, inventoryId, codigoNumerico, nombre, categoria, costoUnitario, precioUnitario, cantidad, maxStock }
  let discountPercent = 0;
  let paymentMethod = 'EFECTIVO';
  let cashReceived = 0;
  let customerName = 'Público General';
  let customerPhone = '';
  let lastCompletedSale = null;
  let isFreeSaleExpanded = false;

  const getAvailableCategories = () => {
    const set = new Set();
    inventoryItems.forEach((item) => {
      if (item.categoria) set.add(String(item.categoria).trim());
    });
    return Array.from(set);
  };

  const isCatalogActivated = () => {
    return (
      showAllCatalog ||
      searchQuery.trim().length > 0 ||
      (categoryFilter !== 'NINGUNA' && categoryFilter !== '')
    );
  };

  const getFilteredInventory = () => {
    if (!isCatalogActivated()) return [];

    const q = searchQuery.trim().toLowerCase();
    const isNumericSearch = /^\d+$/.test(q);

    const filtered = inventoryItems.filter((item) => {
      if (
        categoryFilter !== 'NINGUNA' &&
        categoryFilter !== 'TODOS' &&
        String(item.categoria || '').trim() !== categoryFilter
      ) {
        return false;
      }
      if (!q) return true;

      const codeStr = String(item.codigoNumerico || item.codigo || '').toLowerCase();
      const nameStr = String(item.nombre || '').toLowerCase();
      const compStr = String(item.compatibilidad || '').toLowerCase();
      const catStr = String(item.categoria || '').toLowerCase();

      if (isNumericSearch) {
        return codeStr.startsWith(q) || codeStr.includes(q);
      }

      return (
        codeStr.includes(q) ||
        nameStr.includes(q) ||
        compStr.includes(q) ||
        catStr.includes(q)
      );
    });

    if (isNumericSearch) {
      filtered.sort((a, b) => {
        const ca = String(a.codigoNumerico || a.codigo || '');
        const cb = String(b.codigoNumerico || b.codigo || '');
        if (ca === q && cb !== q) return -1;
        if (cb === q && ca !== q) return 1;
        const aStarts = ca.startsWith(q) ? 0 : 1;
        const bStarts = cb.startsWith(q) ? 0 : 1;
        if (aStarts !== bStarts) return aStarts - bStarts;
        return Number(ca || 999999) - Number(cb || 999999);
      });
    }

    return filtered;
  };

  const addInventoryItemToCart = (item) => {
    const stockDispon = Number(item.stock ?? 0);
    if (stockDispon <= 0) {
      window.RedOne?.toast?.(`Sin existencias disponibles para "${item.nombre}".`, 'warning');
      return;
    }

    const existingIndex = cart.findIndex((c) => !c.isFreeSale && c.inventoryId === item.id);
    if (existingIndex !== -1) {
      if (cart[existingIndex].cantidad + 1 > stockDispon) {
        window.RedOne?.toast?.(`Stock máximo alcanzado (${stockDispon} disponibles).`, 'warning');
        return;
      }
      cart[existingIndex].cantidad += 1;
    } else {
      cart.push({
        uid: `INV-${item.id}`,
        isFreeSale: false,
        inventoryId: item.id,
        codigoNumerico: String(item.codigoNumerico || item.codigo || 'S/N'),
        nombre: String(item.nombre || 'Artículo'),
        categoria: String(item.categoria || 'Accesorios'),
        costoUnitario: roundMXN(item.costoCompra || item.costo || 0),
        precioUnitario: roundMXN(item.precioPublico || item.precio || 0),
        cantidad: 1,
        maxStock: stockDispon
      });
    }

    renderCart();
  };

  const computeTotals = () => {
    const subtotal = roundMXN(
      cart.reduce((acc, line) => acc + roundMXN(line.precioUnitario * line.cantidad), 0)
    );
    const totalCost = roundMXN(
      cart.reduce((acc, line) => acc + roundMXN(line.costoUnitario * line.cantidad), 0)
    );
    const pct = clampPercent(discountPercent);
    const appliedDiscount = Math.min(subtotal, roundMXN((subtotal * pct) / 100));
    const total = Math.max(0, roundMXN(subtotal - appliedDiscount));
    const netProfit = Math.round((total - totalCost) * 100) / 100;
    const change =
      paymentMethod === 'EFECTIVO' && cashReceived > total
        ? roundMXN(cashReceived - total)
        : 0;

    return {
      subtotal,
      totalCost,
      discountPercent: pct,
      appliedDiscount,
      total,
      netProfit,
      change
    };
  };

  const syncFreeSaleAccordionUI = () => {
    const bodyEl = container.querySelector('#pos-free-sale-body');
    const chevronEl = container.querySelector('#pos-free-sale-chevron');
    const toggleBtn = container.querySelector('#btn-toggle-free-sale');

    if (bodyEl) {
      bodyEl.classList.toggle('hidden', !isFreeSaleExpanded);
    }
    if (chevronEl) {
      chevronEl.style.transform = isFreeSaleExpanded ? 'rotate(180deg)' : 'rotate(0deg)';
    }
    if (toggleBtn) {
      toggleBtn.setAttribute('aria-expanded', isFreeSaleExpanded ? 'true' : 'false');
    }
  };

  const syncDiscountChipsUI = () => {
    const pct = clampPercent(discountPercent);
    container.querySelectorAll('[data-pos-disc-pct]').forEach((btn) => {
      const btnPct = Number(btn.getAttribute('data-pos-disc-pct'));
      btn.classList.toggle('is-selected', Math.abs(btnPct - pct) < 0.001);
    });
    const manualInp = container.querySelector('#pos-discount-pct-input');
    if (manualInp && Number(manualInp.value) !== pct) {
      manualInp.value = String(pct);
    }
  };

  const syncCategoryChipsUI = () => {
    container.querySelectorAll('[data-pos-cat]').forEach((btn) => {
      const btnCat = btn.getAttribute('data-pos-cat') || '';
      btn.classList.toggle('is-selected', btnCat === categoryFilter);
    });
    const toggleAllBtn = container.querySelector('#btn-pos-toggle-all');
    if (toggleAllBtn) {
      toggleAllBtn.textContent = showAllCatalog
        ? 'Ocultar lista'
        : `Ver todo (${inventoryItems.length})`;
      toggleAllBtn.classList.toggle('is-selected', showAllCatalog);
    }
  };

  const renderLastSaleBanner = () => {
    const bannerEl = container.querySelector('#pos-last-sale-banner');
    if (!bannerEl) return;

    if (!lastCompletedSale) {
      bannerEl.classList.add('hidden');
      bannerEl.innerHTML = '';
      return;
    }

    bannerEl.classList.remove('hidden');
    const waUrl = buildSaleWhatsAppUrl(lastCompletedSale);

    bannerEl.innerHTML = `
      <div class="rounded-2xl border p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3" style="background:rgba(16,185,129,0.1);border-color:rgba(16,185,129,0.45);">
        <div class="space-y-0.5">
          <span class="text-xs font-black text-emerald-400 block">
            <i class="fa-solid fa-circle-check" aria-hidden="true"></i>
            Venta ${escapeHtml(lastCompletedSale.folio)} registrada por ${escapeHtml(formatMXN(lastCompletedSale.total))}
          </span>
          <span class="text-[11px] block" style="color:var(--text-secondary);">
            Cliente: ${escapeHtml(lastCompletedSale.cliente || 'Público General')} · Envía el comprobante por WhatsApp o imprime ticket térmico:
          </span>
        </div>

        <div class="flex flex-wrap items-center gap-2 shrink-0">
          <a
            href="${escapeHtml(waUrl)}"
            target="_blank"
            rel="noopener noreferrer"
            class="btn btn-success btn-sm"
          >
            <i class="fa-brands fa-whatsapp" aria-hidden="true"></i>
            <span>Enviar por WhatsApp</span>
          </a>
          <button type="button" id="btn-pos-last-ticket" class="btn btn-secondary btn-sm">
            <i class="fa-solid fa-print" aria-hidden="true"></i>
            <span>Ticket</span>
          </button>
        </div>
      </div>
    `;

    bannerEl.querySelector('#btn-pos-last-ticket')?.addEventListener('click', () => {
      if (lastCompletedSale) {
        openPosSaleTicketModal(lastCompletedSale);
      }
    });
  };

  const renderInventoryCatalog = () => {
    const gridEl = container.querySelector('#pos-catalog-grid');
    const countEl = container.querySelector('#pos-catalog-count');
    if (!gridEl) return;

    if (!isCatalogActivated()) {
      gridEl.classList.add('hidden');
      gridEl.innerHTML = '';
      if (countEl) {
        countEl.textContent = `${inventoryItems.length} en almacén`;
      }
      return;
    }

    gridEl.classList.remove('hidden');
    const list = getFilteredInventory();
    if (countEl) {
      countEl.textContent = `${list.length} ${list.length === 1 ? 'resultado' : 'resultados'}`;
    }

    if (list.length === 0) {
      gridEl.innerHTML = `
        <div class="col-span-full rounded-2xl border p-4 text-center space-y-1.5" style="background:var(--bg-input);border-color:var(--border-subtle);">
          <p class="text-xs font-bold" style="margin:0;color:var(--text-primary);">Sin coincidencias en inventario para "${escapeHtml(searchQuery)}"</p>
          <p class="text-[11px]" style="margin:0;color:var(--text-muted);">
            Usa el botón <strong style="color:var(--text-primary);">+ Venta Libre (Sin Inventario)</strong> de abajo para cobrarlo al momento.
          </p>
        </div>
      `;
      return;
    }

    const displayLimit = showAllCatalog ? 60 : 18;
    const visibleItems = list.slice(0, displayLimit);

    gridEl.innerHTML =
      visibleItems
        .map((item) => {
          const stock = Number(item.stock ?? 0);
          const minStock = Number(item.stockMinimo ?? 2);
          const outOfStock = stock <= 0;
          const lowStock = !outOfStock && stock <= minStock;
          const code = String(item.codigoNumerico || item.codigo || '---');
          const price = roundMXN(item.precioPublico || item.precio || 0);
          const cost = roundMXN(item.costoCompra || item.costo || 0);

          return `
            <button
              type="button"
              data-pos-add-item="${escapeHtml(item.id)}"
              ${outOfStock ? 'disabled' : ''}
              class="text-left rounded-2xl border p-3 transition-all flex flex-col justify-between gap-2 ${
                outOfStock ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
              }"
              style="background:var(--bg-input);border-color:var(--border-subtle);"
            >
              <div class="space-y-1">
                <div class="flex items-center justify-between gap-1.5">
                  <span class="badge badge-folio font-mono text-[11px] font-black">#${escapeHtml(code)}</span>
                  <span
                    class="badge text-[10px] font-mono"
                    style="
                      background:${outOfStock ? 'rgba(239,68,68,0.14)' : lowStock ? 'rgba(245,158,11,0.14)' : 'rgba(16,185,129,0.14)'};
                      color:${outOfStock ? '#EF4444' : lowStock ? '#D97706' : '#10B981'};
                      border:1px solid ${outOfStock ? 'rgba(239,68,68,0.38)' : lowStock ? 'rgba(245,158,11,0.38)' : 'rgba(16,185,129,0.38)'};
                    "
                  >
                    ${outOfStock ? 'Agotado' : `Stock: ${stock}`}
                  </span>
                </div>

                <strong class="text-xs font-black block leading-snug" style="color:var(--text-primary);">
                  ${escapeHtml(item.nombre || 'Artículo sin nombre')}
                </strong>

                ${
                  item.compatibilidad
                    ? `<span class="text-[11px] block truncate" style="color:var(--text-muted);">${escapeHtml(item.compatibilidad)}</span>`
                    : ''
                }
              </div>

              <div class="pt-2 border-t flex items-center justify-between gap-2" style="border-color:var(--border-subtle);">
                <strong class="text-sm font-black font-mono text-emerald-400">${escapeHtml(formatMXN(price))}</strong>
                ${
                  showInternalCosts
                    ? `<span class="text-[10px] font-mono" style="color:var(--text-muted);">Costo: ${escapeHtml(formatMXN(cost))}</span>`
                    : `<span class="text-[10px] font-bold" style="color:var(--text-muted);">+ Agregar</span>`
                }
              </div>
            </button>
          `;
        })
        .join('') +
      (list.length > displayLimit
        ? `<div class="col-span-full text-center text-[11px] py-1" style="color:var(--text-muted);">Mostrando ${displayLimit} de ${list.length} coincidencias. Escribe un código más específico para filtrar.</div>`
        : '');

    gridEl.querySelectorAll('[data-pos-add-item]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-pos-add-item');
        const found = inventoryItems.find((it) => String(it.id) === String(id));
        if (found) {
          addInventoryItemToCart(found);
          window.RedOne?.toast?.(`+1 ${found.nombre} agregado`, 'success');
        }
      });
    });
  };

  const renderCart = () => {
    const linesWrap = container.querySelector('#pos-cart-lines');
    const summaryWrap = container.querySelector('#pos-cart-summary');
    const countBadge = container.querySelector('#pos-cart-count');
    if (!linesWrap || !summaryWrap) return;

    const totalUnits = cart.reduce((sum, l) => sum + l.cantidad, 0);
    if (countBadge) {
      countBadge.textContent = `${totalUnits} ${totalUnits === 1 ? 'pieza' : 'piezas'}`;
    }

    if (cart.length === 0) {
      linesWrap.innerHTML = `
        <div class="rounded-xl border p-4 text-center space-y-1" style="background:var(--bg-input);border-color:var(--border-subtle);">
          <p class="text-xs font-bold" style="margin:0;color:var(--text-secondary);">El carrito está vacío</p>
          <p class="text-[11px]" style="margin:0;color:var(--text-muted);">
            Busca por código numérico arriba o abre Venta Libre para cobrar en MXN.
          </p>
        </div>
      `;
    } else {
      linesWrap.innerHTML = cart
        .map((line, index) => {
          const lineTotal = roundMXN(line.precioUnitario * line.cantidad);
          return `
            <div class="rounded-xl border p-2.5 space-y-2" style="background:var(--bg-input);border-color:var(--border-subtle);">
              <div class="flex items-start justify-between gap-2">
                <div class="min-w-0 flex-1">
                  <div class="flex items-center gap-1.5">
                    <span class="badge font-mono text-[10px]" style="background:var(--theme-accent-soft);color:var(--theme-accent);border:1px solid var(--theme-accent);">
                      ${line.isFreeSale ? 'LIBRE' : `#${escapeHtml(line.codigoNumerico)}`}
                    </span>
                    <strong class="text-xs font-bold truncate" style="color:var(--text-primary);">${escapeHtml(line.nombre)}</strong>
                  </div>
                  <span class="text-[11px] font-mono" style="color:var(--text-muted);">
                    ${line.cantidad} × ${escapeHtml(formatMXN(line.precioUnitario))}
                  </span>
                </div>

                <button
                  type="button"
                  data-cart-remove="${index}"
                  class="btn btn-danger btn-sm btn-icon-only"
                  title="Quitar partida"
                  aria-label="Quitar partida"
                >
                  <i class="fa-solid fa-xmark" aria-hidden="true"></i>
                </button>
              </div>

              <div class="flex items-center justify-between gap-2 pt-1.5 border-t" style="border-color:var(--border-subtle);">
                <div class="flex items-center gap-1.5">
                  <button
                    type="button"
                    data-cart-dec="${index}"
                    class="btn btn-secondary btn-sm btn-icon-only"
                    aria-label="Disminuir cantidad"
                  >
                    <i class="fa-solid fa-minus" aria-hidden="true"></i>
                  </button>
                  <span class="font-mono text-xs font-black px-2" style="color:var(--text-primary);">${line.cantidad}</span>
                  <button
                    type="button"
                    data-cart-inc="${index}"
                    class="btn btn-secondary btn-sm btn-icon-only"
                    aria-label="Aumentar cantidad"
                  >
                    <i class="fa-solid fa-plus" aria-hidden="true"></i>
                  </button>
                </div>

                <strong class="text-sm font-black font-mono text-emerald-400">
                  ${escapeHtml(formatMXN(lineTotal))}
                </strong>
              </div>
            </div>
          `;
        })
        .join('');

      linesWrap.querySelectorAll('[data-cart-remove]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const idx = Number(btn.getAttribute('data-cart-remove'));
          cart.splice(idx, 1);
          renderCart();
        });
      });

      linesWrap.querySelectorAll('[data-cart-dec]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const idx = Number(btn.getAttribute('data-cart-dec'));
          if (!cart[idx]) return;
          if (cart[idx].cantidad > 1) {
            cart[idx].cantidad -= 1;
          } else {
            cart.splice(idx, 1);
          }
          renderCart();
        });
      });

      linesWrap.querySelectorAll('[data-cart-inc]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const idx = Number(btn.getAttribute('data-cart-inc'));
          const line = cart[idx];
          if (!line) return;
          if (!line.isFreeSale && line.cantidad + 1 > line.maxStock) {
            window.RedOne?.toast?.(`Stock máximo disponible: ${line.maxStock}.`, 'warning');
            return;
          }
          line.cantidad += 1;
          renderCart();
        });
      });
    }

    const totals = computeTotals();
    summaryWrap.innerHTML = `
      <div class="space-y-1.5 text-xs">
        <div class="flex justify-between" style="color:var(--text-secondary);">
          <span>Subtotal:</span>
          <strong class="font-mono">${escapeHtml(formatMXN(totals.subtotal))}</strong>
        </div>

        ${
          totals.discountPercent > 0
            ? `
            <div class="flex justify-between text-amber-400">
              <span>Descuento (${totals.discountPercent}%):</span>
              <strong class="font-mono">-${escapeHtml(formatMXN(totals.appliedDiscount))}</strong>
            </div>
          `
            : ''
        }

        <div class="flex justify-between items-center pt-2 border-t text-base" style="border-color:var(--border-subtle);">
          <span class="font-extrabold" style="color:var(--text-primary);">TOTAL A COBRAR:</span>
          <strong class="font-black font-mono text-emerald-400 text-lg">${escapeHtml(formatMXN(totals.total))}</strong>
        </div>

        ${
          paymentMethod === 'EFECTIVO' && totals.total > 0
            ? `
            <div class="flex justify-between items-center pt-1 text-xs">
              <span style="color:var(--text-muted);">Cambio a entregar:</span>
              <strong class="font-mono font-black ${cashReceived >= totals.total ? 'text-sky-400' : 'text-rose-400'}">
                ${
                  cashReceived > 0 && cashReceived < totals.total
                    ? `Faltan ${escapeHtml(formatMXN(roundMXN(totals.total - cashReceived)))}`
                    : escapeHtml(formatMXN(totals.change))
                }
              </strong>
            </div>
          `
            : ''
        }

        ${
          showInternalCosts && cart.length > 0
            ? `
            <div class="mt-2 pt-2 border-t flex justify-between text-[11px]" style="border-color:var(--border-subtle);">
              <span style="color:var(--text-muted);">Utilidad Neta Estimada (Admin):</span>
              <strong class="font-mono ${totals.netProfit >= 0 ? 'text-sky-400' : 'text-rose-400'}">
                ${totals.netProfit < 0 ? '-' : ''}${escapeHtml(formatMXN(Math.abs(totals.netProfit)))}
              </strong>
            </div>
          `
            : ''
        }
      </div>
    `;
  };

  /**
   * Elimina una venta (exclusivo Administrador), devuelve el stock al inventario
   * y limpia su ingreso asociado en Corte de Caja, sincronizando con la nube.
   */
  const handleDeleteSaleAsAdmin = async (saleId) => {
    if (!canDeleteSales) {
      window.RedOne?.toast?.('Solo el perfil Administrador en Vista Completa puede eliminar ventas.', 'warning');
      return;
    }

    const saleToDelete = salesHistory.find((s) => String(s.id) === String(saleId));
    if (!saleToDelete) return;

    const confirmed = window.confirm(
      `¿Eliminar la venta ${saleToDelete.folio} por ${formatMXN(saleToDelete.total || 0)}?\n\n` +
        `• Se devolverán las piezas al inventario.\n` +
        `• Se descontará el ingreso asociado en Corte de Caja.`
    );
    if (!confirmed) return;

    try {
      const nowIso = new Date().toISOString();

      if (Array.isArray(saleToDelete.items)) {
        for (const line of saleToDelete.items) {
          if (!line.isFreeSale && line.inventoryId) {
            const invItem = inventoryItems.find((it) => String(it.id) === String(line.inventoryId));
            if (invItem) {
              const restoredStock = Math.max(0, Number(invItem.stock ?? 0) + Number(line.cantidad || 0));
              const updatedInvPayload = {
                ...invItem,
                stock: restoredStock,
                updatedAt: nowIso
              };
              const savedInvRes = await cloudSyncService.saveAndSyncItem(
                STORES.INVENTORY,
                updatedInvPayload,
                { forceSync: true }
              );
              const savedInv = savedInvRes.record || updatedInvPayload;
              inventoryItems = inventoryItems.map((it) =>
                String(it.id) === String(invItem.id) ? savedInv : it
              );
            }
          }
        }
      }

      if (saleToDelete.folio) {
        const allCashMovements = await storageAdapter.getAll(STORES.CASH_MOVEMENTS);
        const linkedCashMoves = allCashMovements.filter(
          (m) => String(m.folioReferencia || '').trim() === String(saleToDelete.folio).trim()
        );
        for (const mov of linkedCashMoves) {
          await cloudSyncService.deleteAndSyncItem(STORES.CASH_MOVEMENTS, mov.id);
        }
      }

      await cloudSyncService.deleteAndSyncItem(STORES.SALES, saleToDelete.id);
      salesHistory = salesHistory.filter((s) => String(s.id) !== String(saleToDelete.id));

      if (lastCompletedSale && String(lastCompletedSale.id) === String(saleToDelete.id)) {
        lastCompletedSale = null;
        renderLastSaleBanner();
      }

      renderInventoryCatalog();
      renderRecentSales();
      window.RedOne?.toast?.(
        `Venta ${saleToDelete.folio} eliminada y sincronizada.`,
        'info'
      );
    } catch (err) {
      window.RedOne?.toast?.(`Error al eliminar venta: ${err.message}`, 'error');
    }
  };

  const renderRecentSales = () => {
    const listEl = container.querySelector('#pos-recent-sales');
    if (!listEl) return;

    const latest = salesHistory.slice(0, 12);
    if (latest.length === 0) {
      listEl.innerHTML = `
        <p class="text-xs text-center py-4" style="margin:0;color:var(--text-muted);">
          Aún no hay ventas registradas en el Punto de Venta.
        </p>
      `;
      return;
    }

    listEl.innerHTML = latest
      .map((sale) => {
        const fechaLabel = sale.fecha
          ? new Date(sale.fecha).toLocaleString('es-MX', { dateStyle: 'short', timeStyle: 'short' })
          : '';
        const itemsSummary = Array.isArray(sale.items)
          ? sale.items.map((it) => `${it.cantidad}x ${it.nombre}`).join(', ')
          : 'Venta POS';
        const waUrl = buildSaleWhatsAppUrl(sale);

        return `
          <div class="rounded-xl border p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5" style="background:var(--bg-input);border-color:var(--border-subtle);">
            <div class="min-w-0 flex-1 space-y-0.5">
              <div class="flex flex-wrap items-center gap-1.5">
                <span class="badge badge-folio font-mono">${escapeHtml(sale.folio || 'VTA')}</span>
                <span class="text-xs font-bold" style="color:var(--text-primary);">${escapeHtml(sale.cliente || 'Público General')}</span>
                ${
                  sale.telefono
                    ? `<span class="text-[10px] font-mono text-emerald-400"><i class="fa-brands fa-whatsapp" aria-hidden="true"></i> ${escapeHtml(sale.telefono)}</span>`
                    : ''
                }
                <span class="text-[10px] font-mono" style="color:var(--text-muted);">${escapeHtml(sale.metodoPago || 'EFECTIVO')}</span>
              </div>
              <p class="text-xs truncate" style="margin:0;color:var(--text-secondary);">${escapeHtml(itemsSummary)}</p>
              <span class="text-[10px] block" style="color:var(--text-muted);">${escapeHtml(fechaLabel)} · Atendió: ${escapeHtml(sale.usuario || 'Staff')}</span>
            </div>

            <div class="flex items-center justify-between sm:justify-end gap-2 shrink-0">
              <strong class="text-sm font-black font-mono text-emerald-400">${escapeHtml(formatMXN(sale.total || 0))}</strong>

              <a
                href="${escapeHtml(waUrl)}"
                target="_blank"
                rel="noopener noreferrer"
                class="btn btn-success btn-sm btn-icon-only"
                title="Enviar ticket de venta por WhatsApp"
                aria-label="Enviar ticket de venta por WhatsApp"
              >
                <i class="fa-brands fa-whatsapp" aria-hidden="true"></i>
              </a>

              <button
                type="button"
                data-pos-reprint="${escapeHtml(sale.id)}"
                class="btn btn-secondary btn-sm btn-icon-only"
                title="Reimprimir ticket de venta"
                aria-label="Reimprimir ticket de venta"
              >
                <i class="fa-solid fa-print" aria-hidden="true"></i>
              </button>

              ${
                canDeleteSales
                  ? `
                  <button
                    type="button"
                    data-pos-delete-sale="${escapeHtml(sale.id)}"
                    class="btn btn-danger btn-sm btn-icon-only"
                    title="Eliminar venta y devolver stock (Solo Administrador)"
                    aria-label="Eliminar venta"
                  >
                    <i class="fa-solid fa-trash-can" aria-hidden="true"></i>
                  </button>
                `
                  : ''
              }
            </div>
          </div>
        `;
      })
      .join('');

    listEl.querySelectorAll('[data-pos-reprint]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const saleId = btn.getAttribute('data-pos-reprint');
        const foundSale = salesHistory.find((s) => String(s.id) === String(saleId));
        if (foundSale) {
          openPosSaleTicketModal(foundSale);
        }
      });
    });

    if (canDeleteSales) {
      listEl.querySelectorAll('[data-pos-delete-sale]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const saleId = btn.getAttribute('data-pos-delete-sale');
          handleDeleteSaleAsAdmin(saleId);
        });
      });
    }
  };

  container.innerHTML = `
    <div class="space-y-5">
      <!-- ENCABEZADO -->
      <div class="view-header">
        <div>
          <h2 class="view-title">
            <i class="fa-solid fa-cart-shopping theme-text" aria-hidden="true"></i>
            <span>Punto de Venta (POS) · RedOne</span>
          </h2>
          <p class="view-subtitle">
            Búsqueda instantánea en inventario o Venta Libre · Ticket térmico y WhatsApp · Pesos Mexicanos (MXN)
          </p>
        </div>
        <a href="#inventario" class="btn btn-secondary btn-sm">
          <i class="fa-solid fa-barcode" aria-hidden="true"></i>
          <span>Gestionar Inventario</span>
        </a>
      </div>

      <!-- AVISO DE ÚLTIMA VENTA CON BOTÓN DIRECTO DE WHATSAPP -->
      <div id="pos-last-sale-banner" class="hidden"></div>

      <div class="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <!-- COLUMNA IZQUIERDA (7/12): BUSCADOR BAJO DEMANDA Y VENTA LIBRE PLEGABLE -->
        <div class="lg:col-span-7 space-y-4">
          <!-- BUSCADOR RÁPIDO POR CÓDIGO NUMÉRICO (SIN LISTA LARGA AL INICIO) -->
          <div class="card card-accent space-y-3">
            <div class="flex items-center justify-between gap-2">
              <label for="pos-numeric-search" class="text-xs font-extrabold uppercase tracking-wide" style="color:var(--text-primary);">
                <i class="fa-solid fa-magnifying-glass theme-text" aria-hidden="true"></i>
                Buscar en Inventario (Código Numérico o Nombre)
              </label>
              <span id="pos-catalog-count" class="badge badge-folio font-mono">${inventoryItems.length} en almacén</span>
            </div>

            <div class="flex gap-2">
              <input
                type="search"
                id="pos-numeric-search"
                placeholder="Escribe código (ej. 101, 105) o modelo para mostrar..."
                class="form-input form-input-mono text-sm font-bold"
                autocomplete="off"
              />
              <button type="button" id="btn-pos-clear-search" class="btn btn-secondary btn-sm shrink-0">
                Limpiar
              </button>
            </div>

            <!-- Filtros de Categoría + Botón Ver Todo Opcional -->
            <div id="pos-category-chips" class="chip-group">
              ${getAvailableCategories()
                .map(
                  (cat) => `
                  <button
                    type="button"
                    data-pos-cat="${escapeHtml(cat)}"
                    class="chip-btn chip-btn-sm"
                  >
                    ${escapeHtml(cat)}
                  </button>
                `
                )
                .join('')}
              <button
                type="button"
                id="btn-pos-toggle-all"
                class="chip-btn chip-btn-sm font-mono"
              >
                Ver todo (${inventoryItems.length})
              </button>
            </div>

            <!-- Cuadrícula de Resultados (Oculta por defecto hasta buscar o elegir filtro) -->
            <div id="pos-catalog-grid" class="hidden grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2.5 max-h-[340px] overflow-y-auto pr-1"></div>
          </div>

          <!-- TARJETA / BOTÓN CONTRAÍDO DE VENTA LIBRE (SIN INVENTARIO) -->
          <div class="card" style="padding:0;overflow:hidden;">
            <button
              type="button"
              id="btn-toggle-free-sale"
              aria-expanded="false"
              class="w-full flex items-center justify-between gap-3 p-4 text-left transition-colors cursor-pointer"
              style="background:transparent;border:none;color:inherit;"
            >
              <div class="flex items-center gap-2.5">
                <span
                  class="flex items-center justify-center rounded-xl shrink-0"
                  style="width:34px;height:34px;background:var(--theme-accent-soft);color:var(--theme-accent);border:1px solid var(--theme-accent);"
                >
                  <i class="fa-solid fa-bolt" aria-hidden="true"></i>
                </span>
                <div>
                  <strong class="text-xs sm:text-sm font-black block" style="color:var(--text-primary);">
                    + Venta Libre (Sin Inventario)
                  </strong>
                  <span class="text-[11px] block" style="color:var(--text-muted);">
                    Toca aquí para agregar un producto o servicio rápido sin darlo de alta
                  </span>
                </div>
              </div>

              <span class="btn btn-secondary btn-sm shrink-0">
                <span>Abrir</span>
                <i id="pos-free-sale-chevron" class="fa-solid fa-chevron-down transition-transform" aria-hidden="true"></i>
              </span>
            </button>

            <div id="pos-free-sale-body" class="hidden p-4 pt-3 border-t space-y-3" style="border-color:var(--border-subtle);">
              <div class="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                <div class="sm:col-span-6 form-group">
                  <label for="pos-free-desc" class="form-label"><span>Descripción / Concepto *</span></label>
                  <input
                    type="text"
                    id="pos-free-desc"
                    placeholder="Ej. Mica de hidrogel / Adaptador / Servicio exprés..."
                    class="form-input"
                  />
                </div>

                <div class="sm:col-span-2 form-group">
                  <label for="pos-free-qty" class="form-label"><span>Cant.</span></label>
                  <input
                    type="number"
                    id="pos-free-qty"
                    min="1"
                    step="1"
                    value="1"
                    class="form-input form-input-mono font-bold text-center"
                  />
                </div>

                <div class="sm:col-span-4 form-group">
                  <label for="pos-free-price" class="form-label"><span>Precio Unitario (MXN) *</span></label>
                  <input
                    type="number"
                    id="pos-free-price"
                    min="0"
                    step="1"
                    placeholder="0.00"
                    class="form-input form-input-mono font-bold"
                  />
                </div>

                ${
                  showInternalCosts
                    ? `
                    <div class="sm:col-span-6 form-group">
                      <label for="pos-free-cost" class="form-label"><span>Costo Interno Insumo (Opcional · MXN)</span></label>
                      <input
                        type="number"
                        id="pos-free-cost"
                        min="0"
                        step="1"
                        placeholder="0.00"
                        class="form-input form-input-mono"
                      />
                    </div>
                  `
                    : ''
                }

                <div class="${showInternalCosts ? 'sm:col-span-6' : 'sm:col-span-12'} flex items-end">
                  <button type="button" id="btn-pos-add-free" class="btn btn-primary w-full">
                    <i class="fa-solid fa-plus-circle" aria-hidden="true"></i>
                    <span>Agregar Venta Libre al Carrito</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- COLUMNA DERECHA (5/12): CARRITO Y COBRO -->
        <div class="lg:col-span-5 space-y-4">
          <div class="card space-y-4">
            <div class="card-header">
              <h3 class="card-title">
                <i class="fa-solid fa-receipt theme-text" aria-hidden="true"></i>
                <span>Ticket Actual de Venta</span>
              </h3>
              <div class="flex items-center gap-2">
                <span id="pos-cart-count" class="badge badge-folio font-mono">0 piezas</span>
                <button type="button" id="btn-pos-clear-cart" class="btn btn-secondary btn-sm" title="Vaciar carrito">
                  Vaciar
                </button>
              </div>
            </div>

            <!-- Lista de Partidas en Carrito -->
            <div id="pos-cart-lines" class="space-y-2 max-h-[290px] overflow-y-auto pr-1"></div>

            <!-- Selector Rápido de Porcentaje de Descuento + Manual -->
            <div class="rounded-xl border p-3 space-y-2" style="background:var(--bg-input);border-color:var(--border-subtle);">
              <div class="flex items-center justify-between gap-2">
                <span class="text-xs font-extrabold" style="color:var(--text-primary);">
                  <i class="fa-solid fa-percent theme-text" aria-hidden="true"></i>
                  Descuento (%)
                </span>
                <div class="flex items-center gap-1.5">
                  <label for="pos-discount-pct-input" class="text-[11px]" style="color:var(--text-muted);">Manual:</label>
                  <input
                    type="number"
                    id="pos-discount-pct-input"
                    min="0"
                    max="100"
                    step="1"
                    value="0"
                    class="form-input form-input-mono text-xs font-bold text-center"
                    style="width:74px;padding:4px 6px;"
                  />
                  <span class="text-xs font-mono font-bold" style="color:var(--text-muted);">%</span>
                </div>
              </div>

              <div class="chip-group">
                ${DISCOUNT_PRESETS.map(
                  (pct) => `
                  <button
                    type="button"
                    data-pos-disc-pct="${pct}"
                    class="chip-btn chip-btn-sm font-mono ${pct === 0 ? 'is-selected' : ''}"
                  >
                    ${pct}%
                  </button>
                `
                ).join('')}
              </div>
            </div>

            <!-- Datos del Cobro y WhatsApp -->
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t" style="border-color:var(--border-subtle);">
              <div class="form-group">
                <label for="pos-customer-name" class="form-label"><span>Cliente (Opcional)</span></label>
                <input
                  type="text"
                  id="pos-customer-name"
                  value="Público General"
                  placeholder="Público General"
                  class="form-input text-xs"
                />
              </div>

              <div class="form-group">
                <label for="pos-customer-phone" class="form-label"><span>WhatsApp Cliente (10 dígitos)</span></label>
                <input
                  type="tel"
                  id="pos-customer-phone"
                  placeholder="Ej. 7721234567 (Opcional)"
                  class="form-input form-input-mono text-xs"
                />
              </div>

              <div class="form-group">
                <label for="pos-payment-method" class="form-label"><span>Método de Pago</span></label>
                <select id="pos-payment-method" class="form-select text-xs font-bold">
                  <option value="EFECTIVO">Efectivo</option>
                  <option value="TRANSFERENCIA">Transferencia</option>
                  <option value="TARJETA">Tarjeta</option>
                </select>
              </div>

              <div id="pos-cash-received-wrap" class="form-group">
                <label for="pos-cash-received" class="form-label"><span>Efectivo Recibido (MXN)</span></label>
                <input
                  type="number"
                  id="pos-cash-received"
                  min="0"
                  step="1"
                  placeholder="0.00"
                  class="form-input form-input-mono text-xs font-bold"
                />
              </div>
            </div>

            <!-- Resumen Totales -->
            <div id="pos-cart-summary" class="rounded-xl border p-3" style="background:var(--bg-input);border-color:var(--border-subtle);"></div>

            <!-- Botón Finalizar Cobro -->
            <button type="button" id="btn-pos-checkout" class="btn btn-success w-full py-3 text-sm font-black">
              <i class="fa-solid fa-check-circle" aria-hidden="true"></i>
              <span>Finalizar Venta y Generar Ticket</span>
            </button>
          </div>
        </div>
      </div>

      <!-- HISTORIAL RECIENTE DE VENTAS POS -->
      <div class="card space-y-3">
        <div class="card-header">
          <h3 class="card-title">
            <i class="fa-solid fa-clock-rotate-left theme-text" aria-hidden="true"></i>
            <span>Últimas Ventas Realizadas (POS)</span>
          </h3>
          ${
            canDeleteSales
              ? `<span class="text-[11px]" style="color:var(--text-muted);">Modo Admin: puedes reenviar por WhatsApp, imprimir o eliminar ventas</span>`
              : `<span class="text-[11px]" style="color:var(--text-muted);">Reenvía comprobantes por WhatsApp o reimprime ticket</span>`
          }
        </div>
        <div id="pos-recent-sales" class="space-y-2"></div>
      </div>
    </div>
  `;

  // --- Toggle Tarjeta Venta Libre Contraída/Expandida ---
  container.querySelector('#btn-toggle-free-sale')?.addEventListener('click', () => {
    isFreeSaleExpanded = !isFreeSaleExpanded;
    syncFreeSaleAccordionUI();
    if (isFreeSaleExpanded) {
      container.querySelector('#pos-free-desc')?.focus();
    }
  });

  // --- Eventos de Buscador Numérico y Categorías ---
  const searchInput = container.querySelector('#pos-numeric-search');
  searchInput?.addEventListener('input', (e) => {
    searchQuery = e.target.value || '';
    renderInventoryCatalog();
  });

  searchInput?.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) return;

    const exactMatch = inventoryItems.find(
      (it) => String(it.codigoNumerico || it.codigo || '').trim() === q
    );
    const matches = getFilteredInventory();
    const targetItem = exactMatch || (matches.length === 1 ? matches[0] : null);

    if (targetItem) {
      addInventoryItemToCart(targetItem);
      searchQuery = '';
      searchInput.value = '';
      renderInventoryCatalog();
      window.RedOne?.toast?.(`Agregado: ${targetItem.nombre}`, 'success');
    }
  });

  container.querySelector('#btn-pos-clear-search')?.addEventListener('click', () => {
    searchQuery = '';
    categoryFilter = 'NINGUNA';
    showAllCatalog = false;
    if (searchInput) searchInput.value = '';
    syncCategoryChipsUI();
    renderInventoryCatalog();
  });

  container.querySelectorAll('[data-pos-cat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const clickedCat = btn.getAttribute('data-pos-cat') || 'NINGUNA';
      if (categoryFilter === clickedCat) {
        categoryFilter = 'NINGUNA';
      } else {
        categoryFilter = clickedCat;
        showAllCatalog = false;
      }
      syncCategoryChipsUI();
      renderInventoryCatalog();
    });
  });

  container.querySelector('#btn-pos-toggle-all')?.addEventListener('click', () => {
    showAllCatalog = !showAllCatalog;
    if (showAllCatalog) {
      categoryFilter = 'TODOS';
    } else if (!searchQuery.trim()) {
      categoryFilter = 'NINGUNA';
    }
    syncCategoryChipsUI();
    renderInventoryCatalog();
  });

  // --- Evento Agregar Venta Libre ---
  container.querySelector('#btn-pos-add-free')?.addEventListener('click', () => {
    const descInp = container.querySelector('#pos-free-desc');
    const qtyInp = container.querySelector('#pos-free-qty');
    const priceInp = container.querySelector('#pos-free-price');
    const costInp = container.querySelector('#pos-free-cost');

    const nombre = String(descInp?.value || '').trim();
    const cantidad = Math.max(1, Math.floor(Number(qtyInp?.value || 1)));
    const precioUnitario = roundMXN(priceInp?.value || 0);
    const costoUnitario = showInternalCosts ? roundMXN(costInp?.value || 0) : 0;

    if (!nombre) {
      window.RedOne?.toast?.('Escribe la descripción de la venta libre.', 'warning');
      return;
    }

    if (precioUnitario <= 0) {
      window.RedOne?.toast?.('El precio unitario debe ser mayor a $0.00 MXN.', 'warning');
      return;
    }

    cart.push({
      uid: `FREE-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      isFreeSale: true,
      inventoryId: null,
      codigoNumerico: 'LIBRE',
      nombre,
      categoria: 'Venta Libre',
      costoUnitario,
      precioUnitario,
      cantidad,
      maxStock: 9999
    });

    if (descInp) descInp.value = '';
    if (qtyInp) qtyInp.value = '1';
    if (priceInp) priceInp.value = '';
    if (costInp) costInp.value = '';

    isFreeSaleExpanded = false;
    syncFreeSaleAccordionUI();

    renderCart();
    window.RedOne?.toast?.(
      `Partida libre agregada (${formatMXN(roundMXN(precioUnitario * cantidad))})`,
      'success'
    );
  });

  // --- Eventos de Porcentaje de Descuento (Chips + Manual) ---
  container.querySelectorAll('[data-pos-disc-pct]').forEach((btn) => {
    btn.addEventListener('click', () => {
      discountPercent = clampPercent(btn.getAttribute('data-pos-disc-pct'));
      syncDiscountChipsUI();
      renderCart();
    });
  });

  container.querySelector('#pos-discount-pct-input')?.addEventListener('input', (e) => {
    discountPercent = clampPercent(e.target.value);
    syncDiscountChipsUI();
    renderCart();
  });

  // --- Eventos de Carrito, Pago y Cambio ---
  container.querySelector('#btn-pos-clear-cart')?.addEventListener('click', () => {
    if (cart.length === 0) return;
    cart = [];
    discountPercent = 0;
    cashReceived = 0;
    const cashInp = container.querySelector('#pos-cash-received');
    if (cashInp) cashInp.value = '';
    syncDiscountChipsUI();
    renderCart();
  });

  container.querySelector('#pos-customer-name')?.addEventListener('input', (e) => {
    customerName = String(e.target.value || '').trim() || 'Público General';
  });

  container.querySelector('#pos-customer-phone')?.addEventListener('input', (e) => {
    customerPhone = String(e.target.value || '').trim();
  });

  container.querySelector('#pos-payment-method')?.addEventListener('change', (e) => {
    paymentMethod = e.target.value || 'EFECTIVO';
    const cashWrap = container.querySelector('#pos-cash-received-wrap');
    if (cashWrap) {
      cashWrap.classList.toggle('hidden', paymentMethod !== 'EFECTIVO');
    }
    renderCart();
  });

  container.querySelector('#pos-cash-received')?.addEventListener('input', (e) => {
    cashReceived = roundMXN(e.target.value || 0);
    renderCart();
  });

  // --- Finalizar Venta, Descontar Stock, Registrar en Caja (Rubro POS) y Sincronizar ---
  container.querySelector('#btn-pos-checkout')?.addEventListener('click', async () => {
    if (cart.length === 0) {
      window.RedOne?.toast?.('Agrega al menos un producto o venta libre al carrito.', 'warning');
      return;
    }

    const totals = computeTotals();

    if (paymentMethod === 'EFECTIVO' && cashReceived > 0 && cashReceived < totals.total) {
      window.RedOne?.toast?.('El efectivo recibido es menor al total a cobrar.', 'warning');
      return;
    }

    const folio = generateSaleFolio(salesHistory);
    const nowIso = new Date().toISOString();

    const saleRecord = {
      id: `SALE-${Date.now()}`,
      folio,
      fecha: nowIso,
      cliente: customerName || 'Público General',
      telefono: customerPhone || '',
      metodoPago: paymentMethod,
      subtotal: totals.subtotal,
      descuentoPorcentaje: totals.discountPercent,
      descuento: totals.appliedDiscount,
      total: totals.total,
      costoTotal: totals.totalCost,
      utilidadNeta: totals.netProfit,
      efectivoRecibido: paymentMethod === 'EFECTIVO' ? (cashReceived || totals.total) : totals.total,
      cambio: totals.change,
      usuario: session?.name || 'Staff RedOne',
      items: cart.map((l) => ({
        isFreeSale: l.isFreeSale,
        inventoryId: l.inventoryId,
        codigoNumerico: l.codigoNumerico,
        nombre: l.nombre,
        categoria: l.categoria,
        cantidad: l.cantidad,
        precioUnitario: l.precioUnitario,
        costoUnitario: l.costoUnitario,
        importe: roundMXN(l.precioUnitario * l.cantidad)
      }))
    };

    try {
      for (const line of cart) {
        if (!line.isFreeSale && line.inventoryId) {
          const invItem = inventoryItems.find((it) => String(it.id) === String(line.inventoryId));
          if (invItem) {
            const nextStock = Math.max(0, Number(invItem.stock ?? 0) - line.cantidad);
            const updatedInvPayload = {
              ...invItem,
              stock: nextStock,
              updatedAt: nowIso
            };
            const savedInvRes = await cloudSyncService.saveAndSyncItem(
              STORES.INVENTORY,
              updatedInvPayload,
              { forceSync: true }
            );
            const savedInv = savedInvRes.record || updatedInvPayload;
            inventoryItems = inventoryItems.map((it) =>
              String(it.id) === String(invItem.id) ? savedInv : it
            );
          }
        }
      }

      const savedSaleRes = await cloudSyncService.saveAndSyncItem(STORES.SALES, saleRecord);
      const savedSale = savedSaleRes.record || saleRecord;
      salesHistory.unshift(savedSale);
      lastCompletedSale = savedSale;

      const cashMov = await recordCashMovement({
        tipo: 'INGRESO',
        rubro: 'POS',
        origen: 'POS',
        categoria: 'VENTA_POS',
        concepto: `Venta POS ${folio} (${saleRecord.items.length} partidas · ${saleRecord.cliente})`,
        monto: totals.total,
        metodoPago: paymentMethod,
        folioReferencia: folio,
        usuario: session?.name || 'Staff RedOne'
      });
      if (cashMov) {
        await cloudSyncService.saveAndSyncItem(STORES.CASH_MOVEMENTS, cashMov, { forceSync: true });
      }

      cart = [];
      discountPercent = 0;
      cashReceived = 0;
      customerName = 'Público General';
      customerPhone = '';
      searchQuery = '';
      categoryFilter = 'NINGUNA';
      showAllCatalog = false;

      const custInp = container.querySelector('#pos-customer-name');
      const phoneInp = container.querySelector('#pos-customer-phone');
      const cashInp = container.querySelector('#pos-cash-received');
      if (custInp) custInp.value = 'Público General';
      if (phoneInp) phoneInp.value = '';
      if (cashInp) cashInp.value = '';
      if (searchInput) searchInput.value = '';

      syncCategoryChipsUI();
      syncDiscountChipsUI();
      renderLastSaleBanner();
      renderInventoryCatalog();
      renderCart();
      renderRecentSales();

      window.RedOne?.toast?.(
        `Venta ${folio} cobrada por ${formatMXN(totals.total)}${savedSaleRes.synced ? ' · Sincronizada' : ''}`,
        'success'
      );

      openPosSaleTicketModal(savedSale);
    } catch (err) {
      window.RedOne?.toast?.(`Error al procesar venta: ${err.message}`, 'error');
    }
  });

  // --- Cuadrito Flotante de Inventario Rápido (Venta Directa / POS) ---
  mountInventoryQuickPicker({
    fabTitle: 'Buscar case, cargadores, cables, audífonos o piezas en inventario',
    subtitle: 'Agregar directo a la venta del POS (descuenta al cobrar)',
    actionLabel: '+ Vender',
    requireStock: true,
    onSelect: (part) => {
      const foundInv = inventoryItems.find((it) => String(it.id) === String(part.id));
      const itemToAdd = foundInv || {
        id: part.id,
        codigoNumerico: part.codigo || 'S/N',
        nombre: part.nombre,
        categoria: part.categoria || 'Accesorios',
        costoCompra: part.costoCompra || 0,
        precioPublico: part.precioPublico || 0,
        stock: part.stock ?? 1
      };
      addInventoryItemToCart(itemToAdd);
      window.RedOne?.toast?.(`+1 ${itemToAdd.nombre} agregado a la venta`, 'success');
    }
  });

  if (typeof window !== 'undefined') {
    const onRouteExit = () => {
      const currentHash = String(window.location.hash || '');
      if (!currentHash.startsWith('#pos')) {
        unmountInventoryQuickPicker();
        window.removeEventListener('hashchange', onRouteExit);
      }
    };
    window.addEventListener('hashchange', onRouteExit);
  }

  renderInventoryCatalog();
  renderCart();
  renderRecentSales();
}

registerRoute('pos', renderPosView);

export default {
  renderPosView
};
