/**
 * ============================================================================
 * REDONE V5.0 — CONTROL DE PERMISOS Y MODO MOSTRADOR
 * Archivo: js/core/permissions.js
 * ============================================================================
 * - Define permisos por rol: ADMIN, TECNICO, MOSTRADOR y TIENDA_ALIADA.
 * - Gestiona la privacidad visual rápida ("Modo Mostrador") para ocultar
 *   costos internos de refacciones y utilidad neta frente al cliente.
 * - Restringe estrictamente a TIENDA_ALIADA a su portal exclusivo (#aliados).
 */

const COUNTER_MODE_KEY = 'redone_counter_visual_privacy_v5';

export const ROLES = {
  ADMIN: 'ADMIN',
  TECNICO: 'TECNICO',
  MOSTRADOR: 'MOSTRADOR',
  TIENDA_ALIADA: 'TIENDA_ALIADA'
};

/**
 * Verifica si el rol corresponde a Administrador
 * @param {string} role
 * @returns {boolean}
 */
export function isAdmin(role) {
  return String(role || '').trim().toUpperCase() === ROLES.ADMIN;
}

/**
 * Verifica si el rol corresponde a Técnico
 * @param {string} role
 * @returns {boolean}
 */
export function isTechnician(role) {
  return String(role || '').trim().toUpperCase() === ROLES.TECNICO;
}

/**
 * Verifica si el rol corresponde a Mostrador
 * @param {string} role
 * @returns {boolean}
 */
export function isCounter(role) {
  return String(role || '').trim().toUpperCase() === ROLES.MOSTRADOR;
}

/**
 * Verifica si el rol corresponde a una Tienda Aliada
 * @param {string} role
 * @returns {boolean}
 */
export function isAllyStore(role) {
  return String(role || '').trim().toUpperCase() === ROLES.TIENDA_ALIADA;
}

/**
 * Verifica si el rol puede usar el interruptor de privacidad ("Modo Mostrador")
 * @param {string} role
 * @returns {boolean}
 */
export function canToggleCounterMode(role) {
  const cleanRole = String(role || '').trim().toUpperCase();
  return (
    cleanRole === ROLES.ADMIN ||
    cleanRole === ROLES.TECNICO ||
    cleanRole === ROLES.MOSTRADOR
  );
}

/**
 * Obtiene si la privacidad visual de Modo Mostrador está activa
 * @returns {boolean}
 */
export function isCounterModeActive() {
  try {
    return localStorage.getItem(COUNTER_MODE_KEY) === 'true';
  } catch {
    return false;
  }
}

/**
 * Establece el estado de privacidad visual de Modo Mostrador
 * @param {boolean} active
 * @returns {boolean}
 */
export function setCounterModeActive(active) {
  const nextVal = Boolean(active);
  try {
    localStorage.setItem(COUNTER_MODE_KEY, nextVal ? 'true' : 'false');
  } catch {
    // Ignorar si localStorage no está disponible
  }
  return nextVal;
}

/**
 * Alterna el estado de privacidad visual de Modo Mostrador
 * @returns {boolean}
 */
export function toggleCounterMode() {
  return setCounterModeActive(!isCounterModeActive());
}

/**
 * Determina si en la interfaz actual se deben mostrar costos internos
 * (costo de refacción, fondo de garantía, inversión de almacén y utilidad).
 * Permite a ADMIN, TECNICO y MOSTRADOR ver/capturar información financiera
 * cuando el Modo Mostrador está desactivado, y la oculta para todos cuando está activo.
 * @param {string} role
 * @returns {boolean}
 */
export function canViewInternalCosts(role) {
  if (!canToggleCounterMode(role)) return false;
  if (isCounterModeActive()) return false;
  return true;
}

/**
 * Determina si el usuario puede acceder a una ruta específica
 * @param {string} role
 * @param {string} routeName
 * @returns {boolean}
 */
export function canAccessRoute(role, routeName) {
  const cleanRole = String(role || '').trim().toUpperCase();
  const cleanRoute = String(routeName || '').trim().toLowerCase();

  if (cleanRole === ROLES.TIENDA_ALIADA) {
    return cleanRoute === 'aliados';
  }

  const adminOnlyRoutes = ['empleados', 'configuracion', 'reportes'];
  if (adminOnlyRoutes.includes(cleanRoute)) {
    return isAdmin(cleanRole);
  }

  return true;
}

export default {
  ROLES,
  isAdmin,
  isTechnician,
  isCounter,
  isAllyStore,
  canToggleCounterMode,
  isCounterModeActive,
  setCounterModeActive,
  toggleCounterMode,
  canViewInternalCosts,
  canAccessRoute
};
