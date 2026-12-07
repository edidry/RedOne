/**
 * ============================================================================
 * REDONE V5.0 — ACCIONES DE GUARDADO, TICKET Y RECEPCIÓN DEL COTIZADOR
 * Archivo: js/modules/cotizador/accionesCotizador.js
 * ============================================================================
 * - Centraliza las operaciones externas del cotizador:
 *   1. Guardar presupuesto en STORES.QUOTES con folio automático.
 *   2. Abrir el modal de ticket térmico (58mm) para cotización actual o guardada.
 *   3. Transferir la opción aceptada hacia #recepcion mediante sessionStorage,
 *      conservando los IDs de piezas del inventario para descontar al guardar
 *      y trasladando la mano de obra interna sin mostrarla en el ticket.
 */

import { storageAdapter, STORES } from '../../services/storageAdapter.js';
import { generateNextFolio } from '../../services/orderService.js';
import { openThermalTicketModal } from '../../services/ticketService.js';
import { cloudSyncService } from '../../services/cloudSyncService.js';

function limpiarTextoEquipo(valor) {
  const texto = String(valor || '').trim();
  if (!texto) return '';
  const normalizado = texto.toLowerCase();
  if (
    normalizado === 'equipo por confirmar' ||
    normalizado === 'sin modelo' ||
    normalizado === 'por confirmar'
  ) {
    return '';
  }
  return texto;
}

function dedupeIds(list = []) {
  return Array.from(
    new Set(
      (Array.isArray(list) ? list : [])
        .map((id) => String(id || '').trim())
        .filter(Boolean)
    )
  );
}

function mapExtrasToRecepcion(rawExtras = []) {
  return rawExtras.map((ex, idx) => ({
    id: ex.id || `ext_cot_${Date.now()}_${idx}`,
    concepto: String(ex.concepto || ex.nombre || `Extra ${idx + 1}`).trim(),
    costo: Math.max(0, Number(ex.costoRefaccion ?? ex.costo) || 0),
    precio: Math.max(0, Number(ex.manoObra ?? ex.precio) || 0),
    inventoryId: ex.inventoryId ? String(ex.inventoryId).trim() : ''
  }));
}

export async function guardarPresupuestoEnHistorial(state, session) {
  const folio = await generateNextFolio(STORES.QUOTES, 'COT');
  let saved = await storageAdapter.saveItem(STORES.QUOTES, {
    ...state,
    folio,
    creadoPor: session?.name || 'Staff RedOne'
  });

  if (cloudSyncService?.isEnabled?.()) {
    try {
      const syncRes = await cloudSyncService.saveAndSyncItem(STORES.QUOTES, saved);
      saved = syncRes?.record || saved;
    } catch (_) {}
  }

  return saved;
}

export function imprimirTicketCotizacion(quoteData, folioOverride = '') {
  const isMobile = !quoteData.categoria || quoteData.categoria === 'CELULARES';
  const extrasNames = (quoteData.extras || [])
    .map((e) => e.concepto || e.nombre)
    .filter(Boolean)
    .join(', ');

  const folio = folioOverride || quoteData.folio || '';
  const createdAt = quoteData.createdAt || new Date().toISOString();

  if (!isMobile) {
    const fullService = extrasNames
      ? `${quoteData.servicioPrincipal || 'Servicio'} + ${extrasNames}`
      : quoteData.servicioPrincipal || 'Servicio Técnico';

    openThermalTicketModal('QUOTE', {
      ...quoteData,
      folio,
      createdAt,
      servicio: fullService,
      totalUnico:
        Number(quoteData.totalGeneralServicio) || Number(quoteData.totalServicioPrincipal) || 0
    });
    return;
  }

  const primaryTotal =
    Number(quoteData.totalComboOledExtras) > 0 && Number(quoteData.totalExtras) > 0
      ? quoteData.totalComboOledExtras
      : Number(quoteData.totalOled) > 0
        ? quoteData.totalOled
        : Number(quoteData.totalIncell) > 0
          ? quoteData.totalIncell
          : quoteData.totalExtras;

  openThermalTicketModal('QUOTE', {
    ...quoteData,
    folio,
    createdAt,
    servicio: extrasNames
      ? `Pantalla / Servicio + ${extrasNames}`
      : 'Cambio de Pantalla / Reparación',
    totalUnico: primaryTotal
  });
}

export function enviarCotizacionARecepcion(q, mode) {
  let servicioSolicitado = 'Reparación General';
  let costoRefaccion = 0;
  let manoObra = 0;
  let precioTotal = 0;

  const rawExtras = Array.isArray(q.extras) ? q.extras : [];
  const extrasNames = rawExtras
    .map((e) => e.concepto || e.nombre)
    .filter(Boolean)
    .join(', ');

  const extraInventoryIds = rawExtras
    .map((e) => String(e?.inventoryId || '').trim())
    .filter(Boolean);

  const mainIds = dedupeIds(q.inventoryPartIds);

  let inventoryPartIds = [];
  let extrasRecepcion = [];

  if (mode === 'INCELL') {
    servicioSolicitado = 'Cambio de pantalla INCELL';
    costoRefaccion = Number(q.costoIncell) || 0;
    manoObra = Math.max(0, Number(q.manoObraIncell ?? q.manoObra) || 0);
    precioTotal = Number(q.totalIncell) || 0;
    inventoryPartIds = [...mainIds];
  } else if (mode === 'OLED') {
    servicioSolicitado = 'Cambio de pantalla OLED / Original';
    costoRefaccion = Number(q.costoOled) || 0;
    manoObra = Math.max(0, Number(q.manoObraOled ?? q.manoObra) || 0);
    precioTotal = Number(q.totalOled) || 0;
    inventoryPartIds = [...mainIds];
  } else if (mode === 'EXTRAS') {
    servicioSolicitado = extrasNames || 'Servicios adicionales';
    costoRefaccion = Number(q.extrasCostoTotal) || 0;
    manoObra = Math.max(0, Number(q.manoObraExtras ?? q.manoObra) || 0);
    precioTotal = Number(q.totalExtras) || 0;
    extrasRecepcion = mapExtrasToRecepcion(rawExtras);
  } else if (mode === 'COMBO_INCELL') {
    servicioSolicitado = extrasNames
      ? `Cambio de pantalla INCELL + ${extrasNames}`
      : 'Cambio de pantalla INCELL';
    costoRefaccion = Number(q.costoComboIncellExtras) || 0;
    manoObra = Math.max(0, Number(q.manoObraComboIncell ?? q.manoObraIncell ?? q.manoObra) || 0);
    precioTotal = Number(q.totalComboIncellExtras) || 0;
    inventoryPartIds = [...mainIds];
    extrasRecepcion = mapExtrasToRecepcion(rawExtras);
  } else if (mode === 'COMBO_OLED') {
    servicioSolicitado = extrasNames
      ? `Cambio de pantalla OLED + ${extrasNames}`
      : 'Cambio de pantalla OLED';
    costoRefaccion = Number(q.costoComboOledExtras) || 0;
    manoObra = Math.max(0, Number(q.manoObraComboOled ?? q.manoObraOled ?? q.manoObra) || 0);
    precioTotal = Number(q.totalComboOledExtras) || 0;
    inventoryPartIds = [...mainIds];
    extrasRecepcion = mapExtrasToRecepcion(rawExtras);
  } else if (mode === 'GENERAL') {
    const baseSvc = q.servicioPrincipal || 'Servicio Técnico';
    servicioSolicitado = extrasNames ? `${baseSvc} + ${extrasNames}` : baseSvc;
    costoRefaccion = Number(q.costoGeneralServicio) || Number(q.costoServicioPrincipal) || 0;
    manoObra = Math.max(0, Number(q.manoObraGeneral ?? q.manoObraServicioPrincipal ?? q.manoObra) || 0);
    precioTotal = Number(q.totalGeneralServicio) || Number(q.totalServicioPrincipal) || 0;
    inventoryPartIds = dedupeIds([...mainIds, ...extraInventoryIds]);
  }

  if (precioTotal <= 0) {
    window.RedOne?.toast?.('El importe de esa opción debe ser mayor a $0.00 MXN.', 'warning');
    return;
  }

  const marcaLimpia = limpiarTextoEquipo(q.marca);
  const modeloLimpio = limpiarTextoEquipo(q.modelo) || (!marcaLimpia ? limpiarTextoEquipo(q.equipo) : '');

  const draftPayload = {
    ...(q.tipoCliente ? { tipoCliente: q.tipoCliente } : {}),
    ...(q.sucursalAliada ? { sucursalAliada: q.sucursalAliada } : {}),
    clienteNombre: q.clienteNombre && q.clienteNombre !== 'Cliente' ? q.clienteNombre : '',
    clienteTelefono: q.clienteTelefono || '',
    marca: marcaLimpia,
    modelo: modeloLimpio,
    servicioSolicitado,
    tiempoEntrega: q.tiempoEntrega || '',
    garantiaTexto: q.garantiaTexto || '',
    inventoryPartIds,
    extrasRecepcion,
    costoRefaccion,
    manoObra,
    precioTotal,
    anticipo: 0
  };

  try {
    sessionStorage.setItem('redone_recepcion_draft_v1', JSON.stringify(draftPayload));
    window.RedOne?.toast?.(
      'Cotización enviada a Recepción con piezas vinculadas para descontar al guardar.',
      'info'
    );
    window.location.hash = '#recepcion';
  } catch (err) {
    window.RedOne?.toast?.(`No se pudo enviar a Recepción: ${err.message}`, 'error');
  }
}
