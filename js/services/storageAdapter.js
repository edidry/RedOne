/**
 * ============================================================================
 * REDONE V5.0 — ADAPTADOR DE ALMACENAMIENTO OFFLINE-FIRST + PUENTE CLOUD
 * Archivo: js/services/storageAdapter.js
 * ============================================================================
 * - Capa desacoplada lista para sincronizar con Google Sheets + Google Drive
 *   (vía Google Apps Script Web App) sin modificar ninguna vista del frontend.
 * - Persistencia primaria en IndexedDB ('RedOneDB') con respaldo automático en
 *   localStorage.
 * - Incluye catálogo de temas/colores (THEME_CATALOG) asignables por rol,
 *   por empleado individual y por cada Tienda Aliada B2B.
 * - Marca limpia: RedOne (sin R1).
 * - Moneda estricta: Pesos Mexicanos ($0.00 MXN).
 */

const DB_NAME = 'RedOneDB';
const DB_VERSION = 1;
const CONFIG_STORAGE_KEY = 'redone_config_v5';
const FALLBACK_PREFIX = 'redone_store_v5_';

export const STORES = {
  ORDERS: 'orders',
  QUOTES: 'quotes',
  INVENTORY: 'inventory',
  SALES: 'sales',
  CASH_MOVEMENTS: 'cash_movements',
  STREAMING_ACCOUNTS: 'streaming_accounts',
  EMPLOYEES: 'employees'
};

export const THEME_CATALOG = [
  {
    id: 'redone_crimson',
    nombre: 'Rojo RedOne (Oficial)',
    accentColor: '#EF4444',
    descripcion: 'Rojo clásico de alto contraste'
  },
  {
    id: 'sapphire_blue',
    nombre: 'Azul Zafiro',
    accentColor: '#3B82F6',
    descripcion: 'Azul técnico moderno y limpio'
  },
  {
    id: 'emerald_green',
    nombre: 'Verde Esmeralda',
    accentColor: '#10B981',
    descripcion: 'Verde ejecutivo de alta visibilidad'
  },
  {
    id: 'amber_orange',
    nombre: 'Naranja Ámbar',
    accentColor: '#F59E0B',
    descripcion: 'Naranja cálido energético'
  },
  {
    id: 'amethyst_purple',
    nombre: 'Morado Amatista',
    accentColor: '#8B5CF6',
    descripcion: 'Violeta intenso distintivo'
  },
  {
    id: 'electric_cyan',
    nombre: 'Cian Eléctrico',
    accentColor: '#06B6D4',
    descripcion: 'Turquesa luminoso tecnológico'
  },
  {
    id: 'rose_magenta',
    nombre: 'Rosa Carmesí',
    accentColor: '#EC4899',
    descripcion: 'Magenta vibrante moderno'
  },
  {
    id: 'titanium_gold',
    nombre: 'Dorado Titanio',
    accentColor: '#EAB308',
    descripcion: 'Dorado sobrio premium'
  }
];

const ALL_STORE_NAMES = Object.values(STORES);

export const DEFAULT_CONFIG = {
  workshop: {
    nombre: 'RedOne',
    slogan: 'Servicio Técnico Especializado y Accesorios',
    telefono: '7720000000',
    direccion: 'Colonia El Carmen, Ixmiquilpan, Hidalgo',
    ticketSize: '58mm',
    garantiaDias: 30,
    clausulaExclusionAccesorios:
      'NO SE RECIBE: Tarjeta SIM, Memoria SD, Funda ni Cargador. RedOne no se hace responsable por accesorios no declarados en este comprobante.'
  },
  theme: {
    accentColor: '#EF4444',
    themeId: 'redone_crimson',
    roleThemes: {
      ADMIN: 'redone_crimson',
      TECNICO: 'sapphire_blue',
      MOSTRADOR: 'emerald_green'
    },
    employeeThemes: {},
    defaultAllyTheme: 'electric_cyan'
  },
  labels: {
    cotizador: 'Cotizador Pro',
    sucursalAliada: 'Sucursal Aliada'
  },
  rates: {
    android: {
      baja: 350,
      media: 500,
      alta: 850
    },
    iphone: {
      nivel1: 550,
      nivel2: 800,
      nivel3: 1100
    },
    otrasCategorias: {
      laptops: 650,
      impresoras: 450,
      otros: 350
    },
    otrasReparacionesBase: 300
  },
  warrantyRules: {
    incellFundPercent: 30,
    oledFundPercent: 20,
    discountHalfWarrantyThreshold: 20
  },
  catalogs: {
    deliveryTimes: [
      'Mismo día (2 a 4 horas)',
      '24 horas (pieza bajo pedido)',
      '2 a 3 días hábiles',
      'Inmediato (1 hora)'
    ]
  },
  branches: [
    {
      id: 'suc_ishop_1',
      nombre: 'iShop 1',
      pin: '1111',
      contacto: '',
      whatsapp: '',
      themeId: 'sapphire_blue',
      accentColor: '#3B82F6',
      descuentoDefault: 15,
      activa: true
    },
    {
      id: 'suc_ishop_2',
      nombre: 'iShop 2',
      pin: '2222',
      contacto: '',
      whatsapp: '',
      themeId: 'electric_cyan',
      accentColor: '#06B6D4',
      descuentoDefault: 15,
      activa: true
    },
    {
      id: 'suc_ixmicel_1',
      nombre: 'Ixmicel Local 1',
      pin: '3333',
      contacto: '',
      whatsapp: '',
      themeId: 'emerald_green',
      accentColor: '#10B981',
      descuentoDefault: 15,
      activa: true
    },
    {
      id: 'suc_ixmicel_2',
      nombre: 'Ixmicel Local 2',
      pin: '4444',
      contacto: '',
      whatsapp: '',
      themeId: 'amber_orange',
      accentColor: '#F59E0B',
      descuentoDefault: 15,
      activa: true
    },
    {
      id: 'suc_smartcell',
      nombre: 'SmartCell',
      pin: '5555',
      contacto: '',
      whatsapp: '',
      themeId: 'amethyst_purple',
      accentColor: '#8B5CF6',
      descuentoDefault: 15,
      activa: true
    }
  ],
  whatsappTemplates: {
    presupuesto:
      'Hola *{cliente}*, te compartimos tu cotización en *RedOne* para tu *{equipo}*:\n\n' +
      '• *Opción 1 (Pantalla INCELL):* {totalIncell}\n' +
      '• *Opción 2 (Pantalla OLED / Original):* {totalOled}\n' +
      '• *Tiempo estimado de entrega:* {tiempoEntrega}\n' +
      '• *Garantía:* {garantiaTexto}\n\n' +
      '¿Con cuál opción deseas que agendemos tu reparación?',
    ordenRecibida:
      'Hola *{cliente}*, confirmamos la recepción de tu *{equipo}* en *RedOne*.\n' +
      '• *Folio:* {folio}\n' +
      '• *Servicio:* {servicio}\n' +
      '• *Total:* {total} | *Anticipo:* {anticipo} | *Saldo:* {saldo}\n' +
      '• *Entrega estimada:* {tiempoEntrega}\n' +
      '• *Observación de accesorios:* {accesoriosFaltantes}',
    ordenLista:
      '¡Hola *{cliente}*! Tu equipo *{equipo}* (Folio *{folio}*) ya está *LISTO* para entrega en *RedOne*.\n' +
      '• *Saldo pendiente a liquidar:* {saldo}\n' +
      'Te esperamos en horario de atención.',
    ordenEntregada:
      'Gracias por tu preferencia en *RedOne*, *{cliente}*. Confirmamos la entrega de tu *{equipo}* (Folio *{folio}*).'
  },
  cloudSync: {
    enabled: false,
    appsScriptUrl: '',
    googleDriveFolderId: '',
    lastSyncAt: null
  }
};

export function getThemePresetById(themeId) {
  return THEME_CATALOG.find((t) => t.id === themeId) || THEME_CATALOG[0];
}

function deepMerge(target, source) {
  const output = { ...target };
  if (!source || typeof source !== 'object') return output;

  Object.keys(source).forEach((key) => {
    const srcVal = source[key];
    const tgtVal = target[key];
    if (Array.isArray(srcVal)) {
      output[key] = [...srcVal];
    } else if (srcVal && typeof srcVal === 'object' && tgtVal && typeof tgtVal === 'object' && !Array.isArray(tgtVal)) {
      output[key] = deepMerge(tgtVal, srcVal);
    } else if (srcVal !== undefined) {
      output[key] = srcVal;
    }
  });

  return output;
}

function generateRecordId(prefix = 'rec') {
  const rand = Math.random().toString(36).slice(2, 7);
  return `${prefix}_${Date.now()}_${rand}`;
}

class StorageAdapter {
  constructor() {
    this.db = null;
    this.useLocalFallback = false;
    this.config = this.loadConfigFromLocal();
  }

  loadConfigFromLocal() {
    try {
      const raw = localStorage.getItem(CONFIG_STORAGE_KEY);
      if (!raw) return deepMerge({}, DEFAULT_CONFIG);
      const parsed = JSON.parse(raw);
      const merged = deepMerge(DEFAULT_CONFIG, parsed);
      if (Array.isArray(merged.branches)) {
        merged.branches = merged.branches.map((b, idx) => {
          const fallbackPreset = THEME_CATALOG[idx % THEME_CATALOG.length] || THEME_CATALOG[0];
          const chosenPreset = b?.themeId ? getThemePresetById(b.themeId) : fallbackPreset;
          return {
            ...b,
            pin: String(b?.pin || `${idx + 1}${idx + 1}${idx + 1}${idx + 1}`).trim(),
            contacto: String(b?.contacto || '').trim(),
            whatsapp: String(b?.whatsapp || '').trim(),
            themeId: b?.themeId || chosenPreset.id,
            accentColor: b?.accentColor || chosenPreset.accentColor
          };
        });
      }
      return merged;
    } catch {
      return deepMerge({}, DEFAULT_CONFIG);
    }
  }

  getConfig() {
    return this.config;
  }

  saveConfig(partialOrFullConfig) {
    this.config = deepMerge(this.config, partialOrFullConfig);
    try {
      localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(this.config));
    } catch (err) {
      console.warn('[RedOne Storage] No se pudo guardar configuración en localStorage:', err);
    }
    return this.config;
  }

  resetConfigToDefaults() {
    this.config = deepMerge({}, DEFAULT_CONFIG);
    try {
      localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(this.config));
    } catch {
      // Ignorar si localStorage está bloqueado
    }
    return this.config;
  }

  /**
   * Resuelve el color de acento activo según la sesión (Tienda Aliada, Empleado o Rol)
   * @param {Object|null} session
   * @returns {{ themeId: string, accentColor: string, themeName: string }}
   */
  resolveThemeForSession(session) {
    const cfg = this.getConfig();
    const globalAccent = cfg.theme?.accentColor || '#EF4444';
    const globalThemeId = cfg.theme?.themeId || 'redone_crimson';

    if (!session || !session.role) {
      const preset = getThemePresetById(globalThemeId);
      return {
        themeId: preset.id,
        accentColor: globalAccent,
        themeName: preset.nombre
      };
    }

    const role = String(session.role || '').toUpperCase();

    // 1. Sesión de Tienda Aliada
    if (role === 'TIENDA_ALIADA') {
      const branches = Array.isArray(cfg.branches) ? cfg.branches : [];
      const matchedBranch = branches.find(
        (b) =>
          (session.branchId && b.id === session.branchId) ||
          String(b.nombre || '').trim().toLowerCase() ===
            String(session.branchName || session.name || '').trim().toLowerCase()
      );

      if (matchedBranch) {
        const preset = getThemePresetById(matchedBranch.themeId || cfg.theme?.defaultAllyTheme);
        return {
          themeId: preset.id,
          accentColor: matchedBranch.accentColor || preset.accentColor,
          themeName: preset.nombre
        };
      }

      const defaultAlly = getThemePresetById(cfg.theme?.defaultAllyTheme || 'electric_cyan');
      return {
        themeId: defaultAlly.id,
        accentColor: defaultAlly.accentColor,
        themeName: defaultAlly.nombre
      };
    }

    // 2. Sesión de Empleado individual (si tiene tema personalizado asignado)
    const empThemes = cfg.theme?.employeeThemes || {};
    if (session.userId && empThemes[session.userId]) {
      const empSetting = empThemes[session.userId];
      if (typeof empSetting === 'string') {
        const preset = getThemePresetById(empSetting);
        return {
          themeId: preset.id,
          accentColor: preset.accentColor,
          themeName: preset.nombre
        };
      }
      if (empSetting && typeof empSetting === 'object' && empSetting.accentColor) {
        const preset = getThemePresetById(empSetting.themeId || globalThemeId);
        return {
          themeId: preset.id,
          accentColor: empSetting.accentColor,
          themeName: preset.nombre
        };
      }
    }

    // 3. Sesión por Rol (ADMIN, TECNICO, MOSTRADOR)
    const roleThemes = cfg.theme?.roleThemes || {};
    if (roleThemes[role]) {
      const roleSetting = roleThemes[role];
      if (typeof roleSetting === 'string') {
        const preset = getThemePresetById(roleSetting);
        return {
          themeId: preset.id,
          accentColor: role === 'ADMIN' && globalAccent ? globalAccent : preset.accentColor,
          themeName: preset.nombre
        };
      }
      if (roleSetting && typeof roleSetting === 'object' && roleSetting.accentColor) {
        const preset = getThemePresetById(roleSetting.themeId || globalThemeId);
        return {
          themeId: preset.id,
          accentColor: roleSetting.accentColor,
          themeName: preset.nombre
        };
      }
    }

    const fallbackPreset = getThemePresetById(globalThemeId);
    return {
      themeId: fallbackPreset.id,
      accentColor: globalAccent,
      themeName: fallbackPreset.nombre
    };
  }

  async init() {
    if (this.db || this.useLocalFallback) return true;

    if (typeof indexedDB === 'undefined') {
      this.useLocalFallback = true;
      await this.ensureDefaultAdminSeed();
      return true;
    }

    try {
      this.db = await new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, DB_VERSION);

        request.onupgradeneeded = (event) => {
          const database = event.target.result;
          ALL_STORE_NAMES.forEach((storeName) => {
            if (!database.objectStoreNames.contains(storeName)) {
              database.createObjectStore(storeName, { keyPath: 'id' });
            }
          });
        };

        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error || new Error('Error abriendo IndexedDB'));
      });
    } catch (err) {
      console.warn('[RedOne Storage] Usando respaldo localStorage por restricción de IndexedDB:', err);
      this.useLocalFallback = true;
    }

    await this.ensureDefaultAdminSeed();
    return true;
  }

  async ensureDefaultAdminSeed() {
    const existingEmployees = await this.getAll(STORES.EMPLOYEES);
    if (existingEmployees.length === 0) {
      await this.saveItem(STORES.EMPLOYEES, {
        id: 'emp_admin_principal',
        nombre: 'Administrador RedOne',
        username: 'admin',
        role: 'ADMIN',
        pin: '1234',
        activo: true,
        notas: 'Cuenta principal del taller'
      });
    }
  }

  readFallbackStore(storeName) {
    try {
      const raw = localStorage.getItem(`${FALLBACK_PREFIX}${storeName}`);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  writeFallbackStore(storeName, items) {
    if (!Array.isArray(items)) return;
    try {
      localStorage.setItem(`${FALLBACK_PREFIX}${storeName}`, JSON.stringify(items));
    } catch (err) {
      if (storeName === STORES.ORDERS) {
        try {
          const lightweight = items.map((ord) => ({
            ...ord,
            fotoEquipo: ord.fotoEquipo ? '__IDB_ONLY__' : ''
          }));
          localStorage.setItem(`${FALLBACK_PREFIX}${storeName}`, JSON.stringify(lightweight));
          return;
        } catch {}
      }
      console.warn(`[RedOne Storage] Error escribiendo respaldo ${storeName}:`, err);
    }
  }

  async getAll(storeName) {
    if (!this.db && !this.useLocalFallback) {
      await this.init();
    }

    if (this.useLocalFallback || !this.db) {
      return this.readFallbackStore(storeName);
    }

    return new Promise((resolve) => {
      try {
        const tx = this.db.transaction(storeName, 'readonly');
        const store = tx.objectStore(storeName);
        const req = store.getAll();
        req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
        req.onerror = () => resolve(this.readFallbackStore(storeName));
      } catch {
        resolve(this.readFallbackStore(storeName));
      }
    });
  }

  async getById(storeName, id) {
    if (!id) return null;
    const all = await this.getAll(storeName);
    return all.find((item) => item.id === id) || null;
  }

  async saveItem(storeName, item) {
    if (!this.db && !this.useLocalFallback) {
      await this.init();
    }

    const now = new Date().toISOString();
    const record = {
      ...item,
      id: item?.id || generateRecordId(storeName.slice(0, 3)),
      createdAt: item?.createdAt || now,
      updatedAt: now,
      syncStatus: 'pending'
    };

    if (this.useLocalFallback || !this.db) {
      const current = this.readFallbackStore(storeName);
      const idx = current.findIndex((r) => r.id === record.id);
      if (idx >= 0) current[idx] = record;
      else current.push(record);
      this.writeFallbackStore(storeName, current);
      return record;
    }

    return new Promise((resolve, reject) => {
      try {
        const tx = this.db.transaction(storeName, 'readwrite');
        const store = tx.objectStore(storeName);
        const req = store.put(record);
        req.onsuccess = () => resolve(record);
        req.onerror = () => reject(req.error || new Error('No se pudo guardar el registro'));
      } catch (err) {
        reject(err);
      }
    });
  }

  async deleteItem(storeName, id) {
    if (!id) return false;
    if (!this.db && !this.useLocalFallback) {
      await this.init();
    }

    if (this.useLocalFallback || !this.db) {
      const current = this.readFallbackStore(storeName).filter((r) => r.id !== id);
      this.writeFallbackStore(storeName, current);
      return true;
    }

    return new Promise((resolve) => {
      try {
        const tx = this.db.transaction(storeName, 'readwrite');
        const store = tx.objectStore(storeName);
        const req = store.delete(id);
        req.onsuccess = () => resolve(true);
        req.onerror = () => resolve(false);
      } catch {
        resolve(false);
      }
    });
  }

  /**
   * Exporta toda la base local en formato estructurado listo para respaldo
   * o envío por lotes hacia Google Sheets / Google Drive.
   */
  async exportFullSnapshot() {
    const snapshot = {
      app: 'RedOne',
      version: '5.0',
      currency: 'MXN',
      exportedAt: new Date().toISOString(),
      config: this.getConfig(),
      collections: {}
    };

    for (const storeName of ALL_STORE_NAMES) {
      snapshot.collections[storeName] = await this.getAll(storeName);
    }

    return snapshot;
  }
}

export const storageAdapter = new StorageAdapter();

export default {
  STORES,
  THEME_CATALOG,
  DEFAULT_CONFIG,
  getThemePresetById,
  storageAdapter
};
