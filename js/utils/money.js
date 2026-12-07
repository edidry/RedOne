/**
 * ============================================================================
 * REDONE V5.1 — UTILIDAD COMPARTIDA DE MONEDA (PESOS MEXICANOS MXN)
 * Archivo: js/utils/money.js
 * ============================================================================
 * - Única fuente de redondeo, suma, porcentajes y formato de dinero en MXN.
 * - Redondeo "mitad hacia arriba" exacto (1.005 -> 1.01) sin errores binarios.
 * - Las sumas y porcentajes se calculan en centavos enteros.
 * - Acepta textos como "$1,200.50", "80" o "1200.5 MXN".
 */

/* ============================================================================
 * 1. CONVERSIÓN Y CENTAVOS ENTEROS
 * ========================================================================== */

/**
 * Convierte cualquier valor a número (puede ser negativo). Si no es válido, 0.
 * Quita "$", "MXN", espacios y comas de millares.
 */
export function parseMXN(val) {
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  if (val === null || val === undefined) return 0;
  const clean = String(val)
    .replace(/mxn/gi, '')
    .replace(/[$,\s]/g, '')
    .trim();
  if (!clean) return 0;
  const num = Number(clean);
  return Number.isFinite(num) ? num : 0;
}

/**
 * Pesos -> centavos enteros, redondeo mitad hacia arriba (por valor absoluto).
 * Ej.: 1.005 -> 101, 0.1 -> 10, -2.345 -> -235
 */
export function toCents(val) {
  const num = parseMXN(val);
  if (num === 0) return 0;
  const sign = num < 0 ? -1 : 1;
  const abs = Math.abs(num);
  const shifted = Number(`${abs}e2`);
  const cents = Number.isFinite(shifted) ? Math.round(shifted) : Math.round(abs * 100);
  return sign * cents;
}

/** Centavos enteros -> pesos con 2 decimales. */
export function fromCents(cents) {
  const num = Number(cents);
  if (!Number.isFinite(num)) return 0;
  return Math.round(num) / 100;
}

/* ============================================================================
 * 2. REDONDEO
 * ========================================================================== */

/** Redondeo con signo (para utilidad, ajustes, pérdidas). */
export function roundSignedMXN(val) {
  return fromCents(toCents(val));
}

/** Redondeo de precios, costos y cobros: nunca negativo. */
export function roundMXN(val) {
  const rounded = roundSignedMXN(val);
  return rounded > 0 ? rounded : 0;
}

/* ============================================================================
 * 3. SUMAS Y PORCENTAJES (EN CENTAVOS)
 * ========================================================================== */

/**
 * Suma una lista de importes sin errores de punto flotante.
 * Admite una función opcional para extraer el importe de cada elemento:
 *   sumMXN(items, (i) => i.precio * i.cantidad)
 */
export function sumMXN(list, getAmount) {
  if (!Array.isArray(list)) return 0;
  const totalCents = list.reduce((acc, item) => {
    const raw = typeof getAmount === 'function' ? getAmount(item) : item;
    return acc + toCents(raw);
  }, 0);
  return fromCents(totalCents);
}

/** Multiplica un precio por una cantidad con redondeo a centavos. */
export function multiplyMXN(amount, qty) {
  const q = Number(qty);
  if (!Number.isFinite(q)) return 0;
  return fromCents(Math.round(toCents(amount) * q));
}

/** Calcula el porcentaje de un monto. applyPercent(500, 30) -> 150 */
export function applyPercent(amount, percent) {
  const p = Number(percent);
  if (!Number.isFinite(p)) return 0;
  return fromCents(Math.round((toCents(amount) * p) / 100));
}

/** Monto más porcentaje (fondo de garantía). addPercent(500, 30) -> 650 */
export function addPercent(amount, percent) {
  return fromCents(toCents(amount) + toCents(applyPercent(amount, percent)));
}

/** Monto menos porcentaje (descuento). discountPercent(500, 20) -> 400 */
export function discountPercent(amount, percent) {
  return fromCents(toCents(amount) - toCents(applyPercent(amount, percent)));
}

/* ============================================================================
 * 4. FORMATO VISUAL
 * ========================================================================== */

let cachedFormatter = null;

function getFormatter() {
  if (cachedFormatter) return cachedFormatter;
  try {
    cachedFormatter = new Intl.NumberFormat('es-MX', {
      style: 'currency',
      currency: 'MXN',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
  } catch {
    cachedFormatter = null;
  }
  return cachedFormatter;
}

/** Formato final del sistema: $1,200.00 MXN */
export function formatMXN(amount) {
  const safe = roundSignedMXN(amount);
  const formatter = getFormatter();
  if (formatter) {
    try {
      return `${formatter.format(safe)} MXN`;
    } catch {
      // continúa con el respaldo manual
    }
  }
  const sign = safe < 0 ? '-' : '';
  const fixed = Math.abs(safe).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${sign}$${fixed} MXN`;
}

export default {
  parseMXN,
  toCents,
  fromCents,
  roundMXN,
  roundSignedMXN,
  sumMXN,
  multiplyMXN,
  applyPercent,
  addPercent,
  discountPercent,
  formatMXN
};
