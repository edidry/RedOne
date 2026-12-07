/**
 * ============================================================================
 * REDONE V5.0 — ADAPTADOR DE ALMACENAMIENTO OFFLINE-FIRST + PUENTE CLOUD
 * Archivo: js/services/storageAdapter.js
 * ============================================================================
 * - Capa desacoplada lista para sincronizar con Google Sheets + Google Drive
 *   (vía Google Apps Script Web App) sin modificar ninguna vista del frontend.
 * - Persistencia primaria en IndexedDB ('RedOneDB') con respaldo sincronizado
 *   en localStorage y gancho de sincronización hacia cloudSyncService.
 * - Configuración inicial en blanco en campos editables, conservando
 *   Administrador (PIN 1234) y plantillas de WhatsApp.
 * - Marca limpia: RedOne (sin R1).
 * - Moneda estricta: Pesos Mexicanos ($0.00 MXN).
 */

const DB_NAME = 'RedOneDB';
const DB_VERSION = 2;
const CONFIG_STORAGE_KEY = 'redone_config_v5';
const CONFIG_DIRTY_KEY = 'redone_config_dirty_v5';
const SURFACE_STORAGE_KEY = 'redone_surface_theme';
const FALLBACK_PREFIX = 'redone_store_v5_';

export const STORES = {
  ORDERS: 'orders',
  QUOTES: 'quotes',
  INVENTORY: 'inventory',
  SALES: 'sales',
  CASH_MOVEMENTS: 'cash_movements',
  STREAMING_ACCOUNTS: 'streaming_accounts',
  EMPLOYEES: 'employees',
  BRANCHES: 'branches'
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

const VALID_SURFACES = new Set(['light', 'dark', 'slate', 'warm']);
const ALL_STORE_NAMES = Object.values(STORES);

export const DEFAULT_WHATSAPP_TEMPLATES = {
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
};

export const DEFAULT_CONFIG = {
  surfaceTheme: 'dark',
  workshop: {
    nombre: 'RedOne',
    slogan: '',
    telefono: '',
    direccion: '',
    ticketSize: '58mm',
    garantiaDias: 0,
    clausulaExclusionAccesorios: ''
  },
  theme: {
    surface: 'dark',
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
      baja: 0,
      media: 0,
      alta: 0
    },
    iphone: {
      nivel1: 0,
      nivel2: 0,
      nivel3: 0
    },
    otrasCategorias: {
      laptops: 0,
      impresoras: 0,
      otros: 0
    },
    otrasReparacionesBase: 0
  },
  warrantyRules: {
    incellFundPercent: 0,
    oledFundPercent: 0,
    discountHalfWarrantyThreshold: 0
  },
  catalogs: {
    deliveryTimes: []
  },
  branches: [],
  whatsappTemplates: { ...DEFAULT_WHATSAPP_TEMPLATES },
  cloudSync: {
    enabled: false,
    appsScriptUrl: '',
    googleDriveFolderId: '',
    lastSyncAt: null
  },
  configUpdatedAt: ''
};

export function getThemePresetById(themeId) {
  return THEME_CATALOG.find((t) => t.id === themeId) || THEME_CATALOG[0];
}

function normalizeSurface(val, fallback = 'dark') {
  const clean = String(val || '').trim().toLowerCase();
  if (VALID_SURFACES.has(clean)) return clean;
  return VALID_SURFACES.has(fallback) ? fallback : 'dark';
}

function readLocalSurfacePreference() {
  try {
    const val = localStorage.getItem(SURFACE_STORAGE_KEY);
    return val && VALID_SURFACES.has(val) ? val : '';
  } catch {
    return '';
  }
}

function writeLocalSurfacePreference(surfaceId) {
  const clean = normalizeSurface(surfaceId, 'dark');
  try {
    localStorage.setItem(SURFACE_STORAGE_KEY, clean);
  } catch {
    // Ignorar si localStorage está restringido
  }
  return clean;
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
    this.syncHook = null;
    this.config = this.loadConfigFromLocal();
  }

  setSyncHook(fn) {
    this.syncHook = typeof fn === 'function' ? fn : null;
  }

  notifySync(storeName, recordOrConfig, deletedId = null) {
    if (!this.syncHook) return;
    try {
      this.syncHook({ storeName, record: recordOrConfig, deletedId });
    } catch (err) {
      console.warn('[RedOne Storage] Error en gancho de sincronización:', err);
    }
  }

  normalizeBranches(rawBranches) {
    if (!Array.isArray(rawBranches)) return [];
    return rawBranches
      .filter((b) => b && (b.nombre || b.id))
      .map((b, idx) => {
        const fallbackPreset = THEME_CATALOG[idx % THEME_CATALOG.length] || THEME_CATALOG[0];
        const chosenPreset = b?.themeId ? getThemePresetById(b.themeId) : fallbackPreset;
        const activaVal =
          b.activa === false || String(b.activa).toLowerCase() === 'false' ? false : true;
        return {
          ...b,
          id: String(b.id || `b2b_${idx + 1}`).trim(),
          nombre: String(b.nombre || '').trim(),
          pin: String(b?.pin || '').trim(),
          contacto: String(b?.contacto || '').trim(),
          whatsapp: String(b?.whatsapp || b?.contacto || '').trim(),
          themeId: b?.themeId || chosenPreset.id,
          accentColor: b?.accentColor || chosenPreset.accentColor,
          descuentoDefault: Number(b?.descuentoDefault ?? 15) || 0,
          activa: activaVal,
          updatedAt: b?.updatedAt || ''
        };
      });
  }

  loadConfigFromLocal() {
    try {
      const raw = localStorage.getItem(CONFIG_STORAGE_KEY);
      const localSurface = readLocalSurfacePreference();
      if (!raw) {
        const fresh = deepMerge({}, DEFAULT_CONFIG);
        const surf = localSurface || 'dark';
        fresh.surfaceTheme = surf;
        fresh.theme.surface = surf;
        return fresh;
      }
      const parsed = JSON.parse(raw);
      const merged = deepMerge(DEFAULT_CONFIG, parsed);
      const resolvedSurface = normalizeSurface(
        localSurface || parsed?.surfaceTheme || parsed?.theme?.surface,
        'dark'
      );
      merged.surfaceTheme = resolvedSurface;
      merged.theme.surface = resolvedSurface;
      merged.whatsappTemplates = deepMerge(
        DEFAULT_WHATSAPP_TEMPLATES,
        parsed?.whatsappTemplates || {}
      );
      if (parsed && Array.isArray(parsed.branches)) {
        merged.branches = this.normalizeBranches(parsed.branches);
      }
      return merged;
    } catch {
      return deepMerge({}, DEFAULT_CONFIG);
    }
  }

  isConfigDirty() {
    try {
      return localStorage.getItem(CONFIG_DIRTY_KEY) === '1';
    } catch {
      return false;
    }
  }

  markConfigDirty(isDirty = true) {
    try {
      if (isDirty) localStorage.setItem(CONFIG_DIRTY_KEY, '1');
      else localStorage.removeItem(CONFIG_DIRTY_KEY);
    } catch {
      // Ignorar si localStorage está bloqueado
    }
  }

  getConfig() {
    return this.config;
  }

  saveConfig(partialOrFullConfig, options = {}) {
    const { markDirty = true, triggerSync = true } = options;
    const nowIso = new Date().toISOString();
    const nextConfig = deepMerge(this.config, partialOrFullConfig);
    nextConfig.whatsappTemplates = deepMerge(
      DEFAULT_WHATSAPP_TEMPLATES,
      nextConfig.whatsappTemplates || {}
    );

    const explicitSurface =
      partialOrFullConfig?.surfaceTheme ??
      partialOrFullConfig?.theme?.surface ??
      readLocalSurfacePreference() ??
      nextConfig.surfaceTheme ??
      nextConfig.theme?.surface ??
      'dark';

    const cleanSurface = normalizeSurface(explicitSurface, 'dark');
    nextConfig.surfaceTheme = cleanSurface;
    nextConfig.theme = {
      ...(nextConfig.theme || {}),
      surface: cleanSurface
    };
    writeLocalSurfacePreference(cleanSurface);

    if (partialOrFullConfig && Array.isArray(partialOrFullConfig.branches)) {
      nextConfig.branches = this.normalizeBranches(partialOrFullConfig.branches);
    }
    if (markDirty) {
      nextConfig.configUpdatedAt = partialOrFullConfig?.configUpdatedAt || nowIso;
    }
    this.config = nextConfig;
    try {
      localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(this.config));
      if (markDirty) {
        this.markConfigDirty(true);
      }
    } catch (err) {
      console.warn('[RedOne Storage] No se pudo guardar configuración en localStorage:', err);
    }
    if (triggerSync && markDirty) {
      this.notifySync('config_settings', this.config);
    }
    return this.config;
  }

  resetConfigToDefaults(options = {}) {
    const { preserveCloudSync = true } = options;
    const prevCloud = preserveCloudSync ? { ...this.config.cloudSync } : { ...DEFAULT_CONFIG.cloudSync };
    const fresh = deepMerge({}, DEFAULT_CONFIG);
    fresh.surfaceTheme = 'dark';
    fresh.theme.surface = 'dark';
    writeLocalSurfacePreference('dark');
    fresh.whatsappTemplates = { ...DEFAULT_WHATSAPP_TEMPLATES };
    fresh.cloudSync = {
      ...DEFAULT_CONFIG.cloudSync,
      ...prevCloud,
      lastSyncAt: prevCloud.lastSyncAt || null
    };
    fresh.configUpdatedAt = new Date().toISOString();
    this.config = fresh;
    try {
      localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(this.config));
      this.markConfigDirty(true);
    } catch {
      // Ignorar si localStorage está bloqueado
    }
    this.notifySync('config_settings', this.config);
    return this.config;
  }

  async applyRemoteConfig(remoteConfig, remoteBranches = null) {
    if (!remoteConfig && !Array.isArray(remoteBranches)) return this.config;

    const current = this.getConfig();
    const remoteUpdated = remoteConfig?.configUpdatedAt ? Date.parse(remoteConfig.configUpdatedAt) : 0;
    const localUpdated = current?.configUpdatedAt ? Date.parse(current.configUpdatedAt) : 0;

    // Si hay cambios locales sin sincronizar más recientes que la nube, no pisarlos
    if (this.isConfigDirty() && localUpdated > remoteUpdated) {
      return current;
    }

    const merged = deepMerge(DEFAULT_CONFIG, remoteConfig || {});
    merged.whatsappTemplates = deepMerge(
      DEFAULT_WHATSAPP_TEMPLATES,
      remoteConfig?.whatsappTemplates || current.whatsappTemplates || {}
    );

    const resolvedSurface = normalizeSurface(
      remoteConfig?.surfaceTheme ||
        remoteConfig?.theme?.surface ||
        readLocalSurfacePreference() ||
        current.surfaceTheme ||
        current.theme?.surface,
      'dark'
    );
    merged.surfaceTheme = resolvedSurface;
    merged.theme = {
      ...(merged.theme || {}),
      surface: resolvedSurface
    };
    writeLocalSurfacePreference(resolvedSurface);

    // Conservar URL/ID de Google Drive local si el remoto viene vacío para no desconectar el dispositivo
    merged.cloudSync = {
      ...DEFAULT_CONFIG.cloudSync,
      ...(remoteConfig?.cloudSync || {}),
      enabled:
        typeof remoteConfig?.cloudSync?.enabled === 'boolean'
          ? remoteConfig.cloudSync.enabled
          : Boolean(current.cloudSync?.appsScriptUrl || remoteConfig?.cloudSync?.appsScriptUrl),
      appsScriptUrl:
        String(remoteConfig?.cloudSync?.appsScriptUrl || current.cloudSync?.appsScriptUrl || '').trim(),
      googleDriveFolderId:
        String(
          remoteConfig?.cloudSync?.googleDriveFolderId || current.cloudSync?.googleDriveFolderId || ''
        ).trim(),
      lastSyncAt: new Date().toISOString()
    };

    if (Array.isArray(remoteBranches)) {
      merged.branches = this.normalizeBranches(remoteBranches);
    } else if (Array.isArray(remoteConfig?.branches)) {
      merged.branches = this.normalizeBranches(remoteConfig.branches);
    }

    merged.configUpdatedAt = remoteConfig?.configUpdatedAt || current.configUpdatedAt || new Date().toISOString();
    this.config = merged;

    try {
      localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(this.config));
      this.markConfigDirty(false);
    } catch {
      // Ignorar si localStorage está bloqueado
    }

    return this.config;
  }

  async applyRemoteCollection(storeName, items) {
    if (!ALL_STORE_NAMES.includes(storeName) || !Array.isArray(items)) return [];

    if (!this.db && !this.useLocalFallback) {
      await this.init();
    }

    const cleaned = items
      .filter((item) => item && item.id)
      .map((item) => ({
        ...item,
        syncStatus: 'synced'
      }));

    this.writeFallbackStore(storeName, cleaned);

    if (!this.useLocalFallback && this.db) {
      await new Promise((resolve) => {
        try {
          const tx = this.db.transaction(storeName, 'readwrite');
          const store = tx.objectStore(storeName);
          const clearReq = store.clear();
          clearReq.onsuccess = () => {
            cleaned.forEach((rec) => {
              try {
                store.put(rec);
              } catch {}
            });
            resolve();
          };
          clearReq.onerror = () => resolve();
        } catch {
          resolve();
        }
      });
    }

    if (storeName === STORES.BRANCHES) {
      this.saveConfig({ branches: cleaned }, { markDirty: false, triggerSync: false });
    }

    return cleaned;
  }

  resolveThemeForSession(session) {
    const cfg = this.getConfig();
    const globalAccent = cfg.theme?.accentColor || '#EF4444';
    const globalThemeId = cfg.theme?.themeId || 'redone_crimson';
    const surfaceTheme = normalizeSurface(
      readLocalSurfacePreference() || cfg.surfaceTheme || cfg.theme?.surface,
      'dark'
    );

    if (!session || !session.role) {
      const preset = getThemePresetById(globalThemeId);
      return {
        themeId: preset.id,
        accentColor: globalAccent,
        themeName: preset.nombre,
        surfaceTheme
      };
    }

    const role = String(session.role || '').toUpperCase();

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
          themeName: preset.nombre,
          surfaceTheme
        };
      }

      const defaultAlly = getThemePresetById(cfg.theme?.defaultAllyTheme || 'electric_cyan');
      return {
        themeId: defaultAlly.id,
        accentColor: defaultAlly.accentColor,
        themeName: defaultAlly.nombre,
        surfaceTheme
      };
    }

    const empThemes = cfg.theme?.employeeThemes || {};
    if (session.userId && empThemes[session.userId]) {
      const empSetting = empThemes[session.userId];
      if (typeof empSetting === 'string') {
        const preset = getThemePresetById(empSetting);
        return {
          themeId: preset.id,
          accentColor: preset.accentColor,
          themeName: preset.nombre,
          surfaceTheme
        };
      }
      if (empSetting && typeof empSetting === 'object' && empSetting.accentColor) {
        const preset = getThemePresetById(empSetting.themeId || globalThemeId);
        return {
          themeId: preset.id,
          accentColor: empSetting.accentColor,
          themeName: preset.nombre,
          surfaceTheme
        };
      }
    }

    const roleThemes = cfg.theme?.roleThemes || {};
    if (roleThemes[role]) {
      const roleSetting = roleThemes[role];
      if (typeof roleSetting === 'string') {
        const preset = getThemePresetById(roleSetting);
        return {
          themeId: preset.id,
          accentColor: role === 'ADMIN' && globalAccent ? globalAccent : preset.accentColor,
          themeName: preset.nombre,
          surfaceTheme
        };
      }
      if (roleSetting && typeof roleSetting === 'object' && roleSetting.accentColor) {
        const preset = getThemePresetById(roleSetting.themeId || globalThemeId);
        return {
          themeId: preset.id,
          accentColor: roleSetting.accentColor,
          themeName: preset.nombre,
          surfaceTheme
        };
      }
    }

    const fallbackPreset = getThemePresetById(globalThemeId);
    return {
      themeId: fallbackPreset.id,
      accentColor: globalAccent,
      themeName: fallbackPreset.nombre,
      surfaceTheme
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
      await this.saveItem(
        STORES.EMPLOYEES,
        {
          id: 'emp_admin_principal',
          nombre: 'Administrador RedOne',
          username: 'admin',
          role: 'ADMIN',
          pin: '1234',
          activo: true,
          notas: 'Cuenta principal del taller'
        },
        { triggerSync: false }
      );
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

  upsertInFallbackStore(storeName, record) {
    const current = this.readFallbackStore(storeName);
    const idx = current.findIndex((r) => r.id === record.id);
    if (idx >= 0) current[idx] = record;
    else current.push(record);
    this.writeFallbackStore(storeName, current);
  }

  removeFromFallbackStore(storeName, id) {
    const current = this.readFallbackStore(storeName).filter((r) => r.id !== id);
    this.writeFallbackStore(storeName, current);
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

  async saveItem(storeName, item, options = {}) {
    const { triggerSync = true } = options;
    if (!this.db && !this.useLocalFallback) {
      await this.init();
    }

    const now = new Date().toISOString();
    const record = {
      ...item,
      id: item?.id || generateRecordId(storeName.slice(0, 3)),
      createdAt: item?.createdAt || now,
      updatedAt: now,
      syncStatus: item?.syncStatus || 'pending'
    };

    this.upsertInFallbackStore(storeName, record);

    if (!this.useLocalFallback && this.db) {
      await new Promise((resolve, reject) => {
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

    if (triggerSync) {
      this.notifySync(storeName, record, null);
    }

    return record;
  }

  async deleteItem(storeName, id, options = {}) {
    const { triggerSync = true } = options;
    if (!id) return false;
    if (!this.db && !this.useLocalFallback) {
      await this.init();
    }

    this.removeFromFallbackStore(storeName, id);

    let ok = true;
    if (!this.useLocalFallback && this.db) {
      ok = await new Promise((resolve) => {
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

    if (ok && triggerSync) {
      this.notifySync(storeName, null, id);
    }

    return ok;
  }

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
  DEFAULT_WHATSAPP_TEMPLATES,
  getThemePresetById,
  storageAdapter
};
