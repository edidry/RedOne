/**
 * ============================================================================
 * REDONE V5.0 — SERVICIO DE SINCRONIZACIÓN CLOUD (GOOGLE SHEETS + DRIVE)
 * Archivo: js/services/cloudSyncService.js
 * ============================================================================
 * - Conecta RedOne (offline-first en IndexedDB / localStorage) con la Web App
 *   de Google Apps Script para persistir datos en Google Sheets y archivos
 *   (fotos de equipos, inventario, QR y tickets) en Google Drive.
 * - Sincroniza colecciones operativas, tiendas aliadas (branches_config) y
 *   ajustes de configuración (config_settings), dejando el inventario en modo
 *   manual desde Configuración.
 * - Marca limpia: RedOne · Moneda: Pesos Mexicanos ($0.00 MXN).
 */

import { storageAdapter, STORES } from './storageAdapter.js';

export const DEFAULT_APPS_SCRIPT_URL =
  'https://script.google.com/macros/s/AKfycbxrpPMSiGCpMe_RLijs3qfP_pQCX1Kjg1rw5hlgSXlfVsYR6Yxlw2TACrcOp5W97yBFqw/exec';

const SYNC_STORES = [
  STORES.ORDERS,
  STORES.QUOTES,
  STORES.INVENTORY,
  STORES.SALES,
  STORES.CASH_MOVEMENTS,
  STORES.EMPLOYEES
];

const AUTO_SYNC_STORES = new Set([
  STORES.ORDERS,
  STORES.SALES,
  STORES.BRANCHES
]);

function getCloudSettings() {
  const cfg = storageAdapter.getConfig() || {};
  const cloud = cfg.cloudSync || {};
  const appsScriptUrl = String(cloud.appsScriptUrl || DEFAULT_APPS_SCRIPT_URL).trim();
  const googleDriveFolderId = String(cloud.googleDriveFolderId || '').trim();
  const enabled = cloud.enabled !== undefined ? Boolean(cloud.enabled) : Boolean(appsScriptUrl);

  return {
    enabled,
    appsScriptUrl,
    googleDriveFolderId,
    lastSyncAt: cloud.lastSyncAt || null
  };
}

function parseTimestamp(isoStr) {
  const ts = Date.parse(isoStr || '');
  return Number.isFinite(ts) ? ts : 0;
}

class CloudSyncService {
  constructor() {
    this.isSyncing = false;
  }

  getStatus() {
    const settings = getCloudSettings();
    return {
      ...settings,
      isSyncing: this.isSyncing,
      online: typeof navigator !== 'undefined' ? Boolean(navigator.onLine) : true
    };
  }

  isEnabled() {
    const status = this.getStatus();
    return Boolean(status.enabled && status.appsScriptUrl);
  }

  shouldAutoSync(storeName, forceSync = false) {
    if (forceSync) return true;
    return AUTO_SYNC_STORES.has(storeName);
  }

  configure(partialCloudSync = {}, options = {}) {
    const { markDirty = false, triggerSync = false } = options;
    const current = getCloudSettings();
    const nextCloud = {
      ...current,
      ...partialCloudSync,
      appsScriptUrl:
        partialCloudSync.appsScriptUrl !== undefined
          ? String(partialCloudSync.appsScriptUrl || '').trim()
          : current.appsScriptUrl,
      googleDriveFolderId:
        partialCloudSync.googleDriveFolderId !== undefined
          ? String(partialCloudSync.googleDriveFolderId || '').trim()
          : current.googleDriveFolderId
    };
    storageAdapter.saveConfig({ cloudSync: nextCloud }, { markDirty, triggerSync });
    return this.getStatus();
  }

  async ping() {
    const { appsScriptUrl } = getCloudSettings();
    if (!appsScriptUrl) {
      throw new Error('No se ha configurado la URL del Web App de Google Apps Script.');
    }

    const sep = appsScriptUrl.includes('?') ? '&' : '?';
    const url = `${appsScriptUrl}${sep}action=ping&_t=${Date.now()}`;
    const res = await fetch(url, { method: 'GET', cache: 'no-store' });
    if (!res.ok) {
      throw new Error(`Error HTTP ${res.status} al contactar Google Apps Script.`);
    }
    const data = await res.json();
    if (!data || data.ok !== true) {
      throw new Error(data?.error || 'Respuesta inválida de Google Apps Script.');
    }
    return data;
  }

  async uploadFile({
    category = 'general',
    fileName = '',
    mimeType = 'image/png',
    base64Data = '',
    folio = ''
  }) {
    const { appsScriptUrl, googleDriveFolderId } = getCloudSettings();
    if (!appsScriptUrl) {
      throw new Error('Falta la URL de Google Apps Script para subir archivos a Drive.');
    }
    if (!base64Data) {
      throw new Error('No hay datos de archivo para subir a Google Drive.');
    }

    const payload = {
      action: 'uploadFile',
      folderId: googleDriveFolderId || undefined,
      category,
      fileName,
      mimeType,
      base64Data,
      folio
    };

    const res = await fetch(appsScriptUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload)
    });

    if (!res.ok) {
      throw new Error(`Error HTTP ${res.status} al subir archivo a Google Drive.`);
    }

    const data = await res.json();
    if (!data || data.ok !== true || !data.file) {
      throw new Error(data?.error || 'No se pudo completar la subida a Google Drive.');
    }

    return data.file;
  }

  async syncConfigNow(customConfig = null) {
    const status = this.getStatus();
    const cfg = customConfig || storageAdapter.getConfig() || {};
    const nowIso = new Date().toISOString();
    const configRecord = {
      ...cfg,
      id: 'main_config',
      configUpdatedAt: cfg.configUpdatedAt || nowIso,
      updatedAt: nowIso
    };

    if (!status.enabled || !status.appsScriptUrl || !status.online) {
      return { ok: false, queued: true };
    }

    try {
      const res = await fetch(status.appsScriptUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'syncConfig',
          config: configRecord,
          config_settings: configRecord,
          branches: Array.isArray(cfg.branches) ? cfg.branches : []
        })
      });

      if (!res.ok) {
        return { ok: false, queued: true };
      }

      const data = await res.json();
      if (data && data.ok === true) {
        storageAdapter.markConfigDirty?.(false);
        return { ok: true, queued: false };
      }
    } catch (_err) {
      return { ok: false, queued: true };
    }

    return { ok: false, queued: true };
  }

  async saveAndSyncItem(storeName, item, { forceSync = false } = {}) {
    const status = this.getStatus();

    if (storeName === STORES.BRANCHES) {
      const cfg = storageAdapter.getConfig() || {};
      const branches = Array.isArray(cfg.branches) ? [...cfg.branches] : [];
      const nowIso = new Date().toISOString();
      const record = {
        ...item,
        id: item?.id || `b2b_${Date.now()}`,
        updatedAt: nowIso
      };
      const idx = branches.findIndex((b) => b.id === record.id);
      if (idx >= 0) branches[idx] = record;
      else branches.push(record);
      storageAdapter.saveConfig({ branches }, { markDirty: true, triggerSync: false });

      if (!this.shouldAutoSync(storeName, forceSync) || !status.enabled || !status.appsScriptUrl || !status.online) {
        return { record, synced: false, queued: true };
      }

      try {
        const res = await fetch(status.appsScriptUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({
            action: 'upsertItem',
            store: storeName,
            item: record,
            branches
          })
        });
        if (res.ok) {
          const data = await res.json();
          if (data && data.ok === true) {
            storageAdapter.markConfigDirty?.(false);
            return { record, synced: true, queued: false };
          }
        }
      } catch (_err) {}

      return { record, synced: false, queued: true };
    }

    const savedLocal = await storageAdapter.saveItem(storeName, item, { triggerSync: false });

    if (!this.shouldAutoSync(storeName, forceSync)) {
      return { record: savedLocal, synced: false, queued: true, manualOnly: true };
    }

    if (!status.enabled || !status.appsScriptUrl || !status.online) {
      return { record: savedLocal, synced: false, queued: true };
    }

    try {
      const res = await fetch(status.appsScriptUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'upsertItem',
          store: storeName,
          item: savedLocal
        })
      });

      if (!res.ok) {
        return { record: savedLocal, synced: false, queued: true };
      }

      const data = await res.json();
      if (data && data.ok === true) {
        const syncedRecord = { ...savedLocal, syncStatus: 'synced' };
        await storageAdapter.saveItem(storeName, syncedRecord, { triggerSync: false });
        return { record: syncedRecord, synced: true, queued: false };
      }
    } catch (_err) {
      // Se mantiene como pending para sincronización posterior en lote
    }

    return { record: savedLocal, synced: false, queued: true };
  }

  async deleteAndSyncItem(storeName, id, { forceSync = false } = {}) {
    const status = this.getStatus();

    if (storeName === STORES.BRANCHES) {
      const cfg = storageAdapter.getConfig() || {};
      const branches = Array.isArray(cfg.branches) ? cfg.branches : [];
      const filtered = branches.filter((b) => b.id !== id);
      storageAdapter.saveConfig({ branches: filtered }, { markDirty: true, triggerSync: false });

      if (!this.shouldAutoSync(storeName, forceSync) || !status.enabled || !status.appsScriptUrl || !status.online) {
        return { deleted: true, synced: false, queued: true };
      }

      try {
        const res = await fetch(status.appsScriptUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({
            action: 'deleteItem',
            store: storeName,
            id,
            branches: filtered
          })
        });
        if (res.ok) {
          const data = await res.json();
          if (data && data.ok === true) {
            storageAdapter.markConfigDirty?.(false);
            return { deleted: true, synced: true, queued: false };
          }
        }
      } catch (_err) {}

      return { deleted: true, synced: false, queued: true };
    }

    const deletedLocal = await storageAdapter.deleteItem(storeName, id, { triggerSync: false });

    if (!deletedLocal) {
      return { deleted: false, synced: false };
    }

    if (!this.shouldAutoSync(storeName, forceSync)) {
      return { deleted: true, synced: false, manualOnly: true };
    }

    if (!status.enabled || !status.appsScriptUrl || !status.online) {
      return { deleted: true, synced: false, queued: true };
    }

    try {
      const res = await fetch(status.appsScriptUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'deleteItem',
          store: storeName,
          id
        })
      });

      if (!res.ok) {
        return { deleted: true, synced: false, queued: true };
      }

      const data = await res.json();
      if (data && data.ok === true) {
        return { deleted: true, synced: true, queued: false };
      }
    } catch (_err) {
      // Si falla la red, ya quedó eliminado localmente
    }

    return { deleted: true, synced: false, queued: true };
  }

  async pullRemoteChanges({ force = false } = {}) {
    const settings = getCloudSettings();
    if (!settings.appsScriptUrl) {
      throw new Error('No se ha configurado la URL de Google Apps Script.');
    }
    if (!force && !settings.enabled) {
      return { importedCount: 0, skipped: true };
    }

    const sep = settings.appsScriptUrl.includes('?') ? '&' : '?';
    const url = `${settings.appsScriptUrl}${sep}action=pullAll&_t=${Date.now()}`;
    const res = await fetch(url, { method: 'GET', cache: 'no-store' });

    if (!res.ok) {
      throw new Error(`Error HTTP ${res.status} al leer datos desde Google Sheets.`);
    }

    const data = await res.json();
    if (!data || data.ok !== true) {
      throw new Error(data?.error || 'No se pudieron leer las hojas de Google Sheets.');
    }

    const remoteCollections = data.collections || {};
    let importedCount = 0;

    for (const storeName of SYNC_STORES) {
      const remoteItems = Array.isArray(remoteCollections[storeName])
        ? remoteCollections[storeName]
        : [];
      if (remoteItems.length === 0) continue;

      const localItems = await storageAdapter.getAll(storeName);
      const localById = new Map(localItems.map((i) => [String(i.id), i]));

      for (const rem of remoteItems) {
        if (!rem || !rem.id) continue;
        const local = localById.get(String(rem.id));

        if (!local) {
          await storageAdapter.saveItem(
            storeName,
            {
              ...rem,
              syncStatus: 'synced'
            },
            { triggerSync: false }
          );
          importedCount++;
          continue;
        }

        const localPending = local.syncStatus === 'pending';
        const remTs = parseTimestamp(rem.updatedAt || rem.createdAt);
        const locTs = parseTimestamp(local.updatedAt || local.createdAt);

        if (!localPending && remTs > locTs) {
          await storageAdapter.saveItem(
            storeName,
            {
              ...rem,
              syncStatus: 'synced'
            },
            { triggerSync: false }
          );
          importedCount++;
        }
      }
    }

    const remoteBranches = Array.isArray(data.branches)
      ? data.branches
      : Array.isArray(remoteCollections[STORES.BRANCHES])
        ? remoteCollections[STORES.BRANCHES]
        : null;

    if (remoteBranches && remoteBranches.length > 0) {
      const currentCfg = storageAdapter.getConfig() || {};
      const localBranches = Array.isArray(currentCfg.branches) ? currentCfg.branches : [];
      const mergedMap = new Map(localBranches.map((b) => [String(b.id), b]));

      for (const remBranch of remoteBranches) {
        if (!remBranch || !remBranch.id) continue;
        const localBranch = mergedMap.get(String(remBranch.id));
        const remTs = parseTimestamp(remBranch.updatedAt);
        const locTs = parseTimestamp(localBranch?.updatedAt);
        if (!localBranch || remTs >= locTs) {
          mergedMap.set(String(remBranch.id), {
            ...localBranch,
            ...remBranch,
            activa: remBranch.activa !== false && String(remBranch.activa).toUpperCase() !== 'FALSE'
          });
        }
      }

      storageAdapter.saveConfig(
        { branches: Array.from(mergedMap.values()) },
        { markDirty: false, triggerSync: false }
      );
    }

    const remoteConfig =
      data.config_settings && typeof data.config_settings === 'object'
        ? data.config_settings
        : data.config && typeof data.config === 'object'
          ? data.config
          : Array.isArray(remoteCollections.config_settings) && remoteCollections.config_settings[0]
            ? remoteCollections.config_settings[0]
            : null;

    if (remoteConfig && typeof remoteConfig === 'object') {
      const currentLocalCfg = storageAdapter.getConfig() || {};
      const remTs = parseTimestamp(remoteConfig.configUpdatedAt || remoteConfig.updatedAt);
      const locTs = parseTimestamp(currentLocalCfg.configUpdatedAt || currentLocalCfg.updatedAt);
      const isLocalDirty = Boolean(storageAdapter.isConfigDirty?.());

      if (force || !isLocalDirty || remTs > locTs) {
        const { id: _id, updatedAt: _upd, ...cleanRemoteCfg } = remoteConfig;
        if (typeof storageAdapter.applyRemoteConfig === 'function') {
          await storageAdapter.applyRemoteConfig(cleanRemoteCfg, remoteBranches);
        } else {
          storageAdapter.saveConfig(
            {
              ...cleanRemoteCfg,
              ...(remoteBranches ? { branches: remoteBranches } : {})
            },
            { markDirty: false, triggerSync: false }
          );
        }
        importedCount++;
      }
    }

    return { importedCount, pulledAt: data.pulledAt || new Date().toISOString() };
  }

  async pullFromCloud(opts = {}) {
    return this.pullRemoteChanges(opts);
  }

  async syncAll({ forceFull = false } = {}) {
    if (this.isSyncing) {
      return { ok: false, message: 'Ya hay una sincronización en curso.' };
    }

    const settings = getCloudSettings();
    if (!settings.appsScriptUrl) {
      throw new Error('Configura primero la URL del Web App de Google Apps Script.');
    }

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return { ok: false, offline: true, message: 'Sin conexión a internet. Guardado local activo.' };
    }

    this.isSyncing = true;
    try {
      const collectionsToPush = {};
      let pushedItems = 0;

      for (const storeName of SYNC_STORES) {
        const allItems = await storageAdapter.getAll(storeName);
        const targetItems = forceFull
          ? allItems
          : allItems.filter((item) => item && item.syncStatus !== 'synced');

        if (targetItems.length > 0) {
          collectionsToPush[storeName] = targetItems;
          pushedItems += targetItems.length;
        }
      }

      const cfg = storageAdapter.getConfig() || {};
      const branches = Array.isArray(cfg.branches) ? cfg.branches : [];
      const nowIso = new Date().toISOString();
      const configRecord = {
        ...cfg,
        id: 'main_config',
        configUpdatedAt: cfg.configUpdatedAt || nowIso,
        updatedAt: nowIso
      };

      const res = await fetch(settings.appsScriptUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'syncBatch',
          collections: collectionsToPush,
          branches,
          config: configRecord,
          config_settings: configRecord
        })
      });

      if (!res.ok) {
        throw new Error(`Error HTTP ${res.status} al sincronizar con Google Sheets.`);
      }

      const pushResult = await res.json();
      if (!pushResult || pushResult.ok !== true) {
        throw new Error(pushResult?.error || 'Error en la respuesta de sincronización.');
      }

      for (const storeName of Object.keys(collectionsToPush)) {
        for (const item of collectionsToPush[storeName]) {
          await storageAdapter.saveItem(
            storeName,
            {
              ...item,
              syncStatus: 'synced'
            },
            { triggerSync: false }
          );
        }
      }

      storageAdapter.markConfigDirty?.(false);

      const pullResult = await this.pullRemoteChanges({ force: true });
      this.configure({ lastSyncAt: nowIso }, { markDirty: false, triggerSync: false });

      return {
        ok: true,
        pushedItems,
        importedCount: pullResult.importedCount,
        syncedAt: nowIso
      };
    } finally {
      this.isSyncing = false;
    }
  }
}

export const cloudSyncService = new CloudSyncService();

export default {
  DEFAULT_APPS_SCRIPT_URL,
  cloudSyncService
};
