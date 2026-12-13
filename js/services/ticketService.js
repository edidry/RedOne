/**
 * ============================================================================
 * REDONE V5.0 — SERVICIO DE VISTA PREVIA E IMPRESIÓN DE TICKETS TÉRMICOS
 * Archivo: js/services/ticketService.js
 * ============================================================================
 * - Ticket de orden para cliente compacto sin QR (ahorro de papel térmico):
 *   fecha, cliente, equipo, servicio, anticipo (si aplica) y resto por pagar.
 *   No expone mano de obra interna ni costos internos del taller.
 * - Modo QR_STICKER ("Imprimir QR") para imprimir únicamente el QR y folio
 *   para pegar en la parte trasera del equipo.
 * - 4 renglones en blanco al final + 5.ª línea con 20 puntos centrados.
 * - Soporta anchos térmicos de 58mm y 80mm configurables en RedOne.
 * - Imprime en UNA sola página (1/1) sin hojas en blanco ni duplicados.
 * - Moneda estricta: Pesos Mexicanos ($0.00 MXN).
 */

import { storageAdapter } from './storageAdapter.js';
import { formatMXN } from './orderService.js';
import { renderQRCodeInto } from './qrService.js';

const PRINT_STYLE_ID = 'redone-thermal-print-style-v7';

function ensureThermalPrintStyles() {
  if (typeof document === 'undefined') return;
  [
    'redone-thermal-print-style-v2',
    'redone-thermal-print-style-v3',
    'redone-thermal-print-style-v4',
    'redone-thermal-print-style-v5',
    'redone-thermal-print-style-v6'
  ].forEach((oldId) => {
    const oldEl = document.getElementById(oldId);
    if (oldEl) oldEl.remove();
  });
  if (document.getElementById(PRINT_STYLE_ID)) return;

  const styleEl = document.createElement('style');
  styleEl.id = PRINT_STYLE_ID;
  styleEl.textContent = `
    .thermal-ticket-sheet {
      background: #FFFFFF;
      color: #000000;
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace;
      margin: 0 auto;
      box-sizing: border-box;
      overflow-wrap: anywhere;
      word-break: break-word;
    }
    .thermal-ticket-sheet.thermal-58mm {
      width: 42mm;
      max-width: 42mm;
      padding: 1mm 1mm 2mm 1mm;
      font-size: 9px;
    }
    .thermal-ticket-sheet.thermal-80mm {
      width: 72mm;
      max-width: 72mm;
      padding: 2mm 2mm 3mm 2mm;
      font-size: 10.5px;
    }
    .thermal-ticket-sheet .ticket-logo-wrap {
      display: flex;
      justify-content: center;
      align-items: center;
      margin-bottom: 4px;
    }
    .thermal-ticket-sheet .ticket-logo-img {
      max-height: 30px;
      max-width: 100%;
      width: auto;
      height: auto;
      object-fit: contain;
    }
    .thermal-kv-table {
      width: 100%;
      table-layout: fixed;
      border-collapse: collapse;
    }
    .thermal-kv-table td {
      vertical-align: top;
      padding: 1px 0;
    }
    .thermal-kv-val {
      text-align: right;
      white-space: nowrap;
      padding-left: 4px;
    }
    #ticket-qr-mount {
      line-height: 0;
    }
    #ticket-qr-mount img,
    #ticket-qr-mount canvas,
    #ticket-qr-mount svg {
      display: block;
      margin: 0 auto;
      image-rendering: pixelated;
      image-rendering: crisp-edges;
    }
    .thermal-tail-feed {
      font-size: 9px;
      line-height: 1.45;
      text-align: center;
      color: #000000;
      user-select: none;
    }

    @media print {
      @page {
        margin: 0;
      }

      html, body {
        height: auto !important;
        min-height: 0 !important;
        max-height: none !important;
        margin: 0 !important;
        padding: 0 !important;
        background: #FFFFFF !important;
        overflow: visible !important;
      }

      #app-shell,
      #auth-gate-container,
      #boot-loading-screen,
      #toast-container,
      #redone-fatal-overlay,
      body > *:not(#ticket-modal-root) {
        display: none !important;
      }

      #ticket-modal-root,
      #ticket-modal-backdrop,
      #ticket-modal-backdrop > div,
      #ticket-preview-box {
        position: static !important;
        inset: auto !important;
        width: auto !important;
        max-width: none !important;
        height: auto !important;
        min-height: 0 !important;
        max-height: none !important;
        margin: 0 !important;
        padding: 0 !important;
        border: none !important;
        border-radius: 0 !important;
        box-shadow: none !important;
        background: #FFFFFF !important;
        backdrop-filter: none !important;
        overflow: visible !important;
        display: block !important;
        float: none !important;
      }

      #ticket-modal-header,
      #ticket-modal-footer,
      #btn-ticket-width-58,
      #btn-ticket-width-80,
      #btn-ticket-close,
      #btn-ticket-close-footer,
      #btn-ticket-print-now {
        display: none !important;
      }

      #thermal-print-area.thermal-58mm {
        position: static !important;
        width: 42mm !important;
        max-width: 42mm !important;
        height: auto !important;
        min-height: 0 !important;
        max-height: none !important;
        margin: 0 auto !important;
        padding: 0.5mm 0.5mm 2mm 0.5mm !important;
        background: #FFFFFF !important;
        color: #000000 !important;
        box-sizing: border-box !important;
        box-shadow: none !important;
        border: none !important;
        overflow: visible !important;
        break-inside: avoid !important;
        page-break-inside: avoid !important;
        transform: none !important;
      }

      #thermal-print-area.thermal-80mm {
        position: static !important;
        width: 72mm !important;
        max-width: 72mm !important;
        height: auto !important;
        min-height: 0 !important;
        max-height: none !important;
        margin: 0 auto !important;
        padding: 1mm 1mm 3mm 1mm !important;
        background: #FFFFFF !important;
        color: #000000 !important;
        box-sizing: border-box !important;
        box-shadow: none !important;
        border: none !important;
        overflow: visible !important;
        break-inside: avoid !important;
        page-break-inside: avoid !important;
        transform: none !important;
      }

      #thermal-print-area * {
        break-inside: avoid !important;
        page-break-inside: avoid !important;
      }
    }
  `;
  document.head.appendChild(styleEl);
}

/**
 * 4 renglones en blanco al final + 5.ª línea con 20 puntitos centrados
 */
function buildBlankLinesTailHtml(linesCount = 4) {
  const safeCount = Math.max(0, Number(linesCount) || 0);
  const rows = Array.from({ length: safeCount }, () => '<div>&#160;</div>').join('');
  return `
    <div class="thermal-tail-feed" aria-hidden="true">
      ${rows}
      <div>....................</div>
    </div>
  `;
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatDateTimeMX(isoString) {
  const dateObj = isoString ? new Date(isoString) : new Date();
  if (Number.isNaN(dateObj.getTime())) return new Date().toLocaleString('es-MX');
  return dateObj.toLocaleString('es-MX', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function buildCompactHeaderHtml(cfg, titleLabel, folio) {
  const workshopName = cfg.workshop?.nombre || 'RedOne';
  const telefono = cfg.workshop?.telefono || '';

  return `
    <div style="text-align:center;border-bottom:1px dashed #000;padding-bottom:4px;margin-bottom:4px;">
      <div class="ticket-logo-wrap" style="margin-bottom:2px;">
        <img
          src="assets/logo-light.png"
          alt="${escapeHtml(workshopName)}"
          class="ticket-logo-img"
          onerror="this.style.display='none';var fb=this.nextElementSibling;if(fb)fb.style.display='block';"
        />
        <div style="display:none;font-size:13px;font-weight:900;letter-spacing:0.03em;color:#000;">
          ${escapeHtml(workshopName)}
        </div>
      </div>
      ${telefono ? `<div style="font-size:8px;color:#000;">Tel / WA: ${escapeHtml(telefono)}</div>` : ''}
      <div style="margin-top:2px;font-size:8.5px;font-weight:900;">
        ${escapeHtml(titleLabel)}${folio ? ` · ${escapeHtml(folio)}` : ''}
      </div>
    </div>
  `;
}

/**
 * Ticket compacto para cliente (sin QR y sin mano de obra interna):
 * Fecha, a nombre de quién, equipo, qué se le va a hacer,
 * anticipo (si hay) y resto por pagar.
 */
function buildOrderTicketBody(order, cfg) {
  const costoRef = Math.max(0, Number(order.costoRefaccion) || 0);
  const manoObra = Math.max(0, Number(order.manoObra) || 0);
  const rawTotal = Math.max(0, Number(order.precioTotal) || 0);
  const total = rawTotal > 0 ? rawTotal : costoRef + manoObra;
  const anticipo = Math.max(0, Number(order.anticipo) || 0);
  const restoPorPagar =
    order.saldoPendiente !== undefined && order.saldoPendiente !== null
      ? Math.max(0, Number(order.saldoPendiente) || 0)
      : Math.max(0, total - anticipo);

  const hasAdvance = anticipo > 0;
  const isPaidFull = restoPorPagar <= 0 && total > 0;

  return `
    ${buildCompactHeaderHtml(cfg, 'TICKET CLIENTE', order.folio)}

    <div style="font-size:9px;line-height:1.3;border-bottom:1px dashed #000;padding-bottom:4px;margin-bottom:4px;">
      <div><strong>Fecha:</strong> ${escapeHtml(formatDateTimeMX(order.createdAt))}</div>
      <div><strong>Cliente:</strong> ${escapeHtml(order.clienteNombre || 'Cliente')}</div>
      <div><strong>Equipo:</strong> ${escapeHtml(order.equipoCompleto || 'Equipo')}</div>
      <div><strong>Servicio:</strong> ${escapeHtml(order.servicioSolicitado || 'Reparación')}</div>
    </div>

    <div style="font-size:9px;line-height:1.35;border-bottom:1px dashed #000;padding-bottom:4px;margin-bottom:4px;">
      <table class="thermal-kv-table">
        ${
          hasAdvance
            ? `
            <tr>
              <td>Anticipo:</td>
              <td class="thermal-kv-val"><strong>${escapeHtml(formatMXN(anticipo))}</strong></td>
            </tr>
          `
            : ''
        }
        <tr>
          <td><strong>Resto por pagar:</strong></td>
          <td class="thermal-kv-val">
            <strong>${escapeHtml(formatMXN(restoPorPagar))}${isPaidFull ? ' (Pagado)' : ''}</strong>
          </td>
        </tr>
      </table>
    </div>

    <div style="text-align:center;font-size:8px;line-height:1.25;">
      <div>Garantía: ${escapeHtml(order.garantiaTexto || '30 días')}</div>
      <div>Presenta este ticket al recoger</div>
    </div>
    ${buildBlankLinesTailHtml(4)}
  `;
}

/**
 * Etiqueta mínima solo con QR para pegar en la parte trasera del equipo
 */
function buildQrStickerBody(order, cfg) {
  const workshopName = cfg.workshop?.nombre || 'RedOne';
  return `
    <div style="text-align:center;padding:2px 0;">
      <div style="font-size:8.5px;font-weight:900;color:#000;">
        ${escapeHtml(workshopName)} · ${escapeHtml(order.folio || '')}
      </div>
      <div style="font-size:8px;color:#000;margin-bottom:3px;">
        ${escapeHtml(order.equipoCompleto || 'Equipo')}
      </div>
      <div id="ticket-qr-mount" style="display:inline-block;"></div>
    </div>
    ${buildBlankLinesTailHtml(4)}
  `;
}

function buildSaleTicketBody(sale, cfg) {
  const items = Array.isArray(sale.items) ? sale.items : [];
  const rowsHtml = items
    .map(
      (it) => `
      <div style="border-bottom:1px dotted #999;padding:2px 0;font-size:8.5px;">
        <div style="font-weight:700;">${escapeHtml(it.nombre)}</div>
        <table class="thermal-kv-table">
          <tr>
            <td>${Number(it.cantidad || 1)} x ${escapeHtml(formatMXN(it.precioUnitario))}</td>
            <td class="thermal-kv-val"><strong>${escapeHtml(formatMXN(it.subtotal))}</strong></td>
          </tr>
        </table>
      </div>
    `
    )
    .join('');

  return `
    ${buildCompactHeaderHtml(cfg, 'NOTA DE VENTA', sale.folio)}
    <div style="font-size:8.5px;line-height:1.3;border-bottom:1px dashed #000;padding-bottom:3px;margin-bottom:4px;">
      <div><strong>Fecha:</strong> ${escapeHtml(formatDateTimeMX(sale.fecha || sale.createdAt))}</div>
      <div><strong>Cliente:</strong> ${escapeHtml(sale.clienteNombre || 'Público General')}</div>
    </div>
    <div style="margin-bottom:4px;">${rowsHtml}</div>
    <div style="font-size:9px;border-top:1px solid #000;padding-top:3px;">
      <table class="thermal-kv-table">
        <tr>
          <td><strong>Resto por pagar:</strong></td>
          <td class="thermal-kv-val"><strong>${escapeHtml(formatMXN(0))} (Pagado)</strong></td>
        </tr>
        <tr>
          <td>Total pagado:</td>
          <td class="thermal-kv-val"><strong>${escapeHtml(formatMXN(sale.total))}</strong></td>
        </tr>
      </table>
    </div>
    ${buildBlankLinesTailHtml(4)}
  `;
}

function buildQuoteTicketBody(quote, cfg) {
  return `
    ${buildCompactHeaderHtml(cfg, 'COTIZACIÓN', quote.folio)}
    <div style="font-size:8.5px;line-height:1.3;border-bottom:1px dashed #000;padding-bottom:4px;margin-bottom:4px;">
      <div><strong>Fecha:</strong> ${escapeHtml(formatDateTimeMX(quote.createdAt))}</div>
      <div><strong>Cliente:</strong> ${escapeHtml(quote.clienteNombre || 'Cliente')}</div>
      <div><strong>Equipo:</strong> ${escapeHtml(quote.equipo || '')}</div>
      <div><strong>Servicio:</strong> ${escapeHtml(quote.servicio || 'Reparación')}</div>
    </div>
    <div style="font-size:9px;line-height:1.35;">
      <table class="thermal-kv-table">
        ${
          Number(quote.totalIncell) > 0
            ? `<tr><td>INCELL:</td><td class="thermal-kv-val"><strong>${escapeHtml(formatMXN(quote.totalIncell))}</strong></td></tr>`
            : ''
        }
        ${
          Number(quote.totalOled) > 0
            ? `<tr><td>OLED / Orig.:</td><td class="thermal-kv-val"><strong>${escapeHtml(formatMXN(quote.totalOled))}</strong></td></tr>`
            : ''
        }
        ${
          Number(quote.totalUnico) > 0
            ? `<tr><td>Total:</td><td class="thermal-kv-val"><strong>${escapeHtml(formatMXN(quote.totalUnico))}</strong></td></tr>`
            : ''
        }
      </table>
    </div>
    ${buildBlankLinesTailHtml(4)}
  `;
}

/**
 * Abre el modal global de vista previa e impresión de ticket térmico
 * @param {'ORDER'|'QR_STICKER'|'SALE'|'QUOTE'|'ALLY_BACK'} type
 * @param {Object} data
 */
export function openThermalTicketModal(type, data) {
  ensureThermalPrintStyles();
  const root = document.getElementById('ticket-modal-root');
  if (!root || !data) return;

  const cfg = storageAdapter.getConfig();
  let widthMode = cfg.workshop?.ticketSize === '80mm' ? '80mm' : '58mm';

  let innerTicketHtml = '';
  let qrPayload = '';
  let modalTitle = 'Vista Previa de Ticket';

  if (type === 'QR_STICKER' || type === 'ALLY_BACK') {
    innerTicketHtml = buildQrStickerBody(data, cfg);
    qrPayload = `REDONE|ORDEN|${data.folio}|${data.equipoCompleto || ''}`;
    modalTitle = `QR Equipo · ${data.folio || ''}`;
  } else if (type === 'ORDER') {
    innerTicketHtml = buildOrderTicketBody(data, cfg);
    qrPayload = '';
    modalTitle = `Ticket Cliente · ${data.folio || ''}`;
  } else if (type === 'SALE') {
    innerTicketHtml = buildSaleTicketBody(data, cfg);
    qrPayload = '';
    modalTitle = `Ticket Venta · ${data.folio || ''}`;
  } else {
    innerTicketHtml = buildQuoteTicketBody(data, cfg);
    qrPayload = '';
    modalTitle = `Cotización · ${data.folio || ''}`;
  }

  root.innerHTML = `
    <div
      id="ticket-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Vista previa de ticket térmico"
      style="position:fixed;inset:0;z-index:9500;background:rgba(10,13,18,0.86);backdrop-filter:blur(4px);display:flex;align-items:center;justify-content:center;padding:16px;overflow-y:auto;"
    >
      <div class="card w-full max-w-md space-y-4" style="max-height:92vh;overflow-y:auto;">
        <div id="ticket-modal-header" class="flex items-center justify-between gap-2 border-b pb-3">
          <div class="flex items-center gap-2">
            <i class="fa-solid fa-print theme-text" aria-hidden="true"></i>
            <h2 class="text-sm font-black text-white" style="margin:0;">${escapeHtml(modalTitle)}</h2>
          </div>

          <div class="flex items-center gap-1.5">
            <button type="button" id="btn-ticket-width-58" class="btn btn-sm ${widthMode === '58mm' ? 'btn-primary' : 'btn-secondary'}">58mm</button>
            <button type="button" id="btn-ticket-width-80" class="btn btn-sm ${widthMode === '80mm' ? 'btn-primary' : 'btn-secondary'}">80mm</button>
            <button type="button" id="btn-ticket-close" aria-label="Cerrar vista previa" class="btn btn-danger btn-sm btn-icon-only">
              <i class="fa-solid fa-xmark" aria-hidden="true"></i>
            </button>
          </div>
        </div>

        <div id="ticket-preview-box" style="background:#0B0E14;border:1px solid #2B313E;border-radius:12px;padding:14px;overflow-x:auto;">
          <div id="thermal-print-area" class="thermal-ticket-sheet thermal-${widthMode}">
            ${innerTicketHtml}
          </div>
        </div>

        <div id="ticket-modal-footer" class="grid grid-cols-2 gap-2">
          <button type="button" id="btn-ticket-close-footer" class="btn btn-secondary">
            Cerrar
          </button>
          <button type="button" id="btn-ticket-print-now" class="btn btn-primary">
            <i class="fa-solid fa-print" aria-hidden="true"></i>
            <span>Imprimir</span>
          </button>
        </div>
      </div>
    </div>
  `;

  const printArea = root.querySelector('#thermal-print-area');
  const qrMount = root.querySelector('#ticket-qr-mount');
  const getQrSize = (w) => (w === '80mm' ? 116 : 87);

  if (qrMount && qrPayload) {
    renderQRCodeInto(qrMount, qrPayload, getQrSize(widthMode));
  }

  const updatePaperWidth = (newWidth) => {
    widthMode = newWidth;
    if (printArea) {
      printArea.className = `thermal-ticket-sheet thermal-${widthMode}`;
    }
    const btn58 = root.querySelector('#btn-ticket-width-58');
    const btn80 = root.querySelector('#btn-ticket-width-80');
    if (btn58) btn58.className = `btn btn-sm ${widthMode === '58mm' ? 'btn-primary' : 'btn-secondary'}`;
    if (btn80) btn80.className = `btn btn-sm ${widthMode === '80mm' ? 'btn-primary' : 'btn-secondary'}`;
    if (qrMount && qrPayload) {
      renderQRCodeInto(qrMount, qrPayload, getQrSize(widthMode));
    }
  };

  const closeModal = () => {
    root.innerHTML = '';
  };

  root.querySelector('#btn-ticket-width-58')?.addEventListener('click', () => updatePaperWidth('58mm'));
  root.querySelector('#btn-ticket-width-80')?.addEventListener('click', () => updatePaperWidth('80mm'));
  root.querySelector('#btn-ticket-close')?.addEventListener('click', closeModal);
  root.querySelector('#btn-ticket-close-footer')?.addEventListener('click', closeModal);
  root.querySelector('#ticket-modal-backdrop')?.addEventListener('click', (e) => {
    if (e.target.id === 'ticket-modal-backdrop') closeModal();
  });

  root.querySelector('#btn-ticket-print-now')?.addEventListener('click', () => {
    window.print();
  });
}

export function openAllyBackTicketModal(order) {
  openThermalTicketModal('QR_STICKER', order);
}

export default {
  openThermalTicketModal,
  openAllyBackTicketModal
};
