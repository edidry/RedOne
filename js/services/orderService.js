/**
 * ============================================================================
 * REDONE V5.0 — SERVICIO DE ÓRDENES DE TALLER, FOLIOS, COSTOS B2B Y WHATSAPP
 * Archivo: js/services/orderService.js
 * ============================================================================
 * - Moneda estricta: Pesos Mexicanos ($0.00 MXN).
 * - Genera folios consecutivos (ORD-0001, COT-0001, VTA-0001).
 * - Calcula automáticamente accesorios NO recibidos para proteger al taller.
 * - Conserva fotografía del equipo en almacenamiento local (offline-first) y
 *   deja campos listos para sincronización posterior en nube/Drive.
 * - Conserva vínculos a inventario (inventoryPartIds y extrasRecepcion) para
 *   devolución y ajuste exacto de existencias.
 * - Registra anticipos, abonos y liquidaciones (individuales o por lote B2B)
 *   en Corte de Caja (STORES.CASH_MOVEMENTS).
 * - Para Tiendas Aliadas B2B: Total a Cobrar = Insumos/Piezas + Mano de Obra
 *   (deuda positiva a favor de RedOne: piezas reembolsables + ganancia MO).
 */

import { storageAdapter, STORES } from './storageAdapter.js';

export const ORDER_STATUSES = [
  'POR_ENVIAR_TALLER',
  'RECIBIDO',
  'EN_DIAGNOSTICO',
  'ESPERANDO_PIEZA',
  'EN_REPARACION',
  'LISTO',
  'ENTREGADO',
  'CANCELADO'
];

export const STATUS_LABELS = {
  POR_ENVIAR_TALLER: 'Por Enviar a Taller',
  RECIBIDO: 'Recibido',
  EN_DIAGNOSTICO: 'En Diagnóstico',
  ESPERANDO_PIEZA: 'Esperando Pieza',
  EN_REPARACION: 'En Reparación',
  LISTO: 'Listo para Entrega',
  ENTREGADO: 'Entregado',
  CANCELADO: 'Cancelado'
};

/**
 * Formatea cualquier cantidad numérica a Pesos Mexicanos ($0.00 MXN)
 * @param {number|string} amount
 * @returns {string}
 */
export function formatMXN(amount) {
  const num = Number(amount);
  const safeNum = Number.isFinite(num) ? num : 0;
  return (
    '$' +
    safeNum.toLocaleString('es-MX', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    }) +
    ' MXN'
  );
}

/**
 * Normaliza un número telefónico de México para enlaces wa.me
 * @param {string} rawPhone
 * @returns {string}
 */
export function sanitizeMexicanPhone(rawPhone) {
  const digits = String(rawPhone || '').replace(/\D+/g, '');
  if (!digits) return '';
  if (digits.length === 10) return `52${digits}`;
  if (digits.length === 12 && digits.startsWith('52')) return digits;
  if (digits.length === 13 && digits.startsWith('521')) return digits;
  return digits;
}

/**
 * Construye una URL de WhatsApp con mensaje prellenado
 * @param {string} phone
 * @param {string} message
 * @returns {string}
 */
export function buildWhatsAppUrl(phone, message) {
  const cleanPhone = sanitizeMexicanPhone(phone);
  const encodedText = encodeURIComponent(String(message || ''));
  if (!cleanPhone) {
    return `https://wa.me/?text=${encodedText}`;
  }
  return `https://wa.me/${cleanPhone}?text=${encodedText}`;
}

/**
 * Interpola variables {clave} dentro de una plantilla de WhatsApp
 * @param {string} template
 * @param {Object} variables
 * @returns {string}
 */
export function interpolateTemplate(template, variables = {}) {
  return String(template || '').replace(/\{([a-zA-Z0-9_]+)\}/g, (_, key) => {
    return variables[key] !== undefined && variables[key] !== null ? String(variables[key]) : '';
  });
}

/**
 * Genera el siguiente folio consecutivo para un almacén dado
 * @param {string} storeName
 * @param {string} prefix
 * @returns {Promise<string>}
 */
export async function generateNextFolio(storeName, prefix = 'ORD') {
  const items = await storageAdapter.getAll(storeName);
  let maxNumber = 0;

  items.forEach((item) => {
    const folioStr = String(item.folio || '');
    const match = folioStr.match(/(\d+)$/);
    if (match) {
      const parsed = parseInt(match[1], 10);
      if (parsed > maxNumber) maxNumber = parsed;
    }
  });

  const nextNum = String(maxNumber + 1).padStart(4, '0');
  return `${prefix}-${nextNum}`;
}

/**
 * Evalúa los accesorios entregados y devuelve el listado explícito de accesorios
 * que NO se recibieron (para prevención de reclamos en mostrador y ticket).
 * @param {Object} accessories
 * @returns {{ recibidos: string[], noRecibidos: string[], textoExclusion: string }}
 */
export function evaluateAccessoriesChecklist(accessories = {}) {
  const catalog = [
    { key: 'sim', label: 'Tarjeta SIM' },
    { key: 'sd', label: 'Memoria SD' },
    { key: 'funda', label: 'Funda / Protector' },
    { key: 'cargador', label: 'Cargador / Cable' }
  ];

  const recibidos = [];
  const noRecibidos = [];

  catalog.forEach((item) => {
    if (accessories[item.key]) {
      recibidos.push(item.label);
    } else {
      noRecibidos.push(item.label);
    }
  });

  const textoExclusion =
    noRecibidos.length > 0
      ? `NO SE RECIBE: ${noRecibidos.join(', ')}.`
      : 'Se reciben todos los accesorios básicos declarados.';

  return { recibidos, noRecibidos, textoExclusion };
}

/**
 * Registra un movimiento financiero en Corte de Caja
 * @param {Object} movement
 * @returns {Promise<Object|null>}
 */
export async function recordCashMovement({
  tipo = 'INGRESO',
  categoria = 'TALLER',
  concepto = '',
  monto = 0,
  metodoPago = 'EFECTIVO',
  folioReferencia = '',
  usuario = 'Sistema'
}) {
  const cleanAmount = Math.max(0, Number(monto) || 0);
  if (cleanAmount <= 0) return null;

  return storageAdapter.saveItem(STORES.CASH_MOVEMENTS, {
    tipo,
    categoria,
    concepto,
    monto: cleanAmount,
    metodoPago,
    folioReferencia,
    usuario,
    fecha: new Date().toISOString()
  });
}

function normalizeInventoryPartIds(rawIds = []) {
  if (!Array.isArray(rawIds)) return [];
  return rawIds.map((id) => String(id || '').trim()).filter(Boolean);
}

function normalizeExtrasRecepcion(rawExtras = []) {
  if (!Array.isArray(rawExtras)) return [];
  return rawExtras.map((ex, idx) => ({
    id: String(ex?.id || `ext_${Date.now()}_${idx}`),
    concepto: String(ex?.concepto || ex?.label || '').trim(),
    costo: Math.max(0, Number(ex?.costo) || 0),
    precio: Math.max(0, Number(ex?.precio) || 0),
    inventoryId: String(ex?.inventoryId || ex?.productId || '').trim()
  }));
}

/**
 * Normaliza la lista de insumos/piezas de una orden y calcula su costo total
 * Conservando vínculos a inventario (inventoryId / inventoryTag) cuando existan.
 * @param {Array} rawInsumos
 * @param {number} fallbackCost
 * @returns {{ insumos: Array<Object>, costoRefaccionTotal: number }}
 */
export function normalizeOrderSupplies(rawInsumos = [], fallbackCost = 0) {
  const cleaned = Array.isArray(rawInsumos)
    ? rawInsumos
        .map((item, idx) => {
          const inventoryId = String(item?.inventoryId || item?.productId || '').trim();
          const inventoryTag = String(item?.inventoryTag || item?.apartado || '').trim();
          const normalized = {
            id: String(item?.id || `ins_${Date.now()}_${idx}`),
            concepto: String(item?.concepto || '').trim(),
            costo: Math.max(0, Number(item?.costo) || 0)
          };
          if (inventoryId) normalized.inventoryId = inventoryId;
          if (inventoryTag) normalized.inventoryTag = inventoryTag;
          return normalized;
        })
        .filter((item) => item.concepto || item.costo > 0 || item.inventoryId)
    : [];

  if (cleaned.length > 0) {
    const sum = cleaned.reduce((acc, it) => acc + it.costo, 0);
    return {
      insumos: cleaned,
      costoRefaccionTotal: Math.round(sum * 100) / 100
    };
  }

  return {
    insumos: [],
    costoRefaccionTotal: Math.max(0, Number(fallbackCost) || 0)
  };
}

/**
 * Determina si una orden pertenece a una Tienda Aliada B2B
 * @param {Object} order
 * @returns {boolean}
 */
export function isOrderFromAllyStore(order) {
  if (!order) return false;
  const canal = String(order.origen || order.tipoCliente || '').trim().toUpperCase();
  if (canal === 'TIENDA_ALIADA' || canal === 'SUCURSAL' || canal === 'B2B') return true;
  return Boolean(String(order.sucursalAliada || '').trim());
}

/**
 * Crea y guarda una nueva orden de servicio en taller
 * @param {Object} payload
 * @param {Object} session
 * @returns {Promise<Object>}
 */
export async function createServiceOrder(payload, session) {
  const cfg = storageAdapter.getConfig();
  const folio = await generateNextFolio(STORES.ORDERS, 'ORD');

  const { insumos, costoRefaccionTotal } = normalizeOrderSupplies(
    payload.insumos,
    payload.costoRefaccion
  );
  const inventoryPartIds = normalizeInventoryPartIds(payload.inventoryPartIds);
  const extrasRecepcion = normalizeExtrasRecepcion(payload.extrasRecepcion);
  const manoObra = Math.max(0, Number(payload.manoObra) || 0);
  const hasExplicitTotal =
    payload.precioTotal !== undefined &&
    payload.precioTotal !== '' &&
    Number.isFinite(Number(payload.precioTotal));
  const precioTotal = hasExplicitTotal
    ? Math.max(0, Number(payload.precioTotal) || 0)
    : Math.max(0, costoRefaccionTotal + manoObra);
  const anticipo = Math.min(precioTotal, Math.max(0, Number(payload.anticipo) || 0));
  const saldoPendiente = Math.max(0, precioTotal - anticipo);
  const utilidadNeta = Math.round((precioTotal - costoRefaccionTotal - manoObra) * 100) / 100;

  const accInfo = evaluateAccessoriesChecklist(payload.accesorios);
  const fotoEquipo = String(payload.fotoEquipo || '').trim();

  const orderRecord = {
    folio,
    estado: 'RECIBIDO',
    tipoCliente: payload.tipoCliente || 'PUBLICO',
    sucursalAliada: payload.sucursalAliada || '',
    clienteNombre: String(payload.clienteNombre || 'Cliente Mostrador').trim(),
    clienteTelefono: String(payload.clienteTelefono || '').trim(),
    marca: String(payload.marca || '').trim(),
    modelo: String(payload.modelo || '').trim(),
    equipoCompleto: `${String(payload.marca || '').trim()} ${String(payload.modelo || '').trim()}`.trim(),
    imeiSerie: String(payload.imeiSerie || '').trim(),
    tipoBloqueo: payload.tipoBloqueo || 'NINGUNO',
    patronDesbloqueo: Array.isArray(payload.patronDesbloqueo) ? payload.patronDesbloqueo : [],
    pinDesbloqueo: String(payload.pinDesbloqueo || '').trim(),
    servicioSolicitado: String(payload.servicioSolicitado || '').trim(),
    fallaReportada: String(payload.fallaReportada || '').trim(),
    estadoFisico: String(payload.estadoFisico || 'Sin observaciones físicas adicionales').trim(),
    fotoEquipo,
    fotoSyncStatus: fotoEquipo ? 'LOCAL_ONLY' : 'NONE',
    fotoDriveUrl: null,
    accesorios: {
      sim: Boolean(payload.accesorios?.sim),
      sd: Boolean(payload.accesorios?.sd),
      funda: Boolean(payload.accesorios?.funda),
      cargador: Boolean(payload.accesorios?.cargador)
    },
    accesoriosRecibidosTexto: accInfo.recibidos.length > 0 ? accInfo.recibidos.join(', ') : 'Ninguno (Solo equipo)',
    accesoriosExclusionTexto: accInfo.textoExclusion,
    tiempoEntrega: payload.tiempoEntrega || cfg.catalogs?.deliveryTimes?.[0] || 'Mismo día',
    garantiaDias: Number(payload.garantiaDias ?? cfg.workshop?.garantiaDias ?? 30),
    garantiaTexto: payload.garantiaTexto || `${cfg.workshop?.garantiaDias || 30} días contra defectos de fábrica`,
    inventoryPartIds,
    extrasRecepcion,
    insumos,
    costoRefaccion: costoRefaccionTotal,
    manoObra,
    precioTotal,
    utilidadNeta,
    anticipo,
    saldoPendiente,
    pagadoTienda: false,
    metodoPagoAnticipo: payload.metodoPagoAnticipo || 'EFECTIVO',
    recibidoPor: session?.name || session?.username || 'Staff RedOne',
    historialEstados: [
      {
        estado: 'RECIBIDO',
        fecha: new Date().toISOString(),
        usuario: session?.name || 'Staff RedOne',
        nota: 'Ingreso inicial al taller'
      }
    ]
  };

  const savedOrder = await storageAdapter.saveItem(STORES.ORDERS, orderRecord);

  if (anticipo > 0) {
    await recordCashMovement({
      tipo: 'INGRESO',
      categoria: 'ANTICIPO_TALLER',
      concepto: `Anticipo orden ${savedOrder.folio} · ${savedOrder.equipoCompleto} (${savedOrder.clienteNombre})`,
      monto: anticipo,
      metodoPago: savedOrder.metodoPagoAnticipo,
      folioReferencia: savedOrder.folio,
      usuario: savedOrder.recibidoPor
    });
  }

  return savedOrder;
}

/**
 * Actualiza los datos generales, recepción, seguridad o importes de una orden existente.
 * @param {string} orderId
 * @param {Object} payload
 * @param {Object} session
 * @returns {Promise<Object>}
 */
export async function updateOrderFull(orderId, payload = {}, session) {
  const order = await storageAdapter.getById(STORES.ORDERS, orderId);
  if (!order) throw new Error('Orden no encontrada');

  const { insumos, costoRefaccionTotal } = normalizeOrderSupplies(
    payload.insumos !== undefined ? payload.insumos : order.insumos,
    payload.costoRefaccion !== undefined ? payload.costoRefaccion : order.costoRefaccion
  );

  const inventoryPartIds =
    payload.inventoryPartIds !== undefined
      ? normalizeInventoryPartIds(payload.inventoryPartIds)
      : normalizeInventoryPartIds(order.inventoryPartIds);

  const extrasRecepcion =
    payload.extrasRecepcion !== undefined
      ? normalizeExtrasRecepcion(payload.extrasRecepcion)
      : normalizeExtrasRecepcion(order.extrasRecepcion);

  const manoObra =
    payload.manoObra !== undefined
      ? Math.max(0, Number(payload.manoObra) || 0)
      : Math.max(0, Number(order.manoObra) || 0);

  const precioTotal =
    payload.precioTotal !== undefined
      ? Math.max(0, Number(payload.precioTotal) || 0)
      : Math.max(0, Number(order.precioTotal) || 0);

  const anticipo =
    payload.anticipo !== undefined
      ? Math.min(precioTotal, Math.max(0, Number(payload.anticipo) || 0))
      : Math.min(precioTotal, Math.max(0, Number(order.anticipo) || 0));

  const saldoPendiente = Math.max(0, precioTotal - anticipo);
  const utilidadNeta = Math.round((precioTotal - costoRefaccionTotal - manoObra) * 100) / 100;

  const marca =
    payload.marca !== undefined ? String(payload.marca || '').trim() : order.marca || '';
  const modelo =
    payload.modelo !== undefined ? String(payload.modelo || '').trim() : order.modelo || '';
  const equipoCompleto =
    String(payload.equipoCompleto || `${marca} ${modelo}`).trim() || order.equipoCompleto;

  const accSource = payload.accesorios || order.accesorios || {};
  const accInfo = evaluateAccessoriesChecklist(accSource);

  const tipoBloqueo = payload.tipoBloqueo || order.tipoBloqueo || 'NINGUNO';
  const patronDesbloqueo =
    tipoBloqueo === 'PATRON'
      ? Array.isArray(payload.patronDesbloqueo)
        ? payload.patronDesbloqueo
        : order.patronDesbloqueo || []
      : [];
  const pinDesbloqueo =
    tipoBloqueo === 'PIN'
      ? String(payload.pinDesbloqueo ?? order.pinDesbloqueo ?? '').trim()
      : '';

  const nextPhoto =
    payload.fotoEquipo !== undefined
      ? String(payload.fotoEquipo || '').trim()
      : String(order.fotoEquipo || '').trim();
  const photoChanged = nextPhoto !== String(order.fotoEquipo || '').trim();

  const history = Array.isArray(order.historialEstados) ? [...order.historialEstados] : [];
  history.push({
    estado: order.estado,
    fecha: new Date().toISOString(),
    usuario: session?.name || session?.username || 'Staff RedOne',
    nota: 'Orden editada desde recepción / control'
  });

  return storageAdapter.saveItem(STORES.ORDERS, {
    ...order,
    tipoCliente: payload.tipoCliente || order.tipoCliente || 'PUBLICO',
    sucursalAliada:
      payload.sucursalAliada !== undefined ? payload.sucursalAliada : order.sucursalAliada || '',
    clienteNombre:
      payload.clienteNombre !== undefined
        ? String(payload.clienteNombre || 'Cliente Mostrador').trim()
        : order.clienteNombre,
    clienteTelefono:
      payload.clienteTelefono !== undefined
        ? String(payload.clienteTelefono || '').trim()
        : order.clienteTelefono,
    marca,
    modelo,
    equipoCompleto,
    imeiSerie:
      payload.imeiSerie !== undefined ? String(payload.imeiSerie || '').trim() : order.imeiSerie,
    tipoBloqueo,
    patronDesbloqueo,
    pinDesbloqueo,
    servicioSolicitado:
      payload.servicioSolicitado !== undefined
        ? String(payload.servicioSolicitado || '').trim()
        : order.servicioSolicitado,
    fallaReportada:
      payload.fallaReportada !== undefined
        ? String(payload.fallaReportada || '').trim()
        : order.fallaReportada,
    estadoFisico:
      payload.estadoFisico !== undefined
        ? String(payload.estadoFisico || '').trim()
        : order.estadoFisico,
    fotoEquipo: nextPhoto,
    fotoSyncStatus: nextPhoto
      ? photoChanged
        ? 'LOCAL_ONLY'
        : order.fotoSyncStatus || 'LOCAL_ONLY'
      : 'NONE',
    fotoDriveUrl: nextPhoto && !photoChanged ? order.fotoDriveUrl || null : null,
    accesorios: {
      sim: Boolean(accSource.sim),
      sd: Boolean(accSource.sd),
      funda: Boolean(accSource.funda),
      cargador: Boolean(accSource.cargador)
    },
    accesoriosRecibidosTexto:
      accInfo.recibidos.length > 0 ? accInfo.recibidos.join(', ') : 'Ninguno (Solo equipo)',
    accesoriosExclusionTexto: accInfo.textoExclusion,
    tiempoEntrega: payload.tiempoEntrega || order.tiempoEntrega,
    garantiaTexto: payload.garantiaTexto || order.garantiaTexto,
    inventoryPartIds,
    extrasRecepcion,
    insumos,
    costoRefaccion: costoRefaccionTotal,
    manoObra,
    precioTotal,
    utilidadNeta,
    anticipo,
    saldoPendiente,
    metodoPagoAnticipo: payload.metodoPagoAnticipo || order.metodoPagoAnticipo || 'EFECTIVO',
    historialEstados: history
  });
}

/**
 * Elimina una orden guardada del almacén de órdenes.
 * @param {string} orderId
 * @returns {Promise<boolean>}
 */
export async function deleteServiceOrder(orderId) {
  if (!orderId) throw new Error('ID de orden inválido');
  if (typeof storageAdapter.deleteItem === 'function') {
    await storageAdapter.deleteItem(STORES.ORDERS, orderId);
    return true;
  }
  if (typeof storageAdapter.removeItem === 'function') {
    await storageAdapter.removeItem(STORES.ORDERS, orderId);
    return true;
  }
  const all = await storageAdapter.getAll(STORES.ORDERS);
  const filtered = all.filter((item) => item.id !== orderId);
  await storageAdapter.saveAll(STORES.ORDERS, filtered);
  return true;
}

/**
 * Actualiza los insumos/piezas, costos, mano de obra y precio total de una orden.
 * Si el precio total viene vacío, calcula automáticamente:
 * Total a Cobrar = Costo de Insumos/Piezas + Mano de Obra (deuda positiva B2B).
 * @param {string} orderId
 * @param {Object} updates
 * @param {Object} session
 * @returns {Promise<Object>}
 */
export async function updateOrderDetailsAndCosts(orderId, updates = {}, session) {
  const order = await storageAdapter.getById(STORES.ORDERS, orderId);
  if (!order) throw new Error('Orden no encontrada');

  const { insumos, costoRefaccionTotal } = normalizeOrderSupplies(
    updates.insumos !== undefined ? updates.insumos : order.insumos,
    updates.costoRefaccion !== undefined ? updates.costoRefaccion : order.costoRefaccion
  );

  const manoObra =
    updates.manoObra !== undefined
      ? Math.max(0, Number(updates.manoObra) || 0)
      : Math.max(0, Number(order.manoObra) || 0);

  const sumPartsAndLabor = Math.round((costoRefaccionTotal + manoObra) * 100) / 100;

  let precioTotal = 0;
  if (updates.precioTotal !== undefined && updates.precioTotal !== '' && Number(updates.precioTotal) >= 0) {
    precioTotal = Math.max(0, Number(updates.precioTotal) || 0);
  } else if (sumPartsAndLabor > 0) {
    precioTotal = sumPartsAndLabor;
  } else {
    precioTotal = Math.max(0, Number(order.precioTotal) || 0);
  }

  const isAlly = isOrderFromAllyStore(order);
  const pagadoTienda =
    updates.pagadoTienda !== undefined ? Boolean(updates.pagadoTienda) : Boolean(order.pagadoTienda);

  let anticipo =
    updates.anticipo !== undefined
      ? Math.min(precioTotal, Math.max(0, Number(updates.anticipo) || 0))
      : Math.min(precioTotal, Math.max(0, Number(order.anticipo) || 0));

  if (isAlly && pagadoTienda) {
    anticipo = precioTotal;
  } else if (isAlly && updates.pagadoTienda === false) {
    anticipo = 0;
  }

  const saldoPendiente = Math.max(0, precioTotal - anticipo);
  const utilidadNeta = Math.round((precioTotal - costoRefaccionTotal - manoObra) * 100) / 100;

  const nextState = updates.estado || order.estado;
  const nextEtapaAliado =
    nextState === 'POR_ENVIAR_TALLER' ? 'POR_ENVIAR' : 'EN_TALLER';

  const history = Array.isArray(order.historialEstados) ? [...order.historialEstados] : [];
  history.push({
    estado: nextState,
    fecha: new Date().toISOString(),
    usuario: session?.name || 'Admin RedOne',
    nota:
      updates.nota ||
      `Costos actualizados · Piezas: ${formatMXN(costoRefaccionTotal)} + MO: ${formatMXN(manoObra)} = Total: ${formatMXN(precioTotal)}`
  });

  const updatedOrder = await storageAdapter.saveItem(STORES.ORDERS, {
    ...order,
    estado: nextState,
    etapaAliado: nextEtapaAliado,
    servicioSolicitado:
      updates.servicioSolicitado !== undefined
        ? String(updates.servicioSolicitado || '').trim() || order.servicioSolicitado
        : order.servicioSolicitado,
    fallaReportada:
      updates.fallaReportada !== undefined
        ? String(updates.fallaReportada || '').trim()
        : order.fallaReportada,
    tiempoEntrega:
      updates.tiempoEntrega !== undefined
        ? String(updates.tiempoEntrega || '').trim() || order.tiempoEntrega
        : order.tiempoEntrega,
    estadoFisico:
      updates.estadoFisico !== undefined
        ? String(updates.estadoFisico || '').trim()
        : order.estadoFisico,
    pagadoTienda,
    pagadoB2B: isAlly ? pagadoTienda : Boolean(order.pagadoB2B),
    fechaPagoTienda: pagadoTienda ? order.fechaPagoTienda || new Date().toISOString() : null,
    insumos,
    costoRefaccion: costoRefaccionTotal,
    manoObra,
    precioTotal,
    utilidadNeta,
    anticipo,
    saldoPendiente,
    historialEstados: history
  });

  return updatedOrder;
}

/**
 * Marca una o varias órdenes de Tienda Aliada como PAGADAS (individual o por lote)
 * y registra el ingreso correspondiente en Corte de Caja.
 * @param {string[]} orderIds
 * @param {string} metodoPago
 * @param {Object} session
 * @returns {Promise<{ updatedOrders: Object[], totalCobrado: number }>}
 */
export async function markAllyOrdersAsPaid(orderIds = [], metodoPago = 'EFECTIVO', session) {
  const ids = Array.isArray(orderIds) ? orderIds.filter(Boolean) : [];
  if (ids.length === 0) return { updatedOrders: [], totalCobrado: 0 };

  const updatedOrders = [];
  let totalCobrado = 0;
  const nowIso = new Date().toISOString();

  for (const id of ids) {
    const ord = await storageAdapter.getById(STORES.ORDERS, id);
    if (!ord) continue;

    const total = Math.max(
      0,
      Number(ord.precioTotal) || (Number(ord.costoRefaccion) || 0) + (Number(ord.manoObra) || 0)
    );
    const alreadyPaid = Boolean(ord.pagadoTienda) || (total > 0 && (Number(ord.saldoPendiente) || 0) <= 0);
    const pendingAmount = alreadyPaid
      ? 0
      : Math.max(0, Number(ord.saldoPendiente) || total - (Number(ord.anticipo) || 0));

    const history = Array.isArray(ord.historialEstados) ? [...ord.historialEstados] : [];
    history.push({
      estado: ord.estado,
      fecha: nowIso,
      usuario: session?.name || 'Admin RedOne',
      nota: `Liquidado por tienda aliada (${formatMXN(pendingAmount > 0 ? pendingAmount : total)})`
    });

    const saved = await storageAdapter.saveItem(STORES.ORDERS, {
      ...ord,
      precioTotal: total,
      anticipo: total,
      saldoPendiente: 0,
      pagadoTienda: true,
      pagadoB2B: true,
      fechaPagoTienda: nowIso,
      historialEstados: history
    });

    updatedOrders.push(saved);

    if (pendingAmount > 0) {
      totalCobrado += pendingAmount;
      await recordCashMovement({
        tipo: 'INGRESO',
        categoria: 'LIQUIDACION_B2B',
        concepto: `Pago Tienda Aliada (${ord.sucursalAliada || 'B2B'}) · ${ord.folio} · ${ord.equipoCompleto}`,
        monto: pendingAmount,
        metodoPago,
        folioReferencia: ord.folio,
        usuario: session?.name || 'Admin RedOne'
      });
    }
  }

  return {
    updatedOrders,
    totalCobrado: Math.round(totalCobrado * 100) / 100
  };
}

/**
 * Actualiza el estado de una orden y, si se abona o liquida saldo, lo registra en caja
 * @param {string} orderId
 * @param {Object} updates
 * @param {Object} session
 * @returns {Promise<Object>}
 */
export async function updateOrderStatusAndPayment(
  orderId,
  { nuevoEstado, abonoExtra = 0, metodoPago = 'EFECTIVO', nota = '' },
  session
) {
  const order = await storageAdapter.getById(STORES.ORDERS, orderId);
  if (!order) throw new Error('Orden no encontrada');

  const extra = Math.max(0, Number(abonoExtra) || 0);
  const nuevoAnticipo = Math.min(order.precioTotal, (Number(order.anticipo) || 0) + extra);
  const nuevoSaldo = Math.max(0, (Number(order.precioTotal) || 0) - nuevoAnticipo);

  const nextState = nuevoEstado || order.estado;
  const nextEtapaAliado =
    nextState === 'POR_ENVIAR_TALLER' ? 'POR_ENVIAR' : 'EN_TALLER';
  const history = Array.isArray(order.historialEstados) ? [...order.historialEstados] : [];

  const isAlly = isOrderFromAllyStore(order);
  const isNowPaidAlly =
    isAlly && (Boolean(order.pagadoTienda) || (order.precioTotal > 0 && nuevoSaldo <= 0));

  if (nextState !== order.estado || extra > 0 || nota) {
    history.push({
      estado: nextState,
      fecha: new Date().toISOString(),
      usuario: session?.name || 'Staff RedOne',
      nota:
        nota ||
        (extra > 0
          ? `Abono recibido por ${formatMXN(extra)}`
          : `Cambio a ${STATUS_LABELS[nextState] || nextState}`)
    });
  }

  const updated = await storageAdapter.saveItem(STORES.ORDERS, {
    ...order,
    estado: nextState,
    etapaAliado: nextEtapaAliado,
    fechaEntrega: nextState === 'ENTREGADO' ? new Date().toISOString() : order.fechaEntrega || null,
    anticipo: nuevoAnticipo,
    saldoPendiente: nuevoSaldo,
    pagadoTienda: isNowPaidAlly,
    historialEstados: history
  });

  if (extra > 0) {
    await recordCashMovement({
      tipo: 'INGRESO',
      categoria: nextState === 'ENTREGADO' ? 'LIQUIDACION_TALLER' : 'ABONO_TALLER',
      concepto: `${nextState === 'ENTREGADO' ? 'Liquidación' : 'Abono'} orden ${updated.folio} · ${updated.equipoCompleto}`,
      monto: extra,
      metodoPago,
      folioReferencia: updated.folio,
      usuario: session?.name || 'Staff RedOne'
    });
  }

  return updated;
}

/**
 * Construye el enlace de WhatsApp según el evento de la orden
 * @param {Object} order
 * @param {'ordenRecibida'|'ordenLista'|'ordenEntregada'} eventType
 * @returns {string}
 */
export function buildOrderWhatsAppLink(order, eventType = 'ordenRecibida') {
  const cfg = storageAdapter.getConfig();
  const templates = cfg.whatsappTemplates || {};
  const template =
    templates[eventType] ||
    templates.ordenRecibida ||
    'Hola *{cliente}*, actualización de tu orden *{folio}* ({equipo}) en *RedOne*.';

  const message = interpolateTemplate(template, {
    cliente: order.clienteNombre,
    equipo: order.equipoCompleto,
    folio: order.folio,
    servicio: order.servicioSolicitado,
    total: formatMXN(order.precioTotal),
    anticipo: formatMXN(order.anticipo),
    saldo: formatMXN(order.saldoPendiente),
    tiempoEntrega: order.tiempoEntrega,
    garantiaTexto: order.garantiaTexto,
    accesoriosFaltantes: order.accesoriosExclusionTexto
  });

  return buildWhatsAppUrl(order.clienteTelefono, message);
}

export default {
  ORDER_STATUSES,
  STATUS_LABELS,
  formatMXN,
  sanitizeMexicanPhone,
  buildWhatsAppUrl,
  interpolateTemplate,
  generateNextFolio,
  evaluateAccessoriesChecklist,
  recordCashMovement,
  normalizeOrderSupplies,
  isOrderFromAllyStore,
  createServiceOrder,
  updateOrderFull,
  deleteServiceOrder,
  updateOrderDetailsAndCosts,
  markAllyOrdersAsPaid,
  updateOrderStatusAndPayment,
  buildOrderWhatsAppLink
};
